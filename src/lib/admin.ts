import type { db } from "@/prisma/db";
import type { Actor } from "@/lib/actors";
import { HttpError } from "@/lib/http";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Setup has no user row to lock. Use one shared row for all changes to
 * membership and credentials, then check authority again after waiting.
 */
export async function lockAdministration(tx: Transaction, actor?: Actor) {
  const [locked] = await tx.query(tx.raw.sql`
    SELECT "id" FROM "RegistryLock" WHERE "id" = 'admin' FOR UPDATE
  `.returnsRow({ id: "pg/text@1" }).build());
  if (!locked) throw new HttpError(503, "Administration unavailable");
  if (actor) {
    const admin = await tx.orm.public.User.whereUnique({ id: actor.id }).first();
    if (admin?.role !== "admin") throw new HttpError(403, "Admin access required");
  }
}
