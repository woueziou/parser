export const SCHEMA_VERSION = '1.0.0';

export const LAYOUT_VERSIONS: Record<string, string> = {
  BFH_AS: '1.0.0',
  BCH__: '1.0.0',
  BOH_03: '1.0.0',
  BKT_TK: '1.0.0',
  BKS_24: '1.0.0',
  BKI_24: '1.0.0',
  BAR_24: '1.0.0',
  BKF_24: '1.0.0',
  BKP_00: '1.0.0',
  BKP_24: '1.0.0',
  BOT_00: '1.0.0',
  BMP_24: '1.0.0',
  BMD_24: '1.0.0',
  BFT__: '1.0.0',
};

export const SCHEMA_MANIFEST = {
  currentVersion: SCHEMA_VERSION,
  asrFormat: 'RT2',
  layouts: LAYOUT_VERSIONS,
  recordTypes: {
    known: ['BFH', 'BCH', 'BFT', 'BOH', 'BKT', 'BKS', 'BKI', 'BAR', 'BKF', 'BKP', 'BOT', 'BMP', 'BMD'],
    unknownAction: 'quarantine',
  },
  functionCodes: {
    BOH: ['03', '22', '28', '32', '33', '44', '66', '99'],
    BKT: ['TK', 'EM', 'EX', 'XX', 'CC'],
    BKS: ['00', '24'],
    BKP: ['00', '24'],
    BOT: ['00', '03', '22', '28', '32', '33', '44', '66', '99'],
  },
  bksDiscriminators: ['7', '3', '0'],
};
