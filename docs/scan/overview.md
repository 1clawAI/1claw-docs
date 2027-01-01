---
title: 1Claw Scan
description: Find vulnerable dependencies, insecure code, committed secrets and risky workflows in the GitHub repositories your agents run. Claude reviews each finding and a person decides. Beta.
sidebar_position: 1
---

# 1Claw Scan (beta)

1Claw Scan reads your GitHub repositories for security problems — vulnerable
dependencies, insecure code, committed secrets and risky workflows — and has
Claude review each finding so you can start with the ones that are real. Because
repositories in 1Claw are linked to the agents that run them, each finding shows
**which agent it puts at risk**.

:::info Beta
1Claw Scan is in beta. [Start free](https://1claw.co/login) or read the
[product overview](https://1claw.co/scan).
:::

## What it checks

| Area | What it finds |
| --- | --- |
| **Dependencies** | Known vulnerabilities, re-checked every day against new advisories even when nobody pushes. |
| **Code** | Insecure patterns across ~12 languages and formats, TypeScript to Terraform. |
| **Secrets** | Committed credentials, tested against the issuer to see whether they still work. |
| **Workflows & infrastructure** | GitHub Actions mistakes, over-broad permissions, Dockerfile and infrastructure-as-code misconfigurations. |
| **Reachability** | Whether your code imports the vulnerable package and, in JavaScript and TypeScript, calls the affected function — so an unreachable CVE is ranked down. |
| **Licenses & end of life** | Copyleft and non-commercial licenses, outdated runtimes and base images, and an SBOM you can export. |

## A second read before it reaches you

Claude looks at each finding in context and returns a verdict with a reason.
Criticals and highs are reviewed one at a time.

| Verdict | What it means |
| --- | --- |
| **Real** | Goes to the top, with a fix-by date. |
| **False alarm** | Stays visible, marked with why. |
| **Accepted** | Reopens on its review date, or when a fix ships. |
| **Unsure** | Left for you to decide. |

The verdict is **advice**. A person still confirms or dismisses, and nothing is
hidden from the list. A Claude "false positive" never hides a finding on its own,
and secret findings always need a human verdict.

## Private repositories

Private repositories can be scanned inside a hardware enclave (AMD SEV
Confidential Space). The App key that reads the repo is released only to the
attested scanner image, so neither the 1Claw API nor 1Claw staff can mint a token
for a private repo. Each run keeps the attestation that proves it ran in the
enclave, and **Scan stores findings, not code snippets** — findings link to the
exact line on GitHub instead.

## Where results show up

- **Dashboard** — the Code Scan workspace: repositories, findings, verdicts, runs.
- **Pull requests** — a comment on the change, with the new findings and reasons.
  Turn on **Suggest fixes** for a repository (off by default) and a dependency
  finding with a known safe version arrives as a one-click GitHub suggestion you
  can commit from the pull request.
- **Your coding agent** — over MCP at `scan.1claw.co/mcp` (`list_repos`,
  `list_findings`, `get_finding`, `scan_repo`, `set_verdict`).

Dependency upgrades and suggested patches arrive as a single pull request, from a
separate app you opt into.

## Getting started

1. [Start free](https://1claw.co/login) and open **Code Scan**.
2. **Connect GitHub** and install the 1Claw Scan app on your organization, picking
   the repositories to scan.
3. Scan on demand, on push, or on a schedule. Findings appear in the dashboard, on
   the pull request, and over MCP.

See also: [RedClaw](../redclaw/overview.md) for active red-team testing of the AI
agents themselves.
