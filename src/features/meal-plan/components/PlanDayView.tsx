import { useState, useMemo, useEffect } from 'react'
import { Calendar, CheckCircle2 } from 'lucide-react'
import type { BuildPlanResponse, MealType } from '@/services'
import PlanMealSlot from './PlanMealSlot'
import NutritionalSummaryBar from './NutritionalSummaryBar'

interface PlanDayViewProps {
  plan: BuildPlanResponse
  isReadOnly?: boolean
  onOpenSwap?: (mealId: number, itemId: number, mealType?: MealType) => void
  onOpenAdd?: (mealId: number, mealType?: MealType) => void
}

export default function PlanDayView({ plan, onOpenSwap, onOpenAdd }: PlanDayViewProps) {
  const [activeDayIndex, setActiveDayIndex] = useState<number>(1)

  // Reset về Ngày 1 mỗi khi đổi sang thực đơn khác
  useEffect(() => {
    setActiveDayIndex(1)
  }, [plan.planId])

  const activeDay = useMemo(() => {
    return plan.planDays?.find((d) => d.dayIndex === activeDayIndex) || plan.planDays?.[0]
  }, [plan.planDays, activeDayIndex])

  // Tính macro cho ngày đang chọn
  const dayNutrition = useMemo(() => {
    let cal = 0
    let pro = 0
    let carb = 0
    let fat = 0

    if (activeDay?.planMeals) {
      for (const meal of activeDay.planMeals) {
        if (meal.planMealItems) {
          for (const item of meal.planMealItems) {
            const qty = item.quantity || 1
            const itemCal = item.calories ?? (item as any).combo?.calories ?? 0
            const itemPro = item.protein ?? (item as any).combo?.protein ?? 0
            const itemCarb = item.carbs ?? (item as any).combo?.carbs ?? 0
            const itemFat = item.fat ?? (item as any).combo?.fat ?? 0
            cal += itemCal * qty
            pro += itemPro * qty
            carb += itemCarb * qty
            fat += itemFat * qty
          }
        }
      }
    }

    return { cal, pro, carb, fat }
  }, [activeDay])

  const isReadOnly = plan.status === 'ARCHIVED'

  const totalNeededByComboId = useMemo(() => {
    const map: Record<number, number> = {}
    for (const day of plan.planDays || []) {
      for (const meal of day.planMeals || []) {
        for (const item of meal.planMealItems || []) {
          map[item.comboId] = (map[item.comboId] || 0) + (item.quantity || 1)
        }
      }
    }
    return map
  }, [plan.planDays])

  return (
    <div className="space-y-6">
      {/* Thanh chọn ngày (Day Selector Tabs) */}
      <div className="scrollbar-none flex items-center gap-2 overflow-x-auto pb-1">
        {plan.planDays?.map((day) => {
          const isSelected = day.dayIndex === (activeDay?.dayIndex || 1)
          const isAllCompleted =
            day.planMeals &&
            day.planMeals.length > 0 &&
            day.planMeals.every((m) => m.completed)

          return (
            <button
              key={day.id || day.dayIndex}
              type="button"
              onClick={() => setActiveDayIndex(day.dayIndex)}
              className={`flex min-h-[40px] shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-all ${
                isSelected
                  ? 'bg-leaf-600 text-white shadow-card'
                  : 'border border-line bg-white text-ink-muted hover:border-leaf-500 hover:bg-leaf-50 hover:text-leaf-700'
              }`}
            >
              <Calendar size={15} className={isSelected ? 'text-sun-300' : 'text-ink-subtle'} />
              <span>Ngày {day.dayIndex}</span>
              {isAllCompleted && (
                <CheckCircle2
                  size={15}
                  className={isSelected ? 'text-sun-300' : 'text-leaf-600'}
                />
              )}
            </button>
          )
        })}
      </div>

      {/* Tóm tắt dinh dưỡng ngày đang chọn */}
      <NutritionalSummaryBar
        calories={dayNutrition.cal}
        protein={dayNutrition.pro}
        carbs={dayNutrition.carb}
        fat={dayNutrition.fat}
        label={`Dinh dưỡng Ngày ${activeDay?.dayIndex || 1}`}
      />

      {/* Danh sách các bữa ăn trong ngày */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {activeDay?.planMeals && activeDay.planMeals.length > 0 ? (
          activeDay.planMeals.map((meal) => (
            <PlanMealSlot
              key={meal.id}
              meal={meal}
              planId={plan.planId}
              isReadOnly={isReadOnly}
              planStatus={plan.status}
              totalNeededByComboId={totalNeededByComboId}
              onOpenSwap={onOpenSwap}
              onOpenAdd={onOpenAdd}
            />
          ))
        ) : (
          <div className="col-span-full rounded-card border border-dashed border-line-strong bg-white p-8 text-center text-sm text-ink-muted">
            Chưa có bữa ăn nào được lên lịch cho ngày này.
          </div>
        )}
      </div>
    </div>
  )
}
