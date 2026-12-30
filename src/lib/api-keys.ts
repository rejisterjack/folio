import { db } from "@/prisma/db";
import type { Actor } from "@/lib/actors";
import { lockAdministration } from "@/lib/admin";
import { recordAudit } from "@/lib/audit";
import { generateApiKey } from "@/lib/secrets";

export async function listApiKeys() {
  const keys = await db.orm.public.ApiKey.orderBy((key) => key.createdAt.desc()).all();
  return keys.map((key) => ({
    id: key.id,
    name: key.name,
    prefix: key.prefix,
    createdAt: key.createdAt,
    revokedAt: key.revokedAt,
  }));
}

export async function createApiKey(actor: Actor, name: string) {
  const generated = generateApiKey();
  return db.transaction(async (tx) => {
    await lockAdministration(tx, actor);
    const key = await tx.orm.public.ApiKey.create({
      name,
      prefix: generated.prefix,
      keyHash: generated.keyHash,
      userId: actor.id,
    });
    const metadata = { id: key.id, name: key.name, prefix: key.prefix };
    await recordAudit({
      actor,
      action: "api_key.created",
      promptKey: "",
      after: metadata,
    }, tx);
    return { ...metadata, secret: generated.secret, createdAt: key.createdAt };
  });
}

export async function revokeApiKey(actor: Actor, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    await lockAdministration(tx, actor);
    const key = await tx.orm.public.ApiKey.whereUnique({ id }).first();
    if (!key || key.revokedAt) return;
    await tx.orm.public.ApiKey.whereUnique({ id }).update({
      revokedAt: new Date().toISOString(),
    });
    await recordAudit({
      actor,
      action: "api_key.revoked",
      promptKey: "",
      before: { id: key.id, name: key.name, prefix: key.prefix },
    }, tx);
  });
}
