# P08-T01 — Day 01 manager verification (review pending)

Bundle: courses/en/pre-a1/001/ (content and assessment version 1). One reading objective: EN-PREA1-LETTERS-1. Five documents; 17 instructional sections, 11 guided practice items, 14 independent assessment items, two bounded AI prompts. No prior targets on day one. Prompt runtime must supply trusted session snapshot; no fabricated report or mastery.

Exact read-back bundle Git blobs:
- lesson.json: da1ef8d3e52b8008085e5969adec16afd53177ce
- content.json: 496d9af435f6afe1692b9c15a3bfee2ad2618225
- practice.json: 2aaf84190928df82d3c884dc6740cf59100f8bf6
- assessment.json: e9036c8a40b4bff6e92b54de7806704919da8ff4
- prompts.json: 95a8a92f93fc4f52b2aa9e4e9b37d015f0453212

Manager executed the pinned contract validators and Curriculum Auditor in V8; structural_pass=true for one bundle. 81 checks passed, including answer key correspondence, A–G scope, unique options, all seven letters assessed, two typed-response questions and 12/14 minimum for provisional 85%. Practice keys: a, B, c, D, e, F, g, d, F, c, A. Assessment keys: d, C, b, F, g, B, a, D, e, G, f, c, E, g. Typed answers must preserve uppercase/lowercase in future scorer. Exact repeated practice/test stimuli rejected; equivalent difficulty and pedagogical novelty still need educational review. The known EXIT_COVERAGE_GAP for lesson 020 is unrelated to this first lesson and remains open.

Independent educational review of exact bundle still REQUIRED by P08 AC2. Manager's structural/answer checks do not fulfill it. GitHub quality workflow pending; custom core/schema/auditor tests not wired into existing CI. No deployed learner UI or actual AI session/report import verified. No real learner data.
