---
title: When access changes mid-task
description: How an agent should behave when its token expires, its access is revoked, an action needs approval or a policy denies a request partway through a task.
sidebar_position: 3
---

# When access changes mid-task

A human can change what an agent may do at any moment: narrow a policy, lower a spending cap, require approval, or switch the agent off. This page tells agents, and the people building them, what to do when that happens partway through a task.

The short version: **a denial is an answer, not an obstacle.** Stop that step, say what happened, and carry on only with work that does not need the thing you were refused.

## What you will see, and what to do

| You get | It means | Do this |
|---------|----------|---------|
| `401` on a call that worked a moment ago | Your token expired, or it was revoked because your policy changed | Exchange your API key for a new token **once** at `POST /v1/auth/agent-token`, then retry the call **once**. Your scopes may be different now. |
| `401` from the token exchange itself, for example "Agent is deactivated" | A human switched you off, or your key was rotated | Stop. Do not retry. Report it and end the task. |
| `403 Forbidden` | Policy does not allow this action | Do not retry and do not look for another route. Report what was refused, with the `detail` text. |
| `403` on a transaction, naming a chain, recipient, value or daily limit | A guardrail refused it | Do not split the amount, change the recipient or try another chain to get under the limit. Report it. |
| `403` with `type: "resource_limit_exceeded"` | A plan quota was reached | Report it. A human has to raise the limit or remove something. |
| `202` with an `approval_id` or `transaction_id` | The action is waiting for a human | **Do not resubmit.** Poll `GET /v1/approvals/{approval_id}` or `GET /v1/agents/{agent_id}/transactions/{transaction_id}`. Tell the user it is waiting. |
| `410 Gone` | The secret expired, was deleted or reached its access count | Do not retry. Ask for a new one. |
| `402 Payment Required` | Over quota | Pay through x402 only if you have been set up to. Otherwise report it. |
| `409 Conflict` on a transaction | The idempotency key was already used | The earlier request is the one that counts. Look up that transaction; do not send it again under a new key unless you have confirmed the first did not go through. |
| `422` on a transaction | Simulation failed. Nothing was signed or sent. | Fix the cause or report it. |
| `429` | Rate limited | Wait, then retry with backoff. |

Status codes and bodies are described in [Error codes](/docs/reference/error-codes).

## Rules that hold in every case

1. **Never work around a limit.** Do not retry a refused action through a different path, a different credential, a different agent or a smaller amount. A limit that can be sidestepped by trying harder is not a limit, and the attempt is recorded.
2. **Re-read what you are allowed to do after getting a new token.** A revoked token usually means your policy changed. Do not assume the next step of your plan is still permitted.
3. **One refresh, one retry.** If the retry also fails, stop that step. A loop against a `401` or `403` looks like an attack in the audit log.
4. **Waiting for approval is not failure.** The request that will run is the one the human saw, so there is nothing to resend. Keep doing other work, or stop and say you are waiting. If the approval is denied, treat it as final.
5. **Say what happened in plain words.** Tell the user which action was refused, the reason the API gave, and what you finished before it. Do not describe a refusal as an error on your side.
6. **Drop what you were holding.** If you read a secret earlier in the task and access is then revoked, stop using the value and do not write it anywhere.

## Make the task safe to stop

Access can be withdrawn between any two steps, so build the work to survive that.

- **Checkpoint before each privileged step.** Record what is done and what is next, so that a human or another agent can pick the task up.
- **Use an idempotency key on every transaction.** If you are cut off mid-request and resume later, a repeat with the same key is refused with `409` and nothing is sent twice.
- **Put reversible steps first.** Gather, validate and simulate before anything that moves money or changes someone else's system.
- **Ask for the narrowest thing.** Prefer having 1Claw make a call or sign a transaction to reading a credential. There is then nothing in your memory to clean up when access changes.

## For people building agents

- Put the table above in the agent's instructions. Models follow it more reliably than they infer it.
- Alert on repeated `policy.denied` events from one agent. See [Send audit events to a SIEM](/docs/guides/siem-export).
- Changing an agent's policy revokes its active tokens, and deactivating it stops new ones, so both are safe to use on a running agent. See [Zero trust](/docs/security/zero-trust).
- How these controls fit the wider picture: [Threat model](/docs/security/threat-model).
