import { Flame, Beef, Wheat, Droplets } from 'lucide-react'

interface NutritionalSummaryBarProps {
  calories?: number
  protein?: number
  carbs?: number
  fat?: number
  label?: string
}

export default function NutritionalSummaryBar({
  calories = 0,
  protein = 0,
  carbs = 0,
  fat = 0,
  label = 'Chỉ số dinh dưỡng ước tính',
}: NutritionalSummaryBarProps) {
  return (
    <div className="rounded-card border border-line bg-paper-warm p-4 shadow-card">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-bold text-ink">{label}</span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-leaf-200 bg-leaf-50 px-3 py-1 text-xs font-bold text-leaf-700">
          <Flame size={14} className="text-soil-600" />
          {Math.round(calories).toLocaleString('vi-VN')} kcal
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {/* Protein */}
        <div className="flex items-center gap-3 rounded-xl border border-line bg-white p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-leaf-50 text-leaf-700">
            <Beef size={17} />
          </div>
          <div>
            <div className="text-xs font-medium text-ink-muted">Đạm (Protein)</div>
            <div className="text-sm font-bold text-ink">{protein.toFixed(1)}g</div>
          </div>
        </div>

        {/* Carbs */}
        <div className="flex items-center gap-3 rounded-xl border border-line bg-white p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sun-100 text-soil-700">
            <Wheat size={17} />
          </div>
          <div>
            <div className="text-xs font-medium text-ink-muted">Đường bột (Carbs)</div>
            <div className="text-sm font-bold text-ink">{carbs.toFixed(1)}g</div>
          </div>
        </div>

        {/* Fat */}
        <div className="flex items-center gap-3 rounded-xl border border-line bg-white p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-soil-50 text-soil-700">
            <Droplets size={17} />
          </div>
          <div>
            <div className="text-xs font-medium text-ink-muted">Chất béo (Fat)</div>
            <div className="text-sm font-bold text-ink">{fat.toFixed(1)}g</div>
          </div>
        </div>
      </div>
    </div>
  )
}
