import { db } from "@/prisma/db";
import { HttpError } from "@/lib/http";
import { hashToken } from "@/lib/secrets";

/** One atomic, shared fixed window per bucket, including across serverless instances. */
export async function consumeWindow(kind: "source" | "email" | "actor", identity: string) {
  const limit = { source: 60, email: 10, actor: 120 }[kind];
  const bucket = kind + ":" + hashToken(identity);
  const [window] = await db.query(db.raw.sql`
    WITH prune AS (
      DELETE FROM "RateWindow" WHERE "bucket" IN (
        SELECT "bucket" FROM "RateWindow"
        WHERE "expiresAt" <= now() AND "bucket" <> ${bucket}
        ORDER BY "expiresAt" LIMIT 32 FOR UPDATE SKIP LOCKED
      )
    )
    INSERT INTO "RateWindow" ("bucket", "count", "expiresAt")
    VALUES (${bucket}, 1, now() + interval '1 minute')
    ON CONFLICT ("bucket") DO UPDATE SET
      "count" = CASE WHEN "RateWindow"."expiresAt" <= now()
                     THEN 1 ELSE "RateWindow"."count" + 1 END,
      "expiresAt" = CASE WHEN "RateWindow"."expiresAt" <= now()
                         THEN EXCLUDED."expiresAt" ELSE "RateWindow"."expiresAt" END
    RETURNING "count"
  `.returnsRow({ count: "pg/int4@1" }).build());
  if (!window) throw new HttpError(503, "Authentication unavailable");
  if (window.count > limit) throw new HttpError(429, "Too many requests. Try again in a minute.");
}

export async function limitSignIn(request: Request) {
  // Only trust the provider's own address header on Vercel. Self-hosted
  // registries share the anonymous budget until the user has authenticated.
  const source = process.env.VERCEL === "1"
    ? request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
    : undefined;
  await consumeWindow("source", source || "shared");
}
