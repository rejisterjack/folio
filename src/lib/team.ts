import { db } from "@/prisma/db";
import { toActor, type Actor } from "@/lib/actors";
import { lockAdministration } from "@/lib/admin";
import { recordAudit } from "@/lib/audit";
import { HttpError, isUniqueViolation } from "@/lib/http";
import { hashPassword } from "@/lib/secrets";

export async function listTeam() {
  const users = await db.orm.public.User.orderBy((user) => user.createdAt.asc()).all();
  return users.map((user) => ({
    ...toActor(user),
    createdAt: user.createdAt,
  }));
}

export async function createTeammate(actor: Actor, input: {
  email: string;
  password: string;
  name: string;
  role: "admin" | "member";
}): Promise<Actor> {
  const passwordHash = await hashPassword(input.password);
  try {
    return await db.transaction(async (tx) => {
      await lockAdministration(tx, actor);
      const user = await tx.orm.public.User.create({
        email: input.email,
        passwordHash,
        name: input.name,
        role: input.role,
      });
      const teammate = toActor(user);
      await recordAudit({ actor, action: "team.created", promptKey: "", after: teammate }, tx);
      return teammate;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new HttpError(409, "That email is already in use");
    throw error;
  }
}

export async function deleteTeammate(actor: Actor, userId: string): Promise<void> {
  if (actor.id === userId) throw new HttpError(400, "You cannot remove yourself");
  await db.transaction(async (tx) => {
    await lockAdministration(tx, actor);
    const user = await tx.orm.public.User.whereUnique({ id: userId }).first();
    if (!user) throw new HttpError(404, "Teammate not found");
    if (user.role === "admin") {
      const { total } = await tx.orm.public.User.where({ role: "admin" }).aggregate((agg) => ({
        total: agg.count(),
      }));
      if (total <= 1) throw new HttpError(400, "The last admin cannot be removed");
    }
    // Session and ApiKey rows cascade on deletion. Retain an audit reference
    // to credentials invalidated by the change, never their hashes or secrets.
    const keys = await tx.orm.public.ApiKey.where({ userId }).all();
    const revokedKeyIds = keys.filter((key) => !key.revokedAt).map((key) => key.id);
    await tx.orm.public.User.whereUnique({ id: userId }).delete();
    await recordAudit({
      actor,
      action: "team.removed",
      promptKey: "",
      before: { ...toActor(user), revokedKeyIds },
    }, tx);
  });
}
