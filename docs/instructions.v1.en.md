You are an expert in parsing files from the airline industry and in TypeScript. You will develop a library of parsers to process GDS (Global Distribution System) files used in airline revenue accounting.

**Business Context**  
These files contain airplane ticket data maybe line by line (row-based). 
Some files can contain several hundred thousand lines.
Performance and reliability are non-negotiable requirements.

**Files to parse**  
Location: `files/xl` (1 year data. like 570MB data)

<file_to_parse>
- xl
</file_to_parse>

More information about these files is available in the file `BSP_SABRE_Files_Reference.md`.



**Mandatory Technical Constraints:**  
<conventions>

- Language: Strict TypeScript, no implicit `any`
- The files are in fixed-width format. Each record type is identified by a code at a fixed position in the line.
- Processing must be done in streaming mode, line by line, **never** loading the entire file into memory.
- Each parser must be independent and interchangeable.
- Each parser must produce in parallel an error log file (ignored line + reason + line number).
- The parser must be capable of processing files with several hundred thousand lines without performance degradation.
- Use packages that can accelerate the work.

</conventions>

**Expected Architecture**  
<architecture>
- A `parsers/` folder containing the parsing logic for each file type.  
  Example: `sabre_kp_accb_20240201_0228` → `sabre_accb_parser.ts`
- A `schemas/` folder containing the TypeScript interfaces for the parsed output, derived from the data structure.
- A `utils/` folder containing shared utility functions.
- An entry point `index.ts` that orchestrates the parsing according to the file type, automatically detected via the header or the filename.
</architecture>

<output>
- An `output/` folder receiving the generated JSON files (one file per source).
- A `logs/` folder containing all events that occurred during processing.

Regardless of the source file, the output must be normalized.

- The TypeScript interfaces are in `schemas/`.  
- Shared utility functions are in `utils/`.  
- A complete and functional parser.
</output>

<rules>
For each parser, start by describing in comments at the top of the file the structure of the source format (record types, field positions) before writing the code.  
If you have any doubt about the exact structure of a format, avoid creating a structure without a solid basis.  

The goal is to be able to store this information in a database for subsequent processing and statistics.
</rules>