# Next Step

Run `/dmp-model`.

## What to do now

1. Read `context.md`, `decisions.md`, `searches.md`, and the artifacts in `artifacts/`.
2. Define the provisional schema and data model for each record type.
3. Produce an entity list and join map (ticket-level hierarchy, office groupings).
4. Define canonical rules for field parsing, normalization, and type mapping.
5. Write a data dictionary covering all fields across all record types.
6. Write `artifacts/data-schema.md`.
7. Write `artifacts/parsing-strategy-guide.md`.
8. Write `artifacts/best-practices-and-guardrails.md`.
9. Write `artifacts/examples.md` (TypeScript, illustrative only).
10. Write `artifacts/dos-and-donts.md`.
11. Write `artifacts/edge-cases-and-risk-matrix.md`.
12. Write `artifacts/implementation-roadmap.md`.
13. Write `artifacts/implementation-prompt.md`.
14. Define drift detection, schema versioning, and validation rules.
15. Hand off to `/dmp-guard`.

## Handoff note

Discovery is complete. The full corpus has been inventoried and profiled:

- **327 files**, 4.13M rows, ~570 MB total
- **13 record types** with function code variants, all 137-char fixed-width
- Hierarchical ticket structure: header → ticket → fare → payment → misc
- ASCII, CRLF, no BOM
- Source catalog and file analysis report are in `artifacts/`

The next agent should model each record type's fields with positional offsets,
define entities and relationships, and write the full schema and parsing guide.
