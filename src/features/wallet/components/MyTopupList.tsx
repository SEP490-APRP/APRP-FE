import { AlertCircle, CheckCircle2, ChevronDown, ChevronUp, Clock, ExternalLink, RefreshCw, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { formatBackendDate, formatVnd } from '@/services/wallet.service'
import type { WalletTopupStatus } from '@/services/wallet.types'
import { getErrorMessage } from '@/utils/errors'
import { useConfirmTopup, useMyTopups } from '../hooks/useWalletQueries'

type TopupFilter = 'ALL' | WalletTopupStatus

const STATUS_CONFIG: Record<
  WalletTopupStatus,
  { label: string; shortLabel: string; className: string; iconBg: string; icon: typeof Clock }
> = {
  PAID: {
    label: 'Đã nạp thành công',
    shortLabel: 'Đã nạp',
    className: 'bg-[#e8f5e1] text-[#2b5619] border border-[#cbe5bd]',
    iconBg: 'bg-[#e8f5e1] text-[#2b5619]',
    icon: CheckCircle2,
  },
  PENDING: {
    label: 'Đang chờ thanh toán',
    shortLabel: 'Đang chờ',
    className: 'bg-[#fff6e5] text-[#9a6400] border border-[#fde4b8]',
    iconBg: 'bg-[#fff6e5] text-[#9a6400]',
    icon: Clock,
  },
  CANCELLED: {
    label: 'Đã huỷ / hết hạn',
    shortLabel: 'Đã huỷ',
    className: 'bg-[#fdeeed] text-[#c5221f] border border-[#fac8c6]',
    iconBg: 'bg-[#fdeeed] text-[#c5221f]',
    icon: AlertCircle,
  },
}

/** Danh sách 20 lệnh nạp ví gần nhất qua PayOS (lọc trạng thái & kiểm tra lại lệnh đang chờ) */
export function MyTopupList({ onStatusMessage }: { onStatusMessage?: (msg: string, isError?: boolean) => void }) {
  const { data, isLoading } = useMyTopups()
  const confirmTopup = useConfirmTopup()
  const all = useMemo(() => data ?? [], [data])
  const [statusFilter, setStatusFilter] = useState<TopupFilter>('ALL')
  const [openId, setOpenId] = useState<number | null>(null)
  const [checkingCode, setCheckingCode] = useState<string | null>(null)

  const counts = useMemo(() => {
    let paid = 0
    let pending = 0
    let cancelled = 0
    for (const item of all) {
      if (item.status === 'PAID') paid++
      else if (item.status === 'PENDING') pending++
      else if (item.status === 'CANCELLED') cancelled++
    }
    return { paid, pending, cancelled }
  }, [all])

  const items = useMemo(() => {
    if (statusFilter === 'ALL') return all
    return all.filter((item) => item.status === statusFilter)
  }, [all, statusFilter])

  const handleRecheck = async (orderCode: string) => {
    if (checkingCode) return
    setCheckingCode(orderCode)
    try {
      const checked = await confirmTopup.mutateAsync(orderCode)
      if (checked.status === 'PAID') {
        onStatusMessage?.(`Đã xác nhận nạp thành công ${formatVnd(checked.amount)} vào ví.`)
      } else if (checked.status === 'CANCELLED') {
        onStatusMessage?.('Lệnh nạp đã huỷ hoặc hết hạn, số dư ví không thay đổi.', true)
      } else {
        onStatusMessage?.('PayOS chưa ghi nhận thanh toán cho lệnh này.', false)
      }
    } catch (err) {
      onStatusMessage?.(getErrorMessage(err, 'Không kiểm tra được trạng thái lệnh nạp.'), true)
    } finally {
      setCheckingCode(null)
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-3 py-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-16 rounded-2xl bg-[#f3f6ef] animate-pulse" />
        ))}
      </div>
    )
  }

  if (all.length === 0) {
    return (
      <div className="py-10 px-4 text-center rounded-2xl bg-[#fafbfa] border border-dashed border-[#e3e8dd]">
        <div className="w-11 h-11 rounded-full bg-[#f0f4ec] text-[#6b7b64] flex items-center justify-center mx-auto mb-2.5">
          <Wallet size={20} />
        </div>
        <h5 className="text-sm font-bold text-[#2d3429]">Chưa có giao dịch nạp tiền</h5>
        <p className="text-xs text-[#788472] mt-1 max-w-[320px] mx-auto leading-relaxed">
          Khi bạn nạp tiền từ ngân hàng vào ví qua PayOS (để trả cước hoàn hàng hoặc bù số dư âm), các lệnh nạp sẽ hiển thị tại đây.
        </p>
      </div>
    )
  }

  const paidTotal = all
    .filter((item) => item.status === 'PAID')
    .reduce((sum, item) => sum + Number(item.amount || 0), 0)
  const pendingTotal = all
    .filter((item) => item.status === 'PENDING')
    .reduce((sum, item) => sum + Number(item.amount || 0), 0)

  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="rounded-2xl border border-[#cbe5bd] bg-[#f4faef] px-4 py-2.5">
          <div className="text-[11px] font-bold uppercase text-[#2b5619]">Đã nạp thành công</div>
          <div className="text-base font-black text-[#1c2216] mt-0.5 tabular-nums">{formatVnd(paidTotal)}</div>
        </div>
        <div className="rounded-2xl border border-[#fde4b8] bg-[#fffaf0] px-4 py-2.5">
          <div className="text-[11px] font-bold uppercase text-[#9a6400]">
            Đang chờ thanh toán ({counts.pending})
          </div>
          <div className="text-base font-black text-[#9a6400] mt-0.5 tabular-nums">{formatVnd(pendingTotal)}</div>
        </div>
      </div>

      {/* Bộ lọc trạng thái 1 hàng */}
      <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5">
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`shrink-0 whitespace-nowrap px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
            statusFilter === 'ALL'
              ? 'bg-[#e6f4ea] text-[#137333] border border-emerald-300'
              : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border border-transparent'
          }`}
        >
          Tất cả ({all.length})
        </button>
        {counts.paid > 0 && (
          <button
            type="button"
            onClick={() => setStatusFilter('PAID')}
            className={`shrink-0 whitespace-nowrap px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
              statusFilter === 'PAID'
                ? 'bg-[#e8f5e1] text-[#2b5619] border border-[#cbe5bd]'
                : 'bg-[#e8f5e1]/60 text-[#2b5619] hover:bg-[#e8f5e1] border border-transparent'
            }`}
          >
            Đã nạp ({counts.paid})
          </button>
        )}
        {counts.pending > 0 && (
          <button
            type="button"
            onClick={() => setStatusFilter('PENDING')}
            className={`shrink-0 whitespace-nowrap px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
              statusFilter === 'PENDING'
                ? 'bg-[#fff6e5] text-[#9a6400] border border-[#fde4b8]'
                : 'bg-[#fff6e5]/60 text-[#9a6400] hover:bg-[#fff6e5] border border-transparent'
            }`}
          >
            Đang chờ ({counts.pending})
          </button>
        )}
        {counts.cancelled > 0 && (
          <button
            type="button"
            onClick={() => setStatusFilter('CANCELLED')}
            className={`shrink-0 whitespace-nowrap px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
              statusFilter === 'CANCELLED'
                ? 'bg-[#fdeeed] text-[#c5221f] border border-[#fac8c6]'
                : 'bg-[#fdeeed]/60 text-[#c5221f] hover:bg-[#fdeeed] border border-transparent'
            }`}
          >
            Đã huỷ ({counts.cancelled})
          </button>
        )}
      </div>

      <ul className="space-y-2">
        {items.map((item) => {
          const config = STATUS_CONFIG[item.status] ?? STATUS_CONFIG.PENDING
          const StatusIcon = config.icon
          const isOpen = openId === item.id
          const isPaid = item.status === 'PAID'
          const isPending = item.status === 'PENDING'
          const isChecking = checkingCode === item.orderCode

          return (
            <li key={item.id} className="overflow-hidden rounded-2xl border border-[#e8ece3] bg-white">
              <button
                type="button"
                onClick={() => setOpenId(isOpen ? null : item.id)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[#fafbfa] cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-9 h-9 shrink-0 rounded-full flex items-center justify-center ${config.iconBg}`}>
                    <StatusIcon size={16} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`text-sm font-black tabular-nums ${isPaid ? 'text-[#137333]' : 'text-[#1c2216]'}`}>
                        {isPaid ? `+${formatVnd(item.amount)}` : formatVnd(item.amount)}
                      </span>
                      <span className="text-[11px] font-semibold text-[#788472]">· PayOS #{item.orderCode}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#5e6957]">
                      {isPaid && item.paidAt
                        ? `Đã cộng ví lúc ${formatBackendDate(item.paidAt)}`
                        : `Tạo lúc ${formatBackendDate(item.createdAt)}`}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${config.className}`}>
                    {config.shortLabel}
                  </span>
                  {isOpen ? (
                    <ChevronUp size={15} className="text-[#788472]" />
                  ) : (
                    <ChevronDown size={15} className="text-[#788472]" />
                  )}
                </div>
              </button>

              {isOpen && (
                <div className="border-t border-[#f1f4ed] bg-[#fafbfa] p-3.5 text-xs text-[#5f6b57] space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl border border-[#e8ece3] bg-white p-3">
                    <div className="flex justify-between sm:block">
                      <span className="text-[11px] text-[#788472]">Mã giao dịch PayOS</span>
                      <div className="font-bold text-[#1c2216]">#{item.orderCode}</div>
                    </div>
                    <div className="flex justify-between sm:block">
                      <span className="text-[11px] text-[#788472]">Trạng thái</span>
                      <div className="font-bold text-[#1c2216]">{config.label}</div>
                    </div>
                    <div className="flex justify-between sm:block">
                      <span className="text-[11px] text-[#788472]">Thời gian tạo</span>
                      <div className="font-medium text-[#1c2216]">{formatBackendDate(item.createdAt)}</div>
                    </div>
                    {item.paidAt && (
                      <div className="flex justify-between sm:block">
                        <span className="text-[11px] text-[#788472]">Thanh toán lúc</span>
                        <div className="font-medium text-[#2b5619]">{formatBackendDate(item.paidAt)}</div>
                      </div>
                    )}
                  </div>

                  {isPaid && (
                    <p className="rounded-xl bg-[#e8f5e1] px-3 py-2 text-[11px] text-[#2b5619]">
                      Số tiền đã được cộng vào số dư khả dụng của ví (không tính vào doanh thu bán hàng).
                    </p>
                  )}

                  {isPending && (
                    <div className="rounded-xl bg-[#fff6e5] p-3 space-y-2">
                      <p className="text-[11px] text-[#9a6400]">
                        Lệnh nạp chưa được xác nhận thanh toán. Nếu bạn đã chuyển khoản xong, bấm &ldquo;Kiểm tra lại&rdquo; để đồng bộ số dư ngay.
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isChecking}
                          onClick={() => void handleRecheck(item.orderCode)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-[#9a6400] hover:bg-amber-50 disabled:opacity-60 cursor-pointer"
                        >
                          <RefreshCw size={13} className={isChecking ? 'animate-spin' : ''} />
                          <span>{isChecking ? 'Đang kiểm tra...' : 'Kiểm tra lại'}</span>
                        </button>
                        {item.checkoutUrl && (
                          <a
                            href={item.checkoutUrl}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2b5619] hover:bg-[#1f3f12] px-3 py-1.5 text-xs font-bold text-white transition-colors"
                          >
                            <ExternalLink size={13} />
                            <span>Thanh toán tiếp</span>
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  {item.status === 'CANCELLED' && (
                    <p className="rounded-xl bg-[#fdeeed] px-3 py-2 text-[11px] text-[#c5221f]">
                      Lệnh nạp đã bị huỷ hoặc quá hạn 30 phút. Số dư ví không thay đổi.
                    </p>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
