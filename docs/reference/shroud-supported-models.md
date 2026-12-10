---
title: Shroud supported models
description: Model IDs allowed per LLM provider in Shroud, aligned with server config. Use these strings in the request body or X-Shroud-Model.
sidebar_label: Shroud models
sidebar_position: 2
tags: [shroud, reference]
---

# Shroud supported models

Shroud validates the `model` field (JSON body and/or `X-Shroud-Model`) against an **allowlist per provider**. The lists below match the deployed Shroud configuration in the monorepo:

`shroud/config/providers/<provider>.toml` → `[provider.models].allowed`

If you add or rename models in production, update those TOML files first, then refresh this page.

---

## How to use these IDs

- Set **`X-Shroud-Provider`** to the provider name (see [Shroud guide](/docs/agents/shroud/overview#supported-providers)).
- Pass the model as **`model` in the JSON body** (OpenAI-style chat) or **`X-Shroud-Model`**, using the exact strings in the tables below.
- For **`google`** / **`gemini`**, IDs are the short Gemini model names (e.g. `gemini-2.5-pro`).
- For **`openrouter`**, the allowlist is empty in config, meaning **any OpenRouter model slug** is accepted (e.g. `anthropic/claude-sonnet-4.6`). OpenRouter’s catalog is authoritative.

---

## OpenAI (`X-Shroud-Provider: openai`) {#openai-models}

| Model ID |
|----------|
| `gpt-6.2-astra` |
| `gpt-6.2-sol` |
| `gpt-6.1-sol` |
| `gpt-6.1-terra` |
| `gpt-6-astra` |
| `gpt-6-sol` |
| `gpt-6-luna` |
| `gpt-5.6-sol` |
| `gpt-5.6-terra` |
| `gpt-5.6-luna` |
| `gpt-5.5` |
| `gpt-5.4` |
| `gpt-5.4-mini` |
| `gpt-5.4-nano` |
| `gpt-5.2` |
| `gpt-5.1` |
| `gpt-5` |
| `gpt-5-mini` |
| `gpt-5-nano` |
| `gpt-4o` |
| `gpt-4o-mini` |
| `gpt-4.1` |
| `gpt-4.1-mini` |
| `o3` |
| `o3-pro` |

---

## Anthropic (`X-Shroud-Provider: anthropic`) {#anthropic-models}

| Model ID |
|----------|
| `claude-fable-5-2` |
| `claude-fable-5-1` |
| `claude-fable-5` |
| `claude-opus-5-5` |
| `claude-opus-5` |
| `claude-opus-4-8` |
| `claude-opus-4-7` |
| `claude-opus-4-6` |
| `claude-sonnet-5-5` |
| `claude-sonnet-5` |
| `claude-sonnet-4-6` |
| `claude-sonnet-4-5-20250929` |
| `claude-haiku-5-5` |
| `claude-haiku-4-5` |
| `claude-haiku-4-5-20251001` |

---

## Google Gemini (`X-Shroud-Provider: google` or `gemini`) {#google-gemini-models}

| Model ID | Notes |
|----------|--------|
| `gemini-4-carbon` | |
| `gemini-4-argon` | |
| `gemini-4-neon` | |
| `gemini-4-hydrogen` | |
| `gemini-3.8-flash` | |
| `gemini-3.6-flash` | |
| `gemini-3.5-flash-lite` | |
| `gemini-3.1-flash-lite` | |
| `gemini-2.5-pro` | |
| `gemini-2.5-flash` | Default called out in Shroud provider config comments |
| `gemini-2.5-flash-lite` | |

---

## Mistral (`X-Shroud-Provider: mistral`) {#mistral-models}

| Model ID |
|----------|
| `mistral-large-latest` |
| `mistral-medium-latest` |
| `mistral-small-latest` |
| `codestral-latest` |

---

## Cohere (`X-Shroud-Provider: cohere`) {#cohere-models}

| Model ID |
|----------|
| `command-a-plus-05-2026` |
| `command-a-03-2025` |

---

## OpenRouter (`X-Shroud-Provider: openrouter`) {#openrouter-models}

OpenRouter is itself a model routing gateway — it maintains its own catalog of available models and handles model resolution and validation on its backend. Because of this, Shroud’s config uses an **empty** allowlist for OpenRouter: there is no static list to maintain on the Shroud side. Any model slug that OpenRouter supports is accepted (for example `openai/gpt-4o`, `anthropic/claude-sonnet-4`, `google/gemini-2.5-pro`). See [OpenRouter models](https://openrouter.ai/models) for the full catalog.

---

## Darkbloom (`X-Shroud-Provider: darkbloom`) {#darkbloom-models}

[Darkbloom](https://darkbloom.dev) (an Eigen Labs project) routes inference to hardware-attested Apple Silicon providers with end-to-end encryption. It exposes an OpenAI-compatible API. Shroud's config uses an **empty** allowlist — any model available on Darkbloom is accepted. Check their `/v1/models` endpoint for real-time availability.

---

## Venice (`X-Shroud-Provider: venice`) {#venice-models}

[Venice AI](https://venice.ai) provides privacy-focused inference with no data retention. It exposes an OpenAI-compatible API. Shroud's config uses an **empty** allowlist — any model slug Venice supports is accepted (e.g. `claude-opus-4-8`, `grok-4-3`, `kimi-k2-6`). Check their `/api/v1/models` endpoint for available models.

---

## Pearl (`X-Shroud-Provider: pearl`) {#pearl-models}

[Pearl](https://platform.pearlresearch.ai) serves open models through an OpenAI-compatible API. Unlike the empty-allowlist providers above, Pearl's callable set is **exactly Pearl's current catalog**: 1Claw syncs Pearl's `/v1/models` every hour, and a model that is not in the last successful sync is refused with 404. Use the id as Pearl publishes it, slash included:

| Model id |
|---|
| `deepseek-ai/DeepSeek-V4-Pro-0813` |
| `deepseek-ai/DeepSeek-V4.1-Flash` |
| `deepseek-ai/DeepSeek-V4.1-Flash-1017` |
| `Qwen/Qwen3.8-27B` (Pearl retires it on 2026-12-17; use `tencent/Hy4-flash`) |
| `tencent/Hy4-flash` |
| `zai-org/GLM-5.3` |
| `zai-org/GLM-5.3-Flash` |

This list changes when Pearl's catalog does. `GET https://shroud.1claw.co/v1/models?provider=pearl` returns the live list with prices. JSON mode, tools and image input follow each model's published capabilities (400 before Pearl is called when a model lacks one). Keys, billing and managed mode: [Shroud: Pearl](/docs/agents/shroud/overview#pearl).

---

## Bankr LLM Gateway (`X-Shroud-Provider: bankr`) {#bankr-models}

[Bankr LLM Gateway](https://docs.bankr.bot/llm-gateway/overview/) is a unified interface for frontier models (Claude, Gemini, GPT, Grok, and more) with cost tracking and flexible payment (LLM credits, launch fees, or wallet balance). It exposes OpenAI-compatible `/v1/chat/completions` and Anthropic-compatible `/v1/messages` at `https://llm.bankr.bot`. Authenticate with your Bankr API key (`bk_...`) via the `X-API-Key` header.

Shroud's config uses an **empty** allowlist — any model slug Bankr supports is accepted (e.g. `claude-opus-4.6`, `gemini-2.5-flash`, `gpt-5.5`). Check Bankr's `/v1/models` endpoint or [supported models](https://docs.bankr.bot/llm-gateway/supported-models) for the live catalog.

Store your LLM Gateway key at `providers/bankr/api-key` in the vault (or pass `X-Shroud-Api-Key`). The key must have **LLM Gateway** enabled at [bankr.bot/api](https://bankr.bot/api).

---

## LLM Token Billing (Stripe AI Gateway)

When your org has [LLM Token Billing](/docs/guides/billing-and-usage#llm-token-billing-optional-add-on) enabled, Shroud can route traffic through the Stripe AI Gateway instead of your provider API key. You still send the same **`X-Shroud-Provider`** (`openai`, `anthropic`, `google`, `mistral`, `cohere`, etc.).

Shroud rewrites the request body so Stripe receives **`provider/model`** (e.g. `openai/gpt-5.1`, `google/gemini-2.5-pro`) when the body’s `model` has no `/`. If you already pass a qualified id (contains `/`), it is left unchanged.

Token Billing can only route models that Stripe's AI Gateway carries, which is a subset of the tables above. As of November 2026 that includes GPT-5.4, 5.2 and 5.1, Claude Sonnet 4.6, Opus 4.6 and Haiku 4.5, and Gemini 2.5 and 3.1 previews, but not yet GPT-6.x, Claude 5.x or Gemini 4; use your own provider key for those. The dashboard's model picker shows the live Stripe catalog in Token Billing mode.

For the GPT-5 and GPT-6 families and the o-series, OpenAI rejects `max_tokens`; Shroud renames it to `max_completion_tokens` for those models, so older clients keep working.

---

## Policy allowlists (`shroud_config`)

Per-agent **`allowed_models`** / **`denied_models`** in `shroud_config` should use the **same strings** you send in requests (after any Stripe rewrite, the logical model is still the one you chose in your client). See [Shroud — per-agent configuration](/docs/agents/shroud/overview#per-agent-configuration-shroud_config).

---

## Errors

If the model is not allowed for that provider, Shroud returns an error indicating the model is not permitted on that provider. Use an ID from the tables above (or a valid OpenRouter slug when using OpenRouter).
