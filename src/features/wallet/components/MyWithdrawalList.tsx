import { Building2, Clock, CheckCircle2, AlertCircle, ChevronDown, ChevronUp, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { formatBackendDate, formatVnd, WITHDRAW_STATUS_LABEL } from '@/services/wallet.service'
import type { WithdrawStatus } from '@/services/wallet.types'
import { useMyWithdrawals } from '../hooks/useWalletQueries'
import { useMemo, useState } from 'react'

type StatusFilter = 'ALL' | 'PENDING' | 'COMPLETED' | 'REJECTED'

const STATUS_CONFIG: Record<WithdrawStatus, { className: string; iconBg: string; icon: typeof Clock }> = {
  PENDING: {
    className: 'bg-[#fff6e5] text-[#9a6400] border border-[#fde4b8]',
    iconBg: 'bg-[#fff6e5] text-[#9a6400]',
    icon: Clock,
  },
  COMPLETED: {
    className: 'bg-[#e8f5e1] text-[#2b5619] border border-[#cbe5bd]',
    iconBg: 'bg-[#e8f5e1] text-[#2b5619]',
    icon: CheckCircle2,
  },
  REJECTED: {
    className: 'bg-[#fdeeed] text-[#c5221f] border border-[#fac8c6]',
    iconBg: 'bg-[#fdeeed] text-[#c5221f]',
    icon: AlertCircle,
  },
}

/** Các lệnh rút tiền gần đây của người đang đăng nhập (dạng thu gọn, bấm để xổ chi tiết) */
export function MyWithdrawalList({ limit = 10 }: { limit?: number }) {
  const { data, isLoading } = useMyWithdrawals()
  const all = useMemo(() => data ?? [], [data])
  const [showDetail, setShowDetail] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')
  const [zoomBillUrl, setZoomBillUrl] = useState<string | null>(null)

  const counts = useMemo(() => {
    let pending = 0
    let completed = 0
    let rejected = 0
    for (const w of all) {
      if (w.status === 'PENDING') pending++
      else if (w.status === 'COMPLETED') completed++
      else if (w.status === 'REJECTED') rejected++
    }
    return { pending, completed, rejected }
  }, [all])

  const items = useMemo(() => {
    const base = statusFilter === 'ALL' ? all : all.filter((w) => w.status === statusFilter)
    return base.slice(0, limit)
  }, [all, statusFilter, limit])

  if (isLoading) {
    return (
      <div className="space-y-3 py-2">
        {[0, 1].map((i) => (
          <div key={i} className="h-16 rounded-2xl bg-[#f3f6ef] animate-pulse" />
        ))}
      </div>
    )
  }

  if (all.length === 0) {
    return (
      <div className="py-7 px-4 text-center rounded-2xl bg-[#fafbfa] border border-dashed border-[#e3e8dd]">
        <div className="w-10 h-10 rounded-full bg-[#f0f4ec] text-[#6b7b64] flex items-center justify-center mx-auto mb-2">
          <Building2 size={20} />
        </div>
        <h5 className="text-xs font-bold text-[#2d3429]">Chưa phát sinh lệnh rút</h5>
        <p className="text-[11px] text-[#788472] mt-1 max-w-[240px] mx-auto leading-relaxed">
          Khi tích lũy đủ số dư khả dụng từ 50.000đ, bạn có thể tạo lệnh rút tiền về ngân hàng bất kỳ lúc nào.
        </p>
      </div>
    )
  }

  const completedTotal = all
    .filter((w) => w.status === 'COMPLETED')
    .reduce((sum, w) => sum + Number(w.amount || 0), 0)
  const pendingTotal = all
    .filter((w) => w.status === 'PENDING')
    .reduce((sum, w) => sum + Number(w.amount || 0), 0)

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-[#cbe5bd] bg-[#f4faef] px-3 py-2">
          <div className="text-[10px] font-bold uppercase text-[#2b5619]">Đã chuyển khoản</div>
          <div className="text-sm font-black text-[#1c2216] mt-0.5">{formatVnd(completedTotal)}</div>
        </div>
        <div className="rounded-xl border border-[#fde4b8] bg-[#fffaf0] px-3 py-2">
          <div className="text-[10px] font-bold uppercase text-[#9a6400]">
            Chờ duyệt ({counts.pending})
          </div>
          <div className="text-sm font-black text-[#9a6400] mt-0.5">{formatVnd(pendingTotal)}</div>
        </div>
      </div>

      {/* Bộ lọc trạng thái — 1 hàng ngang duy nhất */}
      <div className="flex flex-nowrap items-center gap-1 overflow-x-auto scrollbar-none pb-0.5">
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`shrink-0 whitespace-nowrap px-2 py-1 rounded-full text-[10.5px] font-bold transition cursor-pointer ${
            statusFilter === 'ALL'
              ? 'bg-[#e6f4ea] text-[#137333] border border-emerald-300'
              : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border border-transparent'
          }`}
        >
          Tất cả ({all.length})
        </button>
        {counts.pending > 0 && (
          <button
            type="button"
            onClick={() => setStatusFilter('PENDING')}
            className={`shrink-0 whitespace-nowrap px-2 py-1 rounded-full text-[10.5px] font-bold transition cursor-pointer ${
              statusFilter === 'PENDING'
                ? 'bg-[#fff6e5] text-[#9a6400] border border-[#fde4b8]'
                : 'bg-[#fff6e5]/60 text-[#9a6400] hover:bg-[#fff6e5] border border-transparent'
            }`}
          >
            Chờ duyệt ({counts.pending})
          </button>
        )}
        {counts.completed > 0 && (
          <button
            type="button"
            onClick={() => setStatusFilter('COMPLETED')}
            className={`shrink-0 whitespace-nowrap px-2 py-1 rounded-full text-[10.5px] font-bold transition cursor-pointer ${
              statusFilter === 'COMPLETED'
                ? 'bg-[#e8f5e1] text-[#2b5619] border border-[#cbe5bd]'
                : 'bg-[#e8f5e1]/60 text-[#2b5619] hover:bg-[#e8f5e1] border border-transparent'
            }`}
          >
            Đã chuyển ({counts.completed})
          </button>
        )}
        {counts.rejected > 0 && (
          <button
            type="button"
            onClick={() => setStatusFilter('REJECTED')}
            className={`shrink-0 whitespace-nowrap px-2 py-1 rounded-full text-[10.5px] font-bold transition cursor-pointer ${
              statusFilter === 'REJECTED'
                ? 'bg-[#fdeeed] text-[#c5221f] border border-[#fac8c6]'
                : 'bg-[#fdeeed]/60 text-[#c5221f] hover:bg-[#fdeeed] border border-transparent'
            }`}
          >
            Từ chối ({counts.rejected})
          </button>
        )}
      </div>

      <ul className="space-y-2">
        {items.map((w) => {
          const config = STATUS_CONFIG[w.status] || STATUS_CONFIG.PENDING
          const StatusIcon = config.icon
          const maskedAccount =
            w.bankAccountNumber && w.bankAccountNumber.length > 4
              ? `•••• ${w.bankAccountNumber.slice(-4)}`
              : w.bankAccountNumber
          const isOpen = showDetail === String(w.id)

          return (
            <li key={w.id} className="overflow-hidden rounded-2xl border border-[#e8ece3] bg-white">
              <button
                type="button"
                onClick={() => setShowDetail(isOpen ? null : String(w.id))}
                className="flex w-full items-center justify-between gap-2.5 px-3 py-2.5 text-left hover:bg-[#fafbfa] cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center ${config.iconBg}`}>
                    <StatusIcon size={15} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-sm font-black ${
                          w.status === 'COMPLETED' ? 'text-[#137333]' : 'text-[#1c2216]'
                        }`}
                      >
                        {w.status === 'COMPLETED'
                          ? formatVnd(w.receiveAmount ?? w.amount, true)
                          : formatVnd(w.amount)}
                      </span>
                      <span className="text-[10px] font-semibold text-[#8e9888]">#{w.id}</span>
                    </div>
                    <div
                      className={`mt-0.5 text-[11px] font-medium leading-snug break-words ${
                        w.status === 'COMPLETED' ? 'text-[#2b5619]' : 'text-[#5e6957]'
                      }`}
                    >
                      {w.status === 'COMPLETED'
                        ? `Cộng vào ${w.bankName} ${maskedAccount} · ${formatBackendDate(w.processedAt ?? w.createdAt)}`
                        : `${w.bankName} ${maskedAccount} · ${formatBackendDate(w.createdAt)}`}
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${config.className}`}
                  >
                    {w.status === 'COMPLETED' ? 'Đã chuyển' : WITHDRAW_STATUS_LABEL[w.status]}
                  </span>
                  {isOpen ? (
                    <ChevronUp size={15} className="text-[#788472]" />
                  ) : (
                    <ChevronDown size={15} className="text-[#788472]" />
                  )}
                </div>
              </button>

              {isOpen && (
                <div className="border-t border-[#f1f4ed] bg-[#fafbfa] p-3 text-[11px] text-[#5f6b57] space-y-2">
                  <div className="space-y-1">
                    <div className="flex justify-between">
                      <span>Đã trừ khỏi ví chính</span>
                      <strong className="text-[#1c2216]">-{formatVnd(w.amount)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Phí rút tiền</span>
                      <strong className="text-[#1c2216]">{formatVnd(w.fee ?? 0)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Thực nhận về ngân hàng</span>
                      <strong className="text-[#2b5619]">
                        {w.status === 'COMPLETED'
                          ? formatVnd(w.receiveAmount ?? w.amount, true)
                          : formatVnd(w.receiveAmount ?? w.amount)}
                      </strong>
                    </div>
                  </div>

                  {w.status === 'PENDING' && (
                    <p className="rounded-xl bg-[#fff6e5] px-2.5 py-2 text-[#9a6400]">
                      Số dư đã được giữ cho lệnh rút này. Kế toán đang kiểm tra và chuyển khoản về ngân hàng của bạn.
                    </p>
                  )}
                  {w.status === 'COMPLETED' && (
                    <p className="rounded-xl bg-[#e8f5e1] px-2.5 py-2 text-[#2b5619]">
                      Kế toán đã xử lý chuyển khoản. Tiền thường vào tài khoản ngân hàng trong 5–15 phút.
                    </p>
                  )}
                  {w.status === 'REJECTED' && (
                    <p className="rounded-xl bg-[#fdeeed] px-2.5 py-2 text-[#c5221f]">
                      Yêu cầu bị từ chối. Số tiền rút đã được hoàn trả về Ví chính (xem tại mục Biến động số dư → Rút tiền).
                    </p>
                  )}

                  {w.adminNote && (
                    <div
                      className={`rounded-xl px-2.5 py-2 font-semibold ${
                        w.status === 'COMPLETED'
                          ? 'bg-[#e8f5e1]/70 text-[#2b5619]'
                          : 'bg-[#fdeeed]/70 text-[#c5221f]'
                      }`}
                    >
                      Phản hồi kế toán: {w.adminNote}
                    </div>
                  )}

                  {(() => {
                    const bills = w.proofImageUrls?.length
                      ? w.proofImageUrls
                      : w.proofImageUrl
                        ? [w.proofImageUrl]
                        : []
                    if (bills.length === 0) return null
                    return (
                      <div className="space-y-1.5 pt-1">
                        <div className="font-bold text-[#2d3429]">
                          Bill đã chuyển khoản ({bills.length})
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          {bills.map((url) => (
                            <button
                              key={url}
                              type="button"
                              onClick={() => setZoomBillUrl(url)}
                              className="group relative aspect-square rounded-xl overflow-hidden border border-[#d6e0ce] bg-white cursor-pointer"
                              title="Bấm để xem ảnh bill chuyển khoản"
                            >
                              <img
                                src={url}
                                alt="Bill chuyển khoản"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                    )
                  })()}

                  {w.processedAt && (
                    <div className="border-t border-[#e8ece3] pt-1.5 text-[10px] text-[#788472]">
                      Xử lý lúc: {formatBackendDate(w.processedAt)}
                    </div>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>

      {zoomBillUrl &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80"
            onClick={() => setZoomBillUrl(null)}
          >
            <button
              type="button"
              onClick={() => setZoomBillUrl(null)}
              aria-label="Đóng ảnh bill"
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <X size={20} />
            </button>
            <img
              src={zoomBillUrl}
              alt="Bill chuyển khoản phóng to"
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[90vh] rounded-2xl object-contain shadow-2xl"
            />
          </div>,
          document.body,
        )}
    </div>
  )
}
