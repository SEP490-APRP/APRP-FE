import { useState, useEffect, useMemo } from 'react'
import { globalShowConfirm } from '@/components/common/Popup'
import {
  Sparkles,
  HeartPulse,
  ShoppingBag,
  Calendar,
  Users,
  DollarSign,
  CheckCircle2,
  Archive,
  Trash2,
  RefreshCw,
  ChefHat,
  ChevronDown,
  AlertTriangle,
  Store,
  ArrowLeftRight,
  ShieldAlert,
} from 'lucide-react'
import {
  useMyPlans,
  useMealPlanDetail,
  useConfirmPlan,
  useArchivePlan,
  useDeletePlan,
  useReplaceMealItem,
  useAddMealItem,
  useHealthProfile,
  PlanDayView,
  HealthProfileModal,
  PlanGeneratorModal,
  ShoppingListModal,
  SwapComboModal,
  PlanAiCopilotDrawer,
} from '@/features/meal-plan'
import type { PlanStatus, MealType } from '@/services'
import mealBanner from '@/assets/ai-meal.jpg'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/stores'
import { useUiStore } from '@/stores/useUiStore'
import { useAddedMealPlansStore } from '../features/meal-plan/stores/useAddedMealPlansStore'
import { getErrorMessage } from '@/utils'

const PLAN_STATUS_LABELS: Record<PlanStatus, string> = {
  CONFIRMED: 'Đã xác nhận',
  AI_DRAFT: 'Bản nháp AI',
  ARCHIVED: 'Lưu trữ',
  DRAFT: 'Đang soạn',
}

export default function MealPlanPage() {
  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null)
  const [isGeneratorOpen, setIsGeneratorOpen] = useState(false)
  const [isHealthProfileOpen, setIsHealthProfileOpen] = useState(false)
  const [isShoppingListOpen, setIsShoppingListOpen] = useState(false)
  const [isCopilotOpen, setIsCopilotOpen] = useState(false)
  const [copilotInitialPrompt, setCopilotInitialPrompt] = useState<string | null>(null)

  const openCopilotWithPrompt = (prompt?: string) => {
    setCopilotInitialPrompt(prompt ?? null)
    setIsCopilotOpen(true)
  }

  // Swap / Add Modal State
  const [modalMode, setModalMode] = useState<'swap' | 'add'>('swap')
  const [swapTarget, setSwapTarget] = useState<{
    mealId: number
    itemId: number
    mealType?: MealType
  } | null>(null)

  const { user } = useAuth()
  const navigate = useNavigate()
  const isBuyer = user?.role === 'buyer'
  const requireLogin = (open: () => void) => () => {
    if (isBuyer) return open()
    useUiStore.getState().showToast('Đăng nhập tài khoản khách hàng để dùng Thực đơn AI.', 'info')
    navigate('/dang-nhap', { state: { from: { pathname: '/ke-hoach-an-uong' } } })
  }

  const { data: plansPage, isLoading: isPlansLoading } = useMyPlans(undefined, 1, 20, isBuyer)
  const { data: activePlanData, isLoading: isDetailLoading } = useMealPlanDetail(selectedPlanId)
  const activePlan =
    selectedPlanId && activePlanData?.planId === selectedPlanId ? activePlanData : undefined
  const { data: profile } = useHealthProfile(isBuyer)

  const confirmPlanMutation = useConfirmPlan()
  const archivePlanMutation = useArchivePlan()
  const deletePlanMutation = useDeletePlan()
  const replaceMealItemMutation = useReplaceMealItem(selectedPlanId || 0)
  const addMealItemMutation = useAddMealItem(selectedPlanId || 0)

  // Tự động đồng bộ plan đang chọn khi tải danh sách, tạo mới hoặc sau khi xóa thực đơn
  useEffect(() => {
    const list = plansPage?.content
    if (!list) return
    if (list.length === 0) {
      if (selectedPlanId !== null) {
        setSelectedPlanId(null)
      }
      return
    }
    const existsInList = selectedPlanId !== null && list.some((p) => p.planId === selectedPlanId)
    if (!existsInList && (!activePlanData || activePlanData.planId !== selectedPlanId)) {
      setSelectedPlanId(list[0].planId)
    }
  }, [plansPage, selectedPlanId, activePlanData])

  // Kiểm tra xung đột giữa Dị ứng của Buyer và các Combo trong plan nháp (AI_DRAFT & DRAFT)
  const isDraftPlan = activePlan?.status === 'AI_DRAFT' || activePlan?.status === 'DRAFT'
  const allergenConflicts = useMemo(() => {
    if (!activePlan || !isDraftPlan || !profile?.allergens || profile.allergens.length === 0) {
      return []
    }
    const foundConflicts = new Set<string>()
    const strip = (s: string) =>
      s
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'd')

    for (const day of activePlan.planDays || []) {
      for (const meal of day.planMeals || []) {
        for (const item of meal.planMealItems || []) {
          const comboText = strip(
            [
              item.comboName || '',
              item.aiDescription || '',
              item.combo?.description || '',
              ...(item.combo?.ingredients || []),
              ...(item.combo?.allergenNames || []),
            ].join(' '),
          )
          for (const a of profile.allergens) {
            const rawTokens = a.name
              .split(/[,;/]+/)
              .map((t) => strip(t.trim()))
              .filter(Boolean)
            for (const token of rawTokens) {
              if (token.length >= 2 && comboText.includes(token)) {
                foundConflicts.add(a.name)
              }
            }
          }
        }
      }
    }
    return Array.from(foundConflicts)
  }, [activePlan, profile])

  // Tổng chi phí ước tính thực tế (ưu tiên totalCost / totalEstimatedPrice từ BE, fallback cộng từ các bữa)
  const resolvedTotalEstimatedPrice = useMemo(() => {
    if (!activePlan) return 0
    const fromBackend = activePlan.totalCost ?? activePlan.totalEstimatedPrice
    if (fromBackend && fromBackend > 0) return fromBackend
    let total = 0
    for (const day of activePlan.planDays || []) {
      for (const meal of day.planMeals || []) {
        for (const item of meal.planMealItems || []) {
          const qty = item.quantity || 1
          const price = item.unitPriceSnapshot || (item.combo as any)?.price || 0
          total += Number(price) * qty
        }
      }
    }
    return total
  }, [activePlan])

  // Kiểm tra vượt ngân sách mục tiêu
  const budgetOverrun = useMemo(() => {
    if (!activePlan?.targetBudget || activePlan.targetBudget <= 0) return null
    const totalCost = resolvedTotalEstimatedPrice
    const diff = totalCost - activePlan.targetBudget
    return diff > 0 ? { totalCost, target: activePlan.targetBudget, excess: diff } : null
  }, [activePlan, resolvedTotalEstimatedPrice])

  // Kiểm tra combo hết hàng hoặc không đủ số lượng (tính cả cộng dồn toàn thực đơn)
  const outOfStockItems = useMemo(() => {
    if (!activePlan?.planDays) return []
    const totalNeededByComboId = new Map<number, number>()
    for (const day of activePlan.planDays) {
      for (const meal of day.planMeals || []) {
        for (const item of meal.planMealItems || []) {
          const qty = item.quantity || 1
          totalNeededByComboId.set(
            item.comboId,
            (totalNeededByComboId.get(item.comboId) || 0) + qty,
          )
        }
      }
    }

    const depleted: {
      dayIndex: number
      mealId: number
      itemId: number
      comboId: number
      comboName: string
      mealType?: MealType
      partialOnly?: boolean
      remainingStock?: number
      requiredQty?: number
    }[] = []
    for (const day of activePlan.planDays) {
      for (const meal of day.planMeals || []) {
        for (const item of meal.planMealItems || []) {
          const maxStock = item.remainingStock ?? item.combo?.remainingStock
          const totalNeeded = totalNeededByComboId.get(item.comboId) ?? item.quantity
          const trulyOut = maxStock !== undefined ? maxStock <= 0 : item.inStock === false
          const partialShortage =
            !trulyOut &&
            maxStock !== undefined &&
            maxStock > 0 &&
            (item.inStock === false || maxStock < totalNeeded)
          if (trulyOut || partialShortage) {
            depleted.push({
              dayIndex: day.dayIndex,
              mealId: meal.id,
              itemId: item.id,
              comboId: item.comboId,
              comboName: item.comboName || item.combo?.comboName || 'Combo',
              mealType: meal.mealType,
              partialOnly: partialShortage,
              remainingStock: maxStock,
              requiredQty: Math.max(item.quantity, totalNeeded),
            })
          }
        }
      }
    }
    return depleted
  }, [activePlan])

  // Thống kê gom cụm nhà vườn tối ưu phí ship
  const farmClustering = useMemo(() => {
    if (!activePlan?.planDays) return { farmCount: 0, farmNames: [] as string[] }
    const farms = new Set<string>()
    for (const day of activePlan.planDays) {
      for (const meal of day.planMeals || []) {
        for (const item of meal.planMealItems || []) {
          if (item.combo?.shopName) {
            farms.add(item.combo.shopName)
          }
        }
      }
    }
    return { farmCount: farms.size, farmNames: Array.from(farms) }
  }, [activePlan])

  const hasUnconfiguredProfile =
    !profile || (!profile.dietPreference && (!profile.allergens || profile.allergens.length === 0))

  const handleOpenSwap = (mealId: number, itemId: number, mealType?: MealType) => {
    setModalMode('swap')
    setSwapTarget({ mealId, itemId, mealType })
  }

  const handleOpenAdd = (mealId: number, mealType?: MealType) => {
    setModalMode('add')
    setSwapTarget({ mealId, itemId: 0, mealType })
  }

  const handleSelectNewCombo = async (newComboId: number) => {
    if (!swapTarget || !selectedPlanId) return
    try {
      if (modalMode === 'add') {
        await addMealItemMutation.mutateAsync({
          mealId: swapTarget.mealId,
          request: { comboId: newComboId, quantity: 1 },
        })
        useUiStore.getState().showToast('Đã thêm combo vào bữa ăn thành công!')
      } else {
        await replaceMealItemMutation.mutateAsync({
          mealId: swapTarget.mealId,
          itemId: swapTarget.itemId,
          request: { newComboId },
        })
        useUiStore.getState().showToast('Đã đổi combo cho bữa ăn thành công!')
      }
      setSwapTarget(null)
    } catch (err: unknown) {
      useUiStore
        .getState()
        .showToast(getErrorMessage(err, 'Không thể cập nhật combo cho bữa ăn'), 'error')
    }
  }

  const handleConfirmPlan = async () => {
    if (!selectedPlanId) return
    try {
      await confirmPlanMutation.mutateAsync(selectedPlanId)
      useUiStore
        .getState()
        .showToast(
          'Đã xác nhận thực đơn! Bạn có thể bắt đầu theo dõi và đánh dấu bữa ăn hàng ngày.',
        )
    } catch (err: unknown) {
      useUiStore.getState().showToast(getErrorMessage(err, 'Có lỗi khi xác nhận thực đơn'), 'error')
    }
  }

  const handleArchivePlan = async () => {
    if (!selectedPlanId) return
    if (
      await globalShowConfirm(
        'Lưu trữ thực đơn này?',
        'Sau khi lưu trữ, thực đơn sẽ hoàn tất và không thể chỉnh sửa tiếp.',
        { warning: true, confirmText: 'Lưu trữ' },
      )
    ) {
      try {
        await archivePlanMutation.mutateAsync(selectedPlanId)
        useUiStore.getState().showToast('Đã lưu trữ thực đơn vào lịch sử thành công.')
      } catch (err: unknown) {
        useUiStore.getState().showToast(getErrorMessage(err, 'Có lỗi khi lưu trữ thực đơn'), 'error')
      }
    }
  }

  const handleDeletePlan = async () => {
    if (!selectedPlanId) return
    const deletedId = selectedPlanId
    if (
      await globalShowConfirm('Xóa bản nháp thực đơn?', 'Bản nháp đã xóa không khôi phục được.', {
        danger: true,
        confirmText: 'Xóa bản nháp',
      })
    ) {
      try {
        await deletePlanMutation.mutateAsync(deletedId)
        useAddedMealPlansStore.getState().clearPlanAdded(deletedId)
        setIsCopilotOpen(false)
        setIsShoppingListOpen(false)
        setSwapTarget(null)
        const remaining = (plansPage?.content || []).filter((p) => p.planId !== deletedId)
        setSelectedPlanId(remaining.length > 0 ? remaining[0].planId : null)
        useUiStore.getState().showToast('Đã xóa bản nháp thực đơn.')
      } catch (err: unknown) {
        useUiStore.getState().showToast(getErrorMessage(err, 'Có lỗi khi xóa thực đơn'), 'error')
      }
    }
  }

  // Xác định 1 banner cảnh báo ưu tiên cao nhất (tránh xếp chồng 4–5 banner gây rối mắt, bỏ qua thực đơn Lưu trữ chỉ đọc)
  const uniqueOutOfStockCombos = useMemo(() => {
    const seen = new Map<number, (typeof outOfStockItems)[number]>()
    for (const item of outOfStockItems) {
      if (!seen.has(item.comboId)) {
        seen.set(item.comboId, item)
      }
    }
    return Array.from(seen.values())
  }, [outOfStockItems])

  const priorityAlert: 'STOCK' | 'ALLERGEN' | 'BUDGET' | 'DRAFT' | null =
    outOfStockItems.length > 0 && activePlan?.status !== 'ARCHIVED'
      ? 'STOCK'
      : allergenConflicts.length > 0 && isDraftPlan
        ? 'ALLERGEN'
        : budgetOverrun && isDraftPlan
          ? 'BUDGET'
          : activePlan && isDraftPlan
            ? 'DRAFT'
            : null

  return (
    <div className="min-h-screen bg-[#fcf9f1] pb-20">
      {/* Hero Banner đồng nhất với các trang Buyer khác */}
      <div className="relative flex h-80 w-full items-center justify-center overflow-hidden text-center shadow-lg sm:h-84 md:h-96 lg:h-[400px]">
        <img
          src={mealBanner}
          alt="Bữa ăn gia đình từ nông sản tươi giải cứu"
          fetchPriority="high"
          className="absolute inset-0 h-full w-full scale-105 object-cover object-center"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/50 to-black/35"
          aria-hidden
        />
        <div className="relative z-10 mx-auto flex max-w-3xl flex-col items-center gap-3 px-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-sun-300 shadow-sm backdrop-blur-md">
            <Sparkles size={13} aria-hidden />
            <span>Công nghệ AI lên thực đơn dinh dưỡng</span>
          </div>
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-white drop-shadow-lg sm:text-4xl md:text-5xl">
            Kế Hoạch Ăn Uống & Đi Chợ 1 Chạm
          </h1>
          <p className="mx-auto max-w-xl text-sm leading-relaxed text-white/90 drop-shadow sm:text-base">
            Tự động tối ưu chi phí từ kho combo giải cứu, tính toán dinh dưỡng và bảo vệ bạn khỏi thành phần gây dị ứng.
          </p>

          {/* 2 hành động chính gọn gàng trên Hero */}
          <div className="mt-1 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={requireLogin(() => setIsHealthProfileOpen(true))}
              className="relative flex min-h-[42px] items-center gap-2 rounded-full border border-white/35 bg-white/15 px-5 py-2.5 text-sm font-bold text-white backdrop-blur-md transition hover:bg-white/25"
            >
              <HeartPulse size={16} className="text-sun-300" />
              <span>Hồ Sơ Sức Khỏe</span>
              {isBuyer && hasUnconfiguredProfile && (
                <span
                  className="h-2 w-2 rounded-full bg-sun-500 ring-2 ring-white/60"
                  title="Cập nhật hồ sơ để AI lọc dị ứng chính xác hơn"
                />
              )}
            </button>
            <button
              type="button"
              onClick={requireLogin(() => setIsGeneratorOpen(true))}
              className="flex min-h-[42px] items-center gap-2 rounded-full bg-sun-500 px-6 py-2.5 text-sm font-bold text-ink shadow-lg shadow-black/20 transition hover:bg-[#ffce77]"
            >
              <Sparkles size={16} />
              <span>Tạo Thực Đơn AI</span>
            </button>
          </div>

          <div className="mt-1 inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/35 px-4 py-1.5 text-xs font-medium text-white/90 shadow-sm backdrop-blur-md sm:text-sm">
            <a href="/" className="transition-colors hover:text-sun-300">
              Trang chủ
            </a>
            <span className="text-white/40">›</span>
            <span className="font-bold text-sun-300">Thực đơn AI</span>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl space-y-6 px-4 pt-8 sm:px-6 lg:px-8">
        {/* Thanh điều khiển & Chuyển đổi Kế hoạch */}
        {plansPage?.content && plansPage.content.length > 0 ? (
          <div className="flex flex-col gap-4 rounded-panel border border-line bg-white p-4 shadow-card sm:p-6">
            <div className="flex flex-col gap-4 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
              {/* Switcher danh sách Plans (Việt hóa trạng thái) */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <select
                    value={selectedPlanId || ''}
                    onChange={(e) => setSelectedPlanId(Number(e.target.value))}
                    className="appearance-none rounded-xl border border-line-strong bg-paper py-2.5 pl-4 pr-10 text-sm font-bold text-ink transition hover:border-leaf-600 focus:border-leaf-600 focus:outline-hidden"
                  >
                    {plansPage.content.map((p) => (
                      <option key={p.planId} value={p.planId}>
                        {p.planName} ({p.numberOfDays} ngày · {PLAN_STATUS_LABELS[p.status] || p.status})
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={16}
                    className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-muted"
                  />
                </div>

                {activePlan && (
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      activePlan.status === 'CONFIRMED'
                        ? 'bg-leaf-100 text-leaf-800'
                        : activePlan.status === 'AI_DRAFT'
                          ? 'bg-sun-100 text-soil-800'
                          : activePlan.status === 'ARCHIVED'
                            ? 'bg-paper-warm text-ink-muted border border-line'
                            : 'bg-leaf-50 text-leaf-700'
                    }`}
                  >
                    {activePlan.status === 'CONFIRMED'
                      ? '✓ Đã xác nhận'
                      : activePlan.status === 'AI_DRAFT'
                        ? 'Bản nháp AI'
                        : activePlan.status === 'ARCHIVED'
                          ? 'Đã lưu trữ'
                          : 'Đang soạn'}
                  </span>
                )}
              </div>

              {/* Nút hành động chính */}
              {activePlan && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsShoppingListOpen(true)}
                    className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-leaf-200 bg-leaf-50 px-4 py-2 text-xs font-bold text-leaf-700 transition hover:bg-leaf-100 sm:text-sm"
                  >
                    <ShoppingBag size={15} className="text-leaf-700" />
                    <span>Danh sách đi chợ</span>
                  </button>

                  {(activePlan.status === 'AI_DRAFT' || activePlan.status === 'DRAFT') && (
                    <button
                      type="button"
                      disabled={confirmPlanMutation.isPending}
                      onClick={handleConfirmPlan}
                      className="flex min-h-[40px] items-center gap-1.5 rounded-xl bg-leaf-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-leaf-700 disabled:opacity-50 sm:text-sm"
                    >
                      <CheckCircle2 size={15} />
                      <span>
                        {confirmPlanMutation.isPending ? 'Đang xác nhận...' : 'Xác nhận thực đơn'}
                      </span>
                    </button>
                  )}

                  {activePlan.status === 'CONFIRMED' && (
                    <button
                      type="button"
                      disabled={archivePlanMutation.isPending}
                      onClick={handleArchivePlan}
                      className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line bg-paper px-3.5 py-2 text-xs font-semibold text-ink-muted transition hover:bg-line/40 hover:text-ink"
                      title="Lưu trữ sau khi đã hoàn thành kế hoạch"
                    >
                      <Archive size={15} />
                      <span className="hidden sm:inline">Lưu trữ</span>
                    </button>
                  )}

                  {(activePlan.status === 'DRAFT' || activePlan.status === 'AI_DRAFT') && (
                    <button
                      type="button"
                      disabled={deletePlanMutation.isPending}
                      onClick={handleDeletePlan}
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-subtle transition hover:bg-sale-soft hover:text-sale"
                      title="Xóa bản nháp"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Chỉ số tóm tắt kế hoạch */}
            {activePlan && (
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-ink-muted">
                <div className="flex items-center gap-1.5">
                  <Calendar size={15} className="text-leaf-700" />
                  <span>
                    Thời lượng: <strong className="text-ink">{activePlan.numberOfDays} ngày</strong>
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Users size={15} className="text-leaf-700" />
                  <span>
                    Khẩu phần: <strong className="text-ink">{activePlan.numberOfPeople} người</strong>
                  </span>
                </div>
                {activePlan.targetBudget ? (
                  <div className="flex items-center gap-1.5">
                    <DollarSign size={15} className="text-leaf-700" />
                    <span>
                      Ngân sách:{' '}
                      <strong className="text-ink">
                        {activePlan.targetBudget.toLocaleString('vi-VN')}đ
                      </strong>
                    </span>
                  </div>
                ) : null}
                {farmClustering.farmCount > 0 && (
                  <div className="flex items-center gap-1.5">
                    <Store size={15} className="text-leaf-700" />
                    <span>
                      Đóng gói: <strong className="text-ink">{farmClustering.farmCount} nhà vườn</strong>
                      {farmClustering.farmCount <= 2 && (
                        <span className="ml-2 rounded-full bg-leaf-100 px-2.5 py-0.5 text-xs font-bold text-leaf-700">
                          Tối ưu phí giao hàng
                        </span>
                      )}
                    </span>
                  </div>
                )}
                {resolvedTotalEstimatedPrice > 0 ? (
                  <div className="ml-auto flex items-center gap-1.5 font-bold text-leaf-700">
                    <span className="text-xs font-semibold text-ink-muted">Tổng ước tính:</span>
                    <span className="text-base font-extrabold text-leaf-700">
                      {resolvedTotalEstimatedPrice.toLocaleString('vi-VN')}đ
                    </span>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        ) : null}

        {/* Thanh nhắc Hồ sơ sức khỏe gọn gàng khi người dùng mới chưa thiết lập (không xếp chồng khi đã có cảnh báo khẩn) */}
        {isBuyer && hasUnconfiguredProfile && priorityAlert !== 'STOCK' && priorityAlert !== 'ALLERGEN' && (
          <div className="flex flex-col justify-between gap-3 rounded-card border border-leaf-200 bg-leaf-50/75 px-4 py-3 text-xs text-leaf-900 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2.5">
              <HeartPulse size={18} className="shrink-0 text-leaf-700" />
              <p className="leading-relaxed">
                <strong className="text-ink">Định mức chuẩn 2.000 calo/ngày:</strong> Cập nhật thêm dị ứng hoặc chế độ ăn trong Hồ sơ sức khỏe để AI cá nhân hóa chính xác hơn.
              </p>
            </div>
            <button
              type="button"
              onClick={requireLogin(() => setIsHealthProfileOpen(true))}
              className="inline-flex shrink-0 items-center justify-center rounded-xl border border-leaf-600/30 bg-white px-3.5 py-2 text-xs font-bold text-leaf-700 transition hover:bg-leaf-100"
            >
              Cập nhật hồ sơ
            </button>
          </div>
        )}

        {/* Chỉ hiển thị 1 Banner ưu tiên cao nhất theo thứ tự: Hết hàng -> Dị ứng -> Vượt ngân sách -> Hướng dẫn bản nháp */}
        {priorityAlert === 'STOCK' && (
          <div className="flex flex-col justify-between gap-3 rounded-panel border border-sale/30 bg-sale-soft p-4 shadow-xs sm:flex-row sm:items-center sm:p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-card bg-sale text-white">
                <AlertTriangle size={18} />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-sale">
                  {uniqueOutOfStockCombos.every((i) => i.partialOnly)
                    ? `Có ${uniqueOutOfStockCombos.length} combo trong thực đơn không đủ số suất tồn kho`
                    : `Có ${uniqueOutOfStockCombos.length} combo trong thực đơn vừa hết hoặc thiếu hàng tại nhà vườn`}
                </h4>
                <p className="text-xs leading-relaxed text-ink">
                  Món:{' '}
                  <strong className="underline">
                    {uniqueOutOfStockCombos
                      .map((i) =>
                        i.partialOnly && i.remainingStock !== undefined
                          ? `${i.comboName} (còn ${i.remainingStock}/${i.requiredQty})`
                          : i.comboName,
                      )
                      .join(', ')}
                  </strong>
                  . Hãy điều chỉnh số lượng hoặc đổi sang combo tương tự còn hàng trước khi đặt đi chợ.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const first = outOfStockItems[0]
                handleOpenSwap(first.mealId, first.itemId, first.mealType)
              }}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-sale px-4 py-2 text-xs font-bold text-white transition hover:bg-[#b71c1c]"
            >
              <ArrowLeftRight size={14} />
              <span>Đổi món hết hàng ngay</span>
            </button>
          </div>
        )}

        {priorityAlert === 'ALLERGEN' && (
          <div className="flex flex-col justify-between gap-3 rounded-panel border border-sale/30 bg-sale-soft p-4 shadow-xs sm:flex-row sm:items-center sm:p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-card bg-sale text-white">
                <AlertTriangle size={18} />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-sale">
                  Phát hiện món ăn trùng thành phần dị ứng trong hồ sơ
                </h4>
                <p className="text-xs leading-relaxed text-ink">
                  Hồ sơ sức khỏe ghi nhận dị ứng{' '}
                  <strong className="underline">{allergenConflicts.join(', ')}</strong>. Bạn có thể nhờ AI Đồng Hành quét và đổi món an toàn ngay.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                openCopilotWithPrompt(
                  `Thực đơn hiện có món trùng dị ứng (${allergenConflicts.join(', ')}), hãy kiểm tra và đề xuất đổi sang combo an toàn giúp tôi!`,
                )
              }
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-sale px-4 py-2 text-xs font-bold text-white transition hover:bg-[#b71c1c]"
            >
              <Sparkles size={14} />
              <span>Nhờ AI Đổi Món An Toàn</span>
            </button>
          </div>
        )}

        {priorityAlert === 'BUDGET' && budgetOverrun && (
          <div className="flex flex-col justify-between gap-3 rounded-panel border border-sun-500/45 bg-sun-100/70 p-4 shadow-xs sm:flex-row sm:items-center sm:p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-card bg-soil-600 text-white">
                <DollarSign size={18} />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-soil-900">
                  Chi phí thực đơn nháp đang vượt ngân sách mục tiêu
                </h4>
                <p className="text-xs leading-relaxed text-soil-800">
                  Tổng hiện tại (<strong>{budgetOverrun.totalCost.toLocaleString('vi-VN')}đ</strong>) vượt mục tiêu (
                  <strong>{budgetOverrun.target.toLocaleString('vi-VN')}đ</strong>) khoảng{' '}
                  <strong className="text-sale">+{budgetOverrun.excess.toLocaleString('vi-VN')}đ</strong>.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                openCopilotWithPrompt(
                  'Chi phí thực đơn đang vượt ngân sách mục tiêu, hãy giúp tôi cân đối lại chi phí tiết kiệm hơn nhé!',
                )
              }
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-soil-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-soil-700"
            >
              <Sparkles size={14} />
              <span>Nhờ AI Cân Đối Tiết Kiệm</span>
            </button>
          </div>
        )}

        {priorityAlert === 'DRAFT' && (
          <div className="flex flex-col justify-between gap-3 rounded-panel border border-sun-500/40 bg-paper-warm p-4 shadow-xs sm:flex-row sm:items-center sm:p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-card bg-sun-500 text-ink">
                <Sparkles size={18} />
              </div>
              <div className="space-y-0.5">
                <h4 className="text-sm font-bold text-ink">
                  Thực đơn đang ở chế độ Bản nháp AI
                </h4>
                <p className="max-w-3xl text-xs leading-relaxed text-ink-muted">
                  Bạn có thể tùy chỉnh bằng nút <strong className="text-leaf-700">"Đổi gợi ý AI"</strong>, biểu tượng <strong className="text-ink">⇄</strong> hoặc hỏi <strong className="text-leaf-700">AI Đồng Hành</strong> ở góc dưới. Khi đã ưng ý, bấm <strong className="text-leaf-700">Xác nhận thực đơn</strong> để theo dõi tiến độ từng bữa!
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={confirmPlanMutation.isPending}
              onClick={handleConfirmPlan}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-xl bg-leaf-600 px-5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-leaf-700 disabled:opacity-50"
            >
              <CheckCircle2 size={15} />
              <span>{confirmPlanMutation.isPending ? 'Đang xác nhận...' : 'Xác nhận ngay'}</span>
            </button>
          </div>
        )}

        {/* Nội dung chính: Lịch ăn từng ngày */}
        {isDetailLoading ? (
          <div className="flex min-h-[40vh] items-center justify-center rounded-panel border border-line bg-white p-12 shadow-card">
            <div className="flex flex-col items-center gap-3 text-ink-muted">
              <RefreshCw size={24} className="animate-spin text-leaf-600" />
              <span className="text-sm font-semibold">Đang tải chi tiết thực đơn...</span>
            </div>
          </div>
        ) : activePlan ? (
          <div className="space-y-6">
            <PlanDayView
              plan={activePlan}
              onOpenSwap={handleOpenSwap}
              onOpenAdd={handleOpenAdd}
            />
          </div>
        ) : !isPlansLoading ? (
          <div className="flex flex-col items-center justify-center space-y-4 rounded-panel border border-line bg-white p-12 text-center shadow-card">
            <div className="flex h-16 w-16 items-center justify-center rounded-panel border border-leaf-200 bg-leaf-50 text-leaf-700">
              <ChefHat size={32} />
            </div>
            <div className="max-w-md space-y-1.5">
              <h3 className="text-lg font-bold text-ink">Bạn chưa có kế hoạch ăn uống nào</h3>
              <p className="text-sm leading-relaxed text-ink-muted">
                Hãy để Trợ lý AI thiết kế thực đơn khoa học, tự động lọc dị ứng và gom đủ nông sản tươi giải cứu từ nhà vườn.
              </p>
            </div>
            <button
              type="button"
              onClick={requireLogin(() => setIsGeneratorOpen(true))}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-leaf-600 px-6 py-3 text-sm font-bold text-white shadow-card transition hover:bg-leaf-700"
            >
              <Sparkles size={16} className="text-sun-300" />
              <span>Bắt Đầu Tạo Thực Đơn Bằng AI</span>
            </button>
          </div>
        ) : null}

        {/* Tuyên bố miễn trừ trách nhiệm y tế */}
        <div className="space-y-1.5 border-t border-line pt-8 pb-6 text-center text-xs text-ink-muted">
          <div className="flex items-center justify-center gap-1.5 font-bold text-ink">
            <ShieldAlert size={15} className="shrink-0 text-leaf-700" />
            <span>Lưu ý về dinh dưỡng & an toàn sức khỏe</span>
          </div>
          <p className="mx-auto max-w-2xl leading-relaxed text-ink-muted">
            Kế hoạch dinh dưỡng và khẩu phần được Trợ lý AI tính toán dựa trên nhu cầu dinh dưỡng khuyến nghị của Viện Dinh Dưỡng Quốc Gia và thành phần nông sản thực tế trên sàn CapNong. Thông tin mang tính tham khảo, không thay thế chẩn đoán hoặc phác đồ điều trị y khoa.
          </p>
        </div>
      </div>

      {/* Modals */}
      <HealthProfileModal
        isOpen={isHealthProfileOpen}
        onClose={() => setIsHealthProfileOpen(false)}
      />

      <PlanGeneratorModal
        isOpen={isGeneratorOpen}
        onClose={() => setIsGeneratorOpen(false)}
        onSuccess={(newId) => setSelectedPlanId(newId)}
      />

      <ShoppingListModal
        isOpen={isShoppingListOpen}
        onClose={() => setIsShoppingListOpen(false)}
        planId={selectedPlanId}
      />

      <SwapComboModal
        isOpen={!!swapTarget}
        onClose={() => setSwapTarget(null)}
        onSelectCombo={handleSelectNewCombo}
        targetMealType={swapTarget?.mealType}
        title={modalMode === 'add' ? 'Chọn Combo Thêm Vào Bữa Ăn' : 'Chọn Combo Thay Thế Cho Bữa Ăn'}
        isSubmitting={
          modalMode === 'add' ? addMealItemMutation.isPending : replaceMealItemMutation.isPending
        }
      />

      {/* Nút AI Đồng Hành trôi nổi — thay thế đúng vị trí Chatbot AI toàn cục (bottom-[86px] right-5 z-50) để không đè Chat với Shop */}
      {activePlan && !isCopilotOpen && (
        <aside
          aria-label="AI Đồng Hành Thực Đơn"
          className="fixed right-5 bottom-[86px] z-50 flex flex-col items-end select-none"
        >
          <button
            type="button"
            onClick={() => setIsCopilotOpen(true)}
            className="group flex items-center gap-2.5 rounded-full border border-leaf-500/40 bg-leaf-600 px-4 py-3 text-sm font-bold text-white shadow-xl transition hover:scale-105 hover:bg-leaf-700"
            title="Hỏi AI Đồng Hành về dinh dưỡng hoặc yêu cầu đổi món trực tiếp"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-sun-500 text-ink shadow-xs transition group-hover:rotate-12">
              <Sparkles size={15} />
            </div>
            <span>AI Đồng Hành</span>
            <span className="flex h-2 w-2 rounded-full bg-leaf-300 animate-ping" />
          </button>
        </aside>
      )}

      {/* AI Co-pilot Drawer */}
      <PlanAiCopilotDrawer
        isOpen={isCopilotOpen}
        onClose={() => {
          setIsCopilotOpen(false)
          setCopilotInitialPrompt(null)
        }}
        plan={activePlan || null}
        allergenConflictCount={allergenConflicts.length}
        initialPrompt={copilotInitialPrompt}
        onInitialPromptConsumed={() => setCopilotInitialPrompt(null)}
      />
    </div>
  )
}
