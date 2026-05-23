import type { ParseSummary, ParserDirectories, SupportedFileType } from "../schemas/index.ts";

export interface ParserModule {
  readonly parserId: SupportedFileType;
  matchesFileName(fileName: string): boolean;
  matchesHeader(firstLine: string): boolean;
  parse(inputPath: string, directories: ParserDirectories): Promise<ParseSummary>;
}
