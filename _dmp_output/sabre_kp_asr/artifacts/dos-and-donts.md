# Dos and Don'ts

## DO

- **DO** treat record type + function code as the primary classifier. The same 3-char prefix with different function codes means different layouts.
- **DO** use a layout-driven approach. Keep field definitions as config data, not procedural code.
- **DO** validate every line length before parsing. Non-137-char lines should be quarantined.
- **DO** strip trailing spaces from all fields. The format right-pads everything.
- **DO** parse monetary values as integers in smallest currency unit, then divide by 100.
- **DO** expect the full set of 13 record types in every file. Missing types are anomalies worth logging.
- **DO** assume CRLF line endings. If a file uses LF only, handle gracefully.
- **DO** stream-process files line by line. The largest file is 3 MB, but the full corpus is 570 MB.
- **DO** log quarantined records with enough context to debug (file name, line number, raw line, reason).
- **DO** build the parser to be tolerant of unknown function codes — log and continue with a generic layout.
- **DO** compute and store file hashes to detect source drift.

## DON'T

- **DON'T** hard-code field positions in procedural code. A change in one record type's layout will require a code change.
- **DON'T** assume all monetary fields have a `{` terminator. BOT_00 uses `+` and some fields have suffix letters like `F` or `H`.
- **DON'T** treat sequence numbers as stable identifiers across files. They reset with each file.
- **DON'T** skip validation because the format looks consistent. Anomalies exist (date gaps, varying timestamps, file size outliers).
- **DON'T** parse monetary values as floats. Use integer arithmetic (cents) to avoid floating-point rounding errors.
- **DON'T** silently truncate or modify data. If a field can't be parsed, preserve the raw value in the output.
- **DON'T** assume all BOH/BOT pairs have matching function codes. Verify and log mismatches.
- **DON'T** emit runnable parser code in the DMP workflow artifacts. These artifacts are design handoffs only.
- **DON'T** forget to handle the passenger name variant of BAR records — it has a completely different layout from the accounting variant.
- **DON'T** assume the data is clean. Some ZAR2 amounts exceed expected ranges, some dates have strange formatting.
