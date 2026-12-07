---
name: gokaku-growth
description: Product, design and growth judgment for gokaku.me. Use before deciding what to build next, designing or redesigning a page, writing marketing or pricing copy, changing the free/paid split, or reviewing whether a change improved sign-ups, activation, retention or revenue.
---

# gokaku growth and product

gokaku.me is a multi-exam practice site that starts with JLPT. Growth comes from search traffic that turns into a study habit, and a habit that turns into a pass purchase before the exam date. Every decision should move one of these numbers, and the change should say which one.

## Who we serve, in order

1. English-speaking learners (largest group, highest willingness to pay). They search in English: "JLPT N3 practice test", "JLPT N2 mock exam", "JLPT listening practice".
2. Learners in Japan, often in the Japanese UI, preparing alongside work.
3. Chinese-speaking learners, who know kanji and lose points on listening.
4. Vietnamese learners, price-sensitive, often preparing for work visas (N4 for 特定技能).

Design and copy for the first group first, then check the other three locales still read naturally.

## The funnel and its numbers

| Stage | Event | What moves it |
| --- | --- | --- |
| Acquire | landing from search | keyword-first titles per locale, level pages, scoring and date pages, FAQ JSON-LD, fast mobile pages |
| Activate | first question answered within the first visit | a question visible above the fold, no login wall, instant feedback |
| Habit | answers on 3 different days in 7 | mistakes notebook, daily card, exam countdown, short sessions |
| Measure | first mock finished | free set 01 per level, one free exam-mode run per level |
| Convert | pass purchased | the gap shown by the result page: weak question types, sets 02 and 03, unlimited exam mode |
| Retain | return after purchase until exam day | countdown, mistakes review, new sets |

Before building, name the stage and the metric. After shipping, compare the metric over the same weekday window before and after, and say if the sample is too small to conclude.

## Free and paid

- Free builds the habit: all practice, study mode, mistakes, set 01 of every level, one exam-mode run per level.
- Paid measures readiness: sets 02 and 03, unlimited exam mode, the per-type weakness breakdown.
- Never lock content a first-time visitor needs to judge quality. Lock depth, not the first taste.
- Prices live only in Stripe. Changing a price, a plan or a free quota is the owner's decision; propose with data, do not ship.

## Design taste

- Mobile first, one primary action per screen, large touch targets, readable Japanese with ruby.
- Use the theme variables and the zen / pop / arcade themes; never a one-theme color.
- Show the product, not adjectives: a real question, a real result breakdown, a real countdown.
- Empty states teach the next step; new users never see a wall of zeros.
- Remove before adding. A page that does one job well beats a dashboard of widgets.
- Use the `frontend-design` skill when building or restyling a page, and check every locale at 390px width.

## Content is the moat

- Original questions only, written and reviewed by `docs/CONTENT_RULES.md`, mocks that match the official composition, blind-reviewed keys.
- Free audio from the Google TTS pipeline makes listening practice cheap to scale; listening is where learners lose most points.

## Growth loops worth building, in order of expected impact

1. Search pages per level and per question type with a live sample question and a link into practice.
2. Result share card after a mock (score and weakest type, no answers), linking back to the same free set.
3. Exam-date reminders by email for signed-in users (needs consent and the owner's approval of sending).
4. Spaced review of missed vocabulary and grammar.

## Checklist for any change

1. Stage and metric named.
2. Works without login where the free split says it should.
3. All four locales, all three themes, phone width.
4. No invented business rules, prices or exam facts; sources cited for exam facts.
5. How we will know it worked, and when we will look.
