# Parser Extension Instructions

Use this instruction file when you want to implement parsers for the remaining BSP/SABRE file types in this repository, following the same process used for `xl`.

## Goal

Extend the current parser library so additional file types can be parsed with the same standards:

- strict TypeScript
- streaming processing only
- normalized JSON output
- per-file error log
- per-file event log
- parser-by-parser isolation
- no invented field structure when the source format is uncertain

## Current Codebase

The current implementation already provides the base architecture:

- `src/index.ts`: parser detection and orchestration
- `src/parsers/types.ts`: parser contract
- `src/parsers/xl_parser.ts`: reference implementation for one real file type
- `src/schemas/index.ts`: shared output interfaces and parse summary types
- `src/utils/index.ts`: streaming readers, writers, date helpers, field extraction helpers

Use the `xl` parser as the implementation reference, but do not assume other file types follow the same structure.

## Files To Extend

Target the remaining file types progressively, for example:

- `asr`
- `accb`
- `accb_nobill`
- `flown_vcr`
- `flown_vcr_exception`
- `xo_csv`
- `xo_summary`
- `emd_used`
- `emd_purge`
- `purge_vcr`
- `fee_coll`
- `fee_ovrd`
- `daily_exchcnt`
- `mthly_exchcnt`

Use `docs/BSP_SABRE_Files_Reference.md` as the first-level business reference only. It is not a full layout spec.

## Mandatory Constraints

- Language: strict TypeScript, no implicit `any`
- Processing: streaming line by line, never load the whole source file into memory
- Performance: suitable for several hundred thousand lines
- Independence: each parser must be self-contained and interchangeable
- Logging: each parser must write
  - parsed output file
  - ignored-line error log
  - processing event log
- Reliability: if a field position or meaning is not supported by the file sample and documentation, keep the raw block or mark it as TODO instead of inventing semantics
- Date handling: use `date-fns`
- File handling: use Bun.file()

## Required Workflow For Each New File Type

### 1. Inspect before coding

For the target file type:

- inspect real files under `files/<type>` or the relevant directory
- inspect the first lines, last lines, record prefixes, and line lengths
- determine whether the format is
  - fixed-width
  - CSV-like
  - mixed header/detail/trailer
  - single-record-type or multi-record-type
- confirm how the file type can be detected
  - by filename
  - by header
  - by both

Do not start with a schema guess.

### 2. Document the format at the top of the parser

At the top of the new parser file, write comments describing:

- source format type
- known record types
- line length if fixed
- field positions that are confirmed
- uncertain zones
- TODOs for parts not yet validated

This is mandatory.

### 3. Decide the normalized output shape

For each file type, decide whether the parser should output:

- one normalized object per ticket
- one normalized object per coupon
- one normalized object per accounting transaction

If the file does not contain enough data to fully populate the normalized target structure, do one of these:

- map only the high-confidence fields and keep raw blocks
- define a file-type-specific normalized record in `src/schemas/index.ts`
- explicitly note the normalization gap in comments and logs and in the parser comment

Do not force all file types into the `xl` record shape if the data model is materially different.

### 4. Implement a dedicated parser module

Create a new file under `src/parsers/`, for example:

- `src/parsers/asr_parser.ts`
- `src/parsers/accb_parser.ts`

Each parser must implement the `ParserModule` contract from `src/parsers/types.ts`:

- `parserId`
- `matchesFileName`
- `matchesHeader`
- `parse`

### 5. Reuse shared utilities

Prefer using existing shared helpers from `src/utils/index.ts`:

- line reader
- JSON array writer
- JSON lines writer
- event logger
- field extraction
- whitespace normalization
- date parsing
- numeric parsing

If new helpers are needed, add them to `src/utils/index.ts` only when they are broadly reusable.

### 6. Update schemas carefully

Add or extend interfaces in `src/schemas/index.ts` only when justified by the source structure.

Prefer:

- shared sub-types for reusable concepts
- file-type-specific interfaces where the source format is materially different

Avoid:

- huge generic interfaces with many meaningless nullable fields
- pretending different source files represent the same business entity when they do not

### 7. Register the parser

Update `src/index.ts` so the new parser can be discovered:

- by filename pattern
- by header fallback when needed

Detection must be deterministic and cheap.

### 8. Validate on real files

For each new parser:

- run `bun run typecheck`
- run the parser against at least one real input file
- inspect generated output JSON
- inspect generated error log
- inspect generated event log
- compare parsed counts to file trailer or expected counts when such controls exist

## Output Rules

For each input file, produce:

- `output/<source-file>.json`
- `logs/<source-file>.errors.jsonl`
- `logs/<source-file>.events.jsonl`

The error log must contain:

- line number
- record type if available
- reason
- truncated source content

The event log should contain:

- parser start
- header detection
- trailer detection
- warning events for partial parsing
- completion summary

## Quality Rules

### Acceptable

- parsing only high-confidence fields
- leaving uncertain sections as raw normalized text blocks
- emitting warnings for variant structures
- adding TODO comments for unresolved format parts

### Not acceptable

- inventing field meanings with no evidence
- loading the full source file into memory during parsing
- coupling parsers tightly to one another
- mixing file-specific business logic into `src/index.ts`
- bypassing type safety with implicit `any`

## Suggested Process Per File Type

Use this checklist for each new format:

1. Read `docs/BSP_SABRE_Files_Reference.md`
2. Inspect 2-5 real sample files and understand it
3. Determine file detection rules
4. Determine line structure and record types
5. Add schema updates if needed
6. Implement parser with top-of-file structural comments
7. Register parser in `src/index.ts`
8. Typecheck
9. Run on one real file
10. Inspect output and logs
11. Refine only confirmed fields

## Example Prompt To Reuse

You can reuse this prompt for each additional file type:

```text
Implement the parser for file type  in this repository.

Constraints:
- strict TypeScript
- streaming only
- use the current parser architecture already in src/
- use date-fns for date parsing
- write output JSON, error log, and event log
- do not invent uncertain field mappings

Steps:
1. Inspect real sample files for <TYPE>
2. Infer only high-confidence record structure
3. Document the structure in comments at the top of the parser file
4. Add or update schemas only if justified
5. Implement and register the parser
6. Typecheck and run it on a real file
7. Summarize known limitations explicitly
```

## Expected Deliverable For Each New Parser

- one parser module under `src/parsers/`
- any justified schema updates under `src/schemas/index.ts`
- any justified shared utility updates under `src/utils/index.ts`
- parser registration in `src/index.ts`
- successful typecheck
- successful run on at least one real sample file
- explicit note of unresolved layout ambiguity
