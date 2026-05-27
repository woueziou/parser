import { createInterface } from 'node:readline';
import { createReadStream } from 'node:fs';
import * as fs from 'node:fs/promises';

export interface LineWithNumber {
  line: string;
  lineNumber: number;
}

export async function* createLineReader(filePath: string): AsyncGenerator<LineWithNumber> {
  const reader = createInterface({
    input: createReadStream(filePath),
    crlfDelay: Infinity,
  });

  let lineNumber = 0;
  for await (const line of reader) {
    lineNumber += 1;
    const cleaned = line.endsWith('\r') ? line.slice(0, -1) : line;
    yield { line: cleaned, lineNumber };
  }
}

export const ASR_LINE_LENGTH = 136;

export function validateLineLength(line: string): boolean {
  return line.length === ASR_LINE_LENGTH || line.length === 137;
}

export async function getFileSizeInBytes(filePath: string): Promise<number> {
  const stat = await fs.stat(filePath);
  return stat.size;
}
