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

## The approver's own passkey signature

A receipt proves 1Claw recorded a decision. The approver can also sign the decision with their own passkey, which you can check against the person's key without trusting 1Claw at all.

When a request carries a `challenge`, the dashboard asks the approver to use their passkey for either choice, and keeps the result as `passkey_assertion` on the approval and on `GET /v1/approvals/{id}/status`. If the person has no passkey on `1claw.co`, they decide as usual and `passkey_assertion` is null. The signature also counts as the passkey step-up, so it satisfies every risk tier, and the receipt's `auth_method` is `passkey`.

### How it is made

1. `POST /v1/approvals/{id}/passkey-challenge` with `{"decision": "approved"}` or `"rejected"`. It returns a fresh `nonce`, the `summary_sha256`, and the `challenge` to sign. Only the assigned approver of a pending approval can call it, and the challenge is good for 5 minutes, once.
2. The person signs `challenge` with a passkey registered on `1claw.co`, from `https://1claw.co`, with user verification required.
3. `POST /v1/approvals/{id}/decide` with the same `decision` and the assertion as `passkey`: `credential_id`, `authenticator_data`, `client_data_json` and `signature`, base64url.

### The challenge, byte for byte

The challenge is SHA-256 over these bytes, in this order, then base64url without padding:

| Bytes | Value |
|---|---|
| 25 | The ASCII string `1claw-approval-passkey/v1` |
| 1 | `0x00` |
| 16 | The approval id: the UUID's 16 bytes, in the order they are written |
| 1 | The decision: `0x01` approved, `0x02` rejected |
| 32 | `summary_sha256`, hex-decoded |
| 1 | The length of the request's `challenge`, `0` if it sent none |
| 0 to 64 | The request's `challenge`, base64url-decoded |
| 32 | `nonce`, base64url-decoded |

Test vector: approval id `00112233-4455-6677-8899-aabbccddeeff`, decision `approved`, `summary_sha256` of 31 zero bytes then `01`, challenge `AQID` (the bytes 1, 2, 3), and a nonce of 32 bytes of `0x07` (`BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc`) give the challenge `3KSL3N_JV7Huep-CAlx-bhv11d6DkOppBV7Rjb2Pg5U`.

The ceremony is fixed to RP ID `1claw.co` and origin `https://1claw.co`. Passkeys registered on any other domain cannot make one.

### Verifying it

`passkey_assertion` holds `derivation` (`1claw-approval-passkey/v1`), `decision`, `nonce`, `credential_id`, `authenticator_data`, `client_data_json`, `signature`, and the person's public key as `public_key_cose` and `public_key_jwk`. Check that:

1. the challenge you compute from the approval, the decision, your own `challenge` and `nonce` equals `challenge` in `client_data_json`;
2. `client_data_json` has `type` `webauthn.get`, `origin` `https://1claw.co`, and no `crossOrigin: true`;
3. `authenticator_data` starts with SHA-256(`1claw.co`), and its flags byte (the 33rd byte) has user present (`0x01`) and user verified (`0x04`) set;
4. `signature` is a valid ES256 (P-256, SHA-256, DER-encoded) signature by the person's key over `authenticator_data` followed by SHA-256(`client_data_json`).

Learn each person's key once, from a source you trust, rather than from the response you are checking: the key in the response is only for convenience. In the SDK:

```ts
import { verifyApprovalPasskey } from "@1claw/sdk";

await verifyApprovalPasskey(status.passkey_assertion!, {
    approvalId,
    decision: "approved",
    summarySha256, // from approvalSummarySha256, or the receipt
    challenge,     // the one you sent
    publicKey,     // the person's key as a JWK, learned once
});
```
