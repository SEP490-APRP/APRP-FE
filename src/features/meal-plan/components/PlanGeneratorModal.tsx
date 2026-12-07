import { useState, useMemo, useEffect } from 'react'
import {
  Sparkles,
  Users,
  Calendar,
  DollarSign,
  ShieldCheck,
  X,
  RefreshCw,
  ChefHat,
  Check,
  AlertTriangle,
  AlertCircle,
  Info,
  ArrowRight,
  ArrowLeft,
  Utensils,
  Lightbulb,
  Minus,
  Plus,
  Layers,
} from 'lucide-react'
import { useGenerateAiPlan, usePreCheckPlan, useHealthProfile } from '../hooks/useMealPlanQueries'
import { useUiStore } from '@/stores/useUiStore'
import type { MealType, PlanPreCheckResponse, PlanScenarioOption } from '@/services'

interface PlanGeneratorModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess?: (planId: number) => void
}

const GOALS = [
  {
    id: 'Cơm gia đình ấm cúng',
    title: 'Cơm Nhà Tiết Kiệm',
    desc: 'Mâm cơm đậm vị quê hương, tối ưu chi phí từ nông sản giải cứu',
  },
  {
    id: 'Ăn chay thanh tịnh',
    title: 'Ăn Chay Thanh Đạm',
    desc: '100% rau củ quả thuần chay, giàu chất xơ và thanh lọc cơ thể',
  },
  {
    id: 'Eat clean giữ dáng',
    title: 'Eat Clean & Giữ Dáng',
    desc: 'Cân bằng dinh dưỡng, giàu đạm thực vật, ít tinh bột xấu',
  },
  {
    id: 'Bồi bổ sức khỏe',
    title: 'Bồi Bổ Năng Lượng',
    desc: 'Thực đơn đầy đủ vi chất, tăng cường sức đề kháng cho cả nhà',
  },
] as const

const DAY_PRESETS = [1, 2, 3, 5, 7] as const
const PEOPLE_PRESETS = [1, 2, 3, 4, 6] as const

function formatDigitsToVnd(digits: string): string {
  const clean = digits.replace(/\D/g, '')
  if (!clean) return ''
  return Number(clean).toLocaleString('vi-VN')
}

function parseVndDigits(raw: string): number | undefined {
  const clean = raw.replace(/\D/g, '')
  if (!clean) return undefined
  const num = parseInt(clean, 10)
  return Number.isFinite(num) && num > 0 ? num : undefined
}

export default function PlanGeneratorModal({
  isOpen,
  onClose,
  onSuccess,
}: PlanGeneratorModalProps) {
  const { data: profile } = useHealthProfile(isOpen)
  const generateMutation = useGenerateAiPlan()
  const preCheckMutation = usePreCheckPlan()

  // Form State
  const [selectedGoal, setSelectedGoal] = useState<string>(GOALS[0].id)
  const [numDays, setNumDays] = useState(3)
  const [numPeople, setNumPeople] = useState(2)
  const [budget, setBudget] = useState('620000')
  const [budgetTouched, setBudgetTouched] = useState(false)
  const [preferredMeals, setPreferredMeals] = useState<MealType[]>([
    'BREAKFAST',
    'LUNCH',
    'DINNER',
  ])
  const [isIntermittentFasting, setIsIntermittentFasting] = useState(false)
  const [extraNotes, setExtraNotes] = useState('')

  // Multi-step Flow State
  const [step, setStep] = useState<'INPUT' | 'ADVISORY'>('INPUT')
  const [preCheckData, setPreCheckData] = useState<PlanPreCheckResponse | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) {
      setErrorMessage(null)
      setStep('INPUT')
      setBudgetTouched(false)
    }
  }, [isOpen])

  // Ước tính chi phí tham khảo realtime ở Step 1 giúp người dùng nhập ngân sách hợp lý ngay từ đầu
  const realtimeEstimate = useMemo(() => {
    const combosPerMeal = Math.max(1, Math.ceil(numPeople / 3))
    let minPerDay = 0
    let stdPerDay = 0
    for (const m of preferredMeals) {
      const isBreakfast = m === 'BREAKFAST'
      minPerDay += (isBreakfast ? 45000 : 60000) * combosPerMeal
      stdPerDay += (isBreakfast ? 55000 : 75000) * combosPerMeal
    }
    const minTotal = Math.round((minPerDay * numDays) / 10000) * 10000
    const stdTotal = Math.round((stdPerDay * numDays) / 10000) * 10000
    return {
      combosPerMeal,
      totalMeals: numDays * preferredMeals.length,
      minTotal,
      stdTotal,
    }
  }, [numDays, numPeople, preferredMeals])

  // Tự động đồng bộ ngân sách gợi ý theo số ngày / số người / số bữa nếu người dùng chưa tự nhập tay
  useEffect(() => {
    if (!budgetTouched) {
      setBudget(String(realtimeEstimate.stdTotal))
    }
  }, [realtimeEstimate.stdTotal, budgetTouched])

  const toggleMealType = (m: MealType) => {
    setErrorMessage(null)
    if (preferredMeals.includes(m)) {
      if (preferredMeals.length > 1) {
        const next = preferredMeals.filter((item) => item !== m)
        setPreferredMeals(next)
        if (m !== 'BREAKFAST') {
          setIsIntermittentFasting(false)
        }
      }
    } else {
      const next = [...preferredMeals, m]
      setPreferredMeals(next)
      if (m === 'BREAKFAST') {
        setIsIntermittentFasting(false)
      }
    }
  }

  const selectStandardThreeMeals = () => {
    setPreferredMeals(['BREAKFAST', 'LUNCH', 'DINNER'])
    setIsIntermittentFasting(false)
  }

  const toggleIntermittentFasting = () => {
    if (isIntermittentFasting) {
      setIsIntermittentFasting(false)
      setPreferredMeals(['BREAKFAST', 'LUNCH', 'DINNER'])
    } else {
      setIsIntermittentFasting(true)
      setPreferredMeals(['LUNCH', 'DINNER'])
    }
  }

  const buildCombinedNotes = (): string | undefined => {
    const parts: string[] = []
    if (isIntermittentFasting) {
      parts.push('Nhịn ăn gián đoạn 16:8 (bỏ bữa sáng, tập trung Trưa & Tối)')
    }
    if (extraNotes.trim()) {
      parts.push(extraNotes.trim())
    }
    return parts.length > 0 ? parts.join('. ') : undefined
  }

  const triggerGenerate = async (
    days: number,
    people: number,
    targetBudgetValue?: number,
    mealTypes?: MealType[],
  ) => {
    try {
      setErrorMessage(null)
      const selectedMeals = mealTypes || preferredMeals
      const newPlan = await generateMutation.mutateAsync({
        goal: selectedGoal,
        numberOfDays: days,
        numberOfPeople: people,
        targetBudget: targetBudgetValue && targetBudgetValue > 0 ? targetBudgetValue : undefined,
        preferredMealTypes: selectedMeals,
        mealTypes: selectedMeals,
        extraNotes: buildCombinedNotes(),
      })

      useUiStore.getState().showToast('Đã tạo thực đơn dinh dưỡng thành công!', 'success')
      if (onSuccess) {
        onSuccess(newPlan.planId)
      }
      onClose()
    } catch (err: any) {
      console.error('Lỗi khi sinh thực đơn AI:', err)
      const rawMsg = err?.data?.message || err?.message || ''
      let userMsg =
        'Kho nông sản hiện không có đủ combo rau củ còn hàng phù hợp với các tiêu chí bạn đã chọn.'

      if (
        rawMsg.includes('No suitable combos') ||
        rawMsg.includes('không có đủ combo') ||
        rawMsg.includes('hết hàng')
      ) {
        userMsg =
          rawMsg.length > 30 && !rawMsg.includes('No suitable combos')
            ? rawMsg
            : 'Kho nông sản hiện chưa có đủ combo phù hợp với ngân sách, khẩu phần hoặc loại bữa bạn chọn. Vui lòng thử nới ngân sách, giảm số ngày hoặc đổi loại bữa.'
      } else if (rawMsg) {
        userMsg = rawMsg
      }

      setErrorMessage(userMsg)
      useUiStore.getState().showToast(userMsg, 'error')
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    const parsedBudget = parseVndDigits(budget)

    try {
      const checkRes = await preCheckMutation.mutateAsync({
        goal: selectedGoal,
        numberOfDays: numDays,
        numberOfPeople: numPeople,
        targetBudget: parsedBudget,
        preferredMealTypes: preferredMeals,
        mealTypes: preferredMeals,
      })

      // Chỉ mở bước Tư vấn khi thực sự thiếu ngân sách hoặc thiếu tồn kho/loại bữa.
      // Nếu 1–2 người nhưng ĐỦ ngân sách & ĐỦ kho -> tạo thẳng thực đơn luôn!
      const needAdvisory =
        checkRes.shouldShowAdvisory !== undefined
          ? checkRes.shouldShowAdvisory
          : !checkRes.isFeasible || Boolean(checkRes.hasBudgetWarning) || Boolean(checkRes.hasStockShortage)

      if (needAdvisory) {
        setPreCheckData(checkRes)
        setStep('ADVISORY')
        return
      }

      await triggerGenerate(numDays, numPeople, parsedBudget, preferredMeals)
    } catch (err: any) {
      console.error('Precheck error, proceeding with generation:', err)
      await triggerGenerate(numDays, numPeople, parsedBudget, preferredMeals)
    }
  }

  const scenariosList: PlanScenarioOption[] = useMemo(() => {
    return preCheckData?.scenarios ?? preCheckData?.suggestedScenarios ?? []
  }, [preCheckData])

  const canProceedOriginal =
    preCheckData?.canProceedAsRequested !== undefined
      ? preCheckData.canProceedAsRequested
      : !preCheckData?.hasStockShortage

  const handleApplyScenario = async (sc: PlanScenarioOption) => {
    setErrorMessage(null)
    const daysToUse = sc.suggestedDays || sc.adjustedDays || numDays
    const rawBudget = sc.suggestedBudget || sc.adjustedBudget
    const budgetToUse =
      sc.estimatedCost && (!rawBudget || rawBudget < sc.estimatedCost)
        ? Math.round(sc.estimatedCost)
        : rawBudget || (sc.estimatedCost ? Math.round(sc.estimatedCost) : undefined)
    const rawMeals = sc.suggestedMealTypes || sc.adjustedMealTypes
    const mealsToUse =
      rawMeals && rawMeals.length > 0 ? (rawMeals as MealType[]) : preferredMeals

    await triggerGenerate(daysToUse, numPeople, budgetToUse, mealsToUse)
  }

  const handleProceedAnyway = async () => {
    if (!canProceedOriginal) return
    setErrorMessage(null)
    const parsedBudget = parseVndDigits(budget)
    await triggerGenerate(numDays, numPeople, parsedBudget, preferredMeals)
  }

  if (!isOpen) return null

  const parsedCurrentBudget = parseVndDigits(budget)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="fixed inset-0 bg-ink/55 backdrop-blur-xs" onClick={onClose} />

      {/* Modal Dialog */}
      <div className="relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-panel border border-line bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line bg-paper-warm px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-card bg-leaf-600 text-white shadow-card">
              <Sparkles size={20} className="text-sun-300" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-ink leading-snug">
                {step === 'ADVISORY'
                  ? 'Gợi Ý Điều Chỉnh Thực Đơn Khả Thi'
                  : 'Lên Thực Đơn Dinh Dưỡng Bằng AI'}
              </h3>
              <p className="text-xs text-ink-muted">
                {step === 'ADVISORY'
                  ? 'Phân tích tồn kho thực tế và ngân sách trên sàn CapNong'
                  : 'Tự động phối các combo nông sản giải cứu theo khẩu phần & ngân sách'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-full p-2 text-ink-muted hover:bg-line/50 hover:text-ink transition"
          >
            <X size={18} />
          </button>
        </div>

        {/* STEP 1: FORM INPUT */}
        {step === 'INPUT' ? (
          <form onSubmit={handleSubmit} className="scrollbar-modal flex-1 overflow-y-auto p-6 space-y-5">
            {/* Lỗi nếu có */}
            {errorMessage && (
              <div className="flex items-start gap-3 rounded-card border border-sale/30 bg-sale-soft p-4 text-sm text-ink">
                <AlertCircle size={20} className="mt-0.5 shrink-0 text-sale" />
                <div className="flex-1 space-y-1.5">
                  <div className="font-bold text-sale">Không thể tạo thực đơn dinh dưỡng</div>
                  <p className="text-xs leading-relaxed text-ink">{errorMessage}</p>
                  <div className="rounded-xl border border-sale/20 bg-white/80 p-3 text-xs text-ink-muted">
                    <span className="mb-1 block font-semibold text-ink">Gợi ý xử lý:</span>
                    <ul className="list-inside list-disc space-y-0.5">
                      <li>Giảm số ngày lên kế hoạch hoặc chỉ chọn 2 bữa chính (Trưa & Tối)</li>
                      <li>Nới lỏng ngân sách hoặc chọn chế độ "Không giới hạn"</li>
                      <li>Kiểm tra lại danh sách Dị ứng trong <strong>Hồ sơ sức khỏe</strong></li>
                    </ul>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorMessage(null)}
                  className="rounded-full p-1 text-ink-muted hover:text-sale"
                >
                  <X size={16} />
                </button>
              </div>
            )}

            {/* Banner bảo vệ dị ứng */}
            {profile?.allergens && profile.allergens.length > 0 && (
              <div className="flex items-start gap-3 rounded-card border border-leaf-200 bg-leaf-50 p-3.5 text-xs text-leaf-900">
                <ShieldCheck size={18} className="mt-0.5 shrink-0 text-leaf-700" />
                <div className="leading-relaxed">
                  <span className="font-bold">Đã bật bộ lọc an toàn dị ứng: </span>
                  AI sẽ tự động loại trừ 100% combo chứa{' '}
                  <span className="font-bold text-sale">
                    {profile.allergens.map((a) => a.name).join(', ')}
                  </span>
                  .
                </div>
              </div>
            )}

            {/* 1. Mục tiêu dinh dưỡng */}
            <div className="space-y-2.5">
              <label className="block text-sm font-bold text-ink">
                1. Chọn mục tiêu dinh dưỡng
              </label>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {GOALS.map((g) => {
                  const isSelected = selectedGoal === g.id
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setSelectedGoal(g.id)}
                      className={`flex flex-col rounded-card border p-3.5 text-left transition-all ${
                        isSelected
                          ? 'border-leaf-600 bg-leaf-50 ring-2 ring-leaf-600/20 shadow-xs'
                          : 'border-line bg-white hover:border-line-strong hover:bg-paper'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-ink">{g.title}</span>
                        {isSelected && (
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-leaf-600 text-white">
                            <Check size={12} strokeWidth={3} />
                          </span>
                        )}
                      </div>
                      <span className="mt-1 text-xs leading-relaxed text-ink-muted">{g.desc}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* 2. Số ngày & Số người */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Số ngày */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 text-sm font-bold text-ink">
                    <Calendar size={15} className="text-leaf-700" />
                    <span>Số ngày lên kế hoạch</span>
                  </label>
                  <div className="flex items-center gap-1 rounded-lg border border-line bg-paper px-1 py-0.5">
                    <button
                      type="button"
                      disabled={numDays <= 1}
                      onClick={() => setNumDays((d) => Math.max(1, d - 1))}
                      aria-label="Giảm số ngày"
                      className="rounded p-1 text-ink-muted hover:bg-white hover:text-ink disabled:opacity-40"
                    >
                      <Minus size={12} />
                    </button>
                    <span className="min-w-[44px] text-center text-xs font-bold text-leaf-700">
                      {numDays} ngày
                    </span>
                    <button
                      type="button"
                      disabled={numDays >= 7}
                      onClick={() => setNumDays((d) => Math.min(7, d + 1))}
                      aria-label="Tăng số ngày"
                      className="rounded p-1 text-ink-muted hover:bg-white hover:text-ink disabled:opacity-40"
                    >
                      <Plus size={12} />
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-1 rounded-xl border border-line bg-paper p-1">
                  {DAY_PRESETS.map((days) => (
                    <button
                      key={days}
                      type="button"
                      onClick={() => setNumDays(days)}
                      className={`flex-1 rounded-lg py-2 text-xs font-bold transition ${
                        numDays === days
                          ? 'bg-leaf-600 text-white shadow-xs'
                          : 'text-ink-muted hover:bg-white hover:text-ink'
                      }`}
                    >
                      {days}N
                    </button>
                  ))}
                </div>
              </div>

              {/* Số người */}
              <div className="space-y-2">
                <label className="flex items-center gap-1.5 text-sm font-bold text-ink">
                  <Users size={15} className="text-leaf-700" />
                  <span>Số người ăn</span>
                </label>
                <div className="flex items-center gap-1 rounded-xl border border-line bg-paper p-1">
                  {PEOPLE_PRESETS.map((people) => (
                    <button
                      key={people}
                      type="button"
                      onClick={() => setNumPeople(people)}
                      className={`flex-1 rounded-lg py-2 text-xs font-bold transition ${
                        numPeople === people
                          ? 'bg-leaf-600 text-white shadow-xs'
                          : 'text-ink-muted hover:bg-white hover:text-ink'
                      }`}
                    >
                      {people} người
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Mẹo khẩu phần nhẹ ngay tại Step 1 (không chặn luồng bằng Advisory bắt buộc) */}
            {numPeople <= 2 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-leaf-200 bg-leaf-50/80 px-3.5 py-2.5 text-xs text-leaf-900">
                <div className="flex items-start gap-2">
                  <Info size={15} className="mt-0.5 shrink-0 text-leaf-700" />
                  <span className="leading-relaxed">
                    Combo nông sản thường đóng gói chuẩn <b>3–4 người</b>. Với <b>{numPeople} người</b>, bạn có thể chia 1 combo nấu 2 bữa hoặc chọn 2 bữa chính để tiết kiệm hơn.
                  </span>
                </div>
                {preferredMeals.length >= 3 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPreferredMeals(['LUNCH', 'DINNER'])
                      setIsIntermittentFasting(false)
                    }}
                    className="shrink-0 self-start sm:self-center rounded-lg border border-leaf-600/30 bg-white px-2.5 py-1.5 text-xs font-bold text-leaf-700 hover:bg-leaf-100 transition"
                  >
                    Chọn 2 bữa chính
                  </button>
                )}
              </div>
            )}

            {/* 3. Bữa ăn trong ngày & Ngân sách */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Các bữa ăn */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-sm font-bold text-ink">Các bữa ăn trong ngày</label>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={selectStandardThreeMeals}
                      className="font-semibold text-leaf-700 hover:underline"
                    >
                      3 bữa chuẩn
                    </button>
                    <span className="text-line-strong">|</span>
                    <button
                      type="button"
                      onClick={toggleIntermittentFasting}
                      className={`font-semibold transition ${
                        isIntermittentFasting
                          ? 'text-soil-700 underline'
                          : 'text-ink-muted hover:text-soil-700'
                      }`}
                      title="Chế độ nhịn ăn gián đoạn 16:8: bỏ bữa sáng, dồn năng lượng vào bữa trưa và tối"
                    >
                      Nhịn ăn 16:8
                    </button>
                  </div>
                </div>

                <div className="flex gap-2">
                  {[
                    { id: 'BREAKFAST' as MealType, label: 'Sáng' },
                    { id: 'LUNCH' as MealType, label: 'Trưa' },
                    { id: 'DINNER' as MealType, label: 'Tối' },
                  ].map((m) => {
                    const isChecked = preferredMeals.includes(m.id)
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleMealType(m.id)}
                        className={`flex-1 rounded-xl border py-2.5 text-xs font-bold transition ${
                          isChecked
                            ? 'border-leaf-600 bg-leaf-50 text-leaf-800'
                            : 'border-line bg-paper text-ink-muted hover:bg-white hover:text-ink'
                        }`}
                      >
                        {isChecked ? '✓ ' : ''}Bữa {m.label}
                      </button>
                    )
                  })}
                </div>

                {isIntermittentFasting && (
                  <p className="text-xs font-medium text-soil-700">
                    Đang bật chế độ 16:8 (bỏ bữa sáng, tập trung Trưa & Tối).
                  </p>
                )}
              </div>

              {/* Ngân sách */}
              <div className="space-y-2">
                <label className="flex items-center gap-1.5 text-sm font-bold text-ink">
                  <DollarSign size={15} className="text-leaf-700" />
                  <span>Ngân sách tối đa (VNĐ)</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formatDigitsToVnd(budget)}
                    onChange={(e) => {
                      setBudgetTouched(true)
                      setBudget(e.target.value.replace(/\D/g, ''))
                    }}
                    placeholder="Để trống nếu không giới hạn"
                    className="w-full rounded-xl border border-line-strong bg-white px-3.5 py-2.5 pr-12 text-sm font-semibold text-ink placeholder:font-normal placeholder:text-ink-subtle focus:border-leaf-600 focus:outline-hidden"
                  />
                  {budget ? (
                    <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-ink-muted">
                      đ
                    </span>
                  ) : null}
                </div>

                {/* Gợi ý ngân sách tham khảo theo cấu hình đang chọn */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setBudgetTouched(true)
                      setBudget(String(realtimeEstimate.minTotal))
                    }}
                    className="rounded-lg border border-line bg-paper px-2.5 py-1 text-xs font-semibold text-ink-muted hover:border-leaf-500 hover:bg-leaf-50 hover:text-leaf-700 transition"
                  >
                    Tiết kiệm (~{realtimeEstimate.minTotal.toLocaleString('vi-VN')}đ)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBudgetTouched(false)
                      setBudget(String(realtimeEstimate.stdTotal))
                    }}
                    className="rounded-lg border border-line bg-paper px-2.5 py-1 text-xs font-semibold text-ink-muted hover:border-leaf-500 hover:bg-leaf-50 hover:text-leaf-700 transition"
                  >
                    Vừa đủ (~{realtimeEstimate.stdTotal.toLocaleString('vi-VN')}đ)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBudgetTouched(true)
                      setBudget('')
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                      !budget
                        ? 'border-leaf-600 bg-leaf-50 text-leaf-800'
                        : 'border-line bg-paper text-ink-muted hover:border-leaf-500 hover:text-leaf-700'
                    }`}
                  >
                    Không giới hạn
                  </button>
                </div>
              </div>
            </div>

            {/* Ghi chú thêm */}
            <div className="space-y-2">
              <label className="block text-sm font-bold text-ink">
                Sở thích hoặc yêu cầu thêm <span className="font-normal text-ink-muted">(Tùy chọn)</span>
              </label>
              <input
                type="text"
                value={extraNotes}
                onChange={(e) => setExtraNotes(e.target.value)}
                placeholder="Ví dụ: Ưu tiên canh rau thanh mát, hạn chế đồ cay nóng..."
                className="w-full rounded-xl border border-line-strong bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle focus:border-leaf-600 focus:outline-hidden"
              />
            </div>

            {/* Nút Submit */}
            <div className="pt-1">
              <button
                type="submit"
                disabled={preCheckMutation.isPending || generateMutation.isPending}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-leaf-600 px-5 py-3 text-sm font-bold text-white shadow-card hover:bg-leaf-700 disabled:opacity-50 transition"
              >
                {preCheckMutation.isPending || generateMutation.isPending ? (
                  <>
                    <RefreshCw size={18} className="animate-spin text-sun-300" />
                    <span>AI đang kiểm tra tồn kho & thiết kế thực đơn...</span>
                  </>
                ) : (
                  <>
                    <ChefHat size={18} className="text-sun-300" />
                    <span>Tạo Thực Đơn Với AI</span>
                  </>
                )}
              </button>
            </div>
          </form>
        ) : (
          /* STEP 2: AI ADVISORY & CONTEXT-AWARE SCENARIOS */
          <div className="scrollbar-modal flex-1 overflow-y-auto p-6 space-y-5">
            {/* Tổng quan cấu hình đang kiểm tra */}
            <div className="grid grid-cols-2 gap-3 rounded-card border border-line bg-paper-warm p-4 text-xs sm:grid-cols-4">
              <div>
                <span className="block text-ink-muted">Quy mô</span>
                <span className="mt-0.5 block text-sm font-bold text-ink">
                  {numDays} ngày · {numPeople} người
                </span>
              </div>
              <div>
                <span className="block text-ink-muted">Số bữa & suất</span>
                <span className="mt-0.5 block text-sm font-bold text-ink">
                  {preCheckData?.totalMeals ?? numDays * preferredMeals.length} bữa ({preCheckData?.totalCombosNeeded ?? 0} suất)
                </span>
              </div>
              <div>
                <span className="block text-ink-muted">Mức tối thiểu kho</span>
                <span className="mt-0.5 block text-sm font-bold text-leaf-700">
                  {preCheckData?.estimatedMinCost
                    ? `${preCheckData.estimatedMinCost.toLocaleString('vi-VN')}đ`
                    : '---'}
                </span>
              </div>
              <div>
                <span className="block text-ink-muted">Ngân sách bạn nhập</span>
                <span
                  className={`mt-0.5 block text-sm font-bold ${
                    preCheckData?.hasBudgetWarning ? 'text-sale' : 'text-ink'
                  }`}
                >
                  {parsedCurrentBudget
                    ? `${parsedCurrentBudget.toLocaleString('vi-VN')}đ`
                    : 'Không giới hạn'}
                </span>
              </div>
            </div>

            {/* Lỗi khi áp dụng phương án */}
            {errorMessage && (
              <div className="flex items-start gap-3 rounded-card border border-sale/30 bg-sale-soft p-4 text-xs text-ink">
                <AlertCircle size={18} className="mt-0.5 shrink-0 text-sale" />
                <div className="flex-1 space-y-1">
                  <div className="text-sm font-bold text-sale">Chưa thể áp dụng phương án</div>
                  <p className="leading-relaxed text-ink">{errorMessage}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorMessage(null)}
                  className="p-1 text-ink-muted hover:text-sale"
                >
                  <X size={16} />
                </button>
              </div>
            )}

            {/* Cảnh báo tồn kho / thiếu loại bữa */}
            {preCheckData?.hasStockShortage && (
              <div className="flex items-start gap-3 rounded-card border border-sale/30 bg-sale-soft p-4 text-xs text-ink">
                <AlertCircle size={20} className="mt-0.5 shrink-0 text-sale" />
                <div className="flex-1 space-y-1">
                  <div className="text-sm font-bold text-sale">
                    Kho nông sản chưa đáp ứng đủ cấu hình ban đầu
                  </div>
                  <p className="leading-relaxed text-ink">
                    {preCheckData.stockShortageMessage ||
                      'Một số bữa ăn hoặc tổng số suất tồn kho hiện chưa đủ cho cấu hình này. Hãy chọn phương án khả thi bên dưới.'}
                  </p>
                </div>
              </div>
            )}

            {/* Cảnh báo ngân sách */}
            {preCheckData?.hasBudgetWarning && (
              <div className="flex items-start gap-3 rounded-card border border-sun-500/45 bg-sun-100/65 p-4 text-xs text-soil-900">
                <AlertTriangle size={20} className="mt-0.5 shrink-0 text-soil-700" />
                <div className="flex-1 space-y-1">
                  <div className="text-sm font-bold text-soil-900">
                    Ngân sách thấp hơn chi phí tối thiểu thực tế
                  </div>
                  <p className="leading-relaxed text-soil-800">{preCheckData.budgetAdvice}</p>
                </div>
              </div>
            )}

            {/* Gợi ý khẩu phần (mềm, đi kèm tham khảo) */}
            {preCheckData?.hasPortionWarning && preCheckData.portionAdvice && (
              <div className="flex items-start gap-3 rounded-card border border-leaf-200 bg-leaf-50 p-3.5 text-xs text-leaf-900">
                <Info size={18} className="mt-0.5 shrink-0 text-leaf-700" />
                <div className="space-y-0.5">
                  <div className="font-bold text-leaf-900">
                    Lưu ý định lượng (Combo chuẩn 3–4 người)
                  </div>
                  <p className="leading-relaxed text-leaf-800">{preCheckData.portionAdvice}</p>
                </div>
              </div>
            )}

            {/* Danh sách phương án tối ưu đã kiểm chứng khả thi */}
            {scenariosList.length > 0 && (
              <div className="space-y-3 pt-1">
                <div className="flex items-center gap-2 text-sm font-bold text-ink">
                  <Lightbulb size={16} className="text-soil-600" />
                  <span>Các phương án khả thi AI đề xuất cho bạn</span>
                </div>

                <div className="space-y-3">
                  {scenariosList.map((sc, idx) => {
                    const key = sc.scenarioKey || sc.scenarioId || `scenario-${idx}`
                    const isFitsBudget = sc.fitsBudget === true
                    const isDaysOpt = key === 'REDUCE_DAYS'
                    const isHybridOpt = key === 'HYBRID_OPTIMIZE' || key === 'HYBRID_EXTEND_DAYS'
                    const isBudgetOpt = key === 'REALISTIC_BUDGET' || key === 'MIN_STARTER'
                    const estCost = sc.estimatedCost || sc.suggestedBudget || sc.adjustedBudget
                    const delta = sc.budgetDelta ?? 0

                    return (
                      <div
                        key={key}
                        className={`flex flex-col justify-between gap-3.5 rounded-card border p-4 transition sm:flex-row sm:items-center ${
                          idx === 0 && isFitsBudget
                            ? 'border-leaf-600/40 bg-leaf-50/75 shadow-xs'
                            : 'border-line bg-white hover:border-leaf-500/40 hover:bg-paper'
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            {isDaysOpt ? (
                              <Calendar size={15} className="shrink-0 text-leaf-700" />
                            ) : isHybridOpt ? (
                              <Layers size={15} className="shrink-0 text-leaf-700" />
                            ) : isBudgetOpt ? (
                              <DollarSign size={15} className="shrink-0 text-soil-700" />
                            ) : (
                              <Utensils size={15} className="shrink-0 text-leaf-700" />
                            )}
                            <span className="text-sm font-bold text-ink">{sc.title}</span>
                            {sc.badge && (
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                  isFitsBudget
                                    ? 'bg-leaf-600 text-white'
                                    : 'bg-soil-100 text-soil-800'
                                }`}
                              >
                                {sc.badge}
                              </span>
                            )}
                          </div>

                          <p className="text-xs leading-relaxed text-ink-muted">
                            {sc.description}
                          </p>

                          <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                            {estCost ? (
                              <span className="rounded-lg border border-line bg-white px-2.5 py-1 font-bold text-leaf-700">
                                Ước tính: {estCost.toLocaleString('vi-VN')}đ
                              </span>
                            ) : null}
                            {parsedCurrentBudget ? (
                              isFitsBudget ? (
                                <span className="font-semibold text-leaf-700">
                                  ✓ Nằm trong ngân sách
                                </span>
                              ) : delta > 0 ? (
                                <span className="font-semibold text-soil-700">
                                  Cần thêm +{delta.toLocaleString('vi-VN')}đ
                                </span>
                              ) : null
                            ) : null}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={generateMutation.isPending}
                          onClick={() => handleApplyScenario(sc)}
                          className={`inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition disabled:opacity-50 ${
                            idx === 0
                              ? 'bg-leaf-600 text-white shadow-xs hover:bg-leaf-700'
                              : 'border border-leaf-600 bg-white text-leaf-700 hover:bg-leaf-50'
                          }`}
                        >
                          {generateMutation.isPending ? (
                            <RefreshCw size={14} className="animate-spin" />
                          ) : (
                            <>
                              <span>Chọn phương án này</span>
                              <ArrowRight size={14} />
                            </>
                          )}
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Thanh hành động đáy */}
            <div className="flex flex-col-reverse justify-between gap-3 border-t border-line pt-4 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={() => setStep('INPUT')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-ink transition"
              >
                <ArrowLeft size={15} />
                <span>Quay lại chỉnh sửa</span>
              </button>

              {canProceedOriginal ? (
                <button
                  type="button"
                  disabled={generateMutation.isPending}
                  onClick={handleProceedAnyway}
                  className="min-h-[40px] rounded-xl border border-line-strong bg-white px-4 py-2 text-xs font-bold text-ink hover:bg-paper transition disabled:opacity-50"
                >
                  Vẫn tạo theo cấu hình ban đầu
                </button>
              ) : (
                <span className="text-xs font-medium text-sale">
                  Không thể tạo với cấu hình gốc do thiếu tồn kho — hãy chọn phương án trên hoặc chỉnh sửa lại.
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
