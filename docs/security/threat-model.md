---
title: Threat model
description: Who 1Claw assumes is attacking, what each attacker can reach, which control stops them, and what 1Claw does not defend against.
sidebar_position: 2
---

# Threat model

This page states who 1Claw assumes is attacking, what each attacker can reach, and what is left over after the controls have done their work. It is written for security reviewers. For how each control is built, follow the links.

## What is being protected

| Asset | Where it lives |
|-------|----------------|
| Secrets (API keys, passwords, tokens) | Encrypted in the vault. Each secret has its own data key, wrapped by a key held in an HSM. |
| Signing keys | Wrapped by an HSM-held key and unwrapped only at the moment of signing, or split so that no single party holds a whole key. See [Key custody](/docs/security/custody). |
| The policy that says what each agent may do | Stored by 1Claw and changed only by a human or a credential a human has delegated. |
| The audit record | An append-only, hash-chained log. See [Audit and compliance](/docs/guides/audit-and-compliance). |

## Starting assumptions

1. **The agent is not trusted.** An agent can be prompt-injected, can run on a compromised machine, and can be wrong. Every control below is enforced on the server, never in the agent's own code or prompt.
2. **The network is not trusted.** All traffic uses TLS.
3. **A database copy is not enough to read anything.** The database holds ciphertext and wrapped keys.
4. **Humans set limits. Agents work inside them.** An agent has no access until a human grants it.

## Attackers and what stops them

### A prompt-injected or compromised agent

This is the main case 1Claw is built for.

| The attacker tries to | What stops it |
|-----------------------|---------------|
| Read a secret the agent was not granted | Access is deny-by-default. A request outside the agent's policy returns `403`. |
| Copy a signing key out | With the Intents API enabled, an agent cannot read `private_key` or `ssh_key` secrets even with a read policy. It can only ask 1Claw to sign. |
| Send funds somewhere new, or send too much | Guardrails are checked on the server before signing: allowed chains, a recipient allowlist, a per-transaction cap and a daily cap. See [Guardrails](/docs/agents/intents/guardrails). |
| Push through a large or unusual action | Approval thresholds return `202` and the action waits for a human. The request that executes is the one the human saw. |
| Leak a secret through the model | [Shroud](/docs/agents/shroud/threat-detection) redacts secrets from prompts and inspects responses for exfiltration and injected instructions. |
| Keep working after being cut off | Changing an agent's policy revokes its active tokens. Deactivating the agent stops new tokens. |

**What is left over:** an agent can do anything its policy allows. If a policy lets an agent read a secret, a compromised agent can read it and send it elsewhere. Where possible, give agents the ability to have a call made or a transaction signed, not the ability to read the credential.

### Someone who steals an agent's API key

They can act as that agent, inside that agent's limits, until the key is rotated or the agent is deactivated. Both take effect on the next request. Every action they take is recorded against the agent's identity.

**What is left over:** the window between theft and detection. Keep agent policies narrow, set an expiry on keys, and alert on denials (see [Send audit events to a SIEM](/docs/guides/siem-export)).

### Someone who takes over a human account

A human who owns a vault can read what is in it and can change policy.

| Control | What it does |
|---------|--------------|
| Passkeys and two-factor sign-in | See [Human factor authentication](/docs/security/human-factor-auth). |
| Step-up before sensitive actions | Sensitive actions ask for a fresh second factor, not only a signed-in session. |
| Multi-party approval | Sensitive administrative changes can be set to need more than one person. |

**What is left over:** an owner account with every factor compromised is the owner. Multi-party approval is the control that removes a single account as a single point of failure, and it is opt-in.

### Someone with a copy of the database

They hold ciphertext, wrapped data keys, policy records and the audit log. The keys that unwrap data keys stay inside the HSM and are never exported. The audit chain is keyed, so it cannot be recomputed from the rows alone.

### A 1Claw operator or a compromise of 1Claw's own service

This is the boundary to read most carefully.

- The API is the component that asks the HSM to unwrap keys. A full compromise of the running service is a compromise of what that service can decrypt while the attacker holds it.
- Shroud and transaction signing run inside a trusted execution environment with a published attestation. What the attestation covers, and how to check it, is in [What is verifiable today](/docs/security/security-overview).
- Existing audit events are protected from alteration and deletion in the database itself, not only by the application. The current limits of that protection are documented in [Audit insert hardening](/docs/guides/audit-and-compliance#audit-insert-hardening).
- For keys you do not want 1Claw to be able to use alone, use customer-managed encryption keys or a self-custody wallet, where 1Claw holds one share of three and any signature needs two. See [Key custody](/docs/security/custody).

### A tampered build or image

Workloads in the trusted execution environment are attested, and the attestation is public. See [What is verifiable today](/docs/security/security-overview) for what it lets you check.

## What 1Claw does not defend against

- **Actions inside policy.** If the limits allow it, 1Claw will do it. The limits are yours to set.
- **A secret after an agent has legitimately read it.** Once a value is returned to an agent, it is in that agent's memory.
- **Your own endpoints.** The machine the agent runs on, your source control and your CI are outside 1Claw.
- **The correctness of the model.** Shroud detects known patterns of injection and exfiltration. It reduces the risk and does not remove it.
- **The upstream service.** 1Claw makes the call you allowed. What the other service does with it is not in scope.

## Checking these claims yourself

- Verify the audit chain: [Audit verification](/docs/security/audit-verification).
- Read the attestation: [Security overview](/docs/security/security-overview).
- Watch denials and revocations as they happen: [Send audit events to a SIEM](/docs/guides/siem-export).
- See how an agent is expected to react when a limit changes under it: [When access changes mid-task](/docs/agents/dynamic-control).

Questions from a security review can go to [ops@1claw.co](mailto:ops@1claw.co).
