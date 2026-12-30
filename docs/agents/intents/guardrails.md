---
title: Intents API — Guardrails & Security
description: Transaction guardrails, Shroud TEE signing, security model, replay protection, Execution Intents, and best practices.
keywords: [Intents API, guardrails, Execution Intents, TEE]
sidebar_label: Guardrails & security
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

Part of the [Intents API](/docs/agents/intents/overview) guide.

## Which limit bounds what {#spend-limit-scope}

An agent has four daily spend caps and they bound **different operations**. They
do not substitute for one another — this is the thing most often assumed wrongly,
and assuming it wrongly means believing spending is capped when it is not.

| Cap | Bounds | Does **not** bound | Daily window |
| --- | ------ | ------------------ | ------------ |
| `tx_max_value_usd`, `tx_daily_limit_usd` | Signing and submitting transactions from the agent's keys | x402 payments, card orders | Calendar day |
| `pay_max_usd`, `pay_daily_limit_usd` | Paying an x402 challenge via `POST /v1/pay` | Card orders, transactions | Calendar day, UTC |
| `card_max_order_usd`, `card_daily_limit_usd` | [Card orders](/docs/cards/overview) (x402 to the card issuer) | `POST /v1/pay`, transactions | Rolling 24h |
| **`usdc_daily_limit_usd`** | **All x402 stablecoin spend — payments *and* card orders** | Transactions | Calendar day, UTC |

Three of the four reset at midnight; the card cap alone decays over a rolling 24
hours. That difference is historical, and `usdc_daily_limit_usd` was given the
predictable window rather than inheriting it.

Setting a transaction guardrail does **not** limit what an agent spends ordering
a card: those are different handlers and the card path does not consult the
transaction guardrails at all.

### `usdc_daily_limit_usd`

The one cap that spans routes. Without it, "limit this agent to $50 a day" is not
expressible — cap each route at $50 and the agent can still spend $150.

- **USD**, because both routes record USD. The payments are USDC at 1:1, so the
  USD figure is the USDC figure.
- **Calendar day, UTC.** Resets at 00:00 UTC. (`card_daily_limit_usd` is a
  rolling 24 hours instead — a pre-existing difference, left alone rather than
  silently redefining an existing limit.)
- **Added to, never instead of** the per-route caps. Both are checked; whichever
  is tighter binds.
- **`null` clears it**, as with the other limits.
- Enforced on every route that spends, including an approved card order at the
  moment it executes — approval is permission to buy, not an exemption from the
  budget.

```bash
curl -X PATCH "https://api.1claw.co/v1/agents/$AGENT_ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"usdc_daily_limit_usd": "50"}'
```

Over the cap, the refusal names it and says when the budget returns:

```
403  Card order would exceed the agent's daily USDC limit
     (45.00 + 8.93 > 50 today, across x402 payments and card orders; resets 00:00 UTC)
```

Dashboard: the agent's **Wallets** tab shows all four caps and what each bounds;
**Settings → Spend controls** lists every agent that can move money, uncapped
ones first.

## Transaction guardrails

Per-agent controls can be set when registering or updating an agent to limit what transactions the proxy will sign:

| Field | Type | Description |
| ----- | ---- | ----------- |
| `tx_allowed_chains` | `string[]` | Restrict to specific chain names (e.g. `["ethereum", "base"]`). Empty = all chains allowed. |
| `tx_to_allowlist` | `string[]` | Restrict recipient addresses. Empty = any address allowed. |
| `tx_max_value` | `string` | Maximum value per transaction in **native major units** for the chain family (e.g. `"0.01"` = 0.01 BTC on Bitcoin, 0.5 ETH on EVM, 2 SOL on Solana). Null = no per-tx limit. |
| `tx_daily_limit` | `string` | Daily spend cap in native major units, enforced **per chain family** (Bitcoin spend does not count against EVM limit). A **calendar day**, not a rolling 24-hour window — the counter resets at midnight, it does not decay. Null = no daily limit. See [Per-chain spend tracking](#per-chain-spend). |
| `tx_max_value_eth` | `string` | **Deprecated.** Alias for `tx_max_value` (same unit semantics). |
| `tx_daily_limit_eth` | `string` | **Deprecated.** Alias for `tx_daily_limit`. |
| `tx_token_allowlist` | `string[]` | Restrict token contracts/mints the agent can interact with (e.g. `["0xA0b8..."]`). Empty = all tokens. |
| `tx_known_tokens_only` | `boolean` | Restrict to tokens in the [known tokens registry](#token-registry). Default: `false`. |
| `xrpl_allowed_tx_types` | `string[]` | Restrict XRPL transaction types (e.g. `["Payment", "TrustSet"]`). Empty = all **supported** types **except** four dangerous ones (`SetRegularKey`, `SignerListSet`, `AccountSet`, `AccountDelete`), which are always blocked unless explicitly listed. |
| `per_chain_guardrails` | `object` | Chain-specific overrides. See [Per-chain guardrails](#per-chain-guardrails) below. |
| `address_screening_policy` | `object` | Recipient screening at signing: `{ "mode": "off" \| "deny" \| "approve" }`. Env deny list: `ONECLAW_SCREENING_DENY_LIST`. |
| `tx_approval_policy` | `object` | Graduated tx HITL thresholds (v0.54+) — matching txs return **202** `awaiting_approval`. |
| `typed_data_policy` / `simulation_failure_policy` / `raw_signing_policy` | `string` | `"deny"` (default) or `"approve"` for EIP-712, simulation revert, or raw digest HITL. |

<Tabs groupId="code-examples">
<TabItem value="curl" label="curl">

```bash
curl -X PATCH "https://api.1claw.co/v1/agents/$AGENT_ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "tx_allowed_chains": ["ethereum", "base"],
    "tx_to_allowlist": ["0xSafeAddress1", "0xSafeAddress2"],
    "tx_max_value": "0.5",
    "tx_daily_limit": "5.0",
    "tx_token_allowlist": ["0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"],
    "tx_known_tokens_only": true
  }'
```

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
const { data: agent } = await client.agents.update(agentId, {
  tx_allowed_chains: ["ethereum", "base"],
  tx_to_allowlist: ["0xSafeAddress1", "0xSafeAddress2"],
  tx_max_value: "0.5",
  tx_daily_limit: "5.0",
  tx_token_allowlist: ["0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"],
  tx_known_tokens_only: true,
});
```

</TabItem>
<TabItem value="python" label="Python">

```python
from oneclaw import create_client

client = create_client(api_key="1ck_...")
client.agents.update(
    agent_id,
    tx_allowed_chains=["ethereum", "base"],
    tx_to_allowlist=["0xSafeAddress1", "0xSafeAddress2"],
    tx_max_value="0.5",
    tx_daily_limit="5.0",
)
```

</TabItem>
</Tabs>

When a transaction violates any guardrail, the proxy returns **403 Forbidden** with a descriptive `detail` message.

### Resuming after an approval {#resuming-after-approval}

A `202` carries the `transaction_id` (transactions) or `approval_id` (intent execution).

**You do not resubmit.** When a human approves, 1Claw executes the original
request server-side, from the payload that was stored when the `202` was
issued. Poll for the outcome instead:

- `GET /v1/approvals/{approval_id}` — or `/status` for just the state
- `GET /v1/agents/{agent_id}/transactions/{transaction_id}` for a transaction

**Changed 2026-10-12.** There used to be `resume_tx_id` and
`resume_after_approval_id` request fields, and you were told to resubmit with
one. They are no longer read: the deserialiser skips them, so sending one
is not an error and has no effect.

The reason is worth knowing if you built against them. A resume id was verified
against a real approved, agent-bound, unspent approval — which is correct as far
as it goes, but it binds the *approval*, not the *request body the approval was
granted for*. One legitimately earned approval could therefore be replayed
alongside a different body. Resuming from the stored payload removes the gap by
construction: the body that executes is the body a human saw.

If your integration still sends either field, it will keep working — the field
is ignored, not an error — but the execution now happens when the approval is
granted rather than when you resubmit, so poll rather than waiting for your own
second call to return the result.

**The exception: agent self-custody sends.** `POST /v1/agents/{agent_id}/tss/prepare`
does take `resume_tx_id`. A self-custody transfer needs the agent's share to
co-sign, so the server cannot finish it alone after the approval. A `202` from
`prepare` carries `transaction_id`; once a person approves, call `prepare` again
with the same transfer and `resume_tx_id` set to it. The resume must match the
parked transfer's chain, key, destination and value, and it spends the approval. A consensus `202` (`pending_approval_id`) is retried with
`approval_id`, as on every consensus-gated call.

See [Guardrail governance](/docs/agents/guardrail-governance) for Convention 6 execution shadow mode, widening approvals, revision history, and replay.

### Token guardrails {#token-guardrails}

Two complementary controls restrict which tokens an agent can transfer:

**Token allowlist** (`tx_token_allowlist`): An explicit list of token contract addresses or mints the agent may interact with. Applied to `token_mint` on non-EVM chains and the ERC-20 contract address on EVM token transfers. Case-insensitive. When empty, all tokens are permitted.

**Known tokens only** (`tx_known_tokens_only`): When enabled, the agent can only transact with tokens present in the [known tokens registry](#token-registry). This is useful for restricting agents to verified, well-known tokens without maintaining a per-agent allowlist.

Both guardrails can be used together — the token must pass **both** checks (allowlist AND known registry) when both are set.

### Per-chain guardrails {#per-chain-guardrails}

Override global guardrails on a per-chain basis using `per_chain_guardrails`. This is useful when an agent operates across multiple chains with different risk profiles — for example, a higher spend limit on a testnet than on mainnet.

```json
{
  "per_chain_guardrails": {
    "ethereum": {
      "max_value": "1.0",
      "to_allowlist": ["0xSafeContract"],
      "token_allowlist": ["0xUSDC"]
    },
    "solana": {
      "max_value": "100"
    }
  }
}
```

Supported per-chain fields: `max_value`, `daily_limit`, `to_allowlist`, `token_allowlist`, `max_per_day`, `overhead_budget`, `max_ata_creates_per_day`, `max_fee_per_gas_gwei`, `max_gas_limit`, **`gas_daily_budget_native`** (v0.56.3 — UTC-day cumulative EVM gas budget). Legacy `*_eth` keys accepted. Keys are signing chains: `ethereum`, `bitcoin`, `solana`, `xrp`, `cardano`, `tron`. When both global and per-chain values are set, the **strictest** wins.

### XRP transaction type allowlist {#xrpl-tx-types}

1Claw signs **31** XRPL transaction types via `xrpl_tx_json` — a supported subset, not every type the ledger accepts (DID, oracles, Batch, and others are rejected).

When using `xrpl_tx_json`, you can restrict which of those types an agent may submit:

```bash
curl -X PATCH "https://api.1claw.co/v1/agents/$AGENT_ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ "xrpl_allowed_tx_types": ["Payment", "TrustSet", "OfferCreate"] }'
```

If the agent submits an `xrpl_tx_json` with a `TransactionType` not in the allowlist, the request is rejected with 403.

**Deny-by-default dangerous types.** `SetRegularKey`, `SignerListSet`, `AccountSet`, and `AccountDelete` can transfer account control. They are **always blocked** unless the agent's `xrpl_allowed_tx_types` explicitly includes that type — even when the allowlist is empty (empty otherwise means “all other supported types”).

Submit/sign still require top-level `to` and `value` even when `xrpl_tx_json` is present (use `"0"` for non-Payment types). The signed body is taken from `xrpl_tx_json`. Auto-filled when omitted: `Account`, `Sequence`, `Fee` (`"12"` drops), `LastLedgerSequence` (current ledger + 20), `SigningPubKey`, `Flags` (`0x80000000` / `tfFullyCanonicalSig`), and `SourceTag` `482684816` (caller-supplied value wins; explicit `0` suppresses the default).

### Known tokens registry {#token-registry}

A curated registry of verified token contracts. Use `GET /v1/tokens` (filterable by `?chain=`) or `GET /v1/chains/{chain}/tokens` to query it.

Admins can manage the registry via `POST /v1/admin/tokens` (add) and `DELETE /v1/admin/tokens/{id}` (remove). Each entry includes `chain`, `contract_address`, `symbol`, `name`, `decimals`, and an optional `logo_url`.

### Extended token balance {#token-balance}

The signing key balance endpoint now supports querying specific token balances alongside native balance:

```bash
# Query native + specific ERC-20 token balances
curl "https://api.1claw.co/v1/agents/$AGENT_ID/signing-keys/ethereum/balance?tokens=0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48,0xdAC17F958D2ee523a2206206994597C13D831ec7" \
  -H "Authorization: Bearer $TOKEN"
```

The `?tokens=` parameter accepts comma-separated contract addresses or mints. Works across all chains: ERC-20 (EVM), SPL (Solana), TRC-20 (Tron).

### Per-chain daily spend tracking {#per-chain-spend}

`GET /v1/agents/{id}` returns `tx_spent_today_by_chain` (keys: `evm`, `bitcoin`, `solana`, `xrp`, `cardano`, `tron`) and `tx_spent_today` (cross-family sum). Daily limits (`tx_daily_limit`) compare against **that chain family's** spend from `tx_spent_today_by_chain`, not the cross-chain total. Legacy `tx_spent_today_eth` is a deprecated alias for `tx_spent_today`.

---

## Shroud TEE signing (optional)

When [Shroud](/docs/agents/shroud/overview) is deployed, transaction signing moves into a Trusted Execution Environment (AMD SEV-SNP on GKE). The `POST /v1/agents/:id/transactions` endpoint on `shroud.1claw.co` uses Shroud's own signing engine — private keys are only decrypted inside confidential memory. All other Intents API endpoints (list, get, simulate, simulate-bundle) are proxied to the Vault API.

Both `api.1claw.co` and the TEE hosts serve the full Intents API. Choose based on your security requirements:

| Surface | Submit | List/Get/Simulate | Key isolation |
| --- | --- | --- | --- |
| `api.1claw.co` | HSM-backed signing (Cloud Run) | Direct | Cloud KMS HSM |
| `shroud.1claw.co` | TEE signing (GKE SEV-SNP) | Proxied to Vault API | TEE + KMS |
| `intents.1claw.co` | TEE signing (same backend as Shroud) | Proxied to Vault API | TEE + KMS |

`intents.1claw.co` is an alias for the same GKE backend as `shroud.1claw.co` — use it when you want a dedicated hostname for the Intents API. Shroud also provides LLM proxy capabilities; see the [Shroud guide](/docs/agents/shroud/overview).

### Requiring the TEE (`intents_require_tee`)

Set `intents_require_tee: true` on an agent (Pro+, human-only) and every transaction submit or sign for that agent is signed inside the TEE, **whichever host the client called**. A client that only knows `api.1claw.co` — the MCP server, the SDK, the CLI — does not have to change anything: the vault carries the intent to Shroud itself, replaying the agent's own JWT, and returns Shroud's response. Shroud enforces the agent's guardrails, signs and broadcasts inside the enclave, and records the transaction back to the vault, exactly as a direct call to `shroud.1claw.co` would.

The vault still refuses (403) when it cannot honour the requirement on the caller's behalf: no Shroud endpoint is configured, the credential is a platform-delegated or human one rather than the agent's own JWT, or the token is DPoP-bound (a bound token cannot be replayed by design — call Shroud directly in that case). `execution_require_tee` behaves the same way for Execution Intents: a direct execute is carried to Shroud's execution surface rather than refused.

### Nonces and failed broadcasts

The vault serialises nonces per agent, chain and address. A transaction whose broadcast fails (for example `insufficient funds for gas × price + value` when a caller-supplied `gas_limit` is far above what the transfer needs) is returned with `status: "signed"` and an `error_message` — it was **not** sent — and its nonce is released so the next submit does not skip ahead of a hole. If the vault's tracker is ahead of the chain's pending nonce and the gap is not covered by transactions it broadcast in the last ten minutes, it trusts the chain. Passing an explicit `nonce` bypasses the tracker entirely.

## Security model

- **Keys never reach the agent** — for a `custody: server` key the vault unwraps it under the HSM-held KEK, signs, and zeroes the memory; the plaintext key is never returned to the caller. For a `client_tss` key the vault holds only one share; for a passkey-owned Safe there is no key at all. See [Key custody](/docs/security/custody).
- **Full audit trail** — every transaction is logged with the agent ID, chain, recipient, value, and resulting `tx_hash`.
- **Policy enforcement** — the agent still needs a policy granting access to the vault path that holds the signing key. The proxy doesn't bypass access control.
- **Transaction guardrails** — per-agent chain allowlists, recipient allowlists, per-tx caps, and daily spend limits enforced server-side before signing.
- **Rate limiting** — standard rate limits apply to transaction endpoints.

## Replay protection

### Idempotency-Key header

Submit an `Idempotency-Key` header (e.g. a UUID) with `POST /v1/agents/:id/transactions` to prevent duplicate submissions. If the same key is sent within 24 hours, the server returns the cached transaction response instead of signing and broadcasting again.

The SDK and MCP server auto-generate an idempotency key on every `submitTransaction` call. You can override with your own key for explicit retry control.

| Scenario | Response |
| --- | --- |
| First request with key | `201 Created` (normal flow) |
| Duplicate request (completed) | `200 OK` (cached response) |
| Duplicate request (in progress) | `409 Conflict` (retry later) |
| No header | No idempotency enforcement |

### Server-side nonce management

When the `nonce` field is omitted, the server atomically reserves the next nonce per agent+chain+address combination. This prevents nonce collisions when multiple transactions are submitted concurrently. The server tracks the highest nonce used and takes the maximum of its tracked value and the on-chain pending nonce.

### Response field gating

By default, the `signed_tx` field (raw signed transaction hex) is **omitted** from GET responses to reduce exfiltration risk. Pass `?include_signed_tx=true` to include it:

```bash
curl "https://api.1claw.co/v1/agents/$AGENT_ID/transactions?include_signed_tx=true" \
  -H "Authorization: Bearer $AGENT_TOKEN"
```

The initial POST submission always returns `signed_tx` for the originating caller.

## Best practices

1. **One key per agent** — give each agent its own signing key in its own vault path so you can revoke independently.
2. **Set `expires_at`** — register agents with an expiry so leaked API keys have a bounded blast radius.
3. **Use scoped policies** — grant the agent access only to the specific vault path containing its signing key, not the entire vault.
4. **Monitor transactions** — query `GET /v1/agents/:id/transactions` regularly or set up audit webhooks.
5. **Use testnets first** — use testnets to verify the flow before moving to mainnet. For EVM: Sepolia, Base Sepolia. For non-EVM: Bitcoin Signet, Solana Devnet, XRP Testnet, Cardano Preprod, Tron Shasta. See [Non-EVM networks](/docs/agents/intents/signing#non-evm-networks) for faucet links.

---

## Execution Intents (Pro+) {#execution-intents}

Execution Intents extend the Intents API beyond blockchain transactions. Agents can make **HTTP calls, database queries, and external service interactions** through pre-configured **bindings** — without ever seeing the underlying credentials.

:::info Tier requirements
- **Pro+:** All binding types (HTTP, GraphQL, Postgres, MySQL, Redis, gRPC, SMTP, Cloud SDK, S3, Custom). Free has none.
- **Business+:** TEE execution mode (requests execute inside Shroud's confidential enclave)
:::

### How it works

1. A **human** creates a binding on the agent — a named credential handle (e.g. `stripe-api`, `analytics-db`) with connection details and authentication.
2. The agent calls `POST /v1/agents/:id/execute` with the binding name and request parameters.
3. The server injects credentials server-side, executes the request, and returns the response — the agent never sees API keys, database passwords, or tokens.

### Enabling Execution Intents

Set `execution_intents_enabled: true` when creating or updating an agent:

<Tabs groupId="code-examples">
<TabItem value="curl" label="curl">

```bash
curl -X PATCH "https://api.1claw.co/v1/agents/$AGENT_ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ "execution_intents_enabled": true }'
```

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
const { data } = await client.agents.update(agentId, {
  execution_intents_enabled: true,
});
```

</TabItem>
<TabItem value="python" label="Python">

```python
from oneclaw import create_client

client = create_client(api_key="1ck_...")
client.agents.update(agent_id, execution_intents_enabled=True)
```

</TabItem>
</Tabs>

### Creating a binding

Bindings are human-only — agents cannot create or modify their own bindings.

<Tabs groupId="code-examples">
<TabItem value="curl" label="curl">

```bash
curl -X POST "https://api.1claw.co/v1/agents/$AGENT_ID/bindings" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "stripe-api",
    "binding_type": "http",
    "credential": { "token": "sk_live_..." },
    "config": {
      "base_url": "https://api.stripe.com",
      "auth_type": "bearer"
    },
    "guardrails": {
      "allowed_hosts": ["api.stripe.com"],
      "allowed_paths": ["/v1/*"],
      "max_duration_ms": 10000
    }
  }'
```

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
const { data: binding } = await client.bindings.create(agentId, {
  name: "stripe-api",
  binding_type: "http",
  credential: { token: "sk_live_..." },
  config: {
    base_url: "https://api.stripe.com",
    auth_type: "bearer",
  },
  guardrails: {
    allowed_hosts: ["api.stripe.com"],
    allowed_paths: ["/v1/*"],
    max_duration_ms: 10000,
  },
});
// binding.credential_set === true; credential value is never returned
```

</TabItem>
<TabItem value="python" label="Python">

```python
from oneclaw import create_client

client = create_client(api_key="1ck_...")
resp = client.bindings.create(
    agent_id,
    name="stripe-api",
    binding_type="http",
    credential={"token": "sk_live_..."},
    config={"base_url": "https://api.stripe.com", "auth_type": "bearer"},
    guardrails={
        "allowed_hosts": ["api.stripe.com"],
        "allowed_paths": ["/v1/*"],
        "max_duration_ms": 10000,
    },
)
# resp.data["credential_set"] is True; the credential value is never returned
```

</TabItem>
</Tabs>

### Vault-ref credentials (live pointers)

Instead of copying a credential into the binding, you can **reference an existing vault secret**. The server resolves the secret at execution time — if you rotate the upstream secret, every binding referencing it picks up the new value automatically.

<Tabs groupId="code-examples">
<TabItem value="typescript" label="TypeScript">

```typescript
import { CredentialSource } from "@1claw/sdk";

const vaultRef: CredentialSource = {
  type: "vault_ref",
  vault_id: "550e8400-e29b-41d4-a716-446655440000",
  path: "integrations/stripe-key",
};

const { data: binding } = await client.bindings.create(agentId, {
  name: "stripe-api",
  binding_type: "http",
  config: { base_url: "https://api.stripe.com", auth_type: "bearer" },
  credential_source: vaultRef,
});
// binding.credential_source_type === "vault_ref"
// binding.credential_vault_id, binding.credential_path are set
```

</TabItem>
<TabItem value="python" label="Python">

```python
resp = client.bindings.create(
    agent_id,
    name="stripe-api",
    binding_type="http",
    config={"base_url": "https://api.stripe.com", "auth_type": "bearer"},
    credential_source={
        "type": "vault_ref",
        "vault_id": "550e8400-e29b-41d4-a716-446655440000",
        "path": "integrations/stripe-key",
    },
)
```

</TabItem>
<TabItem value="curl" label="curl">

```bash
curl -X POST "https://api.1claw.co/v1/agents/$AGENT_ID/bindings" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "stripe-api",
    "binding_type": "http",
    "config": { "base_url": "https://api.stripe.com", "auth_type": "bearer" },
    "credential_source": {
      "type": "vault_ref",
      "vault_id": "550e8400-e29b-41d4-a716-446655440000",
      "path": "integrations/stripe-key"
    }
  }'
```

</TabItem>
</Tabs>

:::tip
Use vault-ref credentials when multiple bindings share the same upstream API key, or when you have an existing secret rotation workflow. Changes to the vault secret are reflected immediately — no manual credential rotation needed.
:::

### Executing a request

<Tabs groupId="code-examples">
<TabItem value="curl" label="curl">

```bash
curl -X POST "https://api.1claw.co/v1/agents/$AGENT_ID/execute" \
  -H "Authorization: Bearer $AGENT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "binding": "stripe-api",
    "intent_type": "http",
    "params": {
      "method": "GET",
      "path": "/v1/customers?limit=10"
    }
  }'
```

</TabItem>
<TabItem value="typescript" label="TypeScript">

```typescript
const { data: result } = await client.bindings.execute(agentId, {
  binding: "stripe-api",
  intent_type: "http",
  params: {
    method: "GET",
    path: "/v1/customers?limit=10",
  },
});
```

</TabItem>
<TabItem value="python" label="Python">

```python
resp = client.bindings.execute(
    agent_id,
    binding="stripe-api",
    intent_type="http",
    params={"method": "GET", "path": "/v1/customers?limit=10"},
)
```

</TabItem>
</Tabs>

### Binding types

| Type | Tier | Description |
| --- | --- | --- |
| `http` | Pro+ | REST API calls with credential injection |
| `graphql` | Pro+ | GraphQL queries/mutations |
| `postgres` | Pro+ | PostgreSQL queries |
| `mysql` | Pro+ | MySQL queries |
| `redis` | Pro+ | Redis commands |
| `grpc` | Pro+ | gRPC calls |
| `smtp` | Pro+ | Email sending |
| `cloud_sdk` | Pro+ | Cloud provider SDK calls |
| `s3` | Pro+ | S3-compatible storage operations |
| `custom` | Pro+ | Custom integrations |

### Database bindings: TLS mode {#database-tls-mode}

`postgres` and `mysql` bindings accept exactly two TLS modes. Any other mode, including a connection string that names none, is refused with `400` at execute and test time.

| Binding | Accepted | Behaviour |
| --- | --- | --- |
| `postgres` | `sslmode=verify-full` | TLS with certificate and hostname verification. The connection keeps the hostname, so SNI-routed hosts such as Neon work. |
| `postgres` | `sslmode=disable` | Plaintext, pinned to the address 1Claw resolved and checked. |
| `mysql` | `ssl-mode=VERIFY_IDENTITY` | TLS with certificate and hostname verification. |
| `mysql` | `ssl-mode=DISABLED` | Plaintext, pinned to the checked address. |

`prefer`, `allow`, `require` and `verify-ca` (and MySQL `PREFERRED`, `REQUIRED`, `VERIFY_CA`) are refused: each either falls back to plaintext or accepts a certificate for any hostname, so the connection could land somewhere other than the host that was checked. The driver default when no mode is given is `prefer`, so add the mode explicitly. With a structured credential (`host`, `port`, `user`, `password`, `database`) set `"sslmode": "verify-full"` in the credential object; it defaults to `prefer` too.

```json
{ "connection_string": "postgres://app:secret@db.example.com:5432/app?sslmode=verify-full" }
```

Unix sockets are refused, and the host must pass the same private-address and `allowed_hosts` checks as an HTTP binding.

### Agent-supplied request headers {#request-headers}

On `http`, `graphql`, `grpc` and `custom` bindings, headers the agent sends in `params.headers` are filtered against the binding guardrail `allowed_request_headers`. When it is unset the default is `content-type`, `accept`, `user-agent` and `idempotency-key`. A header outside the list is a guardrail denial (`header_not_allowed`): refused with `403` under `enforcement: "enforce"`, dropped and audited under `"log"`.

`Host`, `Authorization`, `Cookie`, `Proxy-Authorization`, `X-Forwarded-*` and metadata or hop-by-hop headers are always refused, even if listed in `allowed_request_headers`. The binding's own credential is the only authorization the request carries.

`grpc` bindings also pass these gRPC and Connect protocol headers without an allowlist entry: `grpc-timeout`, `grpc-encoding`, `grpc-accept-encoding`, `connect-protocol-version` and `connect-timeout-ms`. A header with the same name as the binding's credential header is never forwarded, even when `allowed_request_headers` names it.

```json
{ "guardrails": { "allowed_request_headers": ["content-type", "accept", "x-request-id"] } }
```

### Binding lifecycle

| Operation | Endpoint | SDK |
| --- | --- | --- |
| Create | `POST /v1/agents/{id}/bindings` | `client.bindings.create(agentId, data)` |
| List | `GET /v1/agents/{id}/bindings` | `client.bindings.list(agentId)` |
| Get | `GET /v1/agents/{id}/bindings/{bid}` | `client.bindings.get(agentId, bindingId)` |
| Update | `PATCH /v1/agents/{id}/bindings/{bid}` | `client.bindings.update(agentId, bindingId, data)` |
| Delete | `DELETE /v1/agents/{id}/bindings/{bid}` | `client.bindings.delete(agentId, bindingId)` |
| Test | `POST /v1/agents/{id}/bindings/{bid}/test` | `client.bindings.test(agentId, bindingId, { timeout_ms })` |
| Rotate credential | `POST /v1/agents/{id}/bindings/{bid}/rotate-credential` | `client.bindings.rotateCredential(agentId, bindingId, { credential })` |
| Execute | `POST /v1/agents/{id}/execute` | `client.bindings.execute(agentId, data)` |
| List executions | `GET /v1/agents/{id}/executions` | `client.bindings.listExecutions(agentId)` |

`test` takes an optional `timeout_ms` (default 5000), clamped to 1000 through 30000. A failed test returns `success: false` with an `error` from which the binding's credential has been removed.

Binding responses include **`credential_set`** (boolean) so you can confirm a credential is stored without ever exposing the value. Deleting a binding **purges** the stored credential.

### GraphQL example

```bash
curl -X POST "https://api.1claw.co/v1/agents/$AGENT_ID/execute" \
  -H "Authorization: Bearer $AGENT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "binding": "github-graphql",
    "intent_type": "graphql",
    "params": {
      "query": "query { viewer { login } }"
    }
  }'
```

The GraphQL executor POSTs `{ query, variables, operationName }`, surfaces `errors[]` from the upstream API, and uses introspection for connectivity tests.

### Agent execution guardrails

Set per-agent limits with `execution_guardrails` (JSON) on create/update:

```json
{
  "allowed_hosts": ["api.stripe.com"],
  "allowed_binding_types": ["http", "graphql"],
  "max_duration_ms": 15000,
  "max_requests_per_minute": 30
}
```

At execute time the server enforces the **strictest** of binding-level and agent-level guardrails. Violations are recorded as `denied` in `execution_events`.

### MCP tools

| Tool | Description |
| --- | --- |
| `execute_http` | HTTP request through a binding (`binding`, `method`, `path`, optional `body`/`headers`) |
| `execute_intent` | Generic execute (`binding`, `intent_type`, `params`) — HTTP, GraphQL, etc. |
| `list_bindings` | List bindings for the current agent |
| `create_binding` | Create a binding (human-only; privileged) |
| `test_binding` | Connectivity test (same SSRF/allowlist checks as execute) |
| `list_executions` | Recent execution events for the agent |

### CLI

```bash
1claw agent binding create <agent-id> --name stripe-api --type http \
  --config '{"base_url":"https://api.stripe.com","auth_type":"bearer"}' \
  --guardrails '{"allowed_hosts":["api.stripe.com"]}' \
  --credential '{"token":"sk_live_..."}'
1claw agent binding list <agent-id>
1claw agent binding test <agent-id> <binding-id>
1claw agent binding rotate-credential <agent-id> <binding-id> --credential '{"token":"sk_live_new_..."}'
1claw agent binding execute <agent-id> --binding stripe-api --intent-type http \
  --params '{"method":"GET","path":"/v1/customers?limit=5"}'
1claw agent binding executions <agent-id>
```

Enable on the agent: `1claw agent update <id> --execution-intents true --execution-guardrails '{"max_requests_per_minute":30}'`

### Security model

- **Credentials never exposed:** Binding credentials are stored in the `__agent-keys` vault at `agents/{id}/bindings/{name}`. Agents cannot read them directly. Responses use `credential_set`, not the secret value.
- **SSRF protection:** `validate_audience_url` blocks requests to cloud metadata endpoints, private CIDRs, and internal hostnames. Connectivity tests use the same checks as execute.
- **Host and path allowlists:** Each binding's `guardrails` define `allowed_hosts` and optional `allowed_paths` (trailing-`*` wildcard). They are read from `guardrails`, not `config`. Agent `execution_guardrails.allowed_hosts` can further restrict destinations.
- **Binding type gating:** Agent `execution_guardrails.allowed_binding_types` is enforced at execute time, not only at create.
- **Audit trail:** Every execution is recorded in `execution_events` with sanitized request/response metadata (`success` / `error` / `denied`). Only successful runs count toward the monthly quota.
- **Execution surface:** Execute responses include `execution_surface`: `vault` (default) or `tee` when a Shroud execution endpoint is configured and `execution_mode: "tee"` is requested.
- **TEE mode (Business+):** Optional TEE execution inside Shroud's confidential enclave. Set `ONECLAW_EXECUTION_TEE_REQUIRE_SHROUD=true` to return 501 when TEE is requested but no enclave endpoint is configured (fail-closed).
- **Convention 6 shadow/enforce (v0.56):** Binding `guardrails.enforcement` and agent `execution_guardrails.enforcement` — `"log"` (audit `guardrail_shadow.would_deny`) or `"enforce"` (403). See [Guardrail governance](/docs/agents/guardrail-governance).
- **Outbound idempotency (v0.56.3):** Binding guardrail `inject_idempotency_key: true` injects deterministic `Idempotency-Key` (SHA-256 of binding id, method, path, body) on HTTP/GraphQL execute when absent.

## Next steps
