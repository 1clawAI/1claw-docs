---
description: "How 1Claw differs from signing-only infrastructure: one policy and audit plane over secrets, LLM traffic, runtimes and signing, and how to verify it."
---

# Trust Model Comparison: 1Claw vs Signing-Only Infrastructure

## The Governance Difference

Turnkey-style platforms govern **signing** — they protect private keys and gate transaction authorization. 1Claw governs the **whole agent** — secrets, LLM traffic, runtimes, memory, channels, automations, and signing under a single policy and audit plane.

This is a structural difference, not a feature delta. An agent that can exfiltrate secrets through its LLM context, leak credentials via a webhook automation, or bypass spend policies through an unmonitored channel is not secured by signing-only controls, regardless of how hardened the signer is.

## What "Don't Trust Us, Verify Us" Means at 1Claw

### TEE Attestation (Live)

```bash
curl -s https://shroud.1claw.co/v1/shroud/attestation | jq .
```

Returns two Google-signed identity tokens — the workload's (`identity_token`) and the node's (`node_identity_token`) — plus `attestation_level` (`none` through `sev_snp`), `image_hash`, and `verification.steps`. Verify both JWTs against Google's JWKS to confirm:

- The Shroud workload runs as its own service account (workload token)
- On a Confidential VM — AMD SEV-SNP (`google.compute_engine.instance_confidentiality == 1` in the node token)
- Signing and redaction happen inside that boundary when level is `confidential` or `sev_snp`

The current level is `confidential`: hardware confidentiality is attested at the node level; the container image measurement (`sev_snp`) is not yet. Compare `image_hash` against the published digest yourself.

### Audit Hash Chain (Live)

```bash
curl -s -H "Authorization: Bearer $TOKEN" \
  https://api.1claw.co/v1/audit/verify | jq .
```

Every audit event is hash-chained via `prev_event_id` and HMAC-SHA256 `integrity_hash`. The verify endpoint **recomputes HMACs** and walks linkage within your org. See [Audit verification](/docs/security/audit-verification) for algorithm details, legacy cutoff, and limitations.

### OIDC Federation (Live)

```bash
curl -s https://api.1claw.co/.well-known/openid-configuration | jq .
curl -s https://api.1claw.co/.well-known/jwks.json | jq .
```

1Claw-issued agent JWTs are verifiable by any OIDC relying party (Anthropic WIF, GCP/AWS STS). Public JWKS with EdDSA + RS256 keys, 5-minute cache.

## MPC vs Shamir key custody

Turnkey's MPC-CMP splits **signing private keys** so multiple parties co-sign transactions (QuorumOS). 1Claw's Shamir modes split **encryption keys** (org KEK and optional vault DEK shares) across HSM providers so no single cloud KMS holds the full key wrapping material. A `server`-custody key still signs alone, from a single HSM-protected key, after policy evaluation. Self-custody is separate: `custody: client_tss` is 2-of-3 FROST between the vault (share 1) and `@1claw/tss-wasm` in the browser (shares 2 and 3, the third kept only in an offline recovery kit), so no party ever holds the whole key and 1Claw cannot sign alone. It covers **Solana** for every organization and **XRP**, **Cardano** and **Bitcoin** (FROST over secp256k1 with Taproot) per organization during rollout. On **EVM** the non-custodial answers are a **passkey-owned Safe** (`custody: passkey_owner`) and a 2-of-3 Safe (`client_multisig`, beta); **Tron** uses a native 2-of-3 multisig (`client_multisig`, beta). What 1Claw does *not* have is Turnkey-equivalent threshold **ECDSA**: two-party ECDSA needs a protocol whose round state serialises between requests, and the audited implementations are in-memory state machines. EVM and Tron keys outside those multisig wallets are `custody: server`. See [Key custody](/docs/security/custody) for the honest version of this comparison.

| | Turnkey | 1Claw |
|---|---------|-------|
| **Primary Shamir/MPC use** | Threshold **transaction signing** | Threshold **envelope encryption** (KEK/DEK custody) |
| **Where full key material exists** | Never assembled outside QuorumOS enclave | `server` keys: unwrapped briefly in Vault memory (or only inside Shroud's TEE with `intents_require_tee`); org KEK reconstruction targeted to Shroud TEE. `client_tss` (Solana, XRP, Cardano, Bitcoin) and `passkey_owner` (EVM Safes): never assembled anywhere; `client_multisig` (Tron, EVM 2-of-3 Safes): three separate keys, 1Claw holds one |
| **Sanctions screening** | Policy-configurable | Mandatory on every signing path, OFAC SDN (EVM addresses screened with or without `0x`), fail-closed after 7 days |
| **Governance quorum** | On-chain signature quorum | Control-plane `consensus_trigger` (approvals before sign/export/policy change) |

---

| Dimension | Signing-Only (Turnkey) | Whole-Agent (1Claw) |
|-----------|----------------------|-------------------|
| **What is governed** | Private keys + transaction signing | Keys + secrets + LLM traffic + runtimes + memory + channels + automations |
| **Policy scope** | Transaction parameters | Transaction parameters + secret access + LLM content + execution intents + control-plane actions |
| **TEE boundary** | Signs inside enclave | Signs inside enclave AND inspects LLM traffic inside enclave (Shroud) |
| **Attestation** | Remote attestation (QuorumOS) | Remote attestation (GCE identity token, AMD SEV-SNP) |
| **Audit integrity** | Event log | Hash-chained event log with HMAC verification API |
| **Multi-chain signing** | 6+ chains | 6 chains GA (Ethereum, Bitcoin, Solana, XRP, Cardano, Tron) + Midnight (Preprod preview) + non-EVM deep decode |
| **Policy language** | Proprietary DSL (`.all()`, `.filter()`) | `tx_conditions` + expression engine (v2) + Cedar (Team+) + OPA (Business+) |
| **Deep inspection** | Per-chain struct depth | `deep_inspect` unwraps multicall, Safe execTransaction, ERC-4337 handleOps |
| **Consensus** | Quorum signing (n-of-m) | `consensus_trigger` for **authorization** (who may sign/export/change policy), not MPC threshold signatures |
| **Control-plane governance** | — | `action_in` / `action_kind_in` gates policy CRUD, key export, member mutations |
| **LLM security** | Not applicable | Shroud: PII redaction, injection scoring, secret redaction, tool call inspection, semantic policy |
| **Agent memory** | Not applicable | Encrypted scratch/durable/semantic memory with namespace isolation |
| **Automations** | Not applicable | Cron/webhook/event-driven workflows with approval gates |
| **OIDC federation** | — | First-class IdP with published JWKS for WIF |

## What Each Approach Cannot Do

**Signing-only platforms cannot:**

- Prevent an agent from leaking secrets through its LLM conversation
- Detect prompt injection attacks before they reach the model
- Gate control-plane operations (policy changes, key exports) behind consensus
- Enforce spend policies on token transfers across wallet sends
- Audit what an agent's LLM traffic contains or where it routes

**1Claw cannot (yet):**

- Provide reproducible builds from source (attested image hash is the current trust anchor)
- Open-source the TEE enclave code (Shroud is proprietary)

## Policy Expressiveness Comparison

### Turnkey DSL

```
policy.filter(Activity.type == "ACTIVITY_TYPE_SIGN_TRANSACTION")
  .filter(Transaction.chain == "ethereum")
  .filter(Transaction.value <= 1000000000000000000)
  .all()
```

### 1Claw tx_conditions (built-in, all tiers)

```json
{
  "chain_in": ["ethereum"],
  "value_above": "1000000000000000000",
  "to_address_in": ["0x..."],
  "function_selector_in": ["0xa9059cbb"],
  "deep_inspect": true
}
```

### 1Claw Expression Engine (v2 policies, live at signing time)

Set `policy_schema_version: 2` and add an expression. Field matching and expressions are AND-combined:

```
chain == "ethereum" && value_gwei > 500000000 && to in ["0xabc...", "0xdef..."]
```

Example policy fragment:

```json
{
  "policy_schema_version": 2,
  "tx_conditions": {
    "chain_in": ["ethereum"],
    "expression": "value_gwei > 500000000 && function_name != 'approve'"
  }
}
```

### 1Claw Cedar (Team+ tier)

```cedar
permit(
  principal == OneClaw::Agent::"agent-uuid",
  action == OneClaw::Action::"sign",
  resource
)
when {
  resource.chain == "ethereum" &&
  resource.value_gwei < 1000000000 &&
  resource has erc20_transfer_to &&
  resource.erc20_transfer_to in ["0x..."]
};
```

## Verification Steps

1. **Verify TEE attestation**: `GET /v1/shroud/attestation` → validate GCE identity token JWT and check `attestation_level`
2. **Verify audit integrity**: `GET /v1/audit/verify` → confirm `chain_valid: true` for your query window
3. **Verify OIDC keys**: `GET /.well-known/jwks.json` → validate against published key IDs
4. **Verify policy enforcement**: Create a policy with `tx_conditions`, attempt a violating transaction → confirm 403
5. **Verify consensus**: Set `consensus_trigger` on a policy, attempt a control-plane action → confirm 202 pending approval

## SOC 2 Status

Contact ops@1claw.co for current compliance attestation status.
