---
title: Signed approval receipts
description: Prove offline that a person approved or rejected one specific request. Every decided approval returns a signed receipt you can verify against published keys, with no call to 1Claw.
sidebar_position: 66
---

# Signed approval receipts

When a person decides an [approval](/docs/treasury/approvals), 1Claw signs a **receipt**: a small token that says who decided what, when, and how they were checked. Anyone holding the published public keys can verify it offline. That lets systems with no server in the middle, such as several machines sharing one record, each check for themselves that a person really approved, instead of trusting whichever machine asked.

Approved and rejected decisions both get a receipt, so a "no" can be proven as well as a "yes". Expired and cancelled approvals get none, because no person decided them.

## 1. Tie the request to one statement

Send an optional `challenge` when you request the approval: base64url without padding, 1 to 64 bytes once decoded. The usual choice is the sha256 of the exact statement being approved, such as an answer or a commit.

```bash
CHALLENGE=$(printf '%s' "$STATEMENT" | openssl dgst -sha256 -binary | basenc --base64url | tr -d '=')

curl -s -X POST https://api.1claw.co/v1/approvals/request \
  -H "Authorization: Bearer $AGENT_TOKEN" -H "Content-Type: application/json" \
  -d "{
    \"action\": \"whisper.decide\",
    \"target_type\": \"decision\",
    \"target_id\": \"D-Klk4Dw\",
    \"summary\": {\"title\": \"Adopt answer D-Klk4Dw\"},
    \"challenge\": \"$CHALLENGE\"
  }"
```

1Claw stores the challenge and copies it into the receipt unchanged.

## 2. Wait for the decision

Poll the status, or long-poll it so the answer arrives as soon as the person decides:

```bash
curl -s "https://api.1claw.co/v1/approvals/$APPROVAL_ID/status?wait=30" \
  -H "Authorization: Bearer $AGENT_TOKEN"
```

`wait` holds the request for up to 30 seconds and answers early once the approval is no longer `pending`. Loop on it for longer waits. It works from a laptop or any machine that cannot receive incoming calls.

The agent status response has these fields:

| Field | Meaning |
|---|---|
| `status` | `pending`, `approved`, `rejected`, `expired` (a pending approval past `expires_at`) or `cancelled` |
| `expires_at` | When an undecided approval expires |
| `risk_tier` | The tier actually enforced, 1 to 3 |
| `decided_by` | The deciding person's user id. Stable per person, never an email |
| `decided_at` | When it was decided (RFC 3339) |
| `challenge` | Your challenge, as sent |
| `auth_method` | The check actually done when the decision was made (see below) |
| `receipt` | The signed receipt, once approved or rejected |
| `receipt_kid` | The id of the key that signed it |

People reading the full approval with `GET /v1/approvals/{id}` get the same receipt fields, and `wait` works there too.

## 3. Verify the receipt

The receipt is a compact JWS. Its header is `{"alg":"EdDSA","kid":"…","typ":"1claw-approval-receipt+jwt"}` and its payload is:

```json
{
  "v": 1,
  "approval_id": "…",
  "org_id": "…",
  "agent_id": "…",
  "action": "whisper.decide",
  "target_type": "decision",
  "target_id": "D-Klk4Dw",
  "challenge": "<your challenge, or null>",
  "summary_sha256": "<hex sha256 of what the person was shown>",
  "decision": "approved",
  "decided_by": "<user id>",
  "decided_at": "2026-12-16T17:23:00Z",
  "auth_method": "passkey",
  "risk_tier": 2,
  "iat": 1797441780
}
```

With the TypeScript SDK (`@1claw/sdk` 0.63.25 or later):

```typescript
import { verifyApprovalReceipt } from "@1claw/sdk";

const keys = await fetch("https://api.1claw.co/.well-known/approval-receipt-keys.json").then((r) => r.json());
const payload = await verifyApprovalReceipt(status.receipt, keys, {
  challenge: CHALLENGE,
  approvalId: APPROVAL_ID,
});
// payload.decision is "approved" or "rejected"
```

`verifyApprovalReceipt` throws unless the key is in the set and matches its fingerprint, the signature is valid, `typ` is `1claw-approval-receipt+jwt`, and the challenge and approval id match the ones you pass.

To verify by hand: find the key whose `kid` equals the header's `kid`, then check the Ed25519 signature over `<header>.<payload>` (the first two parts of the receipt, as sent).

### What `auth_method` means

| Value | The decision was made |
|---|---|
| `session` | in the dashboard or API while signed in, with no step-up required (risk tier 1, or any rejection) |
| `password`, `passkey`, `totp` | with that step-up check, done just before deciding (approving at risk tier 2 or 3; tier 3 refuses a password) |
| `email_link` | from the one-time link in the approval email (approving at risk tier 1 only; a rejection at any tier) |
| `sms_reply` | by text reply (tier 1 only; see [SMS approvals](/docs/agents/sms-approvals)) |
| `platform_app` | in a connected platform's app, acting for the person |

A passkey reports that the person was verified. It cannot say whether that was a face, a fingerprint or a PIN, so there is no `biometric` value.

### What `summary_sha256` covers

The lowercase hex sha256 of this JSON, with keys sorted at every level and no whitespace:

```json
{"human_summary": <string or null>, "payload": <payload>, "summary": <summary>}
```

Read `summary`, `payload` and `human_summary` from the approval to recompute it (the SDK exports `approvalSummarySha256`). Use strings or integers for amounts: decimal numbers can be written more than one way.

## Signing keys

The keys are published at:

```
https://api.1claw.co/.well-known/approval-receipt-keys.json
```

- Each key's `kid` is its [RFC 7638](https://www.rfc-editor.org/rfc/rfc7638) thumbprint (SHA-256, base64url), so a key can be checked against its id.
- A retired key stays in the list with its `retired_at` date, for good. Receipts kept in your records will still verify years from now.
- These keys only sign receipts. They never sign access tokens, and the token keys at `/.well-known/jwks.json` never sign receipts.

To pin the keys rather than fetch them, ship these fingerprints:

| kid (RFC 7638 thumbprint) | Public key (`x`) | In use since | Retired |
|---|---|---|---|
| `iKmk-RvdPi6yLY43tgVPPCWVJmENctolui2Ui8UUe5o` | `By_sWO6SXGY8ZFAK3gEjzsR3tABJC9xQtdoJa5ozPLg` | 2026-12-16 | |

A new key is added to this table before it signs its first receipt.
