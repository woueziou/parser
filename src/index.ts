import * as fs from "node:fs";
import * as path from "node:path";
import type { ParseSummary, ParserDirectories } from "./schemas/index.ts";
import type { ParserModule } from "./parsers/types.ts";
import { readFirstLine } from "./utils/index.ts";
import { asrParserV1 } from "./parsers/legacy/asr_parser_v1.ts";

const PARSERS: readonly ParserModule[] = [asrParserV1];

export interface ParseOptions {
  outputDir?: string;
  logsDir?: string;
}

function buildDirectories(options?: ParseOptions): ParserDirectories {
  return {
    outputDir: options?.outputDir ?? path.resolve("output"),
    logsDir: options?.logsDir ?? path.resolve("logs"),
  };
}

async function detectParser(inputPath: string): Promise<ParserModule> {
  const fileName = path.basename(inputPath);
  const byName = PARSERS.find((parser) => parser.matchesFileName(fileName));
  if (byName) {
    return byName;
  }

  const firstLine = await readFirstLine(inputPath);
  const byHeader = PARSERS.find((parser) => parser.matchesHeader(firstLine));
  if (byHeader) {
    return byHeader;
  }

  throw new Error(`No parser registered for file: ${fileName}`);
}

function collectInputFiles(inputPath: string): string[] {
  const resolvedPath = path.resolve(inputPath);
  const stats = fs.statSync(resolvedPath);

  if (stats.isDirectory()) {
    return fs
      .readdirSync(resolvedPath)
      .map((entry) => path.join(resolvedPath, entry))
      .filter((entryPath) => fs.statSync(entryPath).isFile())
      .sort((left, right) => left.localeCompare(right));
  }

  return [resolvedPath];
}

export async function parseFile(inputPath: string, options?: ParseOptions): Promise<ParseSummary> {
  const resolvedPath = path.resolve(inputPath);
  if (!fs.existsSync(resolvedPath)) {
    throw new Error(`Input path does not exist: ${resolvedPath}`);
  }

  const parser = await detectParser(resolvedPath);
  return parser.parse(resolvedPath, buildDirectories(options));
}

export async function parsePath(inputPath: string, options?: ParseOptions): Promise<ParseSummary[]> {
  const files = collectInputFiles(inputPath);
  const summaries: ParseSummary[] = [];

  for (const filePath of files) {
    summaries.push(await parseFile(filePath, options));
  }

  return summaries;
}

export { processFile, processAll } from "./parsers/asr_parser/index.ts";

async function main(): Promise<void> {
  const [, , inputArg, outputDirArg, logsDirArg] = process.argv;

  if (!inputArg) {
    console.log("Usage: bun src/index.ts <input-file-or-directory> [output-dir] [logs-dir]");
    process.exit(1);
  }

  const summaries = await parsePath(inputArg, {
    outputDir: outputDirArg ? path.resolve(outputDirArg) : undefined,
    logsDir: logsDirArg ? path.resolve(logsDirArg) : undefined,
  });

  for (const summary of summaries) {
    console.log(
      [
        `parser=${summary.parserId}`,
        `input=${path.basename(summary.inputPath)}`,
        `records=${summary.recordsWritten}`,
        `errors=${summary.errorsWritten}`,
        `output=${summary.outputPath}`,
        `logs=${summary.errorLogPath}`,
      ].join(" "),
    );
  }
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isDirectExecution) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    process.exit(1);
  });
}
