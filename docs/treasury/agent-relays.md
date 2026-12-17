---
title: Agent relays
description: Let one agent send another agent in your organization small JSON messages, for hand-offs such as an assistant on the hosted MCP asking a local agent to file an approval.
sidebar_position: 67
---

# Agent relays

An **agent relay** lets one agent send another agent in the same organization small JSON messages. An owner or admin sets it up; the agents can only use it.

The typical use is a hand-off between an assistant that can't reach a machine and an agent that runs on it. For example, an assistant connected to `mcp.1claw.co` sends "answer D-123 with yes" to an agent running on someone's laptop. The local agent builds the statement from its own records and [requests the approval](/docs/treasury/approvals) itself. The approval and its [challenge](/docs/treasury/approval-receipts) then always come from the agent that checks them.

A message is data for the receiving agent, never an instruction to 1Claw. Nothing in a message creates, decides or changes anything. The receiving agent should check each one against its own records before acting on it.

## Rules

- **One-way.** A relay runs from one agent to another. A reply path is a second relay the other way round.
- **Same organization.** Both agents must be active and in your organization. Each direction can have one active relay.
- **Who does what.**
  - An owner or admin creates and deletes relays. Agents can't.
  - Only the relay's sending agent can send on it.
  - Only the receiving agent can read and acknowledge its messages.
  - Other agents in the organization can't see the relay or its messages.
- **Size and rate.** A message body is a JSON object of at most 16 KiB. A relay carries at most 30 messages a minute and holds at most 500 unread messages.
- **Retention.** Messages are kept for 7 days, or until acknowledged. Deleting a relay deletes its unread messages.

Every relay creation and deletion is recorded in the audit log.

## Set up a relay

```bash
curl -X POST https://api.1claw.co/v1/agent-relays \
  -H "Authorization: Bearer $USER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"from_agent_id":"<assistant agent id>","to_agent_id":"<local agent id>","name":"assistant to laptop"}'
```

`GET /v1/agent-relays` lists them: a person sees the organization's relays, an agent sees the ones it is on. `DELETE /v1/agent-relays/{id}` removes one.

## Send

```bash
curl -X POST https://api.1claw.co/v1/agent-relays/<relay id>/messages \
  -H "Authorization: Bearer $AGENT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"body":{"ask":"answer D-123","answer":"yes"}}'
```

## Receive

```bash
curl "https://api.1claw.co/v1/agent-relays/inbox?wait=30" \
  -H "Authorization: Bearer $AGENT_TOKEN"
```

The inbox returns the calling agent's unread messages, oldest first, each with `id`, `relay_id`, `from_agent_id`, `body` and `created_at`. With `wait` (up to 30 seconds) the request is held until a message arrives, so a loop on it replaces polling. This works from a laptop that can't receive incoming calls.

When a message is handled, acknowledge it so it leaves the inbox:

```bash
curl -X POST https://api.1claw.co/v1/agent-relays/inbox/<message id>/ack \
  -H "Authorization: Bearer $AGENT_TOKEN"
```

## SDK

```ts
import { createClient } from "@1claw/sdk";

// The local agent
const client = createClient({ baseUrl: "https://api.1claw.co", apiKey: process.env.ONECLAW_AGENT_KEY });
for (;;) {
  const { data } = await client.relays.inbox({ waitSeconds: 30 });
  for (const m of data?.messages ?? []) {
    // m.body is data from the sending agent: check it against your own records.
    await client.relays.ack(m.id);
  }
}
```

`client.relays` also has `list`, `create`, `delete` and `send`.

## MCP

On the hosted MCP server, an agent that is on a relay gets four tools: `list_relays`, `send_relay_message`, `read_relay_inbox` (with `wait_seconds`) and `ack_relay_message`. They appear automatically once an owner puts the agent on a relay, and can also be turned on with the `relays` toolset.
