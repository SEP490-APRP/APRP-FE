import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  HeartPulse,
  Info,
  Lightbulb,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Salad,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sprout,
  Utensils,
  X,
} from 'lucide-react'
import {
  useAllergensCatalog,
  useConfirmHealthProfile,
  useExtractHealthProfile,
  useHealthConditionsCatalog,
  useHealthProfile,
  useUpdateHealthProfile,
} from '@/features/meal-plan/hooks/useMealPlanQueries'
import {
  DIET_PREFERENCE_OPTIONS,
  formatDietPreferenceLabel,
  normalizeDietPreference,
  sameIdSet,
  splitExtractionItems,
  type HealthDietValue,
} from '@/features/meal-plan/utils/healthProfileHelpers'
import type { ProfileExtraction } from '@/services/healthProfile.types'
import { useUiStore } from '@/stores/useUiStore'
import { getErrorMessage } from '@/utils'

const DIET_ICON_MAP: Record<HealthDietValue, typeof Utensils> = {
  NON_VEGETARIAN: Utensils,
  VEGETARIAN: Salad,
  VEGAN: Sprout,
}

const AI_QUICK_PROMPTS = [
  'Tôi bị đau dạ dày và dị ứng đậu nành, cần lưu ý gì?',
  'Tôi bị huyết áp cao, muốn ăn nhạt và hạn chế đường.',
  'Tôi muốn chuyển sang ăn thuần chay và dị ứng hải sản.',
]

interface CatalogSectionProps {
  stepNumber: number
  title: string
  description: string
  selectedTitle: string
  catalogTitle: string
  searchPlaceholder: string
  emptySearchText: string
  emptyCatalogText: string
  aiHintText: string
  items: { id: number; name: string }[]
  selectedIds: number[]
  searchValue: string
  onSearchChange: (val: string) => void
  onToggle: (id: number) => void
  isLoading: boolean
  isError: boolean
  onRetry: () => void
  tone: 'danger' | 'warn'
}

function HealthCatalogSection({
  stepNumber,
  title,
  description,
  selectedTitle,
  catalogTitle,
  searchPlaceholder,
  emptySearchText,
  emptyCatalogText,
  aiHintText,
  items,
  selectedIds,
  searchValue,
  onSearchChange,
  onToggle,
  isLoading,
  isError,
  onRetry,
  tone,
}: CatalogSectionProps) {
  const filteredItems = useMemo(() => {
    const q = searchValue.trim().toLowerCase()
    if (!q) return items
    return items.filter((item) => item.name.toLowerCase().includes(q))
  }, [items, searchValue])

  const selectedItems = useMemo(
    () => items.filter((item) => selectedIds.includes(item.id)),
    [items, selectedIds],
  )

  const isDanger = tone === 'danger'

  return (
    <section className="rounded-3xl border border-line bg-white p-5 sm:p-6 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-line">
        <div>
          <h4 className="text-sm font-extrabold text-ink flex items-center gap-2">
            <span
              className={`inline-flex size-6 items-center justify-center rounded-lg text-xs font-bold ${
                isDanger ? 'bg-sale-soft text-sale' : 'bg-sun-100 text-soil-800'
              }`}
            >
              {stepNumber}
            </span>
            <span>{title}</span>
            {selectedIds.length > 0 && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  isDanger ? 'bg-sale-soft text-sale' : 'bg-sun-100 text-soil-800'
                }`}
              >
                Đã chọn {selectedIds.length}
              </span>
            )}
          </h4>
          <p className="mt-1 text-xs text-ink-muted">{description}</p>
        </div>

        <div className="relative w-full sm:w-64 shrink-0">
          <Search className="size-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle" />
          <input
            type="text"
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full rounded-xl border border-line bg-paper pl-8 pr-8 py-2 text-xs text-ink placeholder:text-ink-subtle focus:border-leaf-600 focus:bg-white focus:outline-hidden"
          />
          {searchValue && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Xóa từ khóa tìm kiếm"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-subtle hover:text-ink cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {isError ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-sale/30 bg-sale-soft p-4 text-xs text-sale">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle size={16} className="shrink-0" />
            <span>Không thể tải danh mục từ máy chủ. Vui lòng thử lại.</span>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-xl border border-sale/30 bg-white px-3 py-1.5 font-bold text-sale hover:bg-sale/5 cursor-pointer"
          >
            <RefreshCw size={13} />
            <span>Thử lại</span>
          </button>
        </div>
      ) : isLoading ? (
        <div className="flex items-center gap-2 py-4 text-xs text-ink-muted">
          <Loader2 size={15} className="animate-spin text-leaf-600" />
          <span>Đang tải danh mục...</span>
        </div>
      ) : (
        <>
          {selectedItems.length > 0 && (
            <div
              className={`rounded-2xl border p-3.5 space-y-2 ${
                isDanger
                  ? 'border-sale/25 bg-sale-soft/70'
                  : 'border-soil-200 bg-sun-50/70'
              }`}
            >
              <div
                className={`flex items-center gap-1.5 text-[11px] font-bold ${
                  isDanger ? 'text-sale' : 'text-soil-800'
                }`}
              >
                {isDanger ? <ShieldAlert size={14} /> : <Info size={14} />}
                <span>{selectedTitle}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {selectedItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onToggle(item.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border bg-white px-3 py-1.5 text-xs font-bold shadow-2xs transition cursor-pointer ${
                      isDanger
                        ? 'border-sale/30 text-sale hover:bg-sale/10'
                        : 'border-soil-200 text-soil-800 hover:bg-sun-100'
                    }`}
                  >
                    <span>{item.name}</span>
                    <X size={13} />
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
              {catalogTitle}
            </div>
            {items.length === 0 ? (
              <p className="text-xs text-ink-muted py-2">{emptyCatalogText}</p>
            ) : filteredItems.length === 0 ? (
              <p className="text-xs text-ink-muted py-2">{emptySearchText}</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {filteredItems.map((item) => {
                  const isSelected = selectedIds.includes(item.id)
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onToggle(item.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        isSelected
                          ? isDanger
                            ? 'border-sale bg-sale text-white shadow-2xs'
                            : 'border-soil-600 bg-soil-600 text-white shadow-2xs'
                          : 'border-line bg-paper text-ink hover:border-leaf-500 hover:bg-leaf-50/50'
                      }`}
                    >
                      {isSelected ? <Check size={13} /> : <Plus size={13} />}
                      <span>{item.name}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </>
      )}

      <div className="flex items-start gap-2 rounded-xl bg-paper px-3.5 py-2.5 text-[11px] text-ink-muted">
        <Sparkles size={14} className="mt-0.5 shrink-0 text-leaf-600" />
        <span>{aiHintText}</span>
      </div>
    </section>
  )
}

export default function HealthProfileTab() {
  const navigate = useNavigate()
  const { showToast } = useUiStore()

  const profileQuery = useHealthProfile()
  const allergensQuery = useAllergensCatalog()
  const conditionsQuery = useHealthConditionsCatalog()
  const updateMutation = useUpdateHealthProfile()
  const extractMutation = useExtractHealthProfile()
  const confirmMutation = useConfirmHealthProfile()

  const [dietPreference, setDietPreference] = useState<HealthDietValue>('NON_VEGETARIAN')
  const [selectedAllergenIds, setSelectedAllergenIds] = useState<number[]>([])
  const [selectedConditionIds, setSelectedConditionIds] = useState<number[]>([])

  const [allergenSearch, setAllergenSearch] = useState('')
  const [conditionSearch, setConditionSearch] = useState('')

  // Trạng thái Trợ lý AI phân tích & xác nhận lưu (Flow A)
  const [aiPrompt, setAiPrompt] = useState('')
  const [isAiBoxOpen, setIsAiBoxOpen] = useState(true)
  const [extractedRequestId, setExtractedRequestId] = useState<number | null>(null)
  const [extractedDiff, setExtractedDiff] = useState<ProfileExtraction | null>(null)
  const [selectedAddConditions, setSelectedAddConditions] = useState<string[]>([])
  const [selectedAddAllergies, setSelectedAddAllergies] = useState<string[]>([])

  const savedDiet = normalizeDietPreference(profileQuery.data?.dietPreference)
  const savedAllergenIds = useMemo(
    () => (profileQuery.data?.allergens ?? []).map((a) => a.id).filter((id) => id > 0),
    [profileQuery.data?.allergens],
  )
  const savedConditionIds = useMemo(
    () => (profileQuery.data?.healthConditions ?? []).map((c) => c.id).filter((id) => id > 0),
    [profileQuery.data?.healthConditions],
  )

  useEffect(() => {
    if (!profileQuery.data) return
    setDietPreference(normalizeDietPreference(profileQuery.data.dietPreference))
    setSelectedAllergenIds(
      (profileQuery.data.allergens ?? []).map((a) => a.id).filter((id) => id > 0),
    )
    setSelectedConditionIds(
      (profileQuery.data.healthConditions ?? []).map((c) => c.id).filter((id) => id > 0),
    )
  }, [profileQuery.data])

  const isDirty = useMemo(() => {
    if (!profileQuery.data) return false
    return (
      dietPreference !== savedDiet ||
      !sameIdSet(selectedAllergenIds, savedAllergenIds) ||
      !sameIdSet(selectedConditionIds, savedConditionIds)
    )
  }, [
    profileQuery.data,
    dietPreference,
    savedDiet,
    selectedAllergenIds,
    savedAllergenIds,
    selectedConditionIds,
    savedConditionIds,
  ])

  const toggleAllergen = (id: number) => {
    setSelectedAllergenIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  const toggleCondition = (id: number) => {
    setSelectedConditionIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  const handleReset = () => {
    setDietPreference(savedDiet)
    setSelectedAllergenIds(savedAllergenIds)
    setSelectedConditionIds(savedConditionIds)
  }

  const handleSave = async () => {
    if (!isDirty || updateMutation.isPending) return
    try {
      await updateMutation.mutateAsync({
        dietPreference,
        allergenIds: selectedAllergenIds.filter((id) => id > 0),
        conditionIds: selectedConditionIds.filter((id) => id > 0),
      })
      showToast('Đã lưu hồ sơ dinh dưỡng & dị ứng thành công!')
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Không thể lưu hồ sơ sức khỏe lúc này.'), 'error')
    }
  }

  const handleAiAnalyze = async () => {
    if (!aiPrompt.trim()) {
      showToast('Vui lòng nhập mô tả tình trạng sức khỏe hoặc dị ứng trước khi phân tích.', 'warning')
      return
    }
    try {
      const res = await extractMutation.mutateAsync({ text: aiPrompt.trim() })
      const diffObj = res.diff as ProfileExtraction & {
        add_conditions?: string[]
        add_allergies?: string[]
      }
      setExtractedRequestId(res.requestId)
      setExtractedDiff(res.diff)
      setSelectedAddConditions(
        splitExtractionItems(diffObj?.addConditions || diffObj?.add_conditions),
      )
      setSelectedAddAllergies(
        splitExtractionItems(diffObj?.addAllergies || diffObj?.add_allergies),
      )
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Có lỗi khi phân tích bằng AI. Vui lòng thử lại.'), 'error')
    }
  }

  const hasAiChanges =
    selectedAddConditions.length > 0 ||
    selectedAddAllergies.length > 0 ||
    (extractedDiff?.removeConditions?.length ?? 0) > 0 ||
    (extractedDiff?.removeAllergies?.length ?? 0) > 0 ||
    Boolean(extractedDiff?.dietPreference)

  const handleAiConfirm = async () => {
    if (!extractedRequestId || !extractedDiff || !hasAiChanges) return
    try {
      const payloadDiff = {
        ...extractedDiff,
        addConditions: selectedAddConditions,
        add_conditions: selectedAddConditions,
        addAllergies: selectedAddAllergies,
        add_allergies: selectedAddAllergies,
      } as ProfileExtraction
      await confirmMutation.mutateAsync({
        requestId: extractedRequestId,
        data: { diff: payloadDiff },
      })
      setExtractedDiff(null)
      setExtractedRequestId(null)
      setSelectedAddConditions([])
      setSelectedAddAllergies([])
      setAiPrompt('')
      showToast('Đã áp dụng và lưu đề xuất AI vào hồ sơ sức khỏe!')
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Không thể lưu đề xuất AI lúc này.'), 'error')
    }
  }

  const suggestedOptions =
    (extractedDiff?.suggestedOptions ||
      (extractedDiff as { suggested_options?: string[] } | null)?.suggested_options) ??
    []

  const toggleSuggestedCondition = (opt: string) => {
    setSelectedAddConditions((prev) =>
      prev.includes(opt) ? prev.filter((item) => item !== opt) : [...prev, opt],
    )
  }

  if (profileQuery.isLoading) {
    return (
      <div className="rounded-3xl border border-line bg-white p-12 text-center shadow-xs">
        <Loader2 className="mx-auto mb-3 size-9 animate-spin text-leaf-600" />
        <p className="text-sm font-bold text-ink">Đang tải hồ sơ dinh dưỡng &amp; dị ứng...</p>
      </div>
    )
  }

  if (profileQuery.isError) {
    return (
      <div className="rounded-3xl border border-sale/30 bg-white p-8 text-center shadow-xs space-y-3">
        <AlertTriangle className="mx-auto size-9 text-sale" />
        <p className="text-sm font-bold text-ink">Không thể tải hồ sơ sức khỏe</p>
        <p className="text-xs text-ink-muted">
          {getErrorMessage(profileQuery.error, 'Vui lòng kiểm tra kết nối và thử lại.')}
        </p>
        <button
          type="button"
          onClick={() => void profileQuery.refetch()}
          className="inline-flex items-center gap-2 rounded-xl bg-leaf-600 px-4 py-2 text-xs font-bold text-white hover:bg-leaf-700 cursor-pointer"
        >
          <RefreshCw size={14} />
          <span>Tải lại</span>
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* 0. Header tổng quan hồ sơ */}
      <div className="relative overflow-hidden rounded-3xl border border-leaf-200 bg-gradient-to-br from-leaf-50 via-white to-paper p-5 sm:p-6 shadow-xs">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-leaf-600 text-white shadow-xs">
              <HeartPulse size={24} />
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg sm:text-xl font-extrabold text-ink">
                  Hồ Sơ Dinh Dưỡng &amp; Dị Ứng
                </h3>
                <span className="inline-flex items-center gap-1 rounded-full border border-leaf-200 bg-leaf-100 px-2.5 py-0.5 text-[11px] font-bold text-leaf-800">
                  <ShieldCheck size={13} />
                  <span>Đang bảo vệ an toàn</span>
                </span>
              </div>
              <p className="max-w-2xl text-xs leading-relaxed text-ink-muted">
                Thiết lập chế độ ăn, dị ứng thực phẩm và tình trạng sức khỏe để hệ thống tự động
                lọc món và cảnh báo nguy cơ khi bạn xem nông sản hoặc tạo thực đơn AI.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-semibold text-ink">
                <span className="rounded-lg border border-line bg-white px-2.5 py-1">
                  Chế độ: {formatDietPreferenceLabel(savedDiet)}
                </span>
                <span className="rounded-lg border border-line bg-white px-2.5 py-1">
                  Dị ứng: {savedAllergenIds.length} mục
                </span>
                <span className="rounded-lg border border-line bg-white px-2.5 py-1">
                  Tình trạng sức khỏe: {savedConditionIds.length} mục
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/ke-hoach-an-uong')}
            className="inline-flex shrink-0 items-center justify-center gap-2 self-start lg:self-center rounded-2xl bg-leaf-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-leaf-700 cursor-pointer"
          >
            <Sparkles size={15} />
            <span>Đi tới Thực đơn AI</span>
            <ArrowRight size={14} />
          </button>
        </div>
      </div>

      {/* 1. Chế độ ăn uống ưu tiên (3 lựa chọn chuẩn khớp BE DietPreference) */}
      <section className="rounded-3xl border border-line bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div>
          <h4 className="flex items-center gap-2 text-sm font-extrabold text-ink">
            <span className="inline-flex size-6 items-center justify-center rounded-lg bg-leaf-100 text-xs font-bold text-leaf-800">
              1
            </span>
            <span>Chế độ ăn uống ưu tiên</span>
          </h4>
          <p className="mt-1 text-xs text-ink-muted">
            Chọn chế độ dinh dưỡng chính để AI ưu tiên phối các gói combo phù hợp với bạn.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {DIET_PREFERENCE_OPTIONS.map((opt) => {
            const Icon = DIET_ICON_MAP[opt.value]
            const isSelected = dietPreference === opt.value
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDietPreference(opt.value)}
                className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 text-left transition cursor-pointer ${
                  isSelected
                    ? 'border-leaf-600 bg-leaf-50/75 ring-2 ring-leaf-600/15'
                    : 'border-line bg-white hover:border-leaf-400 hover:bg-paper'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div
                    className={`rounded-xl border p-2 ${
                      isSelected
                        ? 'border-leaf-200 bg-white text-leaf-700'
                        : 'border-line bg-paper text-ink-muted'
                    }`}
                  >
                    <Icon size={18} />
                  </div>
                  <div
                    className={`flex size-5 items-center justify-center rounded-full border transition ${
                      isSelected
                        ? 'border-leaf-600 bg-leaf-600 text-white'
                        : 'border-line-strong bg-white'
                    }`}
                  >
                    {isSelected && <Check size={12} strokeWidth={3} />}
                  </div>
                </div>
                <div>
                  <h5 className="text-xs font-extrabold text-ink">{opt.label}</h5>
                  <p className="mt-1 text-[11px] leading-snug text-ink-muted">{opt.subtitle}</p>
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {/* 2. Dị ứng thực phẩm */}
      <HealthCatalogSection
        stepNumber={2}
        title="Dị ứng thực phẩm"
        description="Hệ thống sẽ cảnh báo và tự động loại bỏ các món chứa thành phần gây dị ứng khỏi thực đơn AI."
        selectedTitle="Thực phẩm bạn đang khai báo dị ứng (nhấn để bỏ chọn):"
        catalogTitle="Danh mục dị ứng trong hệ thống"
        searchPlaceholder="Tìm nhanh thực phẩm gây dị ứng..."
        emptySearchText="Không tìm thấy dị ứng phù hợp với từ khóa."
        emptyCatalogText="Chưa có dữ liệu danh mục dị ứng."
        aiHintText="Chưa thấy dị ứng bạn cần trong danh mục? Hãy mô tả ở mục Trợ lý AI (mục 4) để hệ thống tự nhận diện và lưu vào hồ sơ."
        items={allergensQuery.data ?? []}
        selectedIds={selectedAllergenIds}
        searchValue={allergenSearch}
        onSearchChange={setAllergenSearch}
        onToggle={toggleAllergen}
        isLoading={allergensQuery.isLoading}
        isError={allergensQuery.isError}
        onRetry={() => void allergensQuery.refetch()}
        tone="danger"
      />

      {/* 3. Tình trạng sức khỏe & bệnh lý */}
      <HealthCatalogSection
        stepNumber={3}
        title="Tình trạng sức khỏe & bệnh lý"
        description="Giúp AI cân đối thực đơn nhẹ bụng, giảm đường hoặc điều chỉnh thành phần phù hợp thể trạng."
        selectedTitle="Tình trạng sức khỏe đang theo dõi (nhấn để bỏ chọn):"
        catalogTitle="Danh mục tình trạng sức khỏe trong hệ thống"
        searchPlaceholder="Tìm nhanh tình trạng sức khỏe..."
        emptySearchText="Không tìm thấy tình trạng sức khỏe phù hợp với từ khóa."
        emptyCatalogText="Chưa có dữ liệu danh mục tình trạng sức khỏe."
        aiHintText="Nếu cần khai báo bệnh lý ngoài danh mục có sẵn, bạn có thể nhập mô tả ở Trợ lý AI ngay bên dưới."
        items={conditionsQuery.data ?? []}
        selectedIds={selectedConditionIds}
        searchValue={conditionSearch}
        onSearchChange={setConditionSearch}
        onToggle={toggleCondition}
        isLoading={conditionsQuery.isLoading}
        isError={conditionsQuery.isError}
        onRetry={() => void conditionsQuery.refetch()}
        tone="warn"
      />

      {/* Thanh Lưu thay đổi cho các lựa chọn thủ công (mục 1–3) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-3xl border border-line bg-white p-5 shadow-xs">
        <div className="flex items-center gap-2 text-xs">
          {isDirty ? (
            <>
              <span className="size-2.5 rounded-full bg-sun-500 shrink-0" />
              <span className="font-semibold text-soil-800">
                Bạn có thay đổi chưa lưu trong hồ sơ dinh dưỡng.
              </span>
            </>
          ) : (
            <>
              <ShieldCheck size={16} className="text-leaf-600 shrink-0" />
              <span className="text-ink-muted">
                Hồ sơ đã được đồng bộ với Thực đơn AI và giỏ hàng của bạn.
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {isDirty && (
            <button
              type="button"
              onClick={handleReset}
              disabled={updateMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-4 py-2 text-xs font-bold text-ink-muted hover:bg-paper cursor-pointer disabled:opacity-50"
            >
              <RotateCcw size={14} />
              <span>Hoàn tác</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleSave}
            disabled={!isDirty || updateMutation.isPending}
            className="inline-flex items-center gap-2 rounded-xl bg-leaf-600 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-leaf-700 cursor-pointer disabled:cursor-not-allowed disabled:opacity-45"
          >
            {updateMutation.isPending ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Đang lưu...</span>
              </>
            ) : (
              <>
                <Save size={14} />
                <span>Lưu Hồ Sơ Sức Khỏe</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 4. Trợ lý AI phân tích & bổ sung hồ sơ (Extract -> Confirm) */}
      <section className="rounded-3xl border border-leaf-200 bg-paper-warm p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-leaf-600 text-white shadow-2xs">
              <Sparkles size={18} />
            </div>
            <div>
              <h4 className="text-sm font-extrabold text-ink">
                4. Trợ lý AI phân tích &amp; bổ sung hồ sơ
              </h4>
              <p className="text-xs text-ink-muted">
                Mô tả tự nhiên triệu chứng, dị ứng hoặc thói quen ăn uống để AI đề xuất và lưu trực
                tiếp vào hồ sơ của bạn.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsAiBoxOpen((prev) => !prev)}
            className="shrink-0 rounded-xl border border-line bg-white px-3 py-1.5 text-xs font-bold text-leaf-700 hover:bg-leaf-50 cursor-pointer"
          >
            {isAiBoxOpen ? 'Thu gọn' : 'Mở trợ lý'}
          </button>
        </div>

        {isAiBoxOpen && (
          <div className="space-y-3 border-t border-line pt-4">
            <textarea
              rows={3}
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="Ví dụ: Tôi bị trào ngược dạ dày, dị ứng tôm cua và muốn chuyển sang ăn chay..."
              className="w-full resize-none rounded-2xl border border-line-strong bg-white p-3.5 text-xs text-ink placeholder:text-ink-subtle focus:border-leaf-600 focus:ring-2 focus:ring-leaf-600/15 focus:outline-hidden"
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-ink-muted">Gợi ý nhanh:</span>
                {AI_QUICK_PROMPTS.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setAiPrompt(sample)}
                    className="rounded-full border border-line bg-white px-2.5 py-1 text-[11px] font-semibold text-leaf-800 hover:border-leaf-500 hover:bg-leaf-50 cursor-pointer"
                  >
                    {sample}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={extractMutation.isPending || !aiPrompt.trim()}
                onClick={handleAiAnalyze}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-leaf-600 px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-leaf-700 cursor-pointer disabled:opacity-50"
              >
                {extractMutation.isPending ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Đang phân tích...</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={14} />
                    <span>Phân tích bằng AI</span>
                  </>
                )}
              </button>
            </div>

            {extractedDiff && (
              <div className="space-y-3.5 rounded-2xl border border-leaf-200 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-leaf-800">
                    <CheckCircle2 size={15} className="text-leaf-600" />
                    <span>Đề xuất từ Trợ lý AI</span>
                  </span>
                  <span className="rounded-full bg-leaf-100 px-2.5 py-0.5 text-[11px] font-bold text-leaf-800">
                    {hasAiChanges ? 'Chờ bạn xác nhận lưu' : 'Đã phản hồi tư vấn'}
                  </span>
                </div>

                {(extractedDiff.advice || extractedDiff.notes) && (
                  <div className="rounded-xl border border-line bg-paper p-3.5 text-xs leading-relaxed text-ink">
                    <div className="mb-1 flex items-center gap-1.5 font-bold text-leaf-700">
                      <Lightbulb size={14} />
                      <span>Lời khuyên dinh dưỡng</span>
                    </div>
                    <p className="whitespace-pre-line">{extractedDiff.advice || extractedDiff.notes}</p>
                  </div>
                )}

                {suggestedOptions.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-bold text-ink">
                      Gợi ý bổ sung (nhấn để chọn hoặc bỏ chọn):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {suggestedOptions.map((opt) => {
                        const active = selectedAddConditions.includes(opt)
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => toggleSuggestedCondition(opt)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                              active
                                ? 'border-leaf-600 bg-leaf-100 text-leaf-800'
                                : 'border-line bg-paper text-ink-muted hover:border-leaf-400'
                            }`}
                          >
                            {active ? <Check size={12} /> : <Plus size={12} />}
                            <span>{opt}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {extractedDiff.dietPreference && (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-ink-muted">Chế độ ăn đề xuất:</span>
                    <span className="rounded-lg border border-leaf-200 bg-leaf-50 px-2.5 py-0.5 font-bold text-leaf-800">
                      {formatDietPreferenceLabel(extractedDiff.dietPreference)}
                    </span>
                  </div>
                )}

                {selectedAddAllergies.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold text-sale">Dị ứng sẽ thêm:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedAddAllergies.map((name) => (
                        <span
                          key={name}
                          className="inline-flex items-center gap-1 rounded-lg border border-sale/30 bg-sale-soft px-2.5 py-1 text-xs font-bold text-sale"
                        >
                          + {name}
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedAddAllergies((prev) => prev.filter((item) => item !== name))
                            }
                            aria-label={`Bỏ ${name}`}
                            className="cursor-pointer"
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {selectedAddConditions.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold text-soil-800">
                      Tình trạng sức khỏe sẽ thêm:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedAddConditions.map((name) => (
                        <span
                          key={name}
                          className="inline-flex items-center gap-1 rounded-lg border border-soil-200 bg-sun-50 px-2.5 py-1 text-xs font-bold text-soil-800"
                        >
                          + {name}
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedAddConditions((prev) => prev.filter((item) => item !== name))
                            }
                            aria-label={`Bỏ ${name}`}
                            className="cursor-pointer"
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {hasAiChanges && (
                  <button
                    type="button"
                    onClick={handleAiConfirm}
                    disabled={confirmMutation.isPending}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-leaf-600 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-leaf-700 cursor-pointer disabled:opacity-50"
                  >
                    {confirmMutation.isPending ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        <span>Đang xác nhận lưu...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={15} />
                        <span>Xác nhận &amp; Lưu đề xuất AI vào hồ sơ</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
