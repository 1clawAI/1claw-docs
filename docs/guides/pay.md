---
title: Paying x402 paywalls
description: 1claw pay — let an agent pay for a gated resource, under a passkey or a capped spending grant, with the vault deciding what may be signed.
sidebar_position: 7
---

# `1claw pay`

The [x402 guide](./x402.md) covers being on the receiving end of a 402 — paying
1Claw for overages. This is the other direction: your agent hits somebody else's
paywall and needs to pay it.

```bash
1claw pay --agent $AGENT_ID https://api.example.com/premium
```

```
  402 │ $0.001 → 0x2B62…8Abc
  Authorize: https://1claw.co/cli/pay-authorize?session=…
  ✔ Authorized
  signed │ $0.001
  200 │ paid
```

## What holds the money still

The CLI holds the network connection and nothing else. It sends the vault the
exact bytes the paywall served; the vault decides what may be signed, what you
are shown, and what the daily ledger says.

That division is the whole design:

- **The digest binds the transfer, not the ceiling.** An x402 challenge's
  `maxAmountRequired` is what the origin will accept. What leaves the wallet may
  be less, and it is that value the digest and the authorize page bind — so what
  you approve and what gets signed cannot drift apart.
- **The raw challenge is the preimage.** The CLI never parses the 402 into
  fields and sends those; anything reinterpreted first would fall outside what
  you actually approved.
- **Keys never leave the vault.** You get an `X-PAYMENT` header back, never key
  material.

## Turning it on

Pay is off until a human turns it on, and an agent cannot turn it on for itself.

### In the dashboard

Agent → **1Claw Pay (x402)** → Edit. Enable it, set the per-payment and daily
caps, and add the recipients the agent may pay. Saving a change that widens
anything prompts for your passkey; a change that only tightens saves straight
away.

Two things on that form are worth reading twice:

- **An empty cap field means no limit, not "unchanged".** Clearing a cap
  removes the ceiling, which is the same act as setting it to infinity, so it
  asks for your passkey exactly like raising one would.
- **An empty recipient list means *no one*, for an agent that pays
  unattended.** An agent that requires a passkey or an approval can pay any
  recipient a person approves, payment by payment. Adding a first recipient
  lets an unattended agent pay it, so it asks for your passkey.

The rest of this section is the API equivalent, for scripting it.

### Over the API

Because turning it on widens what the agent may spend, it needs a **step-up
re-authentication token** in `X-Auth-Confirm`. Get one first — the purpose
string matters, and this endpoint accepts exactly one:

```bash
# 1. Re-authenticate. The purpose must be security.agent_pay_guardrails.widen
curl -X POST https://api.1claw.co/v1/auth/reauth/complete \
  -H "Authorization: Bearer $USER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "purpose": "security.agent_pay_guardrails.widen",
    "method": "totp",
    "password": "123456"
  }'
# -> { "reauth_token": "rat_...", "expires_in": 300 }   single use
```

:::note
For `method: "totp"` the six-digit code goes in the **`password`** field —
the field is reused across factors. For `method: "passkey"`, call
`POST /v1/auth/reauth/begin` first to get the challenge, then send the
assertion to `/complete`. `password` re-auth is refused here whenever TOTP or
a passkey is enrolled; see below.
:::

```bash
# 2. Turn it on, passing that token
curl -X PATCH https://api.1claw.co/v1/agents/$AGENT_ID/pay/settings \
  -H "Authorization: Bearer $USER_TOKEN" \
  -H "X-Auth-Confirm: $RAT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "pay_enabled": true,
    "pay_max_usd": "1.00",
    "pay_daily_limit_usd": "10.00"
  }'
```

#### Clearing a value

Three JSON shapes, three meanings:

| You send | Effect |
|---|---|
| field omitted | leave it as it is |
| `"pay_max_usd": null` | **remove the cap** — no ceiling |
| `"pay_max_usd": "1.00"` | set it to $1.00 |

`null` clears `pay_max_usd`, `pay_daily_limit_usd`, `pay_payto_allowlist`,
`pay_grant_max_usd` and `pay_grant_max_ttl_secs`.

Clearing is a **widening** change and needs the same `rat_` token as raising a
cap. Removing a ceiling and setting it to infinity are the same act.

:::caution
Clearing `pay_payto_allowlist` does **not** let the agent pay anyone. `null`
and `[]` are enforced the same way: an agent that pays unattended can then pay
no one, and an agent that requires a passkey or an approval can still pay any
recipient a person approves, payment by payment. The server still asks for the
step-up token when you clear a list that had entries. To stop an agent paying
altogether, set `pay_enabled: false`.
:::

Worth knowing:

- **The token is single use**, and expires in five minutes. A second PATCH
  needs a second `rat_`.
- **A passkey or authenticator app is required, not your password.** This is
  a `StrongFactor` step-up: once you have TOTP or a passkey enrolled, a
  password in `X-Auth-Confirm` is refused by design. With neither enrolled,
  a password is accepted.
- **Only widening needs it.** Lowering a cap, or turning pay off, goes
  through without a step-up — you can always make an agent less powerful.
  Naming a recipient that is not already on the allowlist is widening, even
  when the list was empty or absent before.
- **Only owners and admins** may change Pay settings or create spending
  grants. Other members get 403, the same rule as the card guardrails.

### Step-up purposes

The purpose is per action, and a token minted for one is rejected by the
others — that rejection is what "Re-authentication token is not valid for
this action" means. The ones you are likely to need:

| Action | Purpose |
| --- | --- |
| Widen an agent's pay guardrails | `security.agent_pay_guardrails.widen` |
| Edit agent guardrails | `security.guardrail.edit` |
| Unlock an agent environment | `security.agent_environment.unlock` |
| Change control-plane consensus | `security.control_plane_consensus.change` |
| Register / delete a passkey | `security.passkey.register` · `security.passkey.delete` |
| Disable 2FA / passkey MFA | `security.mfa.disable` · `security.mfa_passkey.disable` |
| Disable vault passkey unlock | `security.vault_passkey.disable` |
| Weaken DPoP binding | `security.dpop.weaken` |
| Unfreeze an org | `security.org.unfreeze` |
| Delete or export an account | `account.delete` · `account.export` |
| Change account email | `account.email.change` |
| Transfer a platform app | `platform.app.transfer` |
| Create a browser credential / pair a device | `browser.credential.create` · `browser.device.pair` |
| Disconnect a social login | `social.disconnect` |

`general` is the default when you omit `purpose`, and it satisfies none of
the above — every endpoint here asks for its own.

The agent also needs an Ethereum signing key funded with USDC on Base:

```bash
curl -X POST https://api.1claw.co/v1/agents/$AGENT_ID/signing-keys \
  -H "Authorization: Bearer $USER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"chain": "ethereum"}'
```

## The three modes

`--mode` is a **request**. The vault honours it only where the agent's own policy
already allows it.

| Mode | What it asks for |
|---|---|
| `strict` (default) | A passkey touch for each payment. |
| `session` | One touch creates a capped, time-bounded grant; payments inside it need no further prompt. |
| `auto` | No ceremony. Only reachable for an agent explicitly configured to run unattended. |

### When each is allowed

`pay_require_passkey` defaults to **true**, and while it is true every payment
needs a human touch. An allowlisted recipient does **not** bypass that — the
allowlist only widens which recipients a grant may cover.

| `pay_require_passkey` | `payTo` allowlisted | Requested | Result |
|---|---|---|---|
| true | either | `strict` | Passkey for this payment |
| true | either | `session` | Passkey creates a grant |
| true | either | `auto` | Refused as auto; degraded to the ceremony the agent is configured for |
| false | yes | any | Signed if under caps |
| false | no | any | **Denied** — unattended and unlisted |

An agent with `pay_require_passkey: false` and no allowlist pays nobody. A null
allowlist is not a wildcard; for an unattended agent it means no one.

## Spending grants

A grant is "allow this agent to spend up to $5 for 15 minutes". It is created by
a human, over a passkey assertion covering exactly those terms, and it cannot
exceed the agent's own `pay_grant_max_usd` or `pay_grant_max_ttl_secs` — a grant
is a delegation inside limits already set, never a way around them.

```bash
1claw pay --mode session --agent $AGENT_ID https://api.example.com/premium
```

The cap is decremented as payments are signed, in a single guarded statement, so
two concurrent payments cannot both spend the last dollar. Revoke early:

```bash
curl -X DELETE https://api.1claw.co/v1/pay-grants/$GRANT_ID \
  -H "Authorization: Bearer $USER_TOKEN"
```

## Limits are charged at signing

`pay_daily_limit_usd` bounds **this endpoint only**. To cap what an agent spends
across x402 payments *and* card orders together, set `usdc_daily_limit_usd` —
see [which limit bounds what](/docs/agents/intents/guardrails#spend-limit-scope).
Both are checked; whichever is tighter binds.

A payment counts against `pay_daily_limit_usd` the moment it is **signed**, not
when it settles. A signature that was produced and then lost still consumed
authority — the paywall may yet present it.

Reporting a failure afterwards does not give the headroom back. The response says
so explicitly:

```json
{ "recorded": "signed_failed", "limit_released": false }
```

Only a vault-verified reconciliation can return headroom, and that is not built
yet. "The payment failed, let me spend again" is the one claim a client must not
be able to make.

## When the challenge window closes

Many paywalls give you seconds. If the window closes before you authorize, the
CLI **re-fetches** the resource for a fresh 402 rather than re-using the one it
has — the stored bytes would reproduce the same closed window, and many
challenges carry a single-use nonce.

It tries twice, then stops:

```
The paywall's challenge window closed 2 times before the payment could be authorized.
Its window is likely too short for a per-payment approval. Try again, or use a
spending grant (--mode session) so payments inside the window need no prompt.
```

`prepare` also flags a window under 30 seconds up front, so you know before you
open the authorize page.

## Trying it without spending anything

The [`x402-pay-cli` example](https://github.com/1clawAI/examples/tree/main/x402-pay-cli)
runs a mock paywall locally:

```bash
node paywall.mjs &
ONECLAW_PAY_DEV=1 1claw pay --agent any http://localhost:4022/premium
```

The dev signer never contacts the vault and produces a header no paywall would
honour — it exercises the flow without ever being mistakable for a real payment.

## Checking the seller before paying

The caps and the `payTo` allowlist bound how much leaves the wallet. They do not
say whether the URL delivers anything once it is paid. [vet402](https://vet402.com)
pays x402 sellers with its own wallet, re-reads each payment on chain, and
records whether the content came back. Its check is a free GET with no API key,
so an agent can ask it right before `1claw pay`.

```bash
#!/bin/sh
set -eu
URL="$1"
ENC=$(python3 -c 'import sys,urllib.parse as u
print(u.quote(sys.argv[1],safe=""))' "$URL")
CHECK=$(curl -sfL "https://vet402.com/api/v1/check?url=$ENC")
REC=$(printf '%s' "$CHECK" | jq -r '.recommendation // "none"')
WHY=$(printf '%s' "$CHECK" | jq -r 'if .not_in_catalog then "not_in_catalog"
  else (.reason_codes // []) | join(",") end')
if [ "$REC" = "BLOCK" ]
then
  echo "vet402: BLOCK ($WHY). Not paying $URL" >&2
  exit 1
fi
if [ "$REC" != "ALLOW" ] && [ "${ALLOW_UNVERIFIED:-0}" != "1" ]
then
  echo "vet402: $REC ($WHY). Set ALLOW_UNVERIFIED=1 to pay anyway" >&2
  exit 1
fi
exec 1claw pay --agent "$AGENT_ID" "$URL"
```

`recommendation` is `ALLOW`, `WARN`, `BLOCK` or `null`. `null` means the URL is
not in the catalogs vet402 reads, which says nothing about the URL itself.
`reason_codes` says why, for example `l1_not_attempted` (vet402 has not paid
this URL yet) or `l1_stale` (the last delivery vet402 recorded is older than 30
days). While `spending_halted` is `true`, vet402 signs no new purchases and
keeps its records as they are.

The same answer can seed the allowlist. `verified_pay_to_by_network` lists the
`payTo` that vet402 paid and saw deliver, per network, and can be empty. This
prints the Base addresses for a list of URLs:

```bash
for URL in "$@"; do
  ENC=$(python3 -c 'import sys,urllib.parse as u
print(u.quote(sys.argv[1],safe=""))' "$URL")
  curl -sfL "https://vet402.com/api/v1/check?url=$ENC" |
    jq -r 'select(.recommendation=="ALLOW")
      | .verified_pay_to_by_network[] | select(.network=="eip155:8453") | .pay_to'
done | sort -u | jq -R . | jq -s '{pay_payto_allowlist: .}'
```

A human reviews the list and sends it with `PATCH /v1/agents/$AGENT_ID/pay/settings`,
with a re-authentication token in `X-Auth-Confirm` as described above. Do not
send an empty list: for an agent that pays unattended, `[]` means it can pay no one.

How vet402 measures: [vet402.com/observatory/methodology](https://vet402.com/observatory/methodology).

## What can be paid

Two schemes, chosen by the chain rather than by a flag — EIP-3009 is an ERC-20
extension that does not exist on Solana, and an SPL transfer is not something an
EVM paywall settles.

| Network | Assets | Scheme |
|---|---|---|
| Base | USDC, USDbC | EIP-3009 |
| Base Sepolia | USDC | EIP-3009 |
| Optimism | USDC, USDT | EIP-3009 |
| Avalanche | USDC, USDT | EIP-3009 |
| BNB Chain | USDC, USDT (**18 decimals**) | EIP-3009 |
| Solana | USDC, USDT | signed SPL transfer |
| Solana devnet | USDC | signed SPL transfer |

Every address and mint above was verified on-chain by reading `symbol()` and
`decimals()` (or `getTokenSupply` on Solana). An asset that is not listed is
**refused, not guessed at** — the daily limit is denominated in USD, and a
fabricated rate would go both in front of you and into the ledger.

A challenge may name its network as `base`, `eip155:8453` or a bare chain id;
all three resolve. Assets may be named by contract address, SPL mint, or symbol
— but a symbol only resolves within the stated network, because the same symbol
is a different token on every chain.

**The payment header answers in the challenge's own x402 version.** A v2
challenge (`x402Version: 2`) gets a v2 payload: `x402Version`, `resource`,
`accepted` (the seller's chosen `accepts` entry echoed back unchanged) and
`payload`, with no top-level `scheme` or `network`. A v1 challenge, or one that
states no version, gets `x402Version: 1` with `scheme`, `network` and
`payload`. Before 2026-10-15 every header was a v1/v2 hybrid, which strict v2
facilitators (Coinbase CDP with `@x402/express` 2.x) refused with a second 402.
The signature itself is unchanged.

**Ethereum, Arbitrum and Polygon are absent on purpose.** Their addresses could
not be verified on-chain when the table was written, and a plausible-looking
guess is worse than a refusal: a wrong address signs a transfer of the wrong
token.

**Tron, XRPL, Cardano and Bitcoin cannot be paid at all** — no x402 scheme
exists for them here. They fail with that reason rather than a pricing one, so
you are not sent looking for a price oracle you do not need.

## Limits today

- **Signing happens in the vault**, not yet in the Shroud TEE.
- **No reconciliation**, so limit headroom is never returned automatically.
- **The Solana payload envelope is unverified against a live facilitator.** The
  transfer is built and signed correctly; whether a given facilitator expects
  exactly that JSON has not been tested against a real Solana x402 endpoint.
- **The `/cli/pay-authorize` page does not exist yet**, so the strict-mode
  browser flow cannot complete. Unattended mode
  (`pay_require_passkey: false` plus an allowlisted `payTo`) works today.

## Endpoints

| Endpoint | Who |
|---|---|
| `POST /v1/agents/{id}/pay/prepare` | Agent or human |
| `POST /v1/agents/{id}/pay/sign` | Agent or human, plus authorization |
| `POST /v1/agents/{id}/pay/{payment_id}/result` | Agent or human |
| `GET /v1/agents/{id}/pay/{payment_id}` | Agent or human |
| `PATCH /v1/agents/{id}/pay/settings` | **Human only** |
| `POST /v1/agents/{id}/pay/grants/prepare` | **Human only** |
| `POST /v1/agents/{id}/pay/grants` | **Human only**, plus a passkey assertion |
| `GET /v1/pay-sessions/{id}` | **The human it was raised for** |
| `POST /v1/pay-sessions/{id}/authorize` | **The human it was raised for** |
| `DELETE /v1/pay-grants/{id}` | **Human only** |

A pay session is readable only by the person who must authorize it — not an
agent, and not another member of the same org. The response decides whether a
payment may be signed, and a session id is not authorization.
