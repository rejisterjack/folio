import { connection } from "next/server";
import { db } from "@/prisma/db";
import { json } from "@/lib/http";

import { authSecret } from "@/lib/secrets";

// Readiness also checks the migration boundary before admitting traffic.
export async function GET() {
  await connection();
  const started = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    authSecret();
    const plan = db.raw.sql`
      SELECT 1 AS ok FROM "RegistryLock"
      WHERE id='admin' AND (SELECT count(*) FROM "DeploymentHistory" WHERE false)=0
    `
      .returnsRow({ ok: "pg/int4@1" })
      .build();
    const rows = await Promise.race([
      db.query(plan),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("deadline")), 2000);
      }),
    ]);
    if (!rows.length) throw new Error("schema");
    return json({ ok: true, service: "folio" });
  } catch {
    console.error(JSON.stringify({ event: "readiness_failed", durationMs: Date.now() - started }));
    return json({ ok: false, service: "folio" }, 503);
  } finally {
    clearTimeout(timer);
  }
}
