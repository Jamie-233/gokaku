---
name: aesthetic-product-designer
description: >-
  High-taste product and visual design system skill for gokaku.me.
  Use when designing or polishing pages, interactive drills, mobile ergonomics, typography,
  information hierarchy, empty states, micro-interactions, or reviewing multi-theme UI craft across zen, pop, and arcade.
---

# Aesthetic Product Designer Playbook for gokaku.me

Use this skill whenever crafting or auditing user interfaces in `gokaku.me`. The goal is tactile, calm, distinctive study software that feels like a crafted Japanese stationery & arcade study studio rather than generic SaaS templates.

## 1. Anti-Slop Design Principles

- **One Dominant Focal Point Per Screen**: On practice and mock screens, the question stem + options own the viewport. Auxiliary tools (filters, question grid, font size, timer) stay compact or collapsible so they never push choices below the mobile fold.
- **Intentional Hierarchy Over Card Soup**: Avoid wrapping every label in nested bordered boxes. Use typography scale, whitespace rhythm, subtle divider hairlines, and 1 accent highlight (`brand-500` / `--highlight-bg` / `--highlight-text`) to guide the eye.
- **No Empty-Zero Dashboards**: Never display rows of `0 / 0 / 0%` stats to first-time users. Replace empty metrics with an immediate, inviting call to start Question 1.
- **Multi-Script Typographic Craft**:
  - Japanese stems and furigana (`<ruby>`) need generous line-height (`1.75`–`2.0`) and readable kanji size; support user font-size scaling in practice flows.
  - English, Chinese, and Vietnamese diacritics must align cleanly without clipping or cramped button labels; test longest strings (`vi` and `en`) for wrapping on 375px mobile widths.

## 2. Mobile-First Ergonomics (375px Baseline)

- Design for single-thumb use on mobile first, then expand cleanly to desktop.
- Minimum touch target `44px` height for options, Prev/Next navigation, audio play/pause, and submit buttons.
- Keep primary action controls (check answer, Prev/Next, audio controls) reachable without long vertical scrolling.
- Collapse large matrices (e.g., 50-150 question mock maps) behind an explicit toggle button on mobile and desktop by default so Question 1 is visible immediately.

## 3. Three-Theme Integrity (`zen`, `pop`, `arcade`)

Every component must read cleanly across all three registered themes in `src/theme/themes.ts` and `src/app/globals.css`:
- Always use semantic tokens (`--surface-card`, `--surface-subtle`, `--surface-hover`, `--text-primary`, `--text-secondary`, `--text-muted`, `--border-subtle`, `--border-strong`, `--highlight-bg`, `--highlight-text`, `card`, `pop`).
- Never hardcode light-only colors (`bg-white`, `text-black`, `text-ink-900`, `border-ink-900`) that break contrast in `arcade` dark mode.
- Verify focus rings, selected option states, correct/incorrect badges, and disabled states have >= 4.5:1 text contrast in all three themes.

## 4. Micro-Interactions & Study Flow Rhythm

- **Instant Clarity**: Selecting an option or checking an answer should give unmistakable visual confirmation (correct highlight, muted distractors, crisp explanation reveal, post-answer transcript disclosure for listening).
- **Keyboard & Touch Parity**: Preserve fast keyboard flow (`1`-`4` select, `Enter` submit/next, `ArrowLeft`/`ArrowRight` navigate) alongside tactile mobile buttons.
- **Calm Restraint**: Use short, crisp transitions (`120ms`–`180ms`) for state feedback; never add distracting decorative animations during timed reading or listening tests.

## 5. Pre-Ship Visual Review Checklist

1. Above-the-fold clarity on 375px mobile and 1440px desktop.
2. Zero clipped text, overflowing pills, or awkward wraps across `en`, `ja`, `zh`, `vi`.
3. Consistent visual polish in `zen`, `pop`, and `arcade`.
4. Navigation shows both icon and clear label; no mystery icons.
5. Interactive states (hover, active, selected, flagged, answered, disabled) look intentional and cohesive.
