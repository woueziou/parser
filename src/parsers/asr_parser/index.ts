import * as path from 'node:path';
import * as fs from 'node:fs';
import * as fsp from 'node:fs/promises';
import type { ParserConfig, FileSummary } from './types.ts';
import { loadConfig } from './config.ts';
import { classifyRecord } from './classifier.ts';
import { getLayout, extractFields } from './layouts.ts';
import { createLineReader, validateLineLength } from './line-reader.ts';
import { HierarchicalAssembler } from './state-machine.ts';
import { parseMonetary, normalizeCurrency } from './monetary.ts';
import { normalizeYYMMDDHHMM } from './dates.ts';
import { validateFileCompleteness, validateDateConsistency } from './validators.ts';
import { loadState, saveState, computeFileHash, createInitialState } from './state.ts';
import { NDJsonWriter, writeSummary, writeQuarantineLog } from './output.ts';
import { SCHEMA_VERSION } from './schema-version.ts';
import type {
  AsrFileHeader, AsrControlHeader, AsrOffice, AsrTicket,
  AsrSalesDetail, AsrSalesRemark, AsrItinerarySegment, AsrAccounting,
  AsrFareCalculation, AsrPaymentSummary, AsrPaymentDetail,
  AsrOtherCharge, AsrMiscPenalty, AsrMiscDetail, AsrFileTrailer,
  TicketOutput, QuarantineEntry, ProcessingState, RecordType,
} from './types.ts';

function getDateFromFileName(fileName: string): { salesDate: string; generationTimestamp: string } {
  const match = /sabre_kp_asr_(\d{8})_(\d{4})\.txt$/.exec(fileName);
  if (match) {
    const y = match[1]!.slice(0, 4);
    const m = match[1]!.slice(4, 6);
    const d = match[1]!.slice(6, 8);
    return { salesDate: `${y}-${m}-${d}`, generationTimestamp: match[2]! };
  }
  return { salesDate: '', generationTimestamp: '' };
}

export interface ProcessFileOptions {
  outputDir?: string;
  quarantineDir?: string;
  schemaVersion?: string;
  onTicket?: (ticket: TicketOutput) => void;
}

export interface ProcessFileResult {
  fileName: string;
  summary: FileSummary;
  quarantineEntries: QuarantineEntry[];
  tickets: TicketOutput[];
}

export async function processFile(
  filePath: string,
  options?: ProcessFileOptions,
): Promise<ProcessFileResult> {
  const config = loadConfig();
  const outputDir = options?.outputDir ?? config.outputDir;
  const quarantineDir = options?.quarantineDir ?? config.quarantineDir;
  const schemaVersion = options?.schemaVersion ?? config.schemaVersion;

  await fsp.mkdir(outputDir, { recursive: true });
  await fsp.mkdir(quarantineDir, { recursive: true });

  const fileName = path.basename(filePath);
  const fileStat = await fsp.stat(filePath);
  const fileSize = fileStat.size;
  const { salesDate, generationTimestamp } = getDateFromFileName(fileName);

  const assembler = new HierarchicalAssembler(fileName, schemaVersion, '');
  const tickets: TicketOutput[] = [];
  const quarantineEntries: QuarantineEntry[] = [];
  const warnings: string[] = [];

  let hasHeader = false;
  let hasControl = false;
  let hasTrailer = false;
  let hasOffice = false;
  let rowCount = 0;

  const ticketWriter = options?.onTicket
    ? null
    : new NDJsonWriter(path.join(outputDir, `${fileName}.tickets.jsonl`));

  if (ticketWriter) {
    assembler.onTicket((ticket) => {
      tickets.push(ticket);
      ticketWriter.write(ticket);
    });
  } else {
    assembler.onTicket((ticket) => {
      tickets.push(ticket);
      options?.onTicket?.(ticket);
    });
  }

  for await (const { line, lineNumber } of createLineReader(filePath)) {
    rowCount++;

    if (!validateLineLength(line)) {
      const qEntry: QuarantineEntry = {
        fileName,
        lineNumber,
        rawLine: line,
        reason: `Line length is ${line.length}, expected 137`,
        ruleId: 'D002',
        severity: 'error',
        timestamp: new Date().toISOString(),
        schemaVersion,
      };
      quarantineEntries.push(qEntry);
      assembler.getQuarantineLog().add(qEntry);
      continue;
    }

    const classified = classifyRecord(line, lineNumber);

    if (!classified.isValid && classified.quarantineReason) {
      const qEntry: QuarantineEntry = {
        fileName,
        lineNumber,
        rawLine: line,
        reason: classified.quarantineReason,
        ruleId: 'D003',
        severity: 'error',
        timestamp: new Date().toISOString(),
        schemaVersion,
      };
      quarantineEntries.push(qEntry);
      assembler.getQuarantineLog().add(qEntry);
      continue;
    }

    if (classified.quarantineReason && classified.quarantineReason.startsWith('Unknown function')) {
      const qEntry: QuarantineEntry = {
        fileName,
        lineNumber,
        rawLine: line,
        reason: classified.quarantineReason,
        ruleId: 'D004',
        severity: 'warning',
        timestamp: new Date().toISOString(),
        schemaVersion,
      };
      quarantineEntries.push(qEntry);
      assembler.getQuarantineLog().add(qEntry);
    }

    const layout = getLayout(classified.type, classified.functionCode);
    if (!layout && !classified.quarantineReason) {
      const qEntry: QuarantineEntry = {
        fileName,
        lineNumber,
        rawLine: line,
        reason: `No layout defined for ${classified.type} function code ${classified.functionCode}`,
        ruleId: 'D004',
        severity: 'error',
        timestamp: new Date().toISOString(),
        schemaVersion,
      };
      quarantineEntries.push(qEntry);
      assembler.getQuarantineLog().add(qEntry);
      continue;
    }

    if (layout) {
      const fields = extractFields(line, layout.fields);

      switch (classified.type) {
        case 'BFH': {
          const header: AsrFileHeader = {
            recordType: 'BFH',
            sequenceNumber: fields.sequenceNumber ?? '',
            functionCode: fields.functionCode ?? '',
            formatVersion: fields.formatVersion ?? '',
            fileDate: fields.fileDate ?? '',
          };
          assembler.setFileHeader(header);
          hasHeader = true;

          const dateValidation = validateDateConsistency(
            fileName,
            header.fileDate,
          );
          if (dateValidation) warnings.push(dateValidation.message);
          break;
        }

        case 'BCH': {
          const control: AsrControlHeader = {
            recordType: 'BCH',
            sequenceNumber: fields.sequenceNumber ?? '',
            functionCode: fields.functionCode ?? '',
            controlDate: fields.controlDate ?? '',
          };
          assembler.setControlHeader(control);
          hasControl = true;
          break;
        }

        case 'BOH': {
          const { currency, currencyRaw } = normalizeCurrency(fields.currencyCode ?? '');
          const office: AsrOffice = {
            recordType: 'BOH',
            sequenceNumber: fields.sequenceNumber ?? '',
            functionCode: classified.functionCode as AsrOffice['functionCode'],
            agentCode: fields.agentCode ?? '',
            iataCode: fields.iataCode ?? '',
            officeDate: fields.officeDate ?? '',
            officeId: fields.officeId ?? '',
            currencyCode: currency,
            currencyRaw,
            nextDate: fields.nextDate ?? '',
            source: fields.source ?? '',
          };

          if (classified.functionCode === '03') {
            assembler.startOffice(office);
            hasOffice = true;
          } else {
            assembler.startSubOffice(office);
          }
          break;
        }

        case 'BKT': {
          const ticket: AsrTicket = {
            recordType: 'BKT',
            sequenceNumber: fields.sequenceNumber ?? '',
            functionCode: classified.functionCode as AsrTicket['functionCode'],
            documentType: `${classified.functionCode}${(fields.documentType ?? '').slice(0, 2)}`.trim(),
            officeId: (fields.officeId ?? '').trim(),
            documentDate: (fields.documentDate ?? '').trim(),
            reserved1: fields.reserved1 ?? '',
            reserved2: fields.reserved2 ?? '',
            reserved3: fields.reserved3 ?? '',
          };
          assembler.startTicket(ticket);
          break;
        }

        case 'BKS': {
          if (classified.functionCode === '24') {
            const detail: AsrSalesDetail = {
              recordType: 'BKS',
              sequenceNumber: fields.sequenceNumber ?? '',
              functionCode: '24',
              discriminator: (fields.discriminator ?? '') as AsrSalesDetail['discriminator'],
              referenceData: fields.referenceData ?? '',
              fields: { data: line.slice(34) },
            };
            assembler.addSalesDetail(detail);
          } else {
            const remark: AsrSalesRemark = {
              recordType: 'BKS',
              sequenceNumber: fields.sequenceNumber ?? '',
              functionCode: '00',
              remarkText: fields.remarkText ?? '',
            };
            assembler.addSalesRemark(remark);
          }
          break;
        }

        case 'BKI': {
          const segment: AsrItinerarySegment = {
            recordType: 'BKI',
            sequenceNumber: fields.sequenceNumber ?? '',
            functionCode: '24',
            segmentNumber: fields.segmentNumber ?? '',
            passengerType: fields.passengerType ?? '',
            origin: fields.origin ?? '',
            destination: fields.destination ?? '',
            airline: fields.airline ?? '',
            flightNumber: fields.flightNumber ?? '',
            bookingClass: fields.bookingClass ?? '',
            flightDate: fields.flightDate ?? '',
            departureTime: fields.departureTime ?? '',
            fareBasis: fields.fareBasis ?? '',
          };
          assembler.addItinerarySegment(segment);
          break;
        }

        case 'BAR': {
          const dataSegment = line.slice(17);
          const slashIdx = dataSegment.indexOf('/');
          const precededByAlpha = slashIdx > 0 && /[A-Za-z]/.test(dataSegment[slashIdx - 1] ?? '');
          const isNameLine = slashIdx >= 0 && precededByAlpha;
          const accounting: AsrAccounting = {
            recordType: 'BAR',
            sequenceNumber: fields.sequenceNumber ?? '',
            functionCode: '24',
            variant: isNameLine ? 'name' : 'accounting',
            referenceData: line.slice(15, 37),
          };
          if (isNameLine) {
            const before = line.slice(Math.max(0, slashIdx - 40), slashIdx);
            const match = before.match(/([A-Z][A-Z\s]+)$/);
            const nameStart = match ? slashIdx - 40 + match.index! : Math.max(0, slashIdx - 20);
            accounting.passengerName = line.slice(nameStart, slashIdx + 40).trim();
          } else {
            accounting.receiptData = dataSegment;
            accounting.commissionDate = line.slice(97, 102).trim() || undefined;
            accounting.currencyMod = line.slice(103, 109).trim() || undefined;
          }
          assembler.setAccounting(accounting);
          break;
        }

        case 'BKF': {
          const fare: AsrFareCalculation = {
            recordType: 'BKF',
            sequenceNumber: fields.sequenceNumber ?? '',
            functionCode: '24',
            fareConstruction: line.slice(15).trim(),
          };
          assembler.setFareCalculation(fare);
          break;
        }

        case 'BKP': {
          if (classified.functionCode === '00') {
            const payment: AsrPaymentSummary = {
              recordType: 'BKP',
              sequenceNumber: fields.sequenceNumber ?? '',
              functionCode: '00',
              currencyCode: line.slice(19, 24).trim(),
              paymentForm: line.slice(24, 26).trim(),
              amount: line.slice(26, 49).trim(),
              referenceNumber: line.slice(49, 65).trim(),
            };
            assembler.addPayment(payment);
          } else {
            const payment: AsrPaymentDetail = {
              recordType: 'BKP',
              sequenceNumber: fields.sequenceNumber ?? '',
              functionCode: '24',
              referenceData: fields.referenceData ?? '',
              ticketNumber: fields.ticketNumber ?? '',
              paymentType: fields.paymentType ?? '',
              taxBreakdown: line.slice(49).trim(),
            };
            assembler.addPayment(payment);
          }
          break;
        }

        case 'BOT': {
          const monetaryFields = classified.functionCode === '00'
            ? line.slice(15).split('+').filter(Boolean)
            : line.slice(15).split('{').filter(Boolean);
          const charge: AsrOtherCharge = {
            recordType: 'BOT',
            sequenceNumber: fields.sequenceNumber ?? '',
            functionCode: classified.functionCode,
            variant: classified.functionCode === '00' ? 'summary' : 'detail',
            monetaryFields,
          };
          assembler.startOtherCharge(charge);
          break;
        }

        case 'BMP': {
          const penalty: AsrMiscPenalty = {
            recordType: 'BMP',
            sequenceNumber: fields.sequenceNumber ?? '',
            functionCode: '24',
            description: fields.description ?? '',
            amount: fields.amount ?? '',
          };
          assembler.addMiscPenalty(penalty);
          break;
        }

        case 'BMD': {
          const detail: AsrMiscDetail = {
            recordType: 'BMD',
            sequenceNumber: fields.sequenceNumber ?? '',
            functionCode: '24',
            detailData: line.slice(15).trim(),
          };
          assembler.addMiscDetail(detail);
          break;
        }

        case 'BFT': {
          const rawTotals = line.slice(15).split('{').filter(Boolean);
          const trailer: AsrFileTrailer = {
            recordType: 'BFT',
            sequenceNumber: fields.sequenceNumber ?? '',
            functionCode: fields.functionCode ?? '',
            total1: rawTotals[0]?.trim() ?? '',
            total2: rawTotals[1]?.trim() ?? '',
            total3: rawTotals[2]?.trim() ?? '',
            total4: rawTotals[3]?.trim() ?? '',
            total5: rawTotals[4]?.trim() ?? '',
            total6: rawTotals[5]?.trim() ?? '',
          };
          assembler.setFileTrailer(trailer);
          hasTrailer = true;
          break;
        }
      }
    }
  }

  const result = assembler.finalize();

  if (ticketWriter) {
    await ticketWriter.close();
  }

  const officeIds = [...new Set(tickets.map(t => t.office.officeId))];
  const officeListMap = new Map<string, boolean>();
  for (const t of tickets) {
    officeListMap.set(t.office.officeId, true);
  }

  const quarantineOutputPath = await writeQuarantineLog(
    quarantineEntries,
    quarantineDir,
    fileName,
  );

  const allValidationResults = validateFileCompleteness(hasHeader, hasControl, hasTrailer, hasOffice);

  for (const vr of allValidationResults) {
    warnings.push(`[${vr.ruleId}/${vr.severity}] ${vr.message}`);
  }

  const summary: FileSummary = {
    fileName,
    salesDate,
    generationTimestamp,
    fileSize,
    rowCount,
    ticketCount: tickets.length,
    officeCount: officeListMap.size,
    officeList: [...officeListMap.keys()],
    quarantineCount: quarantineEntries.length,
    processingDurationMs: 0,
    schemaVersion,
    processedAt: new Date().toISOString(),
  };

  await writeSummary(summary, outputDir);

  return { fileName, summary, quarantineEntries, tickets };
}

export interface ProcessAllOptions {
  outputDir?: string;
  quarantineDir?: string;
  stateFile?: string;
  schemaVersion?: string;
  mode?: 'batch' | 'incremental';
}

export interface ProcessAllResult {
  totalFiles: number;
  processedFiles: number;
  skippedFiles: number;
  totalTickets: number;
  totalQuarantine: number;
  state: ProcessingState;
}

export async function processAll(sourceDir: string, options?: ProcessAllOptions): Promise<ProcessAllResult> {
  const config = loadConfig();
  const stateFilePath = options?.stateFile ?? config.stateFile;
  const schemaVersion = options?.schemaVersion ?? config.schemaVersion;
  const mode = options?.mode ?? 'batch';

  const state = await loadState(stateFilePath);
  const entries = fs.readdirSync(sourceDir);
  const files: string[] = [];

  for (const name of entries) {
    if (/^sabre_kp_asr_\d{8}_\d{4}\.txt$/.test(name)) {
      files.push(path.join(sourceDir, name));
    }
  }

  files.sort();

  let processedFiles = 0;
  let skippedFiles = 0;
  let totalTickets = 0;
  let totalQuarantine = 0;

  const batchOutputDir = options?.outputDir ?? config.outputDir;

  for (const filePath of files) {
    const fileName = path.basename(filePath);
    const existingHash = state.processedFileHashes[fileName];

    if (mode === 'incremental' && existingHash) {
      skippedFiles++;
      continue;
    }

    const content = await fsp.readFile(filePath, 'utf-8');
    const hash = computeFileHash(content);

    if (existingHash && existingHash === hash) {
      skippedFiles++;
      continue;
    }

    const result = await processFile(filePath, {
      outputDir: batchOutputDir,
      quarantineDir: options?.quarantineDir ?? config.quarantineDir,
      schemaVersion,
    });

    state.processedFileHashes[fileName] = hash;
    processedFiles++;
    totalTickets += result.tickets.length;
    totalQuarantine += result.quarantineEntries.length;
  }

  state.lastProcessedDate = new Date().toISOString().slice(0, 10);
  state.processedFiles = Object.keys(state.processedFileHashes).length;
  state.lastRunTimestamp = new Date().toISOString();
  state.schemaVersion = schemaVersion;
  state.warnings = state.warnings.filter(Boolean);

  await saveState(stateFilePath, state);

  return {
    totalFiles: files.length,
    processedFiles,
    skippedFiles,
    totalTickets,
    totalQuarantine,
    state,
  };
}
