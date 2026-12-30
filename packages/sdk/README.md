# @rejisterjack/folio

Fetch deployed prompts from your Folio registry. Use this ESM package in a server process with the Fetch API. Keep the API key in server-side configuration.

```sh
npm install @rejisterjack/folio
```

```ts
import { Folio } from "@rejisterjack/folio";

const folio = new Folio({
  baseUrl: process.env.FOLIO_URL!,
  apiKey: process.env.FOLIO_API_KEY!,
});

const instructions = await folio.get("my-prompt");
const staging = await folio.getPrompt("my-prompt", { env: "staging" });
console.log(staging.version, staging.env);
```

`get` returns the content string. `getPrompt` returns `{ content, version, env }`. The environment defaults to `production`. Other choices are `development` and `staging`. An undeployed environment returns an error. No fallback environment is selected.

## Configuration

| Option | Default | Meaning |
| --- | --- | --- |
| `baseUrl` | Required | Registry base URL. Use HTTPS for remote deployments. |
| `apiKey` | Required | Key issued under Settings → API keys. |
| `cacheTtlMs` | 60000 | Milliseconds to reuse a successful response. Set to 0 for a network request every time. |
| `maxCacheEntries` | 256 | Maximum prompt and environment pairs per client, including pending requests. Least recently used pairs leave first. |
| `timeoutMs` | 10000 | Deadline in milliseconds covering fetch and response parsing. |
| `fetch` | Global fetch | Optional replacement accepting a URL and fetch options including an abort signal. |

## Promotion, rollback and revocation

Reuse one client per registry and credential. With caching enabled, simultaneous reads of the same pair share one request. The lifetime starts when the request succeeds. A promotion or rollback becomes visible after expiry or explicit invalidation in each process.

```ts
folio.clearCache("my-prompt", { env: "production" });
folio.clearCache("my-prompt"); // All environments for this prompt
folio.clearCache(); // All prompts on this instance
```

Invalidation prevents an older pending response from filling the cache again. Existing callers of that request still receive its result. A revoked key fails its next network request. A 401 or 403 clears the client's cache. Local hits can still return previously authorized content before that happens. To check access and the latest deployment on every call, use `cacheTtlMs: 0`. After key rotation, discard the old client and construct a new one.

Failed requests, timeouts and invalid payloads do not populate the cache. Handle failures at the application boundary. The SDK never automatically deploys a prompt, retries a request, or returns a different environment on failure.
