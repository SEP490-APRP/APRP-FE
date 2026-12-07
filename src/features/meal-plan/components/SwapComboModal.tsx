import { useState, useMemo, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search, X, Utensils, Store, Sparkles, AlertCircle, ShieldAlert } from 'lucide-react'
import { comboService, type BuildCombo, type MealType } from '@/services'
import { useHealthProfile } from '../hooks/useMealPlanQueries'
import { useUiStore } from '@/stores/useUiStore'

interface SwapComboModalProps {
  isOpen: boolean
  onClose: () => void
  onSelectCombo: (comboId: number) => void
  targetMealType?: MealType
  isSubmitting?: boolean
  title?: string
}

const MEAL_FILTERS: { key: string; label: string }[] = [
  { key: 'ALL', label: 'Tất cả bữa' },
  { key: 'BREAKFAST', label: 'Bữa Sáng' },
  { key: 'LUNCH', label: 'Bữa Trưa' },
  { key: 'DINNER', label: 'Bữa Tối' },
]

const REGION_FILTERS: { key: string; label: string }[] = [
  { key: 'ALL', label: 'Tất cả vùng miền' },
  { key: 'MIEN_BAC', label: 'Miền Bắc' },
  { key: 'MIEN_TRUNG', label: 'Miền Trung' },
  { key: 'MIEN_NAM', label: 'Miền Nam' },
  { key: 'MIEN_TAY', label: 'Miền Tây' },
]

export default function SwapComboModal({
  isOpen,
  onClose,
  onSelectCombo,
  targetMealType,
  isSubmitting = false,
  title = 'Chọn Combo Thay Thế Cho Bữa Ăn',
}: SwapComboModalProps) {
  const [keyword, setKeyword] = useState('')
  const [selectedFilter, setSelectedFilter] = useState<string>(targetMealType || 'ALL')
  const [selectedRegion, setSelectedRegion] = useState<string>('ALL')

  useEffect(() => {
    if (isOpen) {
      setSelectedFilter(targetMealType || 'ALL')
      setSelectedRegion('ALL')
      setKeyword('')
    }
  }, [isOpen, targetMealType])

  const { data: profile } = useHealthProfile(isOpen)
  const { data: combosPage, isLoading } = useQuery({
    queryKey: ['combos', 'active', keyword],
    queryFn: () =>
      comboService.getCombos({ status: 'ACTIVE', keyword: keyword || undefined, size: 50 }),
    enabled: isOpen,
  })

  const stripAccents = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')

  const getAllergenConflict = (combo: BuildCombo): string | null => {
    const allergens = profile?.allergens || []
    if (allergens.length === 0) return null
    const text = stripAccents(
      `${combo.comboName || ''} ${combo.description || ''} ${(combo as any).productCombos?.map((pc: any) => pc.product?.productName || '').join(' ') || ''}`,
    )
    for (const a of allergens) {
      const tokens = a.name
        .split(/[,;/\n]+/)
        .map((t) => stripAccents(t.trim()))
        .filter((t) => t.length >= 2)
      for (const token of tokens) {
        if (text.includes(token)) {
          return a.name
        }
      }
    }
    return null
  }

  const checkCompatibility = (comboMealType?: string, target?: string) => {
    if (!target || !comboMealType) return { ok: true, reason: '' }
    if (comboMealType === target) return { ok: true, reason: '' }
    if (
      (target === 'LUNCH' && comboMealType === 'DINNER') ||
      (target === 'DINNER' && comboMealType === 'LUNCH')
    ) {
      return { ok: true, reason: '' }
    }
    if (target === 'BREAKFAST') {
      return {
        ok: false,
        reason:
          'Bữa sáng nên chọn các combo nhẹ (cháo, súp, khoai, sinh tố) để dễ tiêu hóa và cân bằng năng lượng.',
      }
    }
    return {
      ok: false,
      reason: `Bữa ${target === 'LUNCH' ? 'trưa' : 'tối'} là bữa chính, không nên chọn combo dành riêng cho bữa sáng.`,
    }
  }

  const filteredCombos = useMemo(() => {
    if (!combosPage?.content) return []
    let list = [...combosPage.content]

    if (selectedFilter !== 'ALL') {
      list = list.filter((c: BuildCombo) => c.mealType === selectedFilter)
    }

    if (selectedRegion !== 'ALL') {
      list = list.filter(
        (c: BuildCombo) =>
          c.region === selectedRegion ||
          (selectedRegion === 'MIEN_TRUNG' && c.region === 'DA_LAT'),
      )
    }

    // Ưu tiên đẩy combo còn hàng, không trùng dị ứng và tương thích loại bữa lên đầu
    list.sort((a, b) => {
      const aStock = Math.max(0, (a.totalQuantity ?? 0) - (a.soldQuantity ?? 0)) > 0 ? 1 : 0
      const bStock = Math.max(0, (b.totalQuantity ?? 0) - (b.soldQuantity ?? 0)) > 0 ? 1 : 0
      if (aStock !== bStock) return bStock - aStock

      const aSafe = getAllergenConflict(a) ? 0 : 1
      const bSafe = getAllergenConflict(b) ? 0 : 1
      if (aSafe !== bSafe) return bSafe - aSafe

      const aComp = checkCompatibility(a.mealType, targetMealType).ok ? 1 : 0
      const bComp = checkCompatibility(b.mealType, targetMealType).ok ? 1 : 0
      return bComp - aComp
    })

    return list
  }, [combosPage, selectedFilter, selectedRegion, profile, targetMealType])

  const handleChooseCombo = (combo: BuildCombo) => {
    const conflict = getAllergenConflict(combo)
    if (conflict) {
      useUiStore
        .getState()
        .showToast(
          `Combo này chứa thành phần dị ứng (${conflict}) trong Hồ sơ sức khỏe của bạn.`,
          'warning',
        )
      return
    }
    const check = checkCompatibility(combo.mealType, targetMealType)
    if (!check.ok) {
      useUiStore.getState().showToast(check.reason, 'warning')
      return
    }
    onSelectCombo(combo.comboId)
  }

  if (!isOpen) return null

  const targetLabel =
    targetMealType === 'BREAKFAST'
      ? 'Bữa Sáng'
      : targetMealType === 'LUNCH'
        ? 'Bữa Trưa'
        : targetMealType === 'DINNER'
          ? 'Bữa Tối'
          : ''

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-ink/55 backdrop-blur-xs" onClick={onClose} />

      <div className="relative z-10 flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-panel border border-line bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line bg-paper-warm px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-card bg-leaf-600 text-white shadow-card">
              <Sparkles size={18} className="text-sun-300" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-ink">{title}</h3>
                {targetLabel && (
                  <span className="rounded-full bg-leaf-100 px-2.5 py-0.5 text-xs font-bold text-leaf-800">
                    {targetLabel}
                  </span>
                )}
              </div>
              <p className="text-xs text-ink-muted">
                Chọn combo nông sản trực tiếp từ danh mục đang còn hàng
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

        {/* Search & Filters */}
        <div className="space-y-3 border-b border-line bg-paper p-4">
          <div className="relative">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-subtle" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm theo tên combo hoặc thành phần (canh, rau, xào, chay...)"
              className="w-full rounded-xl border border-line-strong bg-white py-2.5 pl-10 pr-4 text-sm text-ink placeholder:text-ink-subtle focus:border-leaf-600 focus:outline-hidden"
            />
          </div>

          <div className="scrollbar-none flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {MEAL_FILTERS.map((f) => {
              const active = selectedFilter === f.key
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setSelectedFilter(f.key)}
                  className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'bg-leaf-600 text-white shadow-xs'
                      : 'border border-line bg-white text-ink-muted hover:border-leaf-500 hover:text-leaf-700'
                  }`}
                >
                  {f.label}
                </button>
              )
            })}
          </div>

          <div className="scrollbar-none flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {REGION_FILTERS.map((rf) => {
              const active = selectedRegion === rf.key
              return (
                <button
                  key={rf.key}
                  type="button"
                  onClick={() => setSelectedRegion(rf.key)}
                  className={`whitespace-nowrap rounded-lg px-3 py-1 text-xs font-semibold transition ${
                    active
                      ? 'bg-soil-600 text-white shadow-xs'
                      : 'border border-soil-100 bg-soil-50/70 text-soil-800 hover:bg-soil-100'
                  }`}
                >
                  {rf.label}
                </button>
              )
            })}
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-leaf-200 bg-leaf-50 px-3 py-2 text-xs leading-relaxed text-leaf-900">
            <Sparkles size={14} className="mt-0.5 shrink-0 text-leaf-700" />
            <span>
              <strong>Gợi ý:</strong> Bữa sáng nên chọn combo bữa sáng nhẹ; Bữa trưa và Bữa tối có thể dùng linh hoạt mâm cơm gia đình.
            </span>
          </div>
        </div>

        {/* List Combos */}
        <div className="scrollbar-modal flex-1 divide-y divide-line overflow-y-auto p-4">
          {isLoading ? (
            <div className="py-12 text-center text-sm text-ink-muted">
              Đang tải danh mục combo nông sản...
            </div>
          ) : filteredCombos.length > 0 ? (
            filteredCombos.map((combo: BuildCombo) => {
              const total = combo.totalQuantity ?? 0
              const sold = combo.soldQuantity ?? 0
              const stock = Math.max(0, total - sold)
              const comp = checkCompatibility(combo.mealType, targetMealType)
              const allergenHit = getAllergenConflict(combo)

              return (
                <div
                  key={combo.comboId}
                  className="flex items-start justify-between gap-3 rounded-xl px-3 py-3.5 transition hover:bg-paper sm:items-center"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3.5 sm:items-center">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-line bg-paper-warm">
                      {combo.imageUrl ? (
                        <img
                          src={combo.imageUrl}
                          alt={combo.comboName}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-ink-subtle">
                          <Utensils size={18} />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-ink">
                          {combo.comboName}
                        </span>
                        {combo.mealType && (
                          <span
                            className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${
                              combo.mealType === 'BREAKFAST'
                                ? 'border-sun-500/40 bg-sun-100 text-soil-800'
                                : 'border-leaf-200 bg-leaf-50 text-leaf-800'
                            }`}
                          >
                            {combo.mealType === 'BREAKFAST'
                              ? 'Sáng'
                              : combo.mealType === 'LUNCH'
                                ? 'Trưa'
                                : 'Tối'}
                          </span>
                        )}
                        {allergenHit && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-sale/30 bg-sale-soft px-2 py-0.5 text-xs font-bold text-sale">
                            <ShieldAlert size={11} /> Dị ứng: {allergenHit}
                          </span>
                        )}
                        {!comp.ok && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-sun-500/45 bg-sun-100 px-2 py-0.5 text-xs font-semibold text-soil-800">
                            <AlertCircle size={11} /> Khác bữa
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {(combo.regionDisplayName || combo.region) && (
                          <span className="rounded-md border border-soil-100 bg-soil-50 px-2 py-0.5 text-xs font-semibold text-soil-700">
                            {combo.regionDisplayName ||
                              (combo.region === 'MIEN_BAC'
                                ? 'Miền Bắc'
                                : combo.region === 'MIEN_TRUNG' || combo.region === 'DA_LAT'
                                  ? 'Miền Trung'
                                  : combo.region === 'MIEN_NAM'
                                    ? 'Miền Nam'
                                    : combo.region === 'MIEN_TAY'
                                      ? 'Miền Tây'
                                      : combo.region)}
                          </span>
                        )}
                        {combo.type && (
                          <span className="rounded-md border border-line bg-paper px-2 py-0.5 text-xs font-medium text-ink-muted">
                            {combo.type.toUpperCase() === 'BULK'
                              ? 'Gói Gia Đình'
                              : combo.type.toLowerCase().includes('eat clean')
                                ? 'Rau Trộn Ăn Sạch'
                                : combo.type}
                          </span>
                        )}
                      </div>

                      {combo.description && (
                        <p className="line-clamp-1 text-xs text-ink-muted">{combo.description}</p>
                      )}

                      {combo.cookingSuggestion && (
                        <div className="rounded-md border border-soil-100 bg-soil-50/70 px-2.5 py-1 text-xs leading-snug text-ink">
                          <span className="font-bold text-soil-700">Gợi ý nấu kèm: </span>
                          <span>{combo.cookingSuggestion}</span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-3 text-xs text-ink-muted">
                        <span className="text-sm font-bold text-leaf-700">
                          {(combo.price || 0).toLocaleString('vi-VN')}đ
                        </span>
                        {combo.shop?.shopName && (
                          <span className="inline-flex items-center gap-1">
                            <Store size={12} /> {combo.shop.shopName}
                          </span>
                        )}
                        <span className={stock > 0 ? 'text-ink-muted' : 'font-bold text-sale'}>
                          {stock > 0 ? `Còn ${stock} combo` : 'Tạm hết'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={stock <= 0 || isSubmitting || Boolean(allergenHit)}
                    onClick={() => handleChooseCombo(combo)}
                    className={`min-h-[38px] shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition disabled:opacity-40 ${
                      allergenHit
                        ? 'border border-sale/30 bg-sale-soft text-sale'
                        : !comp.ok
                          ? 'border border-line-strong bg-paper text-ink-muted hover:border-soil-400 hover:bg-soil-50 hover:text-soil-800'
                          : 'bg-leaf-600 text-white shadow-xs hover:bg-leaf-700'
                    }`}
                  >
                    {isSubmitting
                      ? 'Đang đổi...'
                      : allergenHit
                        ? 'Tránh dị ứng'
                        : comp.ok
                          ? 'Chọn combo'
                          : 'Xem lưu ý'}
                  </button>
                </div>
              )
            })
          ) : (
            <div className="py-12 text-center text-sm text-ink-muted">
              Không tìm thấy combo phù hợp với tiêu chí lọc.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
