/** Cỡ thùng chuẩn cho người mua, lớn trước (khớp CrateSplitter ở máy chủ: 50, 20, 10, 5 kg) */
const SIZES = [50, 20, 10, 5] as const

export interface CrateSplitPart {
  crateKg: number
  quantity: number
}

export interface CrateSplitResult {
  crateKg: number
  quantity: number
  weights: number[]
  parts: CrateSplitPart[]
  summary: string
}

export function groupCrateWeights(weights: number[]): CrateSplitPart[] {
  const counts = new Map<number, number>()
  for (const w of weights) counts.set(w, (counts.get(w) ?? 0) + 1)
  return Array.from(counts.entries())
    .sort((a, b) => b[0] - a[0])
    .map(([crateKg, quantity]) => ({ crateKg, quantity }))
}

export function formatParts(parts: CrateSplitPart[]): string {
  if (!parts.length) return '0 thùng'
  if (parts.length === 1) return `${parts[0].quantity} thùng × ${parts[0].crateKg} kg`
  return parts.map((p) => `${p.quantity}×${p.crateKg}kg`).join(' + ')
}

/**
 * Chia số kg người mua nhập thành các thùng chuẩn 50 -> 20 -> 10 -> 5 kg sao cho ít thùng nhất.
 * Ví dụ: 85 kg -> 1×50kg + 1×20kg + 1×10kg + 1×5kg. Không phải bội số của 5 thì trả null.
 */
export function splitCrates(kg: number): CrateSplitResult | null {
  if (!Number.isInteger(kg) || kg < 5 || kg % 5 !== 0) return null
  const weights: number[] = []
  let rem = kg
  for (const s of SIZES) {
    while (rem >= s) {
      weights.push(s)
      rem -= s
    }
  }
  if (rem !== 0 || !weights.length) return null
  const parts = groupCrateWeights(weights)
  return {
    crateKg: weights[0],
    quantity: weights.length,
    weights,
    parts,
    summary: formatParts(parts),
  }
}

export function crateWeightList(item: {
  crateWeights?: number[] | null
  crateKg: number
  crateQuantity?: number
  crates?: number
}): number[] {
  if (item.crateWeights && item.crateWeights.length > 0) return item.crateWeights
  const qty = Math.max(0, item.crateQuantity ?? item.crates ?? 0)
  return Array.from({ length: qty }, () => item.crateKg)
}

export function crateKgAt(
  item: { crateWeights?: number[] | null; crateKg: number; crateQuantity?: number; crates?: number },
  index1Based: number,
): number {
  const list = crateWeightList(item)
  if (index1Based >= 1 && index1Based <= list.length) return list[index1Based - 1]
  return item.crateKg
}

export function formatCrateBreakdown(item: {
  crateWeights?: number[] | null
  crateKg: number
  crateQuantity?: number
  crates?: number
}): string {
  return formatParts(groupCrateWeights(crateWeightList(item)))
}
