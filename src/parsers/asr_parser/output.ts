import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { FileSummary, QuarantineEntry } from './types.ts';

export class NDJsonWriter {
  private buffer: string[] = [];

  constructor(private filePath: string) {}

  async write(record: object): Promise<void> {
    this.buffer.push(JSON.stringify(record));
    if (this.buffer.length >= 100) {
      await this.flush();
    }
  }

  async flush(): Promise<void> {
    if (this.buffer.length === 0) return;
    const content = this.buffer.join('\n') + '\n';
    this.buffer = [];
    await fs.appendFile(this.filePath, content);
  }

  async close(): Promise<void> {
    await this.flush();
  }
}

export async function writeSummary(summary: FileSummary, outputDir: string): Promise<string> {
  const filePath = path.join(outputDir, `${path.basename(summary.fileName)}.summary.json`);
  await fs.writeFile(filePath, JSON.stringify(summary, null, 2));
  return filePath;
}

export async function writeQuarantineLog(
  entries: QuarantineEntry[],
  quarantineDir: string,
  fileName: string,
): Promise<string> {
  await fs.mkdir(quarantineDir, { recursive: true });
  const filePath = path.join(quarantineDir, `${fileName}.quarantine.jsonl`);
  const content = entries.map(e => JSON.stringify(e)).join('\n') + '\n';
  await fs.writeFile(filePath, content);
  return filePath;
}
