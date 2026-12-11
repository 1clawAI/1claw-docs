---
title: Connect with OAuth
description: Connect claude.ai, ChatGPT, Claude Code, Cursor and other MCP clients to the hosted 1Claw MCP server by signing in with 1Claw, without copying an API key.
sidebar_position: 2
---

# Connect with OAuth

The hosted MCP server at `https://mcp.1claw.co/mcp` supports OAuth sign-in, as well as [agent API keys](./setup.md). Use OAuth when your client can't be given a key, for example a claude.ai or ChatGPT connector. Clients that already use an API key keep working unchanged.

## How it works

1. Add `https://mcp.1claw.co/mcp` as a remote MCP server or connector in your client.
2. The client opens a 1Claw sign-in page. Sign in if you aren't already.
3. Choose the **agent** the connection acts as and the **vault** it can reach.
4. Confirm with your passkey, authenticator code or password.
5. You're sent back to the client, and the 1Claw tools appear.

What the client receives is a short-lived token for the agent you chose, limited to the vault you chose. It is never a session for your account, so the client:

- can only do what that agent's policies allow, on that one vault
- can't sign in as you, change your account, or reach your other vaults
- stays connected for up to 90 days, refreshing its token as it goes

## Before you connect

You need an active agent with access to at least one vault. If you don't have one:

1. Create a vault in the dashboard.
2. Create an agent.
3. Give the agent a policy on the vault for the secret paths it should reach.

The consent page only lists vaults the agent you pick can already reach.

You also need a way to confirm it's you. Once your account has a passkey or an authenticator app, the consent page asks for one of them, and either is accepted. A password is accepted only on an account that has neither. If you sign in with Google or GitHub and have no password, add an authenticator app or a passkey under **Settings → Security** first. A passkey can live on a security key or your phone as well as on the computer itself, so a machine without built-in passkey support (for example most Linux desktops) can still register one.

Signing in and the consent page don't use your plan's API requests or credits. Only the tool calls the client makes afterwards do.

## Supported clients

Any client that implements the [MCP authorization spec](https://modelcontextprotocol.io/specification/latest/basic/authorization) with dynamic client registration works. That includes claude.ai, Claude Desktop, Claude Code, ChatGPT, Cursor and VS Code.

A client can ask to be sent back to:

- a known web client (claude.ai, claude.com, chatgpt.com, vscode.dev), shown as verified
- any other website on a public `https://` address, such as a hosted MCP client. The consent page marks it **Unverified app** and shows the exact site that will receive access.
- a program on your own computer (a `localhost` or `127.0.0.1` address)
- a known desktop app (Cursor, VS Code, Windsurf)

An unverified website can't register under the name of a well-known client such as Claude or ChatGPT. Whatever the client calls itself, only approve a connection you just started yourself, from the site the consent page names.

## Managing connections

Every connection is listed in **Settings → Connected Apps → MCP connections**, with the agent, the vault, who approved it and when it was last used. Disconnecting takes effect straight away, including for any token the client already holds. Owners and admins see every connection in the organization; everyone else sees their own.

Connections also end on their own when:

- the agent is deleted or deactivated, or loses access to the vault
- the person who approved it leaves the organization
- 90 days have passed since it was approved

Approvals, token issues and disconnections are all recorded in the audit log.

## For client developers

| | |
|---|---|
| Protected resource metadata | `https://mcp.1claw.co/.well-known/oauth-protected-resource` |
| Authorization server | `https://api.1claw.co` (metadata at `/.well-known/oauth-authorization-server`) |
| Registration endpoint | `https://api.1claw.co/v1/mcp/oauth/register` (RFC 7591) |
| Authorization endpoint | `https://1claw.co/oauth/authorize` |
| Token endpoint | `https://api.1claw.co/v1/oauth/token` |
| Revocation endpoint | `https://api.1claw.co/v1/mcp/oauth/revoke` (RFC 7009) |
| Scope | `mcp` |
| PKCE | Required, `S256` only |

Notes:

- An unauthenticated request to `/mcp` returns `401` with a `WWW-Authenticate` header that points at the protected resource metadata.
- Public clients register with `token_endpoint_auth_method: "none"`. `client_secret_post` and `client_secret_basic` are also accepted.
- Loopback redirect URIs match on any port (RFC 8252).
- The authorization response includes `iss` (RFC 9207).
- Refresh tokens rotate on every use. Presenting a refresh token that has already been used ends the connection, so make sure only one refresh runs at a time.
- Access tokens are agent JWTs limited to one vault, so no `X-Vault-ID` header is needed.
