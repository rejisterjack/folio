import { db } from "@/prisma/db";
import type { Actor } from "@/lib/actors";
import { recordAudit } from "@/lib/audit";
import { HttpError, isUniqueViolation } from "@/lib/http";
import { parseExpectedVersion, parseMessage, type Environment } from "@/lib/validate";

export type PromptSummary = {
  id: string;
  key: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
};

export type PromptVersionRow = {
  id: string;
  version: number;
  content: string;
  message: string;
  authorId: string | null;
  authorEmail: string | null;
  createdAt: string;
};

export type DeploymentRow = {
  id: string;
  env: Environment;
  versionId: string;
  version: number;
  previousVersion: number | null;
  revision: string | null;
  createdAt: string;
};

export type DeploymentHistoryRow = {
  id: string;
  env: Environment;
  version: number;
  previousVersion: number | null;
  actorEmail: string;
  action: "deploy" | "rollback";
  message: string;
  createdAt: string;
};

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function requirePrompt(key: string) {
  const prompt = await db.orm.public.Prompt.whereUnique({ key }).first();
  if (!prompt) throw new HttpError(404, "Prompt not found");
  return prompt;
}

// All version and deployment writers take the same lock, including first writes
// where there is no version or deployment row yet. Other prompts remain independent.
async function lockPrompt(tx: Transaction, key: string) {
  const [row] = await tx.query(
    db.raw.sql`SELECT id FROM "Prompt" WHERE key = ${key} FOR UPDATE`
      .returnsRow({ id: "pg/text@1" })
      .build(),
  );
  if (!row) throw new HttpError(404, "Prompt not found");
  return row.id;
}

async function touchPrompt(tx: Transaction, id: string) {
  await tx.execute(
    db.raw.sql`UPDATE "Prompt" SET "updatedAt" = clock_timestamp() WHERE id = ${id}`
      .affectedCount()
      .build(),
  );
}

export async function listPrompts(): Promise<PromptSummary[]> {
  return db.orm.public.Prompt.orderBy((p) => p.key.asc())
    .all()
    .toArray();
}

export async function getPrompt(key: string): Promise<PromptSummary> {
  return requirePrompt(key);
}

export async function createPrompt(
  actor: Actor,
  input: { key: string; name: string; description: string },
): Promise<PromptSummary> {
  try {
    return await db.transaction(async (tx) => {
      const prompt = await tx.orm.public.Prompt.create(input);
      await recordAudit(
        {
          actor,
          action: "prompt.created",
          promptKey: prompt.key,
          after: { key: prompt.key, name: prompt.name, description: prompt.description },
        },
        tx,
      );
      return prompt;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new HttpError(409, "Prompt key already exists");
    throw error;
  }
}

export async function listVersionSummaries(key: string): Promise<Omit<PromptVersionRow, "content">[]> {
  const prompt = await requirePrompt(key);
  const rows = await db.orm.public.PromptVersion.where({ promptId: prompt.id })
    .orderBy((v) => v.version.desc())
    .select("id", "version", "message", "authorId", "createdAt")
    .include("author", (a) => a.select("email"))
    .all();
  return rows.map(({ author, ...row }) => ({ ...row, authorEmail: author?.email ?? null }));
}

export async function listVersions(key: string): Promise<PromptVersionRow[]> {
  const prompt = await requirePrompt(key);
  const rows = await db.orm.public.PromptVersion.where({ promptId: prompt.id })
    .orderBy((v) => v.version.desc())
    .select("id", "version", "content", "message", "authorId", "createdAt")
    .include("author", (a) => a.select("email"))
    .all();
  return rows.map(({ author, ...row }) => ({ ...row, authorEmail: author?.email ?? null }));
}

export async function getVersion(key: string, version: number): Promise<PromptVersionRow> {
  const prompt = await requirePrompt(key);
  const found = await db.orm.public.PromptVersion.where({ promptId: prompt.id, version })
    .select("id", "version", "content", "message", "authorId", "createdAt")
    .include("author", (a) => a.select("email"))
    .first();
  if (!found) throw new HttpError(404, "Version not found");
  const { author, ...row } = found;
  return { ...row, authorEmail: author?.email ?? null };
}

export async function createVersion(
  actor: Actor,
  key: string,
  input: { content: string; message: string; expectedVersion?: number },
): Promise<PromptVersionRow> {
  return db.transaction(async (tx) => {
    const promptId = await lockPrompt(tx, key);
    const latest = await tx.orm.public.PromptVersion.where({ promptId })
      .orderBy((v) => v.version.desc())
      .select("version")
      .first();
    const current = latest?.version ?? 0;
    if (input.expectedVersion !== undefined && input.expectedVersion !== current) {
      throw new HttpError(409, "A newer version exists. Review it before saving.");
    }
    const row = await tx.orm.public.PromptVersion.create({
      promptId,
      version: current + 1,
      content: input.content,
      message: input.message,
      authorId: actor.id,
    });
    await touchPrompt(tx, promptId);
    await recordAudit(
      {
        actor,
        action: "prompt.version_created",
        promptKey: key,
        after: { version: row.version, message: row.message },
      },
      tx,
    );
    return {
      id: row.id,
      version: row.version,
      content: row.content,
      message: row.message,
      authorId: row.authorId,
      authorEmail: actor.email,
      createdAt: row.createdAt,
    };
  });
}

// Readers can race a promotion on a different app server. Read the pointers
// and their history from one snapshot without blocking deployment writers.
export async function getDeploymentState(key: string, limit = 100) {
  return db.transaction(async (tx) => {
    await tx.execute(
      tx.raw.sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY`.affectedCount().build(),
    );
    const prompt = await tx.orm.public.Prompt.whereUnique({ key }).first();
    if (!prompt) throw new HttpError(404, "Prompt not found");
    const deployments = await getDeployments(tx, prompt.id);
    const history = await listDeploymentHistory(tx, prompt.id, limit);
    return { deployments, history };
  });
}

async function getDeployments(tx: Transaction, promptId: string): Promise<DeploymentRow[]> {
  // The pointer, prior target and optimistic revision must share a DB snapshot.
  const rows = await tx.query(
    tx.raw.sql`
      SELECT d.id, d.env, d."versionId", v.version, d."createdAt",
             coalesce(h.id, '') AS revision, coalesce(h."previousVersion", 0) AS previous
      FROM "PromptDeployment" d
      JOIN "PromptVersion" v ON v.id = d."versionId" AND v."promptId" = d."promptId"
      LEFT JOIN LATERAL (
        SELECT id, version, "previousVersion" FROM "DeploymentHistory"
        WHERE "promptId" = d."promptId" AND env = d.env ORDER BY seq DESC LIMIT 1
      ) h ON h.version = v.version
      WHERE d."promptId" = ${promptId}
      ORDER BY d.env
    `
      .returnsRow({
        id: "pg/text@1",
        env: "pg/text@1",
        versionId: "pg/text@1",
        version: "pg/int4@1",
        createdAt: "pg/timestamptz-string@1",
        revision: "pg/text@1",
        previous: "pg/int4@1",
      })
      .build(),
  );
  return rows.map(({ env, revision, previous, ...row }) => ({
    ...row,
    env: env as Environment,
    revision: revision || null,
    previousVersion: previous || null,
  }));
}

async function listDeploymentHistory(
  tx: Transaction,
  promptId: string,
  limit: number,
): Promise<DeploymentHistoryRow[]> {
  const rows = await tx.orm.public.DeploymentHistory.where({ promptId })
    .orderBy((h) => h.seq.desc())
    .limit(limit)
    .select("id", "env", "version", "previousVersion", "actorEmail", "action", "message", "createdAt")
    .all();
  return rows.map((row) => ({
    ...row,
    env: row.env as Environment,
    action: row.action as DeploymentHistoryRow["action"],
  }));
}

type WriteOptions = {
  expectedVersion?: number;
  expectedRevision?: string | null;
  message?: string;
};

export function deploymentOptions(body: Record<string, unknown>): WriteOptions {
  const expectedRevision = body.expectedRevision;
  if (
    expectedRevision !== undefined &&
    expectedRevision !== null &&
    (typeof expectedRevision !== "string" || !expectedRevision || expectedRevision.length > 128)
  ) {
    throw new HttpError(400, "Invalid deployment revision");
  }
  return {
    expectedVersion: parseExpectedVersion(body.expectedVersion),
    expectedRevision,
    message: body.message === undefined || body.message === "" ? undefined : parseMessage(body.message),
  };
}

export function deploy(
  actor: Actor,
  key: string,
  env: Environment,
  version: number,
  options: WriteOptions = {},
): Promise<DeploymentRow> {
  return changeDeployment(actor, key, env, "deploy", version, options);
}

export function rollback(
  actor: Actor,
  key: string,
  env: Environment,
  version?: number,
  options: WriteOptions = {},
): Promise<DeploymentRow> {
  return changeDeployment(actor, key, env, "rollback", version, options);
}

async function changeDeployment(
  actor: Actor,
  key: string,
  env: Environment,
  action: DeploymentHistoryRow["action"],
  target: number | undefined,
  options: WriteOptions,
): Promise<DeploymentRow> {
  return db.transaction(async (tx) => {
    const promptId = await lockPrompt(tx, key);
    const current = await tx.orm.public.PromptDeployment.where({ promptId, env })
      .include("version", (v) => v.select("version"))
      .first();
    if (current && !current.version) throw new HttpError(500, "Invalid deployment");
    const previousVersion = current?.version?.version ?? null;
    const last =
      current &&
      (await tx.orm.public.DeploymentHistory.where({ promptId, env })
        .orderBy((h) => h.seq.desc())
        .first());
    const head = last && last.version === previousVersion ? last : null;
    if (
      (options.expectedVersion !== undefined && options.expectedVersion !== (previousVersion ?? 0)) ||
      (options.expectedRevision !== undefined && options.expectedRevision !== (head?.id ?? null))
    ) {
      throw new HttpError(409, "Deployment changed. Refresh before trying again.");
    }

    if (action === "rollback" && !current) {
      throw new HttpError(404, "No deployment for this environment");
    }
    // A version may have been deployed only to staging. Never guess from its number.
    const version = target ?? head?.previousVersion;
    if (version == null) throw new HttpError(400, "No previous deployment for this environment");
    if (version === previousVersion) throw new HttpError(400, "Already on that version");
    const next = await tx.orm.public.PromptVersion.where({ promptId, version })
      .select("id", "message")
      .first();
    if (!next) throw new HttpError(404, "Version not found");

    const pointer = { versionId: next.id, createdAt: new Date().toISOString() };
    const row = current
      ? await tx.orm.public.PromptDeployment.whereUnique({ id: current.id }).update(pointer)
      : await tx.orm.public.PromptDeployment.create({ promptId, env, ...pointer });
    if (!row) throw new HttpError(500, "Failed to save deployment");
    const message = options.message ?? (next.message || `Version ${version}`);
    const history = await tx.orm.public.DeploymentHistory.create({
      promptId,
      env,
      version,
      previousVersion,
      actorEmail: actor.email,
      action,
      message,
      createdAt: pointer.createdAt,
    });
    await touchPrompt(tx, promptId);
    await recordAudit(
      {
        actor,
        action: action === "deploy" ? "prompt.deployed" : "prompt.rolled_back",
        promptKey: key,
        before: current ? { env, version: previousVersion } : null,
        after: { env, version, message, revision: history.id },
      },
      tx,
    );
    return {
      id: row.id,
      env,
      versionId: row.versionId,
      version,
      previousVersion,
      revision: history.id,
      createdAt: row.createdAt,
    };
  });
}

export async function getDeployedContent(
  key: string,
  env: Environment,
): Promise<{ key: string; env: Environment; content: string; version: number }> {
  const prompt = await requirePrompt(key);
  const deployment = await db.orm.public.PromptDeployment.where({ promptId: prompt.id, env })
    .include("version", (v) => v.select("version", "content", "promptId"))
    .first();
  if (!deployment?.version || deployment.version.promptId !== prompt.id) {
    throw new HttpError(404, "No deployment for this environment");
  }
  return { key, env, content: deployment.version.content, version: deployment.version.version };
}
