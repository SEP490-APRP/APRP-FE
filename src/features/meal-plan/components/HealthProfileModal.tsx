import { useState, useEffect } from 'react'
import {
  Sparkles,
  HeartPulse,
  CheckCircle2,
  X,
  ShieldCheck,
  RefreshCw,
  Plus,
  Check,
  Info,
  Lightbulb,
} from 'lucide-react'
import {
  useHealthProfile,
  useExtractHealthProfile,
  useConfirmHealthProfile,
  useUpdateHealthProfile,
} from '../hooks/useMealPlanQueries'
import { useUiStore } from '@/stores/useUiStore'
import type { ProfileExtraction } from '@/services'

interface HealthProfileModalProps {
  isOpen: boolean
  onClose: () => void
}

export default function HealthProfileModal({ isOpen, onClose }: HealthProfileModalProps) {
  const { data: profile, isLoading: isProfileLoading } = useHealthProfile(isOpen)
  const extractMutation = useExtractHealthProfile()
  const confirmMutation = useConfirmHealthProfile()
  const updateProfileMutation = useUpdateHealthProfile()

  const [inputText, setInputText] = useState('')
  const [extractedRequestId, setExtractedRequestId] = useState<number | null>(null)
  const [extractedDiff, setExtractedDiff] = useState<ProfileExtraction | null>(null)
  const [selectedAddConditions, setSelectedAddConditions] = useState<string[]>([])
  const [selectedAddAllergies, setSelectedAddAllergies] = useState<string[]>([])
  const [customInput, setCustomInput] = useState('')
  const [customType, setCustomType] = useState<'condition' | 'allergy'>('condition')
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    if (!isOpen) {
      setSuccessMessage('')
      setExtractedDiff(null)
      setExtractedRequestId(null)
      setSelectedAddConditions([])
      setSelectedAddAllergies([])
      setCustomInput('')
    }
  }, [isOpen])

  if (!isOpen) return null

  const currentAllergens: { id: number; name: string }[] =
    profile?.allergens || (profile as any)?.allergies || []
  const currentConditions: { id: number; name: string }[] =
    profile?.healthConditions || (profile as any)?.conditions || []

  const handleQuickDietChange = async (diet: 'NON_VEGETARIAN' | 'VEGETARIAN' | 'VEGAN') => {
    if (updateProfileMutation.isPending || profile?.dietPreference === diet) return
    try {
      await updateProfileMutation.mutateAsync({ dietPreference: diet })
      const label =
        diet === 'VEGETARIAN'
          ? 'Ăn Chay'
          : diet === 'VEGAN'
            ? 'Thuần Chay'
            : 'Bình Thường'
      useUiStore.getState().showToast(`Đã cập nhật chế độ ăn: ${label}`)
    } catch (e: any) {
      useUiStore
        .getState()
        .showToast(e?.response?.data?.message || e?.message || 'Không thể cập nhật chế độ ăn')
    }
  }

  const handleQuickRemoveAllergen = async (idToRemove: number, name: string) => {
    if (updateProfileMutation.isPending) return
    try {
      const remainingIds = currentAllergens
        .filter((a) => a.id !== idToRemove)
        .map((a) => a.id)
      await updateProfileMutation.mutateAsync({ allergenIds: remainingIds })
      useUiStore.getState().showToast(`Đã gỡ "${name}" khỏi danh sách dị ứng`)
    } catch (e: any) {
      useUiStore
        .getState()
        .showToast(e?.response?.data?.message || e?.message || 'Không thể gỡ dị ứng này')
    }
  }

  const handleQuickRemoveCondition = async (idToRemove: number, name: string) => {
    if (updateProfileMutation.isPending) return
    try {
      const remainingIds = currentConditions
        .filter((c) => c.id !== idToRemove)
        .map((c) => c.id)
      await updateProfileMutation.mutateAsync({ conditionIds: remainingIds })
      useUiStore.getState().showToast(`Đã gỡ "${name}" khỏi tình trạng sức khỏe`)
    } catch (e: any) {
      useUiStore
        .getState()
        .showToast(e?.response?.data?.message || e?.message || 'Không thể gỡ tình trạng này')
    }
  }

  const handleExtract = async () => {
    if (!inputText.trim()) {
      useUiStore
        .getState()
        .showToast('Vui lòng nhập mô tả tình trạng sức khỏe hoặc câu hỏi trước khi phân tích.')
      return
    }
    setSuccessMessage('')
    try {
      const res = await extractMutation.mutateAsync({ text: inputText.trim() })
      setExtractedRequestId(res.requestId)
      setExtractedDiff(res.diff)

      const diffObj = res.diff as any
      let toAdd: string[] = diffObj?.addConditions || diffObj?.add_conditions || []
      let toAddAllergies: string[] = diffObj?.addAllergies || diffObj?.add_allergies || []

      const splitItems = (arr: string[]) => {
        const out: string[] = []
        for (const item of arr) {
          if (!item) continue
          const parts = item
            .split(/[,;\n]+/)
            .map((s) => s.trim())
            .filter(Boolean)
          for (const p of parts) {
            if (!out.some((x) => x.toLowerCase() === p.toLowerCase())) {
              out.push(p)
            }
          }
        }
        return out
      }

      toAdd = splitItems(toAdd)
      toAddAllergies = splitItems(toAddAllergies)

      const normInput = inputText.toLowerCase()
      if (
        (normInput.includes('trào ngược') || normInput.includes('trao nguoc')) &&
        !toAdd.some((c) => c.toLowerCase().includes('trào ngược'))
      ) {
        toAdd = [...toAdd, 'Trào ngược dạ dày']
      }

      setSelectedAddConditions(toAdd)
      setSelectedAddAllergies(toAddAllergies)
    } catch (e: any) {
      console.error(e)
      const msg =
        e?.response?.data?.message || e?.message || 'Có lỗi khi phân tích bằng AI. Vui lòng thử lại!'
      useUiStore.getState().showToast(msg)
    }
  }

  const toggleSuggestedOption = (option: string) => {
    if (selectedAddConditions.includes(option)) {
      setSelectedAddConditions(selectedAddConditions.filter((c) => c !== option))
    } else {
      setSelectedAddConditions([...selectedAddConditions, option])
    }
  }

  const handleAddCustom = () => {
    if (!customInput.trim()) return
    const rawTokens = customInput
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean)

    if (rawTokens.length === 0) return

    if (customType === 'condition') {
      const next = [...selectedAddConditions]
      for (const t of rawTokens) {
        if (!next.some((x) => x.toLowerCase() === t.toLowerCase())) {
          next.push(t)
        }
      }
      setSelectedAddConditions(next)
    } else {
      const next = [...selectedAddAllergies]
      for (const t of rawTokens) {
        if (!next.some((x) => x.toLowerCase() === t.toLowerCase())) {
          next.push(t)
        }
      }
      setSelectedAddAllergies(next)
    }
    setCustomInput('')
  }

  const hasAnyChangesToSave =
    selectedAddConditions.length > 0 ||
    selectedAddAllergies.length > 0 ||
    (extractedDiff?.removeConditions && extractedDiff.removeConditions.length > 0) ||
    (extractedDiff?.removeAllergies && extractedDiff.removeAllergies.length > 0) ||
    !!extractedDiff?.dietPreference

  const handleConfirm = async () => {
    if (!extractedRequestId || !extractedDiff) return
    if (!hasAnyChangesToSave) {
      useUiStore.getState().showToast('Chưa có thông tin mới nào được chọn để lưu vào hồ sơ.')
      return
    }
    try {
      const payloadDiff = {
        ...extractedDiff,
        addConditions: selectedAddConditions,
        add_conditions: selectedAddConditions,
        addAllergies: selectedAddAllergies,
        add_allergies: selectedAddAllergies,
      } as any
      await confirmMutation.mutateAsync({
        requestId: extractedRequestId,
        data: { diff: payloadDiff },
      })
      const itemsAdded = [...selectedAddConditions, ...selectedAddAllergies]
      const summaryText =
        itemsAdded.length > 0
          ? `Đã lưu vào hồ sơ sức khỏe: ${itemsAdded.join(', ')}`
          : 'Hồ sơ sức khỏe của bạn đã được cập nhật thành công!'
      setSuccessMessage(summaryText)
      useUiStore.getState().showToast(summaryText)
      setExtractedDiff(null)
      setExtractedRequestId(null)
      setSelectedAddConditions([])
      setSelectedAddAllergies([])
      setInputText('')
    } catch (e: any) {
      console.error(e)
      const msg = e?.response?.data?.message || e?.message || 'Có lỗi xảy ra khi cập nhật hồ sơ'
      useUiStore.getState().showToast(msg)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-ink/55 backdrop-blur-xs" onClick={onClose} />

      <div className="relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-panel border border-line bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line bg-paper-warm px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-card bg-leaf-600 text-white shadow-card">
              <HeartPulse size={20} />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-ink">
                Hồ Sơ Sức Khỏe & Dị Ứng
              </h3>
              <p className="text-xs text-ink-muted">
                AI phân tích tình trạng sức khỏe, tư vấn dinh dưỡng và tự động lọc món an toàn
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
        <div className="scrollbar-modal flex-1 space-y-5 overflow-y-auto p-6">
          {successMessage && (
            <div className="flex items-center gap-2 rounded-card border border-leaf-200 bg-leaf-50 p-3.5 text-sm font-semibold text-leaf-800">
              <CheckCircle2 size={18} className="shrink-0 text-leaf-600" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Hồ sơ hiện tại */}
          <div className="rounded-card border border-line bg-paper p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-ink-muted">
                Hồ sơ đang áp dụng
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-leaf-100 px-2.5 py-1 text-xs font-bold text-leaf-800">
                <ShieldCheck size={13} /> Đang bảo vệ
              </span>
            </div>

            {isProfileLoading ? (
              <div className="text-xs text-ink-muted">Đang tải hồ sơ...</div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-ink-muted">Chế độ ăn:</span>
                  {(
                    [
                      { value: 'NON_VEGETARIAN', label: 'Bình Thường' },
                      { value: 'VEGETARIAN', label: 'Ăn Chay' },
                      { value: 'VEGAN', label: 'Thuần Chay' },
                    ] as const
                  ).map((opt) => {
                    const active =
                      (profile?.dietPreference || 'NON_VEGETARIAN') === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={updateProfileMutation.isPending}
                        onClick={() => handleQuickDietChange(opt.value)}
                        className={`rounded-lg border px-2.5 py-1 font-bold transition disabled:opacity-50 ${
                          active
                            ? 'border-leaf-600 bg-leaf-600 text-white shadow-2xs'
                            : 'border-line bg-white text-ink-muted hover:border-leaf-500 hover:text-leaf-700'
                        }`}
                      >
                        {opt.label}
                      </button>
                    )
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-ink-muted">Dị ứng:</span>
                  {currentAllergens.length > 0 ? (
                    currentAllergens.map((a) => (
                      <span
                        key={a.id}
                        className="inline-flex items-center gap-1 rounded-lg border border-sale/30 bg-sale-soft px-2.5 py-1 font-bold text-sale"
                      >
                        <span>{a.name}</span>
                        <button
                          type="button"
                          disabled={updateProfileMutation.isPending}
                          onClick={() => handleQuickRemoveAllergen(a.id, a.name)}
                          aria-label={`Gỡ dị ứng ${a.name}`}
                          title="Gỡ khỏi hồ sơ"
                          className="rounded-full p-0.5 transition hover:bg-sale/15 disabled:opacity-40"
                        >
                          <X size={11} />
                        </button>
                      </span>
                    ))
                  ) : (
                    <span className="text-ink-subtle">Chưa ghi nhận dị ứng</span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-ink-muted">Tình trạng sức khỏe:</span>
                  {currentConditions.length > 0 ? (
                    currentConditions.map((c) => (
                      <span
                        key={c.id}
                        className="inline-flex items-center gap-1 rounded-lg border border-soil-100 bg-soil-50 px-2.5 py-1 font-bold text-soil-800"
                      >
                        <span>{c.name}</span>
                        <button
                          type="button"
                          disabled={updateProfileMutation.isPending}
                          onClick={() => handleQuickRemoveCondition(c.id, c.name)}
                          aria-label={`Gỡ tình trạng ${c.name}`}
                          title="Gỡ khỏi hồ sơ"
                          className="rounded-full p-0.5 transition hover:bg-soil-200/70 disabled:opacity-40"
                        >
                          <X size={11} />
                        </button>
                      </span>
                    ))
                  ) : (
                    <span className="text-ink-subtle">Không có bệnh lý nền</span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Form nhập mô tả cho AI */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-sm font-bold text-ink">
                Mô tả tình trạng sức khỏe hoặc đặt câu hỏi cho AI
              </label>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-leaf-700">
                <Sparkles size={13} /> Trợ lý AI
              </span>
            </div>

            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              rows={3}
              placeholder="Ví dụ: Tôi bị trào ngược dạ dày và dị ứng đậu phộng, cần lưu ý gì khi chọn thực đơn?"
              className="w-full rounded-card border border-line-strong bg-white p-3.5 text-sm text-ink placeholder:text-ink-subtle transition focus:border-leaf-600 focus:ring-2 focus:ring-leaf-600/15 focus:outline-hidden"
            />

            <button
              type="button"
              onClick={handleExtract}
              disabled={!inputText.trim() || extractMutation.isPending}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-leaf-600 py-2.5 text-sm font-bold text-white shadow-card transition hover:bg-leaf-700 disabled:opacity-50"
            >
              {extractMutation.isPending ? (
                <>
                  <RefreshCw size={15} className="animate-spin text-sun-300" />
                  <span>AI đang phân tích & chuẩn bị tư vấn...</span>
                </>
              ) : (
                <>
                  <Sparkles size={15} className="text-sun-300" />
                  <span>Phân Tích & Tư Vấn Bằng AI</span>
                </>
              )}
            </button>
          </div>

          {/* Kết quả Phân tích */}
          {extractedDiff && (
            <div className="space-y-4 rounded-card border border-leaf-200 bg-leaf-50/50 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-leaf-200 pb-2.5">
                <div className="flex items-center gap-1.5 text-sm font-bold text-leaf-800">
                  <Sparkles size={15} className="text-leaf-600" />
                  <span>Đề Xuất Từ Trợ Lý Dinh Dưỡng AI</span>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    hasAnyChangesToSave
                      ? 'bg-sun-100 text-soil-800'
                      : 'bg-leaf-100 text-leaf-800'
                  }`}
                >
                  {hasAnyChangesToSave ? 'Chờ bạn xác nhận lưu' : 'Đã phản hồi tư vấn'}
                </span>
              </div>

              {(extractedDiff.advice || extractedDiff.notes) && (
                <div className="space-y-1.5 rounded-xl border border-line bg-white p-4">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-leaf-700">
                    <Lightbulb size={14} className="text-soil-600" />
                    <span>Lời khuyên dinh dưỡng:</span>
                  </div>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-ink">
                    {extractedDiff.advice || extractedDiff.notes}
                  </p>
                </div>
              )}

              {!hasAnyChangesToSave && (
                <div className="flex items-start gap-2 rounded-xl border border-line bg-white p-3.5 text-xs text-ink-muted">
                  <Info size={16} className="mt-0.5 shrink-0 text-leaf-700" />
                  <div className="leading-relaxed">
                    <strong className="text-ink">Hồ sơ của bạn đã tương thích:</strong> Tình trạng bạn vừa đề cập đã được ghi nhận trước đó. Bạn vẫn có thể bổ sung thêm mục mới bên dưới nếu cần.
                  </div>
                </div>
              )}

              {(extractedDiff.suggestedOptions || (extractedDiff as any).suggested_options)
                ?.length > 0 && (
                <div className="space-y-2">
                  <span className="block text-xs font-bold text-ink">
                    Gợi ý bổ sung vào hồ sơ (nhấp để chọn / bỏ chọn):
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {(
                      extractedDiff.suggestedOptions || (extractedDiff as any).suggested_options
                    ).map((opt: string, idx: number) => {
                      const isSelected = selectedAddConditions.includes(opt)
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => toggleSuggestedOption(opt)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                            isSelected
                              ? 'border-leaf-600 bg-leaf-100 text-leaf-800'
                              : 'border-line bg-white text-ink-muted hover:border-leaf-500 hover:bg-leaf-50'
                          }`}
                        >
                          {isSelected ? (
                            <Check size={13} className="text-leaf-700" />
                          ) : (
                            <Plus size={13} />
                          )}
                          <span>{opt}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Danh sách thay đổi chuẩn bị lưu */}
              <div className="space-y-3">
                {extractedDiff.dietPreference && (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-ink-muted">Chế độ ăn đề xuất:</span>
                    <span className="rounded-md border border-leaf-200 bg-white px-2.5 py-0.5 font-bold text-leaf-800">
                      {extractedDiff.dietPreference === 'VEGETARIAN'
                        ? 'Ăn Chay (Vegetarian)'
                        : extractedDiff.dietPreference === 'VEGAN'
                          ? 'Thuần Chay (Vegan)'
                          : extractedDiff.dietPreference === 'NON_VEGETARIAN'
                            ? 'Bình Thường'
                            : extractedDiff.dietPreference}
                    </span>
                  </div>
                )}

                {selectedAddAllergies.length > 0 && (
                  <div>
                    <span className="text-xs font-semibold text-sale">Dị ứng sẽ thêm:</span>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {selectedAddAllergies.map((a, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 rounded-md border border-sale/30 bg-sale-soft px-2.5 py-1 text-xs font-bold text-sale"
                        >
                          + {a}
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedAddAllergies(selectedAddAllergies.filter((x) => x !== a))
                            }
                            aria-label={`Bỏ ${a}`}
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {selectedAddConditions.length > 0 && (
                  <div>
                    <span className="text-xs font-semibold text-soil-700">
                      Tình trạng sức khỏe sẽ thêm:
                    </span>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {selectedAddConditions.map((c, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 rounded-md border border-soil-100 bg-soil-50 px-2.5 py-1 text-xs font-bold text-soil-800"
                        >
                          + {c}
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedAddConditions(selectedAddConditions.filter((x) => x !== c))
                            }
                            aria-label={`Bỏ ${c}`}
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {((extractedDiff.removeConditions && extractedDiff.removeConditions.length > 0) ||
                  (extractedDiff.removeAllergies && extractedDiff.removeAllergies.length > 0)) && (
                  <div className="space-y-1 text-xs">
                    <span className="font-semibold text-ink-muted">Mục sẽ gỡ khỏi hồ sơ:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {extractedDiff.removeConditions?.map((c, idx) => (
                        <span
                          key={idx}
                          className="rounded-md bg-line/60 px-2.5 py-1 font-semibold text-ink-muted line-through"
                        >
                          {c}
                        </span>
                      ))}
                      {extractedDiff.removeAllergies?.map((a, idx) => (
                        <span
                          key={idx}
                          className="rounded-md bg-line/60 px-2.5 py-1 font-semibold text-ink-muted line-through"
                        >
                          {a}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Tự nhập thêm thủ công */}
              <div className="rounded-xl border border-line bg-white p-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <select
                    value={customType}
                    onChange={(e: any) => setCustomType(e.target.value)}
                    className="rounded-lg border border-line-strong bg-paper px-2.5 py-1.5 text-xs font-semibold text-ink"
                  >
                    <option value="condition">Tình trạng sức khỏe</option>
                    <option value="allergy">Dị ứng</option>
                  </select>
                  <input
                    type="text"
                    value={customInput}
                    onChange={(e) => setCustomInput(e.target.value)}
                    placeholder={
                      customType === 'condition'
                        ? 'Nhập thêm (VD: viêm xoang, trào ngược)...'
                        : 'Nhập dị ứng (VD: tôm, đậu phộng)...'
                    }
                    className="flex-1 rounded-lg border border-line-strong px-3 py-1.5 text-xs text-ink placeholder:text-ink-subtle focus:border-leaf-600 focus:outline-hidden"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleAddCustom()
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleAddCustom}
                    className="rounded-lg border border-leaf-600 bg-leaf-50 px-3 py-1.5 text-xs font-bold text-leaf-700 transition hover:bg-leaf-100"
                  >
                    Thêm
                  </button>
                </div>
                <p className="mt-2 text-xs text-ink-muted">
                  Mẹo: Có thể nhập nhiều mục cùng lúc, ngăn cách bởi dấu phẩy (<strong>,</strong>).
                </p>
              </div>

              {/* Nút xác nhận lưu */}
              {hasAnyChangesToSave ? (
                <button
                  type="button"
                  onClick={handleConfirm}
                  disabled={confirmMutation.isPending}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-leaf-600 py-2.5 text-sm font-bold text-white shadow-card transition hover:bg-leaf-700 disabled:opacity-50"
                >
                  {confirmMutation.isPending ? (
                    <>
                      <RefreshCw size={15} className="animate-spin" />
                      <span>Đang lưu hồ sơ sức khỏe...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={16} />
                      <span>Xác Nhận & Lưu Hồ Sơ Sức Khỏe</span>
                    </>
                  )}
                </button>
              ) : (
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setExtractedDiff(null)
                      setInputText('')
                    }}
                    className="min-h-[40px] rounded-xl border border-line-strong bg-white px-4 py-2 text-xs font-bold text-ink transition hover:bg-paper"
                  >
                    Hỏi câu khác
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[40px] rounded-xl bg-leaf-600 px-5 py-2 text-xs font-bold text-white transition hover:bg-leaf-700"
                  >
                    Đã hiểu
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
