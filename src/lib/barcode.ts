/**
 * ISO/IEC 15417 Code 128 Barcode Encoder (Code Set B & Code Set C).
 * Produces exact bar/space module widths for both SVG rendering and jsPDF vector output.
 */

// 107 Code 128 symbol patterns (indices 0..105 have 6 elements summing to 11; index 106 is Stop with 7 elements summing to 13).
const CODE128_PATTERNS: readonly string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213', // 0-9
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132', // 10-19
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211', // 20-29
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313', // 30-39
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331', // 40-49
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111', // 50-59
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214', // 60-69
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111', // 70-79
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141', // 80-89
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141', // 90-99
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112', // 100-106 (103=Start A, 104=Start B, 105=Start C, 106=Stop)
];

const START_B = 104;
const START_C = 105;
const STOP = 106;

export interface EncodedBarcode {
  value: string;
  /** Alternating bar and space widths in modules (starting with a bar). */
  modules: number[];
  /** Total width in modules including quiet zones (10 modules left + 10 modules right). */
  totalModules: number;
  quietZoneModules: number;
  /** Individual bar rectangles [xInModules, widthInModules] */
  bars: Array<{ x: number; w: number }>;
}

/**
 * Sanitizes input to printable ASCII (32..126) for Code 128 compatibility.
 */
function sanitizeCode128Input(raw: string): string {
  const cleaned = Array.from((raw || '').trim())
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code <= 126;
    })
    .join('');
  return cleaned || 'SWIFTSHIP';
}

/**
 * Encodes a string into standard scannable Code 128 modules.
 * Automatically uses high-density Code Set C for even-length numeric strings (>= 4 digits)
 * and Code Set B for all alphanumeric strings.
 */
export function encodeCode128(rawValue: string): EncodedBarcode {
  const value = sanitizeCode128Input(rawValue);
  const useCodeC = /^\d{4,}$/.test(value) && value.length % 2 === 0;

  const codes: number[] = [];
  if (useCodeC) {
    codes.push(START_C);
    for (let i = 0; i < value.length; i += 2) {
      codes.push(parseInt(value.slice(i, i + 2), 10));
    }
  } else {
    codes.push(START_B);
    for (let i = 0; i < value.length; i += 1) {
      codes.push(value.charCodeAt(i) - 32);
    }
  }

  let checksum = codes[0];
  for (let i = 1; i < codes.length; i += 1) {
    checksum += codes[i] * i;
  }
  codes.push(checksum % 103);
  codes.push(STOP);

  const modules: number[] = [];
  for (const sym of codes) {
    const pattern = CODE128_PATTERNS[sym] ?? CODE128_PATTERNS[0];
    for (let i = 0; i < pattern.length; i += 1) {
      modules.push(Number(pattern[i]));
    }
  }

  const quietZoneModules = 10;
  const bars: Array<{ x: number; w: number }> = [];
  let cursor = quietZoneModules;
  for (let i = 0; i < modules.length; i += 1) {
    const w = modules[i];
    if (i % 2 === 0) {
      bars.push({ x: cursor, w });
    }
    cursor += w;
  }

  return {
    value,
    modules,
    totalModules: cursor + quietZoneModules,
    quietZoneModules,
    bars,
  };
}
