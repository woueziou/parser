import type { QuarantineEntry } from './types.ts';

export interface ValidationResult {
  ruleId: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
}

export function validateLineLength(line: string): ValidationResult | null {
  if (line.length !== 137) {
    return {
      ruleId: 'D002',
      severity: 'error',
      message: `Line length is ${line.length}, expected 137`,
    };
  }
  return null;
}

export function validateFileCompleteness(
  hasHeader: boolean,
  hasControl: boolean,
  hasTrailer: boolean,
  hasOffice: boolean,
): ValidationResult[] {
  const results: ValidationResult[] = [];

  if (!hasHeader) {
    results.push({ ruleId: 'Q001', severity: 'error', message: 'File is missing BFH header' });
  }
  if (!hasControl) {
    results.push({ ruleId: 'Q001', severity: 'error', message: 'File is missing BCH control header' });
  }
  if (!hasTrailer) {
    results.push({ ruleId: 'D008', severity: 'error', message: 'File is missing BFT trailer' });
  }
  if (!hasOffice) {
    results.push({ ruleId: 'D009', severity: 'error', message: 'No BOH:03 office header found' });
  }

  return results;
}

export function validateDateConsistency(
  fileNameDate: string,
  fileHeaderDate: string,
): ValidationResult | null {
  const fileDateFromName = fileNameDate.slice(0, 8);
  const headerDate = fileHeaderDate.slice(0, 6);

  if (fileDateFromName && headerDate) {
    const nameDateStr = `${fileDateFromName.slice(0, 4)}${fileDateFromName.slice(4, 6)}${fileDateFromName.slice(6, 8)}`;
    const headerDateStr = `20${headerDate.slice(0, 2)}${headerDate.slice(2, 4)}${headerDate.slice(4, 6)}`;

    if (nameDateStr !== headerDateStr && fileDateFromName.length === 8) {
      return {
        ruleId: 'Q004',
        severity: 'warning',
        message: `File date mismatch: filename ${fileDateFromName}, BFH date ${headerDateStr}`,
      };
    }
  }

  return null;
}
