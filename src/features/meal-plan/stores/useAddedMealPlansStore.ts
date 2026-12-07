import { create } from 'zustand'
import { persist } from 'zustand/middleware'

const STORAGE_KEY = 'capnong-added-meal-plans'

export interface AddedMealPlanRecord {
  signature: string
  items: Record<number, number>
}

interface AddedMealPlansState {
  addedPlans: Record<number, AddedMealPlanRecord>
  markPlanAdded: (planId: number, signature: string, items: Record<number, number>) => void
  clearPlanAdded: (planId: number) => void
}

export const useAddedMealPlansStore = create<AddedMealPlansState>()(
  persist(
    (set) => ({
      addedPlans: {},
      markPlanAdded: (planId, signature, items) =>
        set((s) => ({
          addedPlans: {
            ...s.addedPlans,
            [planId]: { signature, items },
          },
        })),
      clearPlanAdded: (planId) =>
        set((s) => {
          if (!s.addedPlans[planId]) return s
          const next = { ...s.addedPlans }
          delete next[planId]
          return { addedPlans: next }
        }),
    }),
    {
      name: STORAGE_KEY,
      partialize: (state) => ({ addedPlans: state.addedPlans }),
    },
  ),
)

export function buildPlanItemsSignature(items: Record<number, number>): string {
  return Object.entries(items)
    .map(([id, qty]) => [Number(id), qty] as const)
    .filter(([id, qty]) => Number.isFinite(id) && id > 0 && qty > 0)
    .sort((a, b) => a[0] - b[0])
    .map(([id, qty]) => `${id}:${qty}`)
    .join(',')
}
