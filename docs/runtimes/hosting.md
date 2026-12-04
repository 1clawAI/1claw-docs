---
title: Runtime Hosting
description: "Give a Cloud Runtime a public URL at {slug}.run.1claw.co: how slug routing, cold starts and inbound authentication work, and what happens on stop."
sidebar_label: "Hosting — public URLs for agent runtimes"
sidebar_position: 21
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

# Runtime Hosting

Runtime Hosting gives your Cloud Runtimes a public HTTP endpoint at `{slug}.run.1claw.co`. Use it to expose agent APIs, webhooks, or dashboards — no load balancer or DNS configuration needed.

## How it works

```
Client                     1Claw Edge                    Your Runtime Container
  │                            │                                │
  │  GET https://my-bot.       │                                │
  │    run.1claw.co/chat      │                                │
  │  ──────────────────────►   │                                │
  │                            │  1. Route by slug               │
  │                            │  2. Verify inbound auth         │
  │                            │  3. Forward to container  ───►  │
  │                            │                                │
  │  ◄──────────────────────── │  ◄──── Response                │
```

1. A request arrives at `{slug}.run.1claw.co`
2. The edge resolves the slug to a running runtime
3. Inbound auth is enforced (if configured)
4. The request is forwarded to the container's HTTP port
5. Between requests the instance scales to zero and the next request cold-starts it (a few seconds). That request is held until your app is listening on its port (up to 30 seconds), so it gets your app's answer rather than an error. A runtime that was *stopped* (idle timeout or a stop call) has no address until it is started again; see below.

## Enable hosting

<Tabs groupId="code-examples">
<TabItem value="cli" label="CLI">

```bash
# The CLI does not set hosting fields. Create the runtime here, then enable
# hosting in the dashboard or with PATCH /v1/runtimes/{id} (see the curl tab).
1claw runtime create my-api-agent \
  --agent-id <agent-id> \
  --template node \
  --preset medium
```

</TabItem>
<TabItem value="curl" label="curl">

```bash
curl -X POST "https://api.1claw.co/v1/runtimes" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "my-api-agent",
    "agent_id": "'"$AGENT_ID"'",
    "template": "node",
    "preset": "medium",
    "expose_http": true,
    "slug": "my-api-agent",
    "inbound_auth": "api_key"
  }'
```

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
const { data: runtime } = await client.runtimes.create({
  name: "my-api-agent",
  agent_id: agentId,
  template: "node",
  preset: "medium",
  expose_http: true,
  slug: "my-api-agent",
  inbound_auth: "api_key",
});
console.log(runtime.public_url); // https://my-api-agent.run.1claw.co
```

</TabItem>
</Tabs>

## Public URL format

```
https://{slug}.run.1claw.co
```

All paths and query parameters are forwarded as-is to your container. The container must listen on the configured `http_port` (default: 8000).

## Inbound authentication

Control who can reach your runtime:

| Mode | Header required | Use case |
|------|----------------|----------|
| `api_key` | `Authorization: Bearer <key>` | Private agent API |
| `jwt` | `Authorization: Bearer <1claw-jwt>` | 1Claw agent/user auth |
| `public` | None | Public webhooks, status pages |

### API key auth

When `inbound_auth: "api_key"`, Vault generates an inbound API key for the runtime and stores only its SHA-256 hash, which the sidecar checks against the Bearer token. The plaintext key is not returned by `GET /v1/runtimes/{id}` or any other runtime endpoint.

### JWT auth

When `inbound_auth: "jwt"`, the edge validates the incoming token as a 1Claw JWT (agent or user). The request is rejected with 401 if the token is invalid or expired.

### Public

No authentication. Use for:
- Webhook receivers
- Health check endpoints
- Public-facing agent UIs
- Apps that run their own auth

In public mode the caller's `Authorization` header reaches your container unchanged, so your app can check its own bearer tokens or basic auth. In `api_key` and `jwt` mode that header carries the 1Claw credential and is removed before the request is forwarded. Runtime chat (`POST /v1/chat/completions`) never forwards it, even on a public runtime. `X-Forwarded-*`, `X-Real-Ip` and `X-Shroud-*` headers are removed in every mode. A running runtime picks this up on its next restart.

:::warning
Public endpoints are accessible to anyone on the internet. Rate limiting is applied at the edge, but you should implement application-level auth if the endpoint handles sensitive data.
:::

## Slug rules

| Rule | Requirement |
|------|-------------|
| Length | 3–63 characters |
| Characters | Lowercase alphanumeric + hyphens |
| Start/end | Must not start or end with a hyphen |
| Reserved | `api`, `admin`, `status`, `www`, `mail`, etc. |
| Cooldown | 30-day cooldown after a slug is released |

### Check availability

```bash
1claw runtime slug-check my-agent-name
```

```bash
curl "https://api.1claw.co/v1/runtimes/slug-check/my-agent-name" \
  -H "Authorization: Bearer $TOKEN"
```

## Cold start behavior

A running runtime scales to zero between requests. The next request starts an instance and is held until it answers, usually within a few seconds. Runtimes that run the 1claw sidecar (shell access, Shroud, a chat template, or `api_key`/`jwt` inbound auth) are metered only while an instance is up; others are metered on wall-clock time while running.

A *stopped* runtime is different: stopping (by idle timeout or a stop call) removes its service, so its address returns 404 and a request does not start it. Start it with `POST /v1/runtimes/{id}/start` (or the platform route `POST /v1/platform/connections/{connection_id}/runtimes/{runtime_id}/start`), wait for status `running`, then send the request.

To keep the address answering, turn off idle auto-stop. The runtime then never stops on its own and still scales to zero when idle, so with the sidecar it is metered only while an instance is up:

```bash
1claw runtime update <id> --idle-timeout 0
```

Set `keep_warm: true` as well if the instance must stay up between requests (for in-memory state or background work). It needs a preset with at least 1 vCPU and applies from the next start. See [Keep warm and persistent storage](/docs/runtimes/overview#keep-warm-and-persistent-storage).

## Custom port

By default, the edge forwards to port 8000. If your application listens on a different port, set `http_port`:

```bash
curl -X PATCH "https://api.1claw.co/v1/runtimes/$RUNTIME_ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"http_port": 3000}'
```

## HTTPS and TLS

All `*.run.1claw.co` subdomains are automatically covered by a wildcard TLS certificate. You don't need to manage certificates. All traffic is encrypted end-to-end.

## API endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/v1/runtimes` | Create runtime (with hosting config) |
| `PATCH` | `/v1/runtimes/{id}` | Update hosting settings, `keep_warm`, `persistent_volume` |
| `POST` | `/v1/runtimes/{id}/restart` | Restart (applies `keep_warm` and `persistent_volume` changes) |
| `GET` | `/v1/runtimes/slug-check/{slug}` | Check slug availability |

## Dashboard

On the runtime detail page:
1. Toggle **Expose HTTP** to enable/disable hosting
2. Set the **Slug** (auto-checks availability)
3. Choose **Inbound Auth** mode
4. Copy the public URL

## Example: expose a FastAPI agent

```python
# agent.py
from fastapi import FastAPI

app = FastAPI()

@app.get("/health")
def health():
    return {"status": "ok"}

@app.post("/chat")
async def chat(body: dict):
    # Your agent logic here
    return {"response": "Hello from the cloud!"}
```

```bash
curl -X POST "https://api.1claw.co/v1/runtimes" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "fastapi-agent",
    "agent_id": "'"$AGENT_ID"'",
    "template": "python",
    "preset": "small",
    "expose_http": true,
    "http_port": 8000,
    "slug": "fastapi-agent",
    "inbound_auth": "public"
  }'
```

Your agent is now live at `https://fastapi-agent.run.1claw.co/chat`.

## Next steps

- [Cloud Runtimes](/docs/runtimes/overview) — compute presets and lifecycle management
- [Automations](/docs/automations/overview) — trigger runtimes on a schedule
- [Shroud](/docs/agents/shroud/overview) — route runtime LLM traffic through the TEE proxy
