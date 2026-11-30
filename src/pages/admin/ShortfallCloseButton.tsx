import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Coins,
  Loader2,
  PackageMinus,
  PackageX,
  Scissors,
  Search,
  User,
  Wallet,
  X,
} from 'lucide-react'
import { adminCampaignService, type CampaignResponse, type ShortfallPreview } from '@/services'
import { globalShowAlert } from '@/components/common/Popup'
import { formatKg, formatVnd } from '@/features/campaign/utils'
import { getErrorMessage } from '@/utils'

/**
 * Modal & Nút chốt thiếu hàng:
 * Hiển thị chi tiết rõ ràng đơn nào bị giảm/huỷ, lượng kg giảm và số tiền cọc hoàn lại đầy đủ.
 */
export default function ShortfallCloseButton({
  c,
  onNotice,
}: {
  c: CampaignResponse
  onNotice: (n: { ok: boolean; text: string }) => void
}) {
  const [fetching, setFetching] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [preview, setPreview] = useState<ShortfallPreview | null>(null)
  const [search, setSearch] = useState('')

  // Đóng modal bằng phím Escape
  useEffect(() => {
    if (!preview) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        setPreview(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [preview, submitting])

  const handleOpenPreview = async () => {
    setFetching(true)
    try {
      const p = await adminCampaignService.previewShortfall(c.campaignId)
      if (!p.items || p.items.length === 0) {
        await globalShowAlert('Hiện không có đơn chưa đóng gói nào cần giảm.', 'info')
        return
      }
      setSearch('')
      setPreview(p)
    } catch (e) {
      onNotice({ ok: false, text: getErrorMessage(e, 'Không thể tải thông tin chốt thiếu.') })
    } finally {
      setFetching(false)
    }
  }

  const handleConfirmResolve = async () => {
    if (!preview) return
    setSubmitting(true)
    try {
      await adminCampaignService.action(c.campaignId, 'resolve-shortfall')
      onNotice({
        ok: true,
        text: `Đã chốt phần thiếu: bớt ${formatKg(preview.removedKg)} ở ${preview.items.length} đơn và hoàn cọc tổng cộng ${formatVnd(preview.refundTotal)}.`,
      })
      setPreview(null)
    } catch (e) {
      onNotice({ ok: false, text: getErrorMessage(e, 'Không chốt được phần thiếu.') })
    } finally {
      setSubmitting(false)
    }
  }

  // Thống kê phân loại đơn
  const cancelledCount = useMemo(
    () => preview?.items.filter((i) => i.newCrates === 0).length ?? 0,
    [preview],
  )
  const reducedCount = useMemo(
    () => preview?.items.filter((i) => i.newCrates > 0).length ?? 0,
    [preview],
  )

  // Danh sách lọc tìm kiếm
  const filteredItems = useMemo(() => {
    if (!preview) return []
    const q = search.trim().toLowerCase()
    if (!q) return preview.items
    return preview.items.filter(
      (item) =>
        item.code.toLowerCase().includes(q) || item.recipientName.toLowerCase().includes(q),
    )
  }, [preview, search])

  return (
    <>
      <button
        type="button"
        disabled={fetching}
        onClick={() => void handleOpenPreview()}
        className="inline-flex items-center gap-1.5 rounded-xl border border-red-300 bg-white px-3.5 py-2 text-sm font-bold text-red-700 shadow-sm transition hover:bg-red-50 disabled:opacity-50"
      >
        {fetching ? <Loader2 size={16} className="animate-spin" /> : <Scissors size={16} />}
        Không còn hàng bổ sung, chốt thiếu
      </button>

      {preview &&
        createPortal(
          <div
            className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-5"
            onClick={() => {
              if (!submitting) setPreview(null)
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl border border-gray-100"
            >
              {/* Header */}
              <div className="flex items-start justify-between border-b border-gray-100 bg-linear-to-r from-red-50/60 via-amber-50/40 to-white px-6 py-5">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-red-100 text-red-600 shadow-sm">
                    <Scissors size={24} />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-gray-900 sm:text-xl">
                      Xác nhận chốt thiếu & Điều chỉnh đơn hàng
                    </h3>
                    <p className="mt-0.5 text-xs text-gray-600 sm:text-sm">
                      Hệ thống tự động bớt thùng hoặc hủy đơn sao cho ít khách hàng bị ảnh hưởng nhất, hoàn cọc phần dư về ví.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setPreview(null)}
                  className="rounded-xl p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:opacity-40"
                  aria-label="Đóng"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto px-6 py-5">
                {/* 4 Thẻ thống kê tổng quan */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700">
                      <AlertTriangle size={15} /> Lượng hàng thiếu
                    </div>
                    <div className="mt-1 text-xl font-black text-amber-900">
                      {formatKg(preview.shortfallKg)}
                    </div>
                    <p className="mt-0.5 text-[11px] text-amber-700/80">Tại điểm tập kết</p>
                  </div>

                  <div className="rounded-2xl border border-orange-200 bg-orange-50/80 p-3.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-orange-700">
                      <Scissors size={15} /> Tổng cắt giảm
                    </div>
                    <div className="mt-1 text-xl font-black text-orange-900">
                      {formatKg(preview.removedKg)}
                    </div>
                    <p className="mt-0.5 text-[11px] text-orange-700/80">Theo nguyên thùng</p>
                  </div>

                  <div className="rounded-2xl border border-blue-200 bg-blue-50/80 p-3.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-blue-700">
                      <PackageMinus size={15} /> Đơn ảnh hưởng
                    </div>
                    <div className="mt-1 text-xl font-black text-blue-900">
                      {preview.items.length} <span className="text-xs font-semibold">đơn</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-blue-700/80">
                      {cancelledCount > 0 ? `${cancelledCount} huỷ · ` : ''}
                      {reducedCount} giảm
                    </p>
                  </div>

                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                      <Wallet size={15} /> Tổng hoàn cọc
                    </div>
                    <div className="mt-1 text-xl font-black text-emerald-800">
                      {formatVnd(preview.refundTotal)}
                    </div>
                    <p className="mt-0.5 text-[11px] text-emerald-700/80">Hoàn thẳng vào ví</p>
                  </div>
                </div>

                {/* Danh sách các đơn chi tiết */}
                <div className="mt-5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h4 className="text-sm font-black text-gray-900">
                        Chi tiết điều chỉnh từng đơn đặt trước ({filteredItems.length})
                      </h4>
                      <p className="text-xs text-gray-500">
                        Danh sách các đơn được điều chỉnh số lượng và số tiền cọc hoàn lại tương ứng
                      </p>
                    </div>

                    {preview.items.length > 3 && (
                      <div className="relative w-full sm:w-60">
                        <Search
                          size={15}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                        />
                        <input
                          type="text"
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          placeholder="Tìm mã đơn, tên khách..."
                          className="w-full rounded-xl border border-gray-200 bg-gray-50 py-1.5 pl-8 pr-3 text-xs text-gray-900 outline-none focus:border-red-400 focus:bg-white"
                        />
                      </div>
                    )}
                  </div>

                  <div className="mt-3 divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
                    {filteredItems.map((item) => {
                      const isCancelled = item.newCrates === 0
                      const diffCrates = item.oldCrates - item.newCrates
                      const diffKg = diffCrates * item.crateKg
                      const oldKg = item.oldCrates * item.crateKg
                      const newKg = item.newCrates * item.crateKg

                      return (
                        <div
                          key={item.preOrderId}
                          className="flex flex-col gap-3 p-4 transition-colors hover:bg-gray-50/70 sm:flex-row sm:items-center sm:justify-between"
                        >
                          {/* Thông tin đơn và người nhận */}
                          <div className="flex items-start gap-3 sm:min-w-[220px]">
                            <div
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                                isCancelled
                                  ? 'bg-red-100 text-red-600'
                                  : 'bg-amber-100 text-amber-700'
                              }`}
                            >
                              {isCancelled ? <PackageX size={20} /> : <PackageMinus size={20} />}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-bold text-gray-900">
                                  {item.code}
                                </span>
                                {isCancelled ? (
                                  <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-black text-red-700">
                                    Hủy toàn bộ đơn
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-black text-amber-800">
                                    Giảm {diffCrates} thùng
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 flex items-center gap-1.5 text-xs text-gray-700">
                                <User size={13} className="text-gray-400" />
                                <span className="font-semibold">{item.recipientName}</span>
                                <span className="text-gray-400">·</span>
                                <span className="text-gray-500">Thùng {item.crateKg} kg</span>
                              </div>
                            </div>
                          </div>

                          {/* Chi tiết thay đổi số lượng thùng & kg */}
                          <div className="flex items-center gap-3 rounded-xl bg-gray-50 px-3.5 py-2 text-xs">
                            <div className="text-center">
                              <span className="block text-[10px] uppercase font-bold text-gray-400">
                                Ban đầu
                              </span>
                              <span className="font-bold text-gray-700">
                                {item.oldCrates} thùng
                              </span>
                              <span className="block text-[11px] text-gray-400">
                                ({formatKg(oldKg)})
                              </span>
                            </div>

                            <ArrowRight size={14} className="text-gray-400 shrink-0" />

                            <div className="text-center">
                              <span className="block text-[10px] uppercase font-bold text-gray-400">
                                Sau giảm
                              </span>
                              <span
                                className={`font-black ${
                                  isCancelled ? 'text-red-600' : 'text-emerald-700'
                                }`}
                              >
                                {item.newCrates} thùng
                              </span>
                              <span className="block text-[11px] text-gray-500">
                                ({formatKg(newKg)})
                              </span>
                            </div>

                            <div className="border-l border-gray-200 pl-3 text-right">
                              <span className="block text-[10px] uppercase font-bold text-red-500">
                                Bớt
                              </span>
                              <span className="font-black text-red-600">-{diffCrates} thùng</span>
                              <span className="block text-[11px] font-bold text-red-600">
                                (-{formatKg(diffKg)})
                              </span>
                            </div>
                          </div>

                          {/* Số tiền cọc hoàn lại */}
                          <div className="flex items-center justify-between border-t border-gray-100 pt-2 sm:flex-col sm:items-end sm:border-0 sm:pt-0">
                            <span className="text-xs font-semibold text-gray-500">
                              Tiền cọc hoàn ví
                            </span>
                            <div className="flex items-center gap-1 text-sm font-black text-emerald-700 sm:text-base">
                              <Coins size={15} className="text-emerald-600" />
                              <span>+{formatVnd(item.refund)}</span>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Cảnh báo không hoàn tác */}
                <div className="mt-4 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50/70 p-3.5 text-xs text-red-800">
                  <AlertTriangle size={18} className="shrink-0 text-red-600 mt-0.5" />
                  <div>
                    <span className="font-bold">Lưu ý quan trọng: </span>
                    Thao tác này <b>không thể hoàn tác</b>. Sau khi bấm xác nhận, hệ thống sẽ chốt số
                    lượng thực tế, cập nhật lại trạng thái các đơn hàng trên và tự động hoàn trả tiền
                    cọc vào ví người mua ngay lập tức.
                  </div>
                </div>
              </div>

              {/* Footer Buttons */}
              <div className="flex items-center justify-end gap-3 border-t border-gray-100 bg-gray-50/80 px-6 py-4">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setPreview(null)}
                  className="rounded-xl border border-gray-200 bg-white px-5 py-2.5 text-sm font-bold text-gray-700 shadow-sm transition hover:bg-gray-100 disabled:opacity-50"
                >
                  Hủy bỏ
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleConfirmResolve()}
                  className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-6 py-2.5 text-sm font-bold text-white shadow-md shadow-red-600/20 transition hover:bg-red-700 active:scale-[0.99] disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Đang xử lý hoàn cọc...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={16} />
                      Chốt thiếu và hoàn cọc
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
