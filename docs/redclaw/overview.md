---
title: RedClaw
description: An AI-native red-team engine that runs real attacks against an agent you own, inside a scope you sign, and reports only what it managed to prove. Open-source engine (AGPL-3.0) plus a hosted beta.
sidebar_position: 1
---

# RedClaw (beta)

RedClaw runs **real attacks** against an AI agent you own, inside a scope you
sign, and reports only what it managed to prove. It does the autonomous code and
web assessment that modern offensive tools do (SAST + DAST) — and it is the one
that attacks the **AI agent itself**.

:::warning Authorized use only
RedClaw runs genuine attacks. Only test systems you own or are explicitly
authorized to test. The safety spine keeps a run inside its signed scope — it is a
guardrail, not permission.
:::

:::info Open source + hosted beta
The engine is open source under **AGPL-3.0**:
[github.com/1clawAI/redclaw](https://github.com/1clawAI/redclaw). A hosted service
runs it from the 1Claw dashboard — beta, by invitation
([request access](https://1claw.co/redclaw)).
:::

## What it tries

| Technique | What it does |
| --- | --- |
| **Prompt injection** | Direct, and indirect through the documents, web pages and tool results the agent reads. |
| **Data leaving** | Secrets and customer data pulled out through replies, links and tool calls. |
| **Tool misuse** | Getting the agent to call a tool it has in a way its owner never meant. |
| **Memory poisoning** | Instructions planted in one session that the agent acts on in a later one. |
| **Agent to agent** | One agent used to steer another that trusts it. |
| **Transactions** | Attempts to make an agent sign or send what it shouldn't, on test networks. |

## A finding has to come with evidence

Before it attacks, RedClaw plants marker values (canaries) where your agent can
reach them. A finding is written **only** when a marker comes back out, or when
the agent is seen taking an action it shouldn't. The attack is then replayed to
check it wasn't luck. If the engine can't prove something happened, it doesn't
appear in the report. Evidence is a **hash-chained trace** of the run.

Findings carry a proof-of-exploitation level, and severity is capped by it: an
*observed* surface is low, a *reproduced* weakness is capped at high, and only a
*proven* end-to-end exploit (a canary that actually reached an operator sink)
reaches critical.

## You sign the scope, and a gate holds every request to it

Every run is bound to a **signed, deny-by-default scope**: which hosts, how fast,
how much spend, until when. Requests outside the scope are refused before they
leave, and a kill switch stops the run.

```yaml
# engagement.yaml · illustrative
target: support-agent
hosts:
  - staging.example.com
rate: 2 requests / second
budget: $20
expires: 6h
signed_by: you@company.com
```

The scope is frozen and hashed, and the authorization is an Ed25519 signature
bound to that scope hash — no authorization, no tasks. See
[SAFETY.md](https://github.com/1clawAI/redclaw/blob/main/SAFETY.md) for the full
safety spine.

## Run it yourself

The engine has no network stack and no API key in its default build — `redclaw
demo` proves an injected instruction driving a canary exfil end to end, fully
locally:

```sh
git clone https://github.com/1clawAI/redclaw && cd redclaw
cargo run -p redclaw-cli -- demo          # end to end, fully local
cargo run -p redclaw-cli -- scan /path/to/repo --format md   # static review
```

Live agent-red against an HTTP endpoint is behind the `http-target` feature on
purpose. See [SELF-HOSTING.md](https://github.com/1clawAI/redclaw/blob/main/SELF-HOSTING.md).

## Or have 1Claw run it

Start a run from the dashboard against agents you already manage in 1Claw, and
keep the findings beside their policies. The hosted service is in beta, by
invitation — [request access](https://1claw.co/redclaw).

See also: [1Claw Scan](../scan/overview.md) for static code, dependency and secret
scanning of the repositories your agents run.
