export type HealthDietValue = 'NON_VEGETARIAN' | 'VEGETARIAN' | 'VEGAN'

export interface DietOptionMeta {
  value: HealthDietValue
  label: string
  subtitle: string
}

export const DIET_PREFERENCE_OPTIONS: DietOptionMeta[] = [
  {
    value: 'NON_VEGETARIAN',
    label: 'Ăn đa dạng',
    subtitle: 'Ăn đầy đủ rau củ, thịt, cá & ngũ cốc',
  },
  {
    value: 'VEGETARIAN',
    label: 'Ăn chay',
    subtitle: 'Thực phẩm từ thực vật, có thể dùng trứng & sữa',
  },
  {
    value: 'VEGAN',
    label: 'Thuần chay',
    subtitle: '100% nguồn gốc thực vật, không dùng phụ phẩm động vật',
  },
]

export function formatDietPreferenceLabel(diet?: string | null): string {
  switch (diet) {
    case 'VEGETARIAN':
      return 'Ăn chay'
    case 'VEGAN':
      return 'Thuần chay'
    case 'NON_VEGETARIAN':
    default:
      return 'Ăn đa dạng'
  }
}

export function normalizeDietPreference(diet?: string | null): HealthDietValue {
  if (diet === 'VEGAN') return 'VEGAN'
  if (diet === 'VEGETARIAN') return 'VEGETARIAN'
  return 'NON_VEGETARIAN'
}

export function splitExtractionItems(items?: string[]): string[] {
  if (!Array.isArray(items)) return []
  const out: string[] = []
  for (const item of items) {
    if (!item) continue
    const parts = item
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    for (const part of parts) {
      if (!out.some((existing) => existing.toLowerCase() === part.toLowerCase())) {
        out.push(part)
      }
    }
  }
  return out
}

export function sameIdSet(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false
  const sortedA = [...a].sort((x, y) => x - y)
  const sortedB = [...b].sort((x, y) => x - y)
  return sortedA.every((val, idx) => val === sortedB[idx])
}
