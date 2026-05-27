# Artifacts

Store generated analysis reports, schemas, parsing guides, guardrails,
examples, and roadmap documents for this workflow here.

Do not store runnable parser modules, complete scripts, SQL, DDL, or
migration files here. They belong outside the DMP workflow.

## Suggested read order

1. `file-analysis-report.md` — format, patterns, anomalies, and confidence
2. `data-schema.md` — formal structures and field definitions
3. `parsing-strategy-guide.md` — recommended architecture and parse steps
4. `best-practices-and-guardrails.md` — safety, validation, and maintainability rules
5. `examples.md` — non-production examples only, in the chosen language
6. `dos-and-donts.md` — implementation guidance and anti-patterns
7. `edge-cases-and-risk-matrix.md` — pitfalls, risks, and mitigations
8. `implementation-roadmap.md` — build order, checkpoints, and validation milestones
9. `implementation-prompt.md` — reusable prompt for a separate parser implementation phase

## Example policy

- Use the user-requested language for examples.
- If no language was requested, default to Python and say so explicitly.
- Mark every snippet as illustrative and non-production.
