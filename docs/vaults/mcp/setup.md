---
title: MCP Setup Guide
description: Step-by-step instructions for installing and configuring the 1Claw MCP server with Claude Desktop, Cursor, and other MCP clients.
sidebar_position: 1
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

# Setup Guide

## Prerequisites

Before configuring the MCP server, you need:

1. **A 1Claw account** — Sign up at [1claw.co](https://1claw.co)
2. **A vault** — Create one from the dashboard
3. **An agent** — Register an agent and save the API key (`ocv_...`)
4. **A policy** — Grant the agent read access to the secret paths it needs

:::tip Try it out
Try out the example in this repo: **[FastMCP Tool Server](https://github.com/1clawAI/1claw-examples/tree/main/fastmcp-tool-server)** (custom MCP server with domain tools; stdio or HTTP).
:::

## Option 1: Hosted server (recommended)

:::tip No key to copy
Clients that support MCP OAuth (claude.ai, ChatGPT, Claude Code, Cursor, VS Code) can connect by signing in with 1Claw instead. Add `https://mcp.1claw.co/mcp` and follow the sign-in prompt. See [Connect with OAuth](./oauth.md).
:::

The simplest setup — no local installation needed. The hosted MCP server runs at `mcp.1claw.co` and authenticates per-connection with a **Bearer JWT**. You get the JWT by calling the 1Claw API with your **agent ID** and **API key** (`ocv_...`):

<Tabs groupId="code-examples">
<TabItem value="curl" label="curl">

```bash
curl -s -X POST https://api.1claw.co/v1/auth/agent-token \
  -H "Content-Type: application/json" \
  -d '{"agent_id":"<your-agent-uuid>","api_key":"ocv_..."}' | jq -r '.access_token'
```

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
import { createClient } from "@1claw/sdk";

const client = createClient({
  baseUrl: "https://api.1claw.co",
  agentId: "<your-agent-uuid>",
  apiKey: "ocv_...",
});
// The SDK manages token exchange and refresh automatically.
// For manual token retrieval:
const { data } = await client.auth.agentToken({
  agent_id: "<your-agent-uuid>",
  api_key: "ocv_...",
});
console.log(data.access_token);
```

</TabItem>
<TabItem value="python" label="Python">

```python
from oneclaw import create_client

client = create_client()
resp = client.auth.agent_token("ocv_...", agent_id="<your-agent-uuid>")
print(resp.data["access_token"])
```

</TabItem>
</Tabs>

Use the returned `access_token` as the Bearer value below. The token expires in about an hour; for long-lived use, your client may need to refresh it by calling the agent-token endpoint again.

### Claude Desktop

Add to `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or `%APPDATA%\Claude\claude_desktop_config.json` (Windows):

```json
{
  "mcpServers": {
    "1claw": {
      "url": "https://mcp.1claw.co/mcp",
      "headers": {
        "Authorization": "Bearer <jwt-from-agent-token-endpoint>",
        "X-Vault-ID": "your-vault-uuid-here"
      }
    }
  }
}
```

### Cursor

Add to `.cursor/mcp.json` in your project root:

```json
{
  "mcpServers": {
    "1claw": {
      "url": "https://mcp.1claw.co/mcp",
      "headers": {
        "Authorization": "Bearer <jwt-from-agent-token-endpoint>",
        "X-Vault-ID": "your-vault-uuid-here"
      }
    }
  }
}
```

### Claude Code

Claude Code uses the same MCP configuration as Cursor. Use either the **hosted** or **local (stdio)** config above (Cursor section). Then optionally [install the 1Claw skill](/docs/integrations/claude-code#2-optional-install-the-1claw-skill) so Claude knows when and how to use 1Claw.

### Any MCP client

Any client that supports HTTP streaming can connect:

- **Endpoint:** `https://mcp.1claw.co/mcp`
- **Headers:** `Authorization: Bearer <jwt>` (from `POST /v1/auth/agent-token` with `agent_id` and `api_key`) and `X-Vault-ID: <vault-uuid>`

## Option 2: Local server (stdio)

Run the MCP server as a local process. Useful for development, air-gapped environments, or when you want full control. The server can use **agent ID + API key** (recommended; it exchanges them for a JWT and refreshes automatically) or a static **JWT** (expires in ~15 minutes by default).

### Install

```bash
cd packages/mcp
pnpm install
pnpm run build
```

### Claude Desktop (recommended: agent ID + API key)

```json
{
  "mcpServers": {
    "1claw": {
      "command": "node",
      "args": ["/absolute/path/to/packages/mcp/dist/index.js"],
      "env": {
        "ONECLAW_AGENT_API_KEY": "ocv_your_agent_api_key"
      }
    }
  }
}
```

The server auto-discovers the agent ID and vault from the token exchange response. You can optionally set `ONECLAW_AGENT_ID` and `ONECLAW_VAULT_ID` for explicit control.

### Cursor (recommended: agent ID + API key)

```json
{
  "mcpServers": {
    "1claw": {
      "command": "node",
      "args": ["./packages/mcp/dist/index.js"],
      "env": {
        "ONECLAW_AGENT_API_KEY": "${env:ONECLAW_AGENT_API_KEY}"
      }
    }
  }
}
```

Then set the environment variable in your shell:

```bash
export ONECLAW_AGENT_API_KEY="ocv_your_agent_api_key"
```

The server auto-resolves the agent ID via the API key prefix and auto-discovers the vault from the token exchange. To override, also set `ONECLAW_AGENT_ID` and/or `ONECLAW_VAULT_ID`.

**Alternative (static JWT):** If you prefer to pass a token yourself, set `ONECLAW_AGENT_TOKEN` to a JWT from `POST /v1/auth/agent-token` (with `agent_id` and `api_key`). The token expires in about an hour; you must refresh it manually.

### Environment variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `ONECLAW_AGENT_API_KEY` | Yes* (stdio) | — | Agent API key (`ocv_...`). Server exchanges for JWT and auto-refreshes. Also auto-resolves agent ID and vault via prefix lookup. |
| `ONECLAW_AGENT_ID` | No | — | Agent UUID. Optional when using `ONECLAW_AGENT_API_KEY` (auto-resolved via prefix lookup). |
| `ONECLAW_AGENT_TOKEN` | Yes* (stdio) | — | Static JWT from `POST /v1/auth/agent-token` (alternative to API key; expires ~1 h). |
| `ONECLAW_VAULT_ID` | No | auto-discovered | UUID of the vault to operate on. When omitted, auto-discovered from the token exchange `vault_ids` or the first org vault. |
| `ONECLAW_BASE_URL` | No | `https://api.1claw.co` | Override for self-hosted vault |
| `ONECLAW_MCP_TOOLSETS` | No | entitlement defaults | Comma list of toolsets to expose (or `all`). Narrows or opts in (`automations`, `runtimes`, `chat`, …); never widens past the agent's entitlements. Hosted: send `X-1Claw-Toolsets` instead. See [Toolsets](/docs/vaults/mcp/overview#toolsets--what-a-session-actually-sees). |

\* Set **`ONECLAW_AGENT_API_KEY`** (recommended, simplest) or **`ONECLAW_AGENT_TOKEN`** + **`ONECLAW_VAULT_ID`**.

### Narrower packages

For stdio deployments where "this agent's MCP server cannot sign" must be true of the code on disk, two builds of the same server are published in lockstep:

| Package | Contains | Not in the package |
| --- | --- | --- |
| `@1claw/mcp-vault` | `vault` + `approvals` toolsets, `inspect_content`, `vault://secrets` | signing, execute, cards, memory, channels, chat, automations, runtimes, directory, platform, admin |
| `@1claw/mcp-guard` | `inspect_content` only — no account, no credentials | any vault client at all |

Swap `@1claw/mcp` for `@1claw/mcp-vault` (same env vars) or `@1claw/mcp-guard` (no env vars) in the `args` above.

## Verifying the connection

After configuration, ask your AI agent:

> "List the secrets in my 1Claw vault."

The agent should call `list_secrets` and return the paths and metadata of your secrets. If you get an authentication error, verify your agent credentials (agent ID + API key, or JWT) and vault ID.

## Development tools

```bash
# Interactive CLI testing
pnpm dev

# MCP Inspector (browser UI for testing tools)
pnpm inspect
```
