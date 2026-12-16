---
title: Sign in to websites from Claude
description: Let Claude log into websites for you with 1Claw Inject. The password stays in your vault and is typed by the Browser Bridge, never by the model.
sidebar_position: 7
---

# Sign in to websites from Claude

[1Claw Inject](https://github.com/1clawAI/1claw-inject) lets Claude sign in to
websites on your behalf without ever seeing your password. The password lives
in your vault. When Claude needs to sign in, the
[Browser Bridge](/docs/agents/browser-bridge) opens the site's login page and
types it. Claude gets back a status.

It is open source (Apache-2.0) and runs on your own computer.

## Install

Pick the one that matches where you use Claude.

**Claude Desktop (chat).** Download
[`1claw-inject.mcpb`](https://github.com/1clawAI/1claw-inject/releases/latest/download/1claw-inject.mcpb)
and open it with Claude Desktop. There is nothing to fill in.

**Claude Code, or Cowork on your own computer.** Install the plugin:

```
/plugin install 1claw-inject --marketplace 1clawAI/1claw-inject
```

**Any other MCP client** (Cursor, Windsurf, VS Code and others). Add a stdio
server:

```json
{
  "mcpServers": {
    "1claw-inject": { "command": "npx", "args": ["-y", "@1claw/inject", "mcp"] }
  }
}
```

You need a 1Claw account, Node.js 20.10 or newer, and a Chromium-family browser
(Chrome, Edge, Brave and others).

## Set up a site

No API key is involved. Ask Claude:

> Set up sign-in for https://example.com/login, my username is me@example.com

1. Claude gives you a short code, and a 1Claw page opens in your browser.
2. Check the page shows the same code. Type the site's password there, twice,
   and approve once with your passkey.
3. Tell Claude you are done.

That one approval stores the password, creates the binding, pairs your machine
and gives its agent read access to that one password. The password goes from
the page straight into your vault. See
[Hosted setup](/docs/agents/browser-bridge#hosted-setup-no-api-key) for what
happens underneath.

Repeat for each site. After the first, you can ask for several at once and
approve them in any order.

## Use it

- *"Sign in to example and tell me what is on my account page."*
- *"What sites are set up?"*
- *"Remove example."*

Sites follow the binding, not the machine: a site you set up once works on
every machine you have paired, and a binding you add in the dashboard shows up
in Claude if that machine's agent can read its password.

Removing a site deletes the binding for every machine. The stored password
stays in your vault until you delete it in the dashboard.

## What Claude can and cannot do

| Claude can | Claude cannot |
|---|---|
| Ask for a sign-in on a site you set up | See, choose or supply a password |
| Read pages on set-up sites, as you | Open a site that is not set up |
| Start a setup request for you to approve | Approve anything, or choose which page receives the password |
| Remove a site when you ask | Delete a stored password |

Keeping the password from Claude does not limit what Claude does once signed
in. Set up only sites you are content for Claude to browse as you.

## Which sites work

A login page with the username and password on the same page, served over
`https`. Sites that ask for the username first, put the form in an embedded
frame, or need a CAPTCHA or a second factor at login are not supported yet.

## Losing a machine

A paired machine holds a device credential and an agent key, no password.
Revoke the device under **Browser Bridge** in the dashboard; see
[Losing a laptop](/docs/agents/browser-bridge#losing-a-laptop).

## More

- [1Claw Inject on GitHub](https://github.com/1clawAI/1claw-inject): source,
  terminal demo, troubleshooting and the privacy note
- [Browser Bridge](/docs/agents/browser-bridge): how a fill is authorised and
  what the gate refuses
