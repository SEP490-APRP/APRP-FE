import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ShoppingBag,
  Store,
  CheckCircle2,
  AlertTriangle,
  X,
  ShoppingCart,
  RefreshCw,
  Plus,
  Minus,
  Check,
  ArrowRight,
} from 'lucide-react'
import { useShoppingList } from '../hooks/useMealPlanQueries'
import {
  buildPlanItemsSignature,
  useAddedMealPlansStore,
} from '../stores/useAddedMealPlansStore'
import { useMyCart } from '@/features/cart'
import { cartService } from '@/services'
import { useUiStore } from '@/stores/useUiStore'
import { getErrorMessage } from '@/utils'
import { useQueryClient } from '@tanstack/react-query'

interface ShoppingListModalProps {
  isOpen: boolean
  onClose: () => void
  planId: number | null
}

export default function ShoppingListModal({ isOpen, onClose, planId }: ShoppingListModalProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: shoppingList, isLoading } = useShoppingList(planId)
  const { data: cart, isFetched: isCartFetched } = useMyCart()
  const addedPlans = useAddedMealPlansStore((s) => s.addedPlans)
  const markPlanAdded = useAddedMealPlansStore((s) => s.markPlanAdded)
  const clearPlanAdded = useAddedMealPlansStore((s) => s.clearPlanAdded)

  const inCartByComboId = useMemo(() => {
    const map: Record<number, number> = {}
    cart?.shopCarts?.forEach((sc) => {
      sc.items?.forEach((item) => {
        if (item.itemType === 'BUILD_COMBO') {
          const comboId = item.buildComboId ?? item.itemId
          if (comboId) {
            map[comboId] = (map[comboId] ?? 0) + (item.quantity || 0)
          }
        }
      })
    })
    return map
  }, [cart])

  const [quantities, setQuantities] = useState<Record<number, number>>({})
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [isAdding, setIsAdding] = useState(false)
  const [successMsg, setSuccessMsg] = useState('')

  useEffect(() => {
    setSuccessMsg('')
  }, [isOpen, planId])

  useEffect(() => {
    if (shoppingList?.items) {
      const initQty: Record<number, number> = {}
      const initSelected = new Set<number>()

      shoppingList.items.forEach((item) => {
        const canBuy = item.inStock || item.stockAvailable > 0
        const initialQty =
          item.stockAvailable > 0
            ? Math.min(item.totalQuantity, item.stockAvailable)
            : item.totalQuantity
        initQty[item.comboId] = Math.max(1, initialQty)
        if (canBuy) {
          initSelected.add(item.comboId)
        }
      })

      setQuantities(initQty)
      setSelectedIds(initSelected)
    }
  }, [shoppingList])

  const toggleSelect = (comboId: number) => {
    const next = new Set(selectedIds)
    if (next.has(comboId)) {
      next.delete(comboId)
    } else {
      next.add(comboId)
    }
    setSelectedIds(next)
  }

  const handleQuantityChange = (comboId: number, delta: number, maxStock?: number) => {
    setQuantities((prev) => {
      const current = prev[comboId] || 1
      const rawNext = Math.max(1, current + delta)
      const nextVal = maxStock && maxStock > 0 ? Math.min(maxStock, rawNext) : rawNext
      return { ...prev, [comboId]: nextVal }
    })
  }

  const groupedByShop = useMemo(() => {
    if (!shoppingList?.items) return {}
    const groups: Record<string, typeof shoppingList.items> = {}
    shoppingList.items.forEach((item) => {
      const shop = item.shopName || 'Nhà vườn CapNong'
      if (!groups[shop]) groups[shop] = []
      groups[shop].push(item)
    })
    return groups
  }, [shoppingList])

  const {
    customizedTotal,
    selectedCount,
    selectedPurchasableItems,
    selectedItemsMap,
    selectedSignature,
    missingToAdd,
  } = useMemo(() => {
    if (!shoppingList?.items) {
      return {
        customizedTotal: 0,
        selectedCount: 0,
        selectedPurchasableItems: [] as NonNullable<typeof shoppingList>['items'],
        selectedItemsMap: {} as Record<number, number>,
        selectedSignature: '',
        missingToAdd: [] as { item: NonNullable<typeof shoppingList>['items'][number]; deltaQty: number }[],
      }
    }

    let total = 0
    let count = 0
    const purchasable: typeof shoppingList.items = []
    const selectedMap: Record<number, number> = {}
    const missing: { item: (typeof shoppingList.items)[number]; deltaQty: number }[] = []

    shoppingList.items.forEach((item) => {
      if (selectedIds.has(item.comboId)) {
        const qty = quantities[item.comboId] ?? item.totalQuantity
        total += (item.unitPrice || 0) * qty
        count += qty

        const canBuy = item.inStock || item.stockAvailable > 0
        if (canBuy) {
          purchasable.push(item)
          const targetQty =
            item.stockAvailable > 0 ? Math.min(qty, item.stockAvailable) : qty
          selectedMap[item.comboId] = targetQty
          const inCartQty = inCartByComboId[item.comboId] ?? 0
          const deltaQty = Math.max(0, targetQty - inCartQty)
          if (deltaQty > 0) {
            missing.push({ item, deltaQty })
          }
        }
      }
    })

    return {
      customizedTotal: total,
      selectedCount: count,
      selectedPurchasableItems: purchasable,
      selectedItemsMap: selectedMap,
      selectedSignature: buildPlanItemsSignature(selectedMap),
      missingToAdd: missing,
    }
  }, [shoppingList, selectedIds, quantities, inCartByComboId])

  const addedRecord = planId ? addedPlans[planId] : undefined

  // Nếu người dùng đã xóa hết món của thực đơn này khỏi giỏ hoặc đã thanh toán xong -> gỡ dấu đã thêm
  useEffect(() => {
    if (!planId || !isCartFetched || !addedRecord) return
    const anyStillInCart = Object.keys(addedRecord.items).some(
      (cid) => (inCartByComboId[Number(cid)] ?? 0) > 0,
    )
    if (!anyStillInCart) {
      clearPlanAdded(planId)
    }
  }, [planId, isCartFetched, addedRecord, inCartByComboId, clearPlanAdded])

  const allThisPlanInCart =
    Boolean(addedRecord) &&
    selectedPurchasableItems.length > 0 &&
    addedRecord?.signature === selectedSignature &&
    missingToAdd.length === 0

  const planUpdatedAfterAdd = Boolean(addedRecord) && missingToAdd.length > 0

  if (!isOpen || !planId) return null

  const handleAddToCart = async (onlyMissing = false) => {
    if (!shoppingList?.items || selectedIds.size === 0) return

    setSuccessMsg('')
    setIsAdding(true)

    try {
      const entries = onlyMissing
        ? missingToAdd.map((m) => ({ item: m.item, qty: m.deltaQty }))
        : selectedPurchasableItems.map((item) => {
            const desiredQty = quantities[item.comboId] ?? item.totalQuantity
            const safeQty =
              item.stockAvailable > 0 ? Math.min(desiredQty, item.stockAvailable) : desiredQty
            return { item, qty: Math.max(1, safeQty) }
          })

      if (entries.length === 0) return

      for (const entry of entries) {
        await cartService.addToCart({
          itemType: 'BUILD_COMBO',
          itemId: entry.item.comboId,
          quantity: entry.qty,
        })
      }

      await queryClient.refetchQueries({ queryKey: ['cart'] })
      markPlanAdded(planId, selectedSignature, selectedItemsMap)
      setSuccessMsg(
        onlyMissing
          ? `Đã cập nhật thêm ${entries.length} combo mới vào giỏ hàng thành công!`
          : `Đã thêm ${entries.length} combo vào giỏ hàng thành công!`,
      )
      useUiStore.getState().showToast(`Đã thêm ${entries.length} combo vào giỏ hàng!`, 'success', {
        action: {
          label: 'Xem giỏ',
          onClick: () => {
            onClose()
            useUiStore.getState().openCart()
          },
        },
      })
    } catch (e: unknown) {
      console.error(e)
      useUiStore.getState().showToast(getErrorMessage(e, 'Có lỗi khi thêm vào giỏ hàng'), 'error')
    } finally {
      setIsAdding(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-ink/55 backdrop-blur-xs" onClick={onClose} />

      <div className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-panel border border-line bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line bg-paper-warm px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-card bg-leaf-600 text-white shadow-card">
              <ShoppingBag size={20} />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-ink">Danh Sách Đi Chợ</h3>
              <p className="text-xs text-ink-muted">
                Tùy chỉnh số lượng hoặc bỏ chọn combo đã có sẵn ở nhà trước khi thêm vào giỏ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-full p-2 text-ink-muted transition hover:bg-line/50 hover:text-ink"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="scrollbar-modal flex-1 space-y-4 overflow-y-auto p-6">
          {(successMsg || allThisPlanInCart) && (
            <div className="flex flex-col justify-between gap-3 rounded-card border border-leaf-200 bg-leaf-50 p-4 text-xs font-semibold text-leaf-900 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={18} className="shrink-0 text-leaf-600" />
                <span className="text-sm">
                  {successMsg || 'Các combo của thực đơn này hiện đã có trong giỏ hàng.'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose()
                  navigate('/cart')
                }}
                className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-leaf-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-leaf-700"
              >
                <ShoppingCart size={14} />
                <span>Đến Giỏ Hàng</span>
                <ArrowRight size={14} />
              </button>
            </div>
          )}

          {isLoading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-12 text-ink-muted">
              <RefreshCw size={24} className="animate-spin text-leaf-600" />
              <span className="text-sm">Đang kiểm tra tồn kho tại các nhà vườn...</span>
            </div>
          ) : shoppingList ? (
            <>
              {/* Tình trạng tồn kho */}
              <div
                className={`flex items-center gap-2.5 rounded-card border p-3.5 text-xs font-semibold ${
                  shoppingList.allInStock
                    ? 'border-leaf-200 bg-leaf-50 text-leaf-900'
                    : 'border-sun-500/45 bg-sun-100/70 text-soil-900'
                }`}
              >
                {shoppingList.allInStock ? (
                  <>
                    <CheckCircle2 size={17} className="shrink-0 text-leaf-600" />
                    <span>
                      Toàn bộ {shoppingList.totalCombosCount} combo đều còn hàng, sẵn sàng giao.
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle size={17} className="shrink-0 text-soil-700" />
                    <span>
                      Một số combo không đủ tồn kho theo kế hoạch tại nhà vườn (đã tự động điều chỉnh
                      theo số suất còn lại hoặc bỏ chọn món đã hết).
                    </span>
                  </>
                )}
              </div>

              {/* Gom nhà vườn */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-paper px-4 py-3 text-xs text-ink">
                <div className="flex items-center gap-2">
                  <Store size={15} className="shrink-0 text-leaf-700" />
                  <span>
                    Gom đơn từ: <strong>{Object.keys(groupedByShop).length} nhà vườn</strong>
                  </span>
                </div>
                {Object.keys(groupedByShop).length <= 2 ? (
                  <span className="rounded-full bg-leaf-600 px-3 py-0.5 text-xs font-bold text-white">
                    Gom gọn 1–2 kiện · Tiết kiệm phí giao hàng
                  </span>
                ) : (
                  <span className="text-xs text-ink-muted">
                    Đóng gói theo từng nhà vườn riêng biệt
                  </span>
                )}
              </div>

              {/* Danh sách phân nhóm theo Nhà Vườn */}
              <div className="space-y-4">
                {Object.entries(groupedByShop).map(([shopName, items]) => (
                  <div
                    key={shopName}
                    className="overflow-hidden rounded-card border border-line bg-white shadow-xs"
                  >
                    <div className="flex items-center justify-between border-b border-line bg-paper-warm px-4 py-2.5 text-xs font-bold text-ink">
                      <div className="flex items-center gap-2">
                        <Store size={15} className="text-leaf-700" />
                        <span>{shopName}</span>
                      </div>
                      <span className="rounded-full border border-leaf-200 bg-leaf-50 px-2.5 py-0.5 text-xs font-semibold text-leaf-700">
                        {items.length} combo
                      </span>
                    </div>

                    <div className="divide-y divide-line">
                      {items.map((item) => {
                        const isChecked = selectedIds.has(item.comboId)
                        const hasPartialStock = !item.inStock && item.stockAvailable > 0
                        const canPurchase = item.inStock || item.stockAvailable > 0
                        const qty = quantities[item.comboId] ?? Math.min(item.totalQuantity, Math.max(1, item.stockAvailable || item.totalQuantity))
                        const itemSubtotal = (item.unitPrice || 0) * qty

                        return (
                          <div
                            key={item.comboId}
                            className={`flex items-center gap-3.5 p-3.5 transition ${
                              isChecked ? 'bg-white' : 'bg-paper/70 opacity-60'
                            }`}
                          >
                            <button
                              type="button"
                              disabled={!canPurchase}
                              onClick={() => toggleSelect(item.comboId)}
                              aria-label={`Chọn ${item.comboName}`}
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition disabled:opacity-40 ${
                                isChecked
                                  ? 'border-leaf-600 bg-leaf-600 text-white'
                                  : 'border-line-strong bg-white hover:border-leaf-600'
                              }`}
                            >
                              {isChecked && <Check size={13} strokeWidth={3} />}
                            </button>

                            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-line bg-paper-warm">
                              {item.imageUrl ? (
                                <img
                                  src={item.imageUrl}
                                  alt={item.comboName}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-ink-subtle">
                                  <ShoppingBag size={18} />
                                </div>
                              )}
                            </div>

                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate text-sm font-bold text-ink">
                                  {item.comboName}
                                </span>
                                {item.inStock ? (
                                  <span className="rounded-full bg-leaf-100 px-2 py-0.5 text-xs font-bold text-leaf-800">
                                    Còn {item.stockAvailable}
                                  </span>
                                ) : hasPartialStock ? (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-sun-500/40 bg-sun-100 px-2 py-0.5 text-xs font-bold text-soil-800">
                                    <AlertTriangle size={11} /> Chỉ còn {item.stockAvailable}/{item.totalQuantity} suất
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-sale/30 bg-sale-soft px-2 py-0.5 text-xs font-bold text-sale">
                                    <AlertTriangle size={11} /> Hết hàng
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                {(item.regionDisplayName || item.region) && (
                                  <span className="rounded-md border border-soil-100 bg-soil-50 px-2 py-0.5 text-xs font-semibold text-soil-700">
                                    {item.regionDisplayName || item.region}
                                  </span>
                                )}
                                {item.comboType && (
                                  <span className="rounded-md border border-line bg-paper px-2 py-0.5 text-xs font-medium text-ink-muted">
                                    {item.comboType}
                                  </span>
                                )}
                                {(inCartByComboId[item.comboId] ?? 0) > 0 && (
                                  <span className="inline-flex items-center gap-1 rounded-md border border-leaf-200 bg-leaf-50 px-2 py-0.5 text-xs font-bold text-leaf-700">
                                    <CheckCircle2 size={11} />
                                    Đã có ×{inCartByComboId[item.comboId]} trong giỏ
                                  </span>
                                )}
                              </div>

                              {item.cookingSuggestion && (
                                <div className="rounded-md border border-soil-100 bg-soil-50/70 px-2.5 py-1 text-xs leading-snug text-ink">
                                  <span className="font-bold text-soil-700">Gợi ý nấu kèm: </span>
                                  <span>{item.cookingSuggestion}</span>
                                </div>
                              )}

                              <div className="text-xs text-ink-muted">
                                Đơn giá:{' '}
                                <strong className="text-ink">
                                  {(item.unitPrice || 0).toLocaleString('vi-VN')}đ
                                </strong>
                              </div>
                            </div>

                            {canPurchase && isChecked && (
                              <div className="flex shrink-0 items-center rounded-lg border border-line bg-white">
                                <button
                                  type="button"
                                  disabled={qty <= 1}
                                  onClick={() =>
                                    handleQuantityChange(item.comboId, -1, item.stockAvailable)
                                  }
                                  aria-label="Giảm số lượng"
                                  className="p-1.5 text-ink-muted hover:text-ink disabled:opacity-40"
                                >
                                  <Minus size={12} />
                                </button>
                                <span className="min-w-[24px] text-center text-xs font-bold text-ink">
                                  {qty}
                                </span>
                                <button
                                  type="button"
                                  disabled={qty >= item.stockAvailable}
                                  onClick={() =>
                                    handleQuantityChange(item.comboId, 1, item.stockAvailable)
                                  }
                                  aria-label="Tăng số lượng"
                                  className="p-1.5 text-ink-muted hover:text-ink disabled:opacity-40"
                                >
                                  <Plus size={12} />
                                </button>
                              </div>
                            )}

                            <div className="min-w-[84px] shrink-0 text-right">
                              <div className="text-sm font-bold text-leaf-700">
                                {itemSubtotal.toLocaleString('vi-VN')}đ
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Tổng cộng & Thêm vào giỏ */}
              <div className="flex flex-col justify-between gap-3 rounded-card border border-line bg-paper-warm p-4 sm:flex-row sm:items-center">
                <div>
                  <span className="text-xs text-ink-muted">
                    Tổng chi phí ({selectedCount} combo được chọn)
                  </span>
                  <div className="text-lg font-extrabold text-leaf-700">
                    {customizedTotal.toLocaleString('vi-VN')}đ
                  </div>
                </div>

                {successMsg || allThisPlanInCart ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleAddToCart(false)}
                      disabled={isAdding || selectedIds.size === 0}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-white px-4 py-2 text-xs font-bold text-ink transition hover:bg-paper disabled:opacity-50"
                    >
                      <RefreshCw size={14} className={isAdding ? 'animate-spin' : ''} />
                      <span>{isAdding ? 'Đang thêm...' : 'Thêm thêm suất'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose()
                        navigate('/cart')
                      }}
                      className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-leaf-600 px-5 py-2 text-sm font-bold text-white shadow-card transition hover:bg-leaf-700"
                    >
                      <ShoppingCart size={15} />
                      <span>Đi Đến Giỏ Hàng</span>
                      <ArrowRight size={15} />
                    </button>
                  </div>
                ) : planUpdatedAfterAdd ? (
                  <button
                    type="button"
                    onClick={() => handleAddToCart(true)}
                    disabled={isAdding || selectedIds.size === 0}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-leaf-600 px-5 py-2.5 text-sm font-bold text-white shadow-card transition hover:bg-leaf-700 disabled:opacity-50"
                  >
                    {isAdding ? (
                      <>
                        <RefreshCw size={15} className="animate-spin" />
                        <span>Đang cập nhật...</span>
                      </>
                    ) : (
                      <>
                        <ShoppingCart size={16} />
                        <span>Cập Nhật Giỏ Hàng</span>
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleAddToCart(false)}
                    disabled={isAdding || selectedIds.size === 0}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-leaf-600 px-5 py-2.5 text-sm font-bold text-white shadow-card transition hover:bg-leaf-700 disabled:opacity-50"
                  >
                    {isAdding ? (
                      <>
                        <RefreshCw size={15} className="animate-spin" />
                        <span>Đang thêm vào giỏ...</span>
                      </>
                    ) : (
                      <>
                        <ShoppingCart size={16} />
                        <span>Thêm Vào Giỏ Hàng</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}
