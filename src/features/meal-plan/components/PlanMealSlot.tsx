import { useState } from 'react'
import {
  Sunrise,
  Sun,
  Moon,
  Coffee,
  CheckCircle2,
  Circle,
  RefreshCw,
  Sparkles,
  ArrowLeftRight,
  Trash2,
  Plus,
  Minus,
  Lock,
  AlertTriangle,
} from 'lucide-react'
import type { PlanMealResponse, MealType, PlanStatus } from '@/services'
import {
  useToggleMealCompleted,
  useRegenerateMeal,
  useUpdateMealItemQuantity,
  useRemoveMealItem,
} from '../hooks/useMealPlanQueries'
import { useUiStore } from '@/stores/useUiStore'
import { globalShowConfirm } from '@/components/common/Popup'
import { getErrorMessage } from '@/utils'

interface PlanMealSlotProps {
  meal: PlanMealResponse
  planId: number
  isReadOnly?: boolean
  planStatus?: PlanStatus
  totalNeededByComboId?: Record<number, number>
  onOpenSwap?: (mealId: number, itemId: number, mealType?: MealType) => void
  onOpenAdd?: (mealId: number, mealType?: MealType) => void
}

// Đồng nhất bảng màu Đất – Lá – Nắng của CapNong, loại bỏ indigo/purple lạc tông
const MEAL_CONFIG: Record<
  MealType,
  { label: string; icon: typeof Sun; bg: string; text: string }
> = {
  BREAKFAST: {
    label: 'Bữa Sáng',
    icon: Sunrise,
    bg: 'bg-sun-100',
    text: 'text-soil-700',
  },
  LUNCH: {
    label: 'Bữa Trưa',
    icon: Sun,
    bg: 'bg-leaf-100',
    text: 'text-leaf-700',
  },
  DINNER: {
    label: 'Bữa Tối',
    icon: Moon,
    bg: 'bg-soil-100',
    text: 'text-soil-800',
  },
  SNACK: {
    label: 'Bữa Phụ',
    icon: Coffee,
    bg: 'bg-paper-warm',
    text: 'text-soil-700',
  },
}

export default function PlanMealSlot({
  meal,
  planId,
  isReadOnly = false,
  planStatus,
  totalNeededByComboId,
  onOpenSwap,
  onOpenAdd,
}: PlanMealSlotProps) {
  const toggleCompleted = useToggleMealCompleted(planId)
  const regenerateMeal = useRegenerateMeal(planId)
  const updateQuantity = useUpdateMealItemQuantity(planId)
  const removeItem = useRemoveMealItem(planId)

  const [isRegenerating, setIsRegenerating] = useState(false)

  const config = MEAL_CONFIG[meal.mealType] || MEAL_CONFIG.LUNCH
  const Icon = config.icon

  const isConfirmed = planStatus === 'CONFIRMED'

  const handleToggle = async () => {
    if (isReadOnly || planStatus === 'ARCHIVED') {
      useUiStore
        .getState()
        .showToast(
          'Thực đơn đã lưu trữ vào lịch sử, không thể chỉnh sửa trạng thái bữa ăn.',
          'warning',
        )
      return
    }

    if (!isConfirmed) {
      useUiStore
        .getState()
        .showToast(
          'Thực đơn đang ở trạng thái Nháp. Hãy bấm "Xác nhận thực đơn" ở phía trên để bắt đầu đánh dấu các bữa đã ăn!',
          'info',
        )
      return
    }

    try {
      await toggleCompleted.mutateAsync({ mealId: meal.id, completed: !meal.completed })
      useUiStore
        .getState()
        .showToast(
          !meal.completed ? 'Đã đánh dấu bữa ăn: Đã ăn' : 'Đã chuyển bữa ăn sang: Chưa ăn',
        )
    } catch (err: unknown) {
      useUiStore
        .getState()
        .showToast(getErrorMessage(err, 'Không thể cập nhật trạng thái bữa ăn'), 'error')
    }
  }

  const handleRegenerate = async () => {
    if (isReadOnly || isRegenerating || planStatus === 'ARCHIVED') {
      useUiStore.getState().showToast('Thực đơn đã lưu trữ, không thể đổi gợi ý AI.', 'warning')
      return
    }
    setIsRegenerating(true)
    useUiStore.getState().showToast('AI đang tìm combo thay thế phù hợp...', 'info')
    try {
      await regenerateMeal.mutateAsync(meal.id)
      useUiStore.getState().showToast('Đã đổi món bằng gợi ý AI mới!')
    } catch (err: unknown) {
      useUiStore.getState().showToast(getErrorMessage(err, 'Có lỗi khi AI đổi món'), 'error')
    } finally {
      setIsRegenerating(false)
    }
  }

  const handleUpdateQty = async (itemId: number, newQty: number) => {
    if (isReadOnly || planStatus === 'ARCHIVED' || newQty < 1) return
    try {
      await updateQuantity.mutateAsync({
        mealId: meal.id,
        itemId,
        quantity: newQty,
      })
    } catch (err: unknown) {
      useUiStore.getState().showToast(getErrorMessage(err, 'Không thể cập nhật số lượng'), 'error')
    }
  }

  const handleRemoveItem = async (itemId: number) => {
    if (isReadOnly || planStatus === 'ARCHIVED') return
    if (
      await globalShowConfirm('Xóa món này?', 'Món sẽ được bỏ khỏi bữa ăn.', {
        danger: true,
        confirmText: 'Xóa món',
      })
    ) {
      try {
        await removeItem.mutateAsync({ mealId: meal.id, itemId })
        useUiStore.getState().showToast('Đã xóa món khỏi bữa ăn.')
      } catch (err: unknown) {
        useUiStore.getState().showToast(getErrorMessage(err, 'Có lỗi khi xóa món'), 'error')
      }
    }
  }

  return (
    <div
      className={`group relative flex flex-col rounded-card border transition-all duration-200 ${
        meal.completed
          ? 'border-leaf-200 bg-leaf-50/40 shadow-xs'
          : 'border-line bg-white shadow-card hover:border-leaf-500/40'
      }`}
    >
      {/* Header Slot */}
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className={`flex h-8 w-8 items-center justify-center rounded-xl ${config.bg} ${config.text}`}>
            <Icon size={16} />
          </div>
          <span className="text-sm font-bold text-ink">{config.label}</span>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Nút sinh lại bằng AI */}
          {!isReadOnly && planStatus !== 'ARCHIVED' && (
            <button
              type="button"
              onClick={handleRegenerate}
              disabled={isRegenerating || regenerateMeal.isPending}
              className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-ink-muted transition hover:bg-leaf-50 hover:text-leaf-700"
              title="Sinh lại món ăn khác phù hợp dị ứng/sở thích"
            >
              <RefreshCw
                size={13}
                className={isRegenerating || regenerateMeal.isPending ? 'animate-spin text-leaf-600' : ''}
              />
              <span className="hidden sm:inline">Đổi gợi ý AI</span>
            </button>
          )}

          {/* Nút Đã ăn / Chưa ăn / Chưa kích hoạt */}
          <button
            type="button"
            onClick={handleToggle}
            disabled={toggleCompleted.isPending}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
              !isConfirmed
                ? 'border border-sun-500/40 bg-sun-100/70 text-soil-800 hover:bg-sun-100'
                : meal.completed
                  ? 'bg-leaf-100 text-leaf-800'
                  : 'border border-line bg-paper text-ink-muted hover:bg-paper-warm hover:text-ink'
            }`}
            title={
              !isConfirmed
                ? 'Thực đơn chưa xác nhận: bấm để xem hướng dẫn kích hoạt'
                : meal.completed
                  ? 'Bấm để chuyển về Chưa ăn'
                  : 'Bấm để đánh dấu Đã ăn'
            }
          >
            {!isConfirmed ? (
              <>
                <Lock size={12} className="text-soil-700" />
                <span>Bản nháp</span>
              </>
            ) : meal.completed ? (
              <>
                <CheckCircle2 size={14} className="text-leaf-700" />
                <span>Đã ăn</span>
              </>
            ) : (
              <>
                <Circle size={14} className="text-ink-subtle" />
                <span>Chưa ăn</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Danh sách Combos trong bữa */}
      <div className="flex-1 space-y-3 p-3.5">
        {meal.planMealItems && meal.planMealItems.length > 0
          ? meal.planMealItems.map((item) => {
              const maxStock = item.remainingStock ?? item.combo?.remainingStock
              const totalNeededInPlan = totalNeededByComboId?.[item.comboId] ?? item.quantity
              const isOutOfStock =
                maxStock !== undefined ? maxStock <= 0 : item.inStock === false
              const hasPartialStock =
                !isOutOfStock &&
                maxStock !== undefined &&
                maxStock > 0 &&
                (item.inStock === false || maxStock < totalNeededInPlan)
              const reachedStockLimit =
                isOutOfStock || (maxStock !== undefined && totalNeededInPlan >= maxStock)
              return (
                <div
                  key={item.id}
                  className={`flex flex-col justify-between gap-3 rounded-xl border p-3 transition ${
                    meal.completed
                      ? 'border-line bg-white/60 opacity-75'
                      : isOutOfStock
                        ? 'border-sale/40 bg-sale-soft/60'
                        : hasPartialStock
                          ? 'border-sun-500/45 bg-sun-100/40'
                          : 'border-line bg-paper hover:bg-paper-warm/70'
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    {/* Thumbnail */}
                    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-line bg-paper-warm">
                      {item.imageUrl || item.combo?.imageUrl ? (
                        <img
                          src={item.imageUrl || item.combo?.imageUrl}
                          alt={item.comboName || item.combo?.comboName || 'Combo'}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-ink-subtle">
                          <Sun size={20} />
                        </div>
                      )}
                    </div>

                    {/* Combo Info */}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`truncate text-sm font-bold text-ink ${
                            meal.completed ? 'line-through' : ''
                          }`}
                        >
                          {item.comboName || item.combo?.comboName || 'Combo dinh dưỡng'}
                        </span>
                        {isOutOfStock ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-sale/30 bg-sale-soft px-2 py-0.5 text-xs font-bold text-sale">
                            <AlertTriangle size={11} /> Hết hàng
                          </span>
                        ) : hasPartialStock ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-sun-500/40 bg-sun-100 px-2 py-0.5 text-xs font-bold text-soil-800">
                            <AlertTriangle size={11} /> Chỉ còn {maxStock}/{Math.max(item.quantity, totalNeededInPlan)} suất
                          </span>
                        ) : item.isAiSuggested && !item.userOverride ? (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-leaf-100 px-2 py-0.5 text-xs font-bold text-leaf-700">
                            <Sparkles size={11} /> AI
                          </span>
                        ) : null}
                      </div>

                      {/* Gọn tối đa 2 dòng meta: Vùng miền / Loại / Lý do AI / Nhà vườn */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(item.regionDisplayName ||
                          item.region ||
                          item.combo?.regionDisplayName ||
                          item.combo?.region) && (
                          <span className="inline-flex items-center rounded-md border border-soil-100 bg-soil-50 px-2 py-0.5 text-xs font-semibold text-soil-700">
                            {item.regionDisplayName ||
                              item.combo?.regionDisplayName ||
                              item.region ||
                              item.combo?.region}
                          </span>
                        )}
                        {(item.comboType || item.combo?.type) && (
                          <span className="inline-flex items-center rounded-md border border-line bg-white px-2 py-0.5 text-xs font-medium text-ink-muted">
                            {item.comboType || item.combo?.type}
                          </span>
                        )}
                        {item.aiReasonTag && (
                          <span
                            className="inline-flex items-center rounded-md border border-leaf-200 bg-leaf-50 px-2 py-0.5 text-xs font-semibold text-leaf-700"
                            title={item.aiDescription || 'Lý do gợi ý từ AI'}
                          >
                            {item.aiReasonTag}
                          </span>
                        )}
                      </div>

                      {item.combo?.shopName && (
                        <div className="text-xs font-medium text-ink-muted">
                          Nhà vườn: {item.combo.shopName}
                        </div>
                      )}

                      {/* Gợi ý nấu kèm */}
                      {(item.cookingSuggestion || item.combo?.cookingSuggestion) && (
                        <div className="rounded-lg border border-soil-100 bg-soil-50/70 px-2.5 py-1.5 text-xs leading-relaxed text-ink">
                          <span className="font-bold text-soil-700">Gợi ý nấu kèm: </span>
                          <span>{item.cookingSuggestion || item.combo?.cookingSuggestion}</span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <div className="flex items-center gap-3 text-xs">
                          <span className="text-sm font-bold text-leaf-700">
                            {(item.unitPriceSnapshot || 0).toLocaleString('vi-VN')}đ
                          </span>
                          {(item.calories || 0) > 0 ? (
                            <span className="font-semibold text-soil-600">
                              {Math.round(item.calories || 0)} calo
                            </span>
                          ) : null}
                        </div>

                        {/* Thao tác: Đổi món, Số lượng, Xóa */}
                        {!isReadOnly && planStatus !== 'ARCHIVED' && (
                          <div className="flex items-center gap-1.5">
                            {isOutOfStock && onOpenSwap && (
                              <button
                                type="button"
                                onClick={() => onOpenSwap(meal.id, item.id, meal.mealType)}
                                className="flex items-center gap-1 rounded-lg bg-sale px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#b71c1c]"
                                title="Combo này đã hết hàng. Bấm để đổi sang combo tương tự còn hàng"
                              >
                                <ArrowLeftRight size={12} />
                                <span>Đổi món</span>
                              </button>
                            )}

                            <div className="flex items-center rounded-lg border border-line bg-white">
                              <button
                                type="button"
                                disabled={item.quantity <= 1 || updateQuantity.isPending}
                                onClick={() => handleUpdateQty(item.id, item.quantity - 1)}
                                aria-label="Giảm số lượng"
                                className="p-1.5 text-ink-muted hover:text-ink disabled:opacity-40"
                              >
                                <Minus size={12} />
                              </button>
                              <span className="min-w-[24px] text-center text-xs font-bold text-ink">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                disabled={updateQuantity.isPending || reachedStockLimit}
                                onClick={() => handleUpdateQty(item.id, item.quantity + 1)}
                                aria-label="Tăng số lượng"
                                title={
                                  reachedStockLimit && maxStock !== undefined
                                    ? `Kho hiện chỉ còn tối đa ${maxStock} suất (cả thực đơn đã dùng ${totalNeededInPlan} suất)`
                                    : 'Tăng số lượng'
                                }
                                className="p-1.5 text-ink-muted hover:text-ink disabled:opacity-40"
                              >
                                <Plus size={12} />
                              </button>
                            </div>

                            {!isOutOfStock && onOpenSwap && (
                              <button
                                type="button"
                                onClick={() => onOpenSwap(meal.id, item.id, meal.mealType)}
                                className="rounded-lg p-1.5 text-ink-muted transition hover:bg-leaf-50 hover:text-leaf-700"
                                title="Chọn combo khác cho bữa này"
                              >
                                <ArrowLeftRight size={14} />
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={removeItem.isPending}
                              onClick={() => handleRemoveItem(item.id)}
                              className="rounded-lg p-1.5 text-ink-muted transition hover:bg-sale-soft hover:text-sale"
                              title="Xóa combo"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )
            })
          : null}

        {/* Nút thêm combo (đã xóa dấu cộng lặp) */}
        {!isReadOnly &&
          planStatus !== 'ARCHIVED' &&
          onOpenAdd &&
          (meal.planMealItems && meal.planMealItems.length > 0 ? (
            <button
              type="button"
              onClick={() => onOpenAdd(meal.id, meal.mealType)}
              className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-leaf-500/60 bg-leaf-50/50 py-2 text-xs font-bold text-leaf-700 transition hover:border-leaf-600 hover:bg-leaf-100/70"
            >
              <Plus size={14} />
              <span>Thêm combo vào bữa này</span>
            </button>
          ) : (
            <div className="flex flex-col items-center justify-center py-6 text-center text-ink-muted">
              <span className="text-xs">Chưa có món ăn trong bữa này</span>
              <button
                type="button"
                onClick={() => onOpenAdd(meal.id, meal.mealType)}
                className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-leaf-700 hover:underline"
              >
                <Plus size={14} />
                <span>Thêm món</span>
              </button>
            </div>
          ))}
      </div>
    </div>
  )
}
