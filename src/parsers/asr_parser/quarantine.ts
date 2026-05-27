import type { QuarantineEntry } from './types.ts';

export class QuarantineLog {
  private entries: QuarantineEntry[] = [];

  constructor(
    private readonly fileName: string,
    private readonly schemaVersion: string,
  ) {}

  add(entry: Omit<QuarantineEntry, 'fileName' | 'timestamp' | 'schemaVersion'>): void {
    this.entries.push({
      ...entry,
      fileName: this.fileName,
      timestamp: new Date().toISOString(),
      schemaVersion: this.schemaVersion,
    });
  }

  getAll(): QuarantineEntry[] {
    return this.entries;
  }

  get count(): number {
    return this.entries.length;
  }

  toJSON(): QuarantineEntry[] {
    return this.entries;
  }
}
