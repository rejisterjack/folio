import { consumeWindow, limitSignIn } from "@/lib/auth-limits";
import { setupAccount } from "@/lib/auth";
import { sessionCookie } from "@/lib/cookies";
import { assertSameOrigin, handle, isRecord, json, readJson } from "@/lib/http";
import { parseEmail, parseName, parsePassword } from "@/lib/validate";

export async function POST(request: Request) {
  return handle(async () => {
    assertSameOrigin(request);
    await limitSignIn(request);
    const body = await readJson(request);
    if (!isRecord(body)) return json({ error: "Invalid JSON" }, 400);
    const email = parseEmail(body.email);
    await consumeWindow("email", email);
    const result = await setupAccount({
      email,
      password: parsePassword(body.password),
      name: parseName(body.name),
    });
    return json(
      { user: result.actor },
      201,
      { "set-cookie": sessionCookie(result.token) },
    );
  });
}
