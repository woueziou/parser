import type { ParseSummary, ParserDirectories } from "../schemas/index.ts";

export interface ParserModule {
  readonly parserId: "xl";
  matchesFileName(fileName: string): boolean;
  matchesHeader(firstLine: string): boolean;
  parse(inputPath: string, directories: ParserDirectories): Promise<ParseSummary>;
}
