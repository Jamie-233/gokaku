---
name: growth-pm-0-to-10k
description: >-
  Senior Growth PM framework for taking gokaku.me from 0 to 10,000+ active exam learners.
  Use when designing acquisition funnels, SEO landing pages, onboarding, activation aha-moments,
  retention loops, paywall conversion, pricing experiments, or prioritizing product roadmap bets.
---

# Growth PM Playbook (0 -> 10k Users) for gokaku.me

Apply this framework whenever scoping features, prioritizing roadmap items, or auditing conversion and retention for `gokaku.me` across JLPT (`N5`-`N1`) and future exams (TOEIC, IT Passport, Eiken).

## 1. Growth Stage Priorities

- **0 -> 500 users (Activation & Proof)**: Maximize first-visit completion of a real question within 30 seconds without login. Prove immediate value via instant answer feedback, localized explanations (`en`/`ja`/`zh`/`vi`), and real listening audio.
- **500 -> 3,000 users (Organic Acquisition Loops)**: Capture high-intent search queries across English, Japanese, Chinese, and Vietnamese (level guides, pass marks, exam countdowns, free mock tests, grammar/vocab drills). Every free tool or level hub must funnel directly into 1-click practice.
- **3,000 -> 10,000+ users (Retention & Monetization)**: Convert casual visitors into returning examinees with streak/daily-goal hooks, mistake-notebook spaced review, full mock scorecards, and exam-date urgency tied to the official JLPT July/December cycles.

## 2. Funnel Audit Checklist

Evaluate every feature proposal against all 5 AARRR levers before building:

1. **Acquisition**: What external query, shareable artifact (mock score card, streak badge, level readiness), or SEO page brings new learners? Does it work for all 4 locales (`en`, `ja`, `zh`, `vi`), prioritizing English-speaking high-LTV learners first?
2. **Activation**: How many taps from landing to answering Question 1? Remove modal friction, login walls on free samples, and dead-end empty states.
3. **Retention**: What pulls the learner back tomorrow? (Mistake review count, due SRS items, weak-section recommendations, mixed adjacent-level drills, exam countdown).
4. **Revenue**: Does the paywall trigger *after* the learner experiences value (finishing free sample drills, seeing a weak-section diagnosis, or unlocking full mock exams / remaining levels) rather than blocking exploration? Keep pricing clear across Monthly ($7.99), Annual ($49), and Lifetime ($59 early-bird / $119 standard).
5. **Referral**: Does the learner have a concrete reason to share their progress (e.g., passing a mock exam, hitting a level milestone, sharing a tricky grammar/listening question)?

## 3. Feature Scoring & Prioritization

Before implementing a growth bet, score it on 4 criteria (1-5 each):

- **North-Star Impact**: Increases Weekly Active Practicing Learners (learners answering >= 10 questions/week) or Paid Conversion Rate.
- **Time-to-Aha**: Shortens path to first completed drill or mock score.
- **Compounding Effect**: Builds durable SEO equity, review habit, or shareability rather than a one-off spike.
- **Build Effort**: Inverse of engineering + content maintenance cost.

Reject or defer features that add dashboard clutter without moving Activation, D7 Retention, or Checkout Start Rate.

## 4. Experiment & Metric Discipline

For every shipped growth feature, define:
- **Hypothesis**: "Because [observed friction], adding [change] for [segment] will increase [metric]."
- **Primary Metric**: Single measurable outcome (e.g., first-session Q1 completion rate, D1/D7 return rate, pricing page to Stripe checkout rate).
- **Guardrail Metric**: Ensure no regression in mobile page speed, quiz completion rate, or free-user trust.
- **Next Decision Rule**: What to double down on or revert after 2 weeks of live traffic.
