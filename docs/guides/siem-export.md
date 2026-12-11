---
title: Send audit events to a SIEM
description: Pull 1Claw audit events into Splunk, Datadog, Elastic or any SIEM with the audit API, and the detections worth building first.
sidebar_position: 6
---

# Send audit events to a SIEM

1Claw records who did what in an append-only audit log. This guide shows how to get those events into your SIEM and which alerts to build first.

**How it works today:** audit events are **pulled**. There is no push stream of audit events yet. [Webhooks](/docs/platform-api/webhooks) exist, but they carry product events such as automation runs, transfers and deposits, not the audit log. Plan for a small scheduled job.

## What you need

- A human credential. The org audit trail is not available to agent tokens.
- A personal API key (`1ck_`) created for this job, exchanged for a token at `POST /v1/auth/api-key-token`. See [Authentication](/docs/vaults/human-api/authentication).
- If you use a delegated platform credential, it needs the `audit:read` scope.

## Two ways to pull

| Endpoint | Use it for | Limits |
|----------|------------|--------|
| `GET /v1/audit/events` | Frequent polling, filtered queries | `limit` defaults to 50, maximum 1000. Filters: `action`, `actor_id`, `resource_id`, `from`, `to`. |
| `GET /v1/audit/export` | Backfill and scheduled bulk export | Up to 100,000 events per request. `format=json` (default) or `format=csv`. `from` defaults to 90 days ago; pass an earlier `from` to go further back. |

The CSV export has these columns and no `metadata`: `id, timestamp, actor_type, actor_id, action, resource_type, resource_id, request_id`. Use JSON if you want the detail of each event.

## A polling job

Run this every minute or so. It asks for everything since the newest event it saw, and remembers where it got to. The export returns events newest first, so the first line is the new cursor.

```bash
#!/usr/bin/env bash
set -euo pipefail

API=https://api.1claw.co
STATE=/var/lib/1claw-siem/cursor
# First run: start five minutes back (GNU date).
SINCE=$(cat "$STATE" 2>/dev/null || date -u -d '5 minutes ago' +%Y-%m-%dT%H:%M:%SZ)

TOKEN=$(curl -s -X POST "$API/v1/auth/api-key-token" \
  -H "Content-Type: application/json" \
  -d "{\"api_key\":\"$ONECLAW_SIEM_KEY\"}" | jq -r .access_token)

curl -s "$API/v1/audit/export?format=json&from=$SINCE" \
  -H "Authorization: Bearer $TOKEN" \
  | jq -c '.events[]' \
  | tee >(head -n 1 | jq -r .timestamp > "$STATE.next") \
  | your-siem-forwarder

[ -s "$STATE.next" ] && mv "$STATE.next" "$STATE"
```

Three things to get right:

1. **De-duplicate on `id`.** `from` is inclusive, and each window starts at the newest timestamp you saw, so that events sharing a timestamp are never skipped. Your SIEM will see the boundary event twice; drop it by `id`.
2. **Keep the key in a secret store**, not in the script. `ONECLAW_SIEM_KEY` above is read from the environment.
3. **Backfill once** before you turn the job on, using `from` and `to` windows small enough to stay under 100,000 events each. A window over that size returns the newest 100,000 and leaves out the oldest.

## Fields

| Field | Meaning | Common SIEM mapping |
|-------|---------|---------------------|
| `id` | Unique event id | Event id, de-duplication key |
| `timestamp` | When it happened (UTC) | Event time |
| `actor_type` | `user`, `agent` and other principal types | User or service category |
| `actor_id` | The user or agent | User id |
| `action` | What was done, for example `secret.read` | Event action |
| `resource_type`, `resource_id` | What it was done to | Target |
| `metadata` | Detail such as vault and path. Never a secret value. | Additional fields |
| `request_id` | Correlates with your own request logs when present | Trace id |
| `prev_event_id`, `integrity_hash` | The hash chain | Keep them; they let you prove the export was not edited |

Sensitive keys inside `metadata` are returned as `"[REDACTED]"`. Email addresses are stored as one-way digests.

## Detections to build first

| Alert | Events | Why |
|-------|--------|-----|
| An agent is being steered | Several `policy.denied` from one agent in a short window | A prompt-injected agent tends to probe for what it can reach. |
| A transfer was refused | `transaction.guardrail_rejected` | Something tried to pay outside the limits you set. |
| Access was cut | `agent.tokens_revoked`, `agent.delete` | Confirms a response action landed, or reveals one you did not expect. |
| The limits changed | `policy.create`, `policy.update`, `policy.delete`, `agent.update` | A change to who may do what should always have a known author. |
| An unusual sign-in | `auth.login` from a new place or at an odd hour | Human accounts set the limits, so they are the higher-value target. |
| Secrets read in bulk | A spike of `secret.read` by one actor | Exfiltration looks like volume. |

The full list of actions is in [Audit and compliance](/docs/guides/audit-and-compliance#typical-events).

## Prove the export is complete

`GET /v1/audit/verify` checks the hash chain on the server. To check your own copy, see [Audit verification](/docs/security/audit-verification). Because events are never deleted, a gap in your SIEM is always a gap in collection, and re-running the export for that window fills it.

## If you use the TypeScript SDK

The SDK has an `AuditSink` plugin that mirrors the events your own SDK session produces to a target you choose. It is useful for an application's own trail. It does not replace the job above, because it only sees what that one client did. See the [SDK overview](/docs/sdks/overview).
