/**
 * BSP/SABRE GDS Parser — Main Entry Point
 * =========================================
 * Auto-detects file type from filename pattern and/or first-line header,
 * then dispatches to the appropriate parser.
 *
 * Usage:
 *   bun src/index.ts <input-file> [output-dir]
 *   bun src/index.ts ./files/sabre_tkt/sabre_kp_accb_20240201_0228
 *
 * Or import programmatically:
 *   import { parseFile } from "./src/index.ts"
 *   await parseFile(inputPath, outputDir)
 */

import * as path from "node:path";
import * as fs from "node:fs";
import type { ParseSummary } from "./schemas/index.ts";

// ── Parser imports ────────────────────────────────────────────

import * as xlParser from "./parsers/xl_parser.ts";
import * as asrParser from "./parsers/asr_parser.ts";
import * as accbParser from "./parsers/accb_parser.ts";
import * as flownVcrParser from "./parsers/flown_vcr_parser.ts";
import * as xoCsvParser from "./parsers/xo_csv_parser.ts";
import * as xoSummaryParser from "./parsers/xo_summary_parser.ts";
import * as emdUsedParser from "./parsers/emd_used_parser.ts";
import * as emdPurgeParser from "./parsers/emd_purge_parser.ts";
import * as purgeVcrParser from "./parsers/purge_vcr_parser.ts";
import * as feeCollParser from "./parsers/fee_coll_parser.ts";
import * as feeOvrdParser from "./parsers/fee_ovrd_parser.ts";
import * as exchcntParser from "./parsers/exchcnt_parser.ts";

// ── File type detection ───────────────────────────────────────

type ParserModule = { parse(inputPath: string, outputDir: string): Promise<ParseSummary> };

/**
 * Detect file type from filename pattern (primary) and first line (fallback).
 * Filename follows: sabre_kp_<type>_YYYYMMDD_HHMM[.txt]
 */
function detectParserByFilename(filePath: string): ParserModule | null {
  const base = path.basename(filePath).toLowerCase();

  if (base.includes("_xl_")) return xlParser;
  if (base.includes("_asr_")) return asrParser;
  if (base.includes("_accb_nobill_")) return accbParser; // nobill before accb
  if (base.includes("_accb_")) return accbParser;
  if (base.includes("_flown_vcr_exception")) return flownVcrParser;
  if (base.includes("_flown_vcr_")) return flownVcrParser;
  if (base.includes("_xo_csv_")) return xoCsvParser;
  if (base.includes("_xo_summary_")) return xoSummaryParser;
  if (base.includes("_emd_used_")) return emdUsedParser;
  if (base.includes("_emd_purge_")) return emdPurgeParser;
  if (base.includes("_purge_vcr_")) return purgeVcrParser;
  if (base.includes("_fee_coll_")) return feeCollParser;
  if (base.includes("_fee_ovrd_")) return feeOvrdParser;
  if (base.includes("_mthly_exchcnt_") || base.includes("_daily_exchcnt_")) return exchcntParser;

  return null;
}

async function detectParserByHeader(filePath: string): Promise<ParserModule | null> {
  const file = Bun.file(filePath);
  const text = await file.slice(0, 256).text();
  const firstLine = text.split("\n")[0] ?? "";

  if (firstLine.startsWith("A DATE=")) return xlParser;
  if (firstLine.startsWith("BFH")) return asrParser;
  if (firstLine.trim() === "ALL TRANSACTIONS WERE BILLED TODAY.") return accbParser;
  if (firstLine.startsWith("SA") || firstLine.startsWith("SM")) return accbParser;
  if (/^AKP.*FLOWN VCR EXCEPTION/.test(firstLine)) return flownVcrParser;
  if (/^AKP.*FLOWN VCR/.test(firstLine)) return flownVcrParser;
  if (/^AKP.*EMD_USED/.test(firstLine)) return emdUsedParser;
  if (firstLine.startsWith("1HKP")) return emdPurgeParser;
  if (firstLine.startsWith("H KP")) return purgeVcrParser;
  if (firstLine.startsWith("TCN=")) return xoSummaryParser;

  // CSV-based files need a few lines to distinguish
  if (firstLine.match(/^\s*,H,\d{8}/)) return exchcntParser; // daily_exchcnt
  if (firstLine.match(/^,,,,/)) return exchcntParser;          // mthly_exchcnt

  return null;
}

export async function parseFile(inputPath: string, outputDir: string = "./output"): Promise<ParseSummary> {
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Input file not found: ${inputPath}`);
  }

  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  let parser = detectParserByFilename(inputPath);
  if (!parser) {
    parser = await detectParserByHeader(inputPath);
  }

  if (!parser) {
    throw new Error(
      `Cannot detect file type for: ${path.basename(inputPath)}. ` +
      `Filename does not match known patterns and header is unrecognized.`
    );
  }

  const summary = await parser.parse(inputPath, outputDir);
  return summary;
}

// ── CLI entry point ───────────────────────────────────────────

async function main(): Promise<void> {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    console.log("Usage: bun src/index.ts <input-file> [output-dir]");
    console.log("       bun src/index.ts ./files/sabre_tkt/sabre_kp_accb_20240201_0228");
    console.log("");
    console.log("Supported file types:");
    console.log("  xl, asr, accb, accb_nobill, flown_vcr, flown_vcr_exception");
    console.log("  xo_csv, xo_summary, emd_used, emd_purge, purge_vcr");
    console.log("  fee_coll, fee_ovrd, daily_exchcnt, mthly_exchcnt");
    process.exit(0);
  }

  // Support parsing multiple files or a directory
  const inputArg = args[0]!;
  const outputDir = args[1] ?? "./output";

  let filePaths: string[] = [];

  if (fs.existsSync(inputArg) && fs.statSync(inputArg).isDirectory()) {
    // Parse all files in directory
    filePaths = fs.readdirSync(inputArg).map((f) => path.join(inputArg, f));
  } else {
    filePaths = [inputArg];
  }

  let totalRecords = 0;
  let totalErrors = 0;

  for (const filePath of filePaths) {
    if (!fs.statSync(filePath).isFile()) continue;
    try {
      console.log(`\nParsing: ${path.basename(filePath)}`);
      const summary = await parseFile(filePath, outputDir);
      console.log(`  Records: ${summary.recordCount}`);
      console.log(`  Errors:  ${summary.errorCount}`);
      console.log(`  Output:  ${summary.outputFile}`);
      if (summary.errorCount > 0) {
        console.log(`  Error log: ${summary.errorFile}`);
      }
      totalRecords += summary.recordCount;
      totalErrors += summary.errorCount;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`  SKIPPED: ${msg}`);
    }
  }

  console.log(`\nTotal: ${totalRecords} records, ${totalErrors} errors`);
}

main().catch((err) => {
  console.error("Fatal error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
