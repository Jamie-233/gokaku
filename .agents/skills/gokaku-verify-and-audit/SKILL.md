---
name: gokaku-verify-and-audit
description: >-
  Run the full quality, security, i18n, theme, and production-build audit for gokaku.me
  and fix discovered issues iteratively. Use when finishing a feature, auditing UI/UX
  regressions, verifying multi-locale and multi-theme changes, or running scheduled
  self-checks on this repository.
---

# gokaku.me Verify and Audit Runbook

Execute this checklist in order whenever auditing or finalizing changes in `gokaku.me`. Fix any failure before moving to the next gate.

## 1. Hygiene and Guardrail Check

1. Verify zero code comments exist in modified or added code files under `src/`, `scripts/`, and `e2e/` (`//`, `/*`, `*/`).
2. Verify no hardcoded user-facing copy was introduced in components; all UI strings must live in `messages/{en,ja,zh,vi}.json`.
3. Verify new UI components use semantic theme variables (`--surface-*`, `--text-*`, `--border-*`) so `zen`, `pop`, and `arcade` themes all maintain legible contrast.
4. Verify no copyrighted official or commercial exam questions (including past JLPT papers) are committed into `content/` or imported into production.

## 2. Automated Test and Validation Gates

Run the full check suite:

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm validate:content
```

- `pnpm test` validates 4-locale message key parity (`en`, `ja`, `zh`, `vi`), `hasAccess()` / domain scoring, Stripe webhook signature & idempotency, theme registry, and PGlite RLS policies.
- If a bug is discovered during audit, add a minimal reproducing unit test before applying the fix.

## 3. Production Build Verification

Always pass `NODE_ENV=production` to avoid failures when the shell defaults to `NODE_ENV=development`:

```bash
NODE_ENV=production pnpm build
```

Confirm all locale static routes (`/en`, `/ja`, `/zh`, `/vi`) and dynamic routes (`/pricing`, `/account`, `/mistakes`, `/api/stripe/webhook`) compile without warnings or errors.

## 4. Live Route Smoke Check (When Dev Server Is Running)

If a local dev server is active (for example on `http://localhost:3000` or `http://localhost:3311`), verify HTTP 200 and zero console/page errors on:
- `/`, `/ja`, `/zh`, `/vi`
- `/pricing`, `/ja/pricing`
- `/account`, `/mistakes`

If E2E credentials/environment are available, run `pnpm test:e2e`.
