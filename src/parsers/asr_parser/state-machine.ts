import type {
  AsrFileHeader, AsrControlHeader, AsrOffice, AsrTicket, AsrSalesDetail,
  AsrSalesRemark, AsrItinerarySegment, AsrAccounting, AsrFareCalculation,
  AsrPaymentSummary, AsrPaymentDetail, AsrOtherCharge, AsrMiscPenalty,
  AsrMiscDetail, AsrFileTrailer, ParserState,
  TicketOutput, OtherChargeOutput, QuarantineEntry, BOHFunctionCode,
} from './types.ts';
import { QuarantineLog } from './quarantine.ts';

export interface AssemblyResult {
  fileHeader: AsrFileHeader | null;
  controlHeader: AsrControlHeader | null;
  fileTrailer: AsrFileTrailer | null;
  tickets: TicketOutput[];
  otherCharges: OtherChargeOutput[];
  quarantineLog: QuarantineLog;
}

interface OfficeContext {
  office: AsrOffice;
  currentTicket: TicketContext | null;
  otherCharges: OtherChargeContext[];
  currentOtherCharge: OtherChargeContext | null;
}

interface TicketContext {
  ticket: AsrTicket;
  salesDetails: AsrSalesDetail[];
  salesRemarks: AsrSalesRemark[];
  itinerary: AsrItinerarySegment[];
  accounting: AsrAccounting | null;
  fareCalculation: AsrFareCalculation | null;
  payments: (AsrPaymentSummary | AsrPaymentDetail)[];
}

interface OtherChargeContext {
  officeId: string;
  functionCode: string;
  summary: AsrOtherCharge | null;
  details: AsrOtherCharge[];
  penalties: AsrMiscPenalty[];
  miscDetails: AsrMiscDetail[];
}

export class HierarchicalAssembler {
  private state: ParserState = 'FILE_START';
  private fileHeader: AsrFileHeader | null = null;
  private controlHeader: AsrControlHeader | null = null;
  private fileTrailer: AsrFileTrailer | null = null;
  private currentOffice: OfficeContext | null = null;
  private offices: OfficeContext[] = [];
  private quarantineLog: QuarantineLog;

  constructor(
    private readonly fileName: string,
    private readonly schemaVersion: string,
    private readonly officeId: string,
  ) {
    this.quarantineLog = new QuarantineLog(fileName, schemaVersion);
  }

  getCurrentState(): ParserState {
    return this.state;
  }

  setFileHeader(header: AsrFileHeader): void {
    this.fileHeader = header;
    this.state = 'HEADER_SEEN';
  }

  setControlHeader(header: AsrControlHeader): void {
    this.controlHeader = header;
    this.state = 'CONTROL_SEEN';
  }

  startOffice(office: AsrOffice): void {
    if (this.currentOffice) {
      this.finalizeOffice();
    }
    this.currentOffice = {
      office,
      currentTicket: null,
      otherCharges: [],
      currentOtherCharge: null,
    };
    this.state = 'OFFICE_ACTIVE';
  }

  startSubOffice(office: AsrOffice): void {
    this.state = 'SUB_OFFICE';
    if (this.currentOffice) {
      this.currentOffice.office = office;
    }
  }

  startTicket(ticket: AsrTicket): void {
    if (this.currentOffice?.currentTicket) {
      this.finalizeTicket();
    }
    if (this.currentOffice) {
      this.currentOffice.currentTicket = {
        ticket,
        salesDetails: [],
        salesRemarks: [],
        itinerary: [],
        accounting: null,
        fareCalculation: null,
        payments: [],
      };
    }
    this.state = 'TICKET_ACTIVE';
  }

  addSalesDetail(detail: AsrSalesDetail): void {
    if (this.currentOffice?.currentTicket) {
      this.currentOffice.currentTicket.salesDetails.push(detail);
    }
  }

  addSalesRemark(remark: AsrSalesRemark): void {
    if (this.currentOffice?.currentTicket) {
      this.currentOffice.currentTicket.salesRemarks.push(remark);
    }
  }

  addItinerarySegment(segment: AsrItinerarySegment): void {
    if (this.currentOffice?.currentTicket) {
      this.currentOffice.currentTicket.itinerary.push(segment);
    }
  }

  setAccounting(accounting: AsrAccounting): void {
    if (this.currentOffice?.currentTicket) {
      this.currentOffice.currentTicket.accounting = accounting;
    }
  }

  setFareCalculation(fare: AsrFareCalculation): void {
    if (this.currentOffice?.currentTicket) {
      this.currentOffice.currentTicket.fareCalculation = fare;
    }
  }

  addPayment(payment: AsrPaymentSummary | AsrPaymentDetail): void {
    if (this.currentOffice?.currentTicket) {
      this.currentOffice.currentTicket.payments.push(payment);
    }
  }

  startOtherCharge(otherCharge: AsrOtherCharge): void {
    if (this.currentOffice) {
      const ctx: OtherChargeContext = {
        officeId: this.currentOffice.office.officeId,
        functionCode: otherCharge.functionCode,
        summary: otherCharge.functionCode === '00' ? otherCharge : null,
        details: otherCharge.functionCode !== '00' ? [otherCharge] : [],
        penalties: [],
        miscDetails: [],
      };
      this.currentOffice.currentOtherCharge = ctx;
      this.currentOffice.otherCharges.push(ctx);
    }
  }

  addOtherCharge(otherCharge: AsrOtherCharge): void {
    if (this.currentOffice) {
      if (otherCharge.functionCode !== '00') {
        this.currentOffice.currentOtherCharge?.details.push(otherCharge);
      }
    }
  }

  addMiscPenalty(penalty: AsrMiscPenalty): void {
    if (this.currentOffice?.currentOtherCharge) {
      this.currentOffice.currentOtherCharge.penalties.push(penalty);
    }
  }

  addMiscDetail(detail: AsrMiscDetail): void {
    if (this.currentOffice?.currentOtherCharge) {
      this.currentOffice.currentOtherCharge.miscDetails.push(detail);
    }
  }

  setFileTrailer(trailer: AsrFileTrailer): void {
    this.fileTrailer = trailer;
  }

  private finalizeTicket(): void {
    if (!this.currentOffice?.currentTicket) return;
    const ctx = this.currentOffice.currentTicket;
    const office = this.currentOffice.office;

    const ticketOutput: TicketOutput = {
      schemaVersion: this.schemaVersion,
      fileName: this.fileName,
      salesDate: '',
      generationTimestamp: '',
      office: {
        officeId: office.officeId,
        currencyCode: office.currencyCode,
        currencyRaw: office.currencyRaw,
        functionCode: office.functionCode,
        agentCode: office.agentCode,
        iataCode: office.iataCode,
        officeDate: office.officeDate,
        nextDate: office.nextDate,
      },
      ticket: {
        functionCode: ctx.ticket.functionCode,
        documentType: ctx.ticket.documentType,
        documentDate: ctx.ticket.documentDate,
      },
      salesDetails: ctx.salesDetails,
      salesRemarks: ctx.salesRemarks,
      itinerary: ctx.itinerary,
      accounting: ctx.accounting,
      fareCalculation: ctx.fareCalculation,
      payments: ctx.payments,
    };

    this._onTicket?.(ticketOutput);
    this.currentOffice.currentTicket = null;
  }

  private finalizeOffice(): void {
    this.finalizeTicket();
    if (this.currentOffice) {
      this.offices.push(this.currentOffice);
      this.currentOffice = null;
    }
  }

  private _onTicket: ((ticket: TicketOutput) => void) | null = null;
  onTicket(cb: (ticket: TicketOutput) => void): void {
    this._onTicket = cb;
  }

  getQuarantineLog(): QuarantineLog {
    return this.quarantineLog;
  }

  finalize(): AssemblyResult {
    this.finalizeTicket();
    this.finalizeOffice();

    const tickets: TicketOutput[] = [];
    const otherCharges: OtherChargeOutput[] = [];

    for (const office of this.offices) {
      for (const oc of office.otherCharges) {
        otherCharges.push({
          schemaVersion: this.schemaVersion,
          fileName: this.fileName,
          officeId: oc.officeId,
          functionCode: oc.functionCode,
          summary: oc.summary,
          details: oc.details,
          penalties: oc.penalties,
          miscDetails: oc.miscDetails,
        });
      }
    }

    return {
      fileHeader: this.fileHeader,
      controlHeader: this.controlHeader,
      fileTrailer: this.fileTrailer,
      tickets,
      otherCharges,
      quarantineLog: this.quarantineLog,
    };
  }
}
