/**
 * Scalable base-26 alphabetic partner identifier generator:
 * 0 -> 'A', 1 -> 'B', ..., 25 -> 'Z', 26 -> 'AA', 27 -> 'AB', ...
 * Never limited to a single letter as partner count scales.
 */
export function indexToPartnerCode(zeroBasedIndex: number): string {
  let n = Math.max(0, Math.floor(zeroBasedIndex));
  let code = '';
  while (true) {
    code = String.fromCharCode(65 + (n % 26)) + code;
    n = Math.floor(n / 26) - 1;
    if (n < 0) break;
  }
  return code;
}

export function formatPublicOrderCode(partnerCode: string, seqNumber: number): string {
  const cleanCode = partnerCode.replace(/[^A-Z]/gi, '').toUpperCase() || 'S';
  const seq = Math.max(1, Math.floor(seqNumber));
  return `${cleanCode}-${seq}`;
}

export const SAMMI_COMMISSION_RATE = 0.1; // 10% on confirmed successful partner sales

export function calculateSammiCommission(orderTotalKzt: number): {
  commissionKzt: number;
  partnerNetKzt: number;
} {
  const safeTotal = Math.max(0, Math.round(orderTotalKzt));
  const commissionKzt = Math.round(safeTotal * SAMMI_COMMISSION_RATE);
  return {
    commissionKzt,
    partnerNetKzt: Math.max(0, safeTotal - commissionKzt),
  };
}
