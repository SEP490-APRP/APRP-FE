import { useEffect, useState, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  Clock,
  Gift,
  History,
  Info,
  RotateCcw,
  ShieldCheck,
  X,
  ZoomIn,
} from 'lucide-react'
import {
  formatBackendDate,
  formatVnd,
  parseBackendDate,
  WALLET_TX_LABEL,
  type WalletTransactionResponse,
  type WithdrawResponse,
} from '@/services/wallet.service'
import { isReturnTx, returnTxTitle, txRefLabel } from '../utils/txReturnRef'

export type TransactionCategory = 'MAIN' | 'HOLD' | 'RESERVE' | 'COMMISSION' | 'WITHDRAW'

interface WalletTransactionListProps {
  items: WalletTransactionResponse[]
  withdrawals?: WithdrawResponse[]
  isLoading?: boolean
  emptyText?: string
  mainBalance?: number
  frozenBalance?: number
  commissionBalance?: number
  showCommissionTab?: boolean
  showHoldTab?: boolean
  showReserveTab?: boolean
  /** Callback tuỳ chọn khi bấm mã đơn hàng trong chi tiết (VD: Admin mở ReviewOrderDetailModal thay vì sang trang Buyer) */
  onOrderClick?: (orderId: number) => void
}

function buildWithdrawalLookup(
  items: WalletTransactionResponse[],
  withdrawals?: WithdrawResponse[],
): {
  byTxId: Map<number, WithdrawResponse>
  requestedTxByWithdrawId: Map<number, WalletTransactionResponse>
} {
  const byTxId = new Map<number, WithdrawResponse>()
  const requestedTxByWithdrawId = new Map<number, WalletTransactionResponse>()
  if (!withdrawals || withdrawals.length === 0) {
    return { byTxId, requestedTxByWithdrawId }
  }

  const byId = new Map<number, WithdrawResponse>()
  for (const w of withdrawals) byId.set(Number(w.id), w)

  const usedRequested = new Set<number>()

  for (const tx of items) {
    if (tx.type !== 'WITHDRAW_REQUESTED' && tx.type !== 'WITHDRAW_REFUNDED') continue
    const match = (tx.description ?? '').match(/#(\d+)/)
    if (match) {
      const w = byId.get(Number(match[1]))
      if (w) {
        byTxId.set(tx.id, w)
        if (tx.type === 'WITHDRAW_REQUESTED') {
          usedRequested.add(Number(w.id))
          requestedTxByWithdrawId.set(Number(w.id), tx)
        }
      }
    }
  }

  for (const tx of items) {
    if (tx.type !== 'WITHDRAW_REQUESTED' || byTxId.has(tx.id)) continue
    const absAmt = Math.abs(Number(tx.amount || 0))
    const txTime = parseBackendDate(tx.createdAt)?.getTime() ?? null
    let best: WithdrawResponse | null = null
    let bestDiff = Number.MAX_SAFE_INTEGER
    for (const w of withdrawals) {
      if (usedRequested.has(Number(w.id))) continue
      if (Math.abs(Number(w.amount || 0) - absAmt) > 1) continue
      const wTime = parseBackendDate(w.createdAt)?.getTime() ?? null
      const diff = txTime != null && wTime != null ? Math.abs(txTime - wTime) : 0
      if (diff <= 10 * 60 * 1000 && diff < bestDiff) {
        best = w
        bestDiff = diff
      }
    }
    if (best) {
      byTxId.set(tx.id, best)
      usedRequested.add(Number(best.id))
      requestedTxByWithdrawId.set(Number(best.id), tx)
    }
  }
  return { byTxId, requestedTxByWithdrawId }
}

type WebLedgerEntry =
  | {
      kind: 'TX'
      key: string
      sortTime: number
      orderIdx: number
      category: TransactionCategory
      tx: WalletTransactionResponse
      linkedWithdraw?: WithdrawResponse
    }
  | {
      kind: 'WITHDRAW_APPROVED'
      key: string
      sortTime: number
      orderIdx: number
      category: 'WITHDRAW'
      withdraw: WithdrawResponse
      requestedTx?: WalletTransactionResponse
    }

/** Phân loại giao dịch theo màu và loại ví */
export function getTransactionCategory(tx: WalletTransactionResponse): TransactionCategory {
  const typeStr = String(tx.type || '')
  if (typeStr === 'REFERRAL_COMMISSION') {
    return 'COMMISSION'
  }
  if (tx.reserve === true || typeStr.includes('RESERVE')) {
    return 'RESERVE'
  }
  if (tx.hold === true || typeStr.includes('HOLD')) {
    return 'HOLD'
  }
  if (typeStr.includes('WITHDRAW')) {
    return 'WITHDRAW'
  }
  if (
    !typeStr &&
    (tx.description?.toLowerCase().includes('hoa hồng') ||
      tx.description?.toLowerCase().includes('tiếp thị liên kết'))
  ) {
    return 'COMMISSION'
  }
  return 'MAIN'
}

/** Tên hiển thị thân thiện, đồng bộ cho cả Buyer, Shop, Shipper và Ví Sàn (Admin) */
export function getTransactionTitle(tx: WalletTransactionResponse): string {
  const returnTitle = returnTxTitle(tx)
  if (returnTitle) return returnTitle
  const typeStr = String(tx.type || '')
  const descLower = (tx.description ?? '').toLowerCase()
  if (typeStr === 'REFERRAL_COMMISSION' || descLower.includes('hoa hồng')) {
    return 'Hoa hồng tiếp thị liên kết'
  }
  if (tx.type === 'BUYER_REFUND' || tx.type === 'ORDER_WALLET_REFUND') {
    return 'Hoàn tiền đơn hàng'
  }
  if (tx.type === 'TOP_UP') {
    return 'Nạp tiền vào ví'
  }
  if (tx.type === 'ORDER_WALLET_PAYMENT') {
    return 'Thanh toán đơn hàng bằng ví'
  }
  if (tx.type === 'WITHDRAW_REQUESTED') {
    return 'Yêu cầu rút tiền'
  }
  if (tx.type === 'WITHDRAW_REFUNDED') {
    return 'Hoàn tiền lệnh rút'
  }
  if (tx.type === 'SHOP_INCOME_HOLD') {
    return 'Tạm giữ tiền hàng (chờ hoàn tất)'
  }
  if (tx.type === 'SHIPPER_INCOME_HOLD') {
    return 'Tạm giữ cước giao hàng'
  }
  if (tx.type === 'PLATFORM_INCOME_HOLD') {
    return 'Tạm giữ phí dịch vụ sàn'
  }
  if (tx.type === 'HOLD_RELEASED') {
    return 'Giải ngân tiền tạm giữ'
  }
  if (tx.type === 'HOLD_CANCELLED') {
    return 'Hủy tiền tạm giữ'
  }
  if (tx.type === 'SHOP_INCOME') {
    return 'Tiền hàng về ví chính'
  }
  if (tx.type === 'SHIPPER_INCOME') {
    return 'Cước giao hàng về ví chính'
  }
  if (tx.type === 'COD_CASH_COLLECTED') {
    return 'Đối soát COD đã thu'
  }
  if (tx.type === 'COD_CASH_REMITTED') {
    return 'Nộp COD về sàn'
  }
  if (tx.type === 'SHOP_RETURN_SHIPPING_DEDUCT') {
    return 'Trừ cước ship hoàn'
  }
  if (tx.type === 'SHOP_RETURN_SHIPPING_REFUND') {
    return 'Hoàn cước ship hoàn'
  }
  if (tx.type === 'COD_RESERVED') {
    if (descLower.includes('chuyến') || descLower.startsWith('xe ')) {
      return 'Ký quỹ chở ra hub'
    }
    return 'Ký quỹ đơn COD'
  }
  if (tx.type === 'COD_RESERVE_RELEASED') {
    if (descLower.includes('chuyến') || descLower.startsWith('xe ')) {
      return 'Mở ký quỹ ra hub'
    }
    if (descLower.includes('thành công') || descLower.includes('đối soát')) {
      return 'Mở ký quỹ đối soát'
    }
    return 'Hoàn ký quỹ COD'
  }
  if (tx.type === 'PLATFORM_FARMER_FEE') {
    return 'Phí dịch vụ nông dân'
  }
  if (tx.type === 'PLATFORM_SHIPPER_FEE') {
    return 'Phí dịch vụ giao hàng'
  }
  if (tx.type === 'PLATFORM_VOUCHER_SUBSIDY') {
    return 'Sàn bù mã giảm giá đơn hàng'
  }
  if (tx.type === 'PLATFORM_FREESHIP_SUBSIDY') {
    return 'Sàn bù mã giảm phí vận chuyển'
  }
  if (tx.type === 'PLATFORM_REFUND_DEDUCT') {
    return 'Điều chỉnh phí sàn do hoàn tiền'
  }
  if (tx.type === 'SHOP_REFUND_DEDUCT') {
    return 'Khấu trừ hoàn tiền cho khách'
  }
  if (typeStr === 'CAMPAIGN_DEPOSIT_HOLD') {
    return 'Tạm giữ tiền cọc chiến dịch (Escrow)'
  }
  if (typeStr === 'CAMPAIGN_DEPOSIT_RELEASED') {
    return 'Giải ngân tiền cọc chiến dịch'
  }
  if (typeStr === 'CAMPAIGN_DEPOSIT_REFUNDED' || typeStr === 'CAMPAIGN_DEPOSIT_WALLET_REFUND') {
    return 'Hoàn tiền cọc chiến dịch'
  }
  if (typeStr === 'CAMPAIGN_DEPOSIT_WALLET_PAID') {
    return 'Đặt cọc chiến dịch bằng ví'
  }
  if (typeStr === 'CAMPAIGN_REMAINING_COLLECTED') {
    return 'Thu phần tiền còn lại đơn chiến dịch'
  }
  if (typeStr === 'CAMPAIGN_FARM_INCOME') {
    return 'Tiền hàng chiến dịch về ví'
  }
  if (typeStr === 'CAMPAIGN_FARM_PAYOUT') {
    return 'Chi trả tiền hàng chiến dịch cho vườn'
  }
  if (typeStr === 'CAMPAIGN_SHIPPER_PAYOUT') {
    return 'Chi trả cước giao đơn chiến dịch'
  }
  if (typeStr === 'CAMPAIGN_DAMAGE_COMPENSATION') {
    return 'Chi bồi thường hàng hư chiến dịch'
  }
  if (typeStr === 'CAMPAIGN_DAMAGE_REFUND') {
    return 'Nhận bồi thường hàng hư chiến dịch'
  }
  if (typeStr === 'HUB_TRIP_DAMAGE_DEDUCT') {
    return 'Trừ bồi thường thiếu/hư hàng'
  }
  if (typeStr === 'HUB_TRIP_DAMAGE_COMPENSATION') {
    return 'Thu hồi bồi thường hàng thiếu/hư'
  }
  if (WALLET_TX_LABEL[tx.type]) {
    return WALLET_TX_LABEL[tx.type]
  }
  if (tx.hold) {
    return tx.amount < 0 ? 'Gỡ tiền tạm giữ' : 'Ghi nhận tiền tạm giữ'
  }
  if (tx.amount >= 0) {
    return 'Cộng tiền vào ví'
  }
  return 'Giao dịch ví'
}

export function WalletTransactionList({
  items,
  withdrawals,
  isLoading,
  emptyText = 'Chưa có giao dịch biến động nào.',
  showCommissionTab = false,
  showHoldTab = false,
  showReserveTab = false,
  onOrderClick,
}: WalletTransactionListProps) {
  const [selectedEntry, setSelectedEntry] = useState<WebLedgerEntry | null>(null)
  const [filterCategory, setFilterCategory] = useState<'ALL' | TransactionCategory>('ALL')
  const [zoomBillUrl, setZoomBillUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!selectedEntry && !zoomBillUrl) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (zoomBillUrl) setZoomBillUrl(null)
      else setSelectedEntry(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedEntry, zoomBillUrl])

  // Hợp nhất sổ cái BE với mốc kế toán duyệt lệnh rút theo đúng dòng thời gian
  const entries = useMemo<WebLedgerEntry[]>(() => {
    const { byTxId, requestedTxByWithdrawId } = buildWithdrawalLookup(items, withdrawals)
    const list: WebLedgerEntry[] = []
    let oldestTxTime: number | null = null

    for (let idx = 0; idx < items.length; idx++) {
      const tx = items[idx]
      const ts = parseBackendDate(tx.createdAt)?.getTime() ?? 0
      if (ts > 0 && (oldestTxTime == null || ts < oldestTxTime)) {
        oldestTxTime = ts
      }
      list.push({
        kind: 'TX',
        key: `tx-${tx.id}`,
        sortTime: ts,
        orderIdx: idx,
        category: getTransactionCategory(tx),
        tx,
        linkedWithdraw: byTxId.get(tx.id),
      })
    }

    if (withdrawals && withdrawals.length > 0 && items.length > 0) {
      let extraIdx = items.length
      for (const w of withdrawals) {
        if (w.status !== 'COMPLETED') continue
        const reqTx = requestedTxByWithdrawId.get(Number(w.id))
        const wCreatedTs = parseBackendDate(w.createdAt)?.getTime()
        const reqCreatedTs = reqTx ? parseBackendDate(reqTx.createdAt)?.getTime() : undefined
        const createdTs = wCreatedTs ?? reqCreatedTs ?? 0
        const rawProcessedTs = parseBackendDate(w.processedAt)?.getTime() ?? null
        const processedTs =
          rawProcessedTs != null && rawProcessedTs > createdTs ? rawProcessedTs : createdTs + 1000

        const inWindow = reqTx != null || (oldestTxTime != null && processedTs >= oldestTxTime)
        if (!inWindow) continue

        list.push({
          kind: 'WITHDRAW_APPROVED',
          key: `withdraw-approved-${w.id}`,
          sortTime: processedTs,
          orderIdx: extraIdx++,
          category: 'WITHDRAW',
          withdraw: w,
          requestedTx: reqTx,
        })
      }
    }

    list.sort((a, b) => {
      if (b.sortTime !== a.sortTime) return b.sortTime - a.sortTime
      return a.orderIdx - b.orderIdx
    })

    return list
  }, [items, withdrawals])

  // Đếm số lượng theo từng loại ví
  const { mainCount, holdCount, reserveCount, commissionCount, withdrawCount } = useMemo(() => {
    let main = 0
    let hold = 0
    let reserve = 0
    let commission = 0
    let withdraw = 0
    for (const entry of entries) {
      if (entry.category === 'HOLD') hold++
      else if (entry.category === 'RESERVE') reserve++
      else if (entry.category === 'COMMISSION') commission++
      else if (entry.category === 'WITHDRAW') withdraw++
      else main++
    }
    return {
      mainCount: main,
      holdCount: hold,
      reserveCount: reserve,
      commissionCount: commission,
      withdrawCount: withdraw,
    }
  }, [entries])

  // Lọc theo tab được chọn
  const filteredEntries = useMemo(() => {
    if (filterCategory === 'ALL') return entries
    return entries.filter((entry) => entry.category === filterCategory)
  }, [entries, filterCategory])

  if (isLoading) {
    return (
      <div className="space-y-3 py-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-16 rounded-2xl bg-[#f3f6ef] animate-pulse" />
        ))}
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <div className="py-12 px-4 text-center rounded-2xl bg-[#fafbfa] border border-dashed border-[#e3e8dd]">
        <div className="w-12 h-12 rounded-full bg-[#f0f4ec] text-[#6b7b64] flex items-center justify-center mx-auto mb-3">
          <History size={24} />
        </div>
        <h5 className="text-sm font-bold text-[#2d3429]">Chưa có biến động số dư</h5>
        <p className="text-xs text-[#788472] mt-1.5 max-w-sm mx-auto leading-relaxed">
          {emptyText}
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {/* BỘ LỌC PHÂN LOẠI THEO MÀU (PILLS) */}
      <div className="flex flex-wrap items-center gap-2 pb-2.5 border-b border-gray-100">
        {/* Tất cả */}
        <button
          type="button"
          onClick={() => setFilterCategory('ALL')}
          className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
            filterCategory === 'ALL'
              ? 'bg-[#e6f4ea] text-[#137333] border border-emerald-300 shadow-2xs'
              : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border border-transparent'
          }`}
        >
          Tất cả ({entries.length})
        </button>

        {/* Ví chính (Xanh lá) */}
        <button
          type="button"
          onClick={() => setFilterCategory('MAIN')}
          className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
            filterCategory === 'MAIN'
              ? 'bg-[#e6f4ea] text-[#137333] border border-emerald-300 shadow-2xs'
              : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border border-transparent'
          }`}
        >
          Ví chính ({mainCount})
        </button>

        {/* Ví tạm giữ (Màu Cam / Hổ phách) */}
        {(showHoldTab || holdCount > 0) && (
          <button
            type="button"
            onClick={() => setFilterCategory('HOLD')}
            className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
              filterCategory === 'HOLD'
                ? 'bg-[#fef3e6] text-[#b06000] border border-amber-300 shadow-2xs'
                : 'bg-[#fef3e6]/60 text-[#b06000] hover:bg-[#fef3e6] border border-transparent'
            }`}
          >
            Tạm giữ ({holdCount})
          </button>
        )}

        {/* Ký quỹ COD (Màu Tím / Indigo) */}
        {(showReserveTab || reserveCount > 0) && (
          <button
            type="button"
            onClick={() => setFilterCategory('RESERVE')}
            className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
              filterCategory === 'RESERVE'
                ? 'bg-indigo-100 text-indigo-900 border border-indigo-300 shadow-2xs'
                : 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100 border border-transparent'
            }`}
          >
            Ký quỹ COD ({reserveCount})
          </button>
        )}

        {/* Ví hoa hồng (Màu Xanh dương) */}
        {(showCommissionTab || commissionCount > 0) && (
          <button
            type="button"
            onClick={() => setFilterCategory('COMMISSION')}
            className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
              filterCategory === 'COMMISSION'
                ? 'bg-[#e8f0fe] text-[#1a73e8] border border-blue-300 shadow-2xs'
                : 'bg-[#e8f0fe]/60 text-[#1a73e8] hover:bg-[#e8f0fe] border border-transparent'
            }`}
          >
            Hoa hồng ({commissionCount})
          </button>
        )}

        {/* Rút tiền (Màu Đỏ hồng) */}
        {withdrawCount > 0 && (
          <button
            type="button"
            onClick={() => setFilterCategory('WITHDRAW')}
            className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
              filterCategory === 'WITHDRAW'
                ? 'bg-rose-100 text-rose-900 border border-rose-300 shadow-2xs'
                : 'bg-rose-50 text-rose-800 hover:bg-rose-100 border border-transparent'
            }`}
          >
            Rút tiền ({withdrawCount})
          </button>
        )}
      </div>

      {/* DANH SÁCH GIAO DỊCH */}
      {filteredEntries.length === 0 ? (
        <div className="py-10 px-4 text-center rounded-2xl bg-[#fafbfa] border border-dashed border-[#e3e8dd]">
          <div className="w-10 h-10 rounded-full bg-[#f0f4ec] text-[#6b7b64] flex items-center justify-center mx-auto mb-2">
            <History size={20} />
          </div>
          <p className="text-xs text-gray-500 font-medium">
            Không có giao dịch nào trong danh mục này.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-gray-100">
          {filteredEntries.map((entry) => {
            if (entry.kind === 'WITHDRAW_APPROVED') {
              const w = entry.withdraw
              const processedStr = formatBackendDate(w.processedAt ?? w.createdAt)
              return (
                <div key={entry.key} className="transition-colors">
                  <div
                    onClick={() => setSelectedEntry(entry)}
                    className="flex items-center justify-between py-3.5 hover:bg-gray-50/80 transition-colors cursor-pointer rounded-xl px-2 -mx-2"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center shadow-2xs bg-[#e6f4ea] text-[#137333]">
                        <CheckCircle2 size={18} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-gray-900 leading-snug break-words">
                          Đã duyệt chuyển khoản
                        </p>
                        <p className="text-[11px] sm:text-xs text-gray-400 mt-0.5 leading-snug">
                          Lệnh rút #{w.id} · {processedStr}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                            Rút tiền
                          </span>
                          <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#e6f4ea] text-[#137333]">
                            Đã chuyển
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pl-3 shrink-0">
                      <div className="text-right">
                        <div className="text-sm sm:text-base font-bold whitespace-nowrap text-[#137333]">
                          {formatVnd(w.receiveAmount ?? w.amount, true)}
                        </div>
                        <div className="text-[10px] text-[#137333] font-semibold mt-0.5">
                          Cộng vào {w.bankName}
                          {w.bankAccountNumber ? ` •••• ${w.bankAccountNumber.slice(-4)}` : ''}
                        </div>
                      </div>
                      <ChevronDown size={16} className="text-gray-400" />
                    </div>
                  </div>
                </div>
              )
            }

            const tx = entry.tx
            const cat = entry.category
            const isIn = tx.amount >= 0
            const isHold = cat === 'HOLD'
            const isReserve = cat === 'RESERVE'
            const isWithdraw = cat === 'WITHDRAW'
            const linkedWithdraw = entry.linkedWithdraw
            const isWithdrawRequested = tx.type === 'WITHDRAW_REQUESTED'
            const isWithdrawPending = isWithdrawRequested && linkedWithdraw?.status === 'PENDING'

            // Giữ nguyên tên sự kiện tại thời điểm phát sinh (không đổi thành kết quả xử lý sau đó)
            const title = getTransactionTitle(tx)
            const dateStr = formatBackendDate(tx.createdAt)

            // Số dư sau của ví bị tác động
            const balanceAfter = isHold ? tx.frozenAfter ?? 0 : tx.balanceAfter

            const iconClass =
              cat === 'HOLD'
                ? 'bg-[#fef3e6] text-[#b06000]'
                : cat === 'RESERVE'
                  ? 'bg-indigo-100 text-indigo-700'
                  : cat === 'COMMISSION'
                    ? 'bg-[#e8f0fe] text-[#1a73e8]'
                    : cat === 'WITHDRAW'
                      ? isIn
                        ? 'bg-[#e6f4ea] text-[#137333]'
                        : isWithdrawPending
                          ? 'bg-[#fef3e6] text-[#b06000]'
                          : 'bg-slate-100 text-slate-600'
                      : 'bg-[#e6f4ea] text-[#137333]'

            const badgeClass =
              cat === 'HOLD'
                ? 'bg-[#fef3e6] text-[#b06000]'
                : cat === 'RESERVE'
                  ? 'bg-indigo-100 text-indigo-800'
                  : cat === 'COMMISSION'
                    ? 'bg-[#e8f0fe] text-[#1a73e8]'
                    : cat === 'WITHDRAW'
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-[#e6f4ea] text-[#137333]'

            const badgeLabel =
              cat === 'HOLD'
                ? 'Tạm giữ'
                : cat === 'RESERVE'
                  ? 'Ký quỹ COD'
                  : cat === 'COMMISSION'
                    ? 'Hoa hồng'
                    : cat === 'WITHDRAW'
                      ? 'Rút tiền'
                      : 'Ví chính'

            const withdrawStatusBadge = isWithdraw
              ? isIn
                ? { label: 'Bị từ chối', cls: 'bg-rose-100 text-rose-800' }
                : isWithdrawPending
                  ? { label: 'Chờ duyệt', cls: 'bg-[#fef3e6] text-[#b06000]' }
                  : { label: 'Đã trừ ví', cls: 'bg-slate-100 text-slate-600' }
              : null

            const amountClass =
              cat === 'HOLD'
                ? 'text-[#b06000]'
                : cat === 'RESERVE'
                  ? 'text-indigo-700'
                  : cat === 'COMMISSION'
                    ? 'text-[#1a73e8]'
                    : cat === 'WITHDRAW'
                      ? isIn
                        ? 'text-[#137333]'
                        : isWithdrawPending
                          ? 'text-[#b06000]'
                          : 'text-gray-900'
                      : isIn
                        ? 'text-[#137333]'
                        : 'text-gray-900'

            return (
              <div key={entry.key} className="transition-colors">
                <div
                  onClick={() => setSelectedEntry(entry)}
                  className="flex items-center justify-between py-3.5 hover:bg-gray-50/80 transition-colors cursor-pointer rounded-xl px-2 -mx-2"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {/* Icon Circle phân biệt màu */}
                    <div
                      className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center shadow-2xs ${iconClass}`}
                    >
                      {cat === 'HOLD' ? (
                        <Clock size={18} />
                      ) : cat === 'RESERVE' ? (
                        <ShieldCheck size={18} />
                      ) : cat === 'COMMISSION' ? (
                        <Gift size={18} />
                      ) : isWithdraw ? (
                        isIn ? (
                          <RotateCcw size={18} />
                        ) : isWithdrawPending ? (
                          <Clock size={18} />
                        ) : (
                          <ArrowUpRight size={18} />
                        )
                      ) : isIn ? (
                        <ArrowDownLeft size={18} />
                      ) : (
                        <ArrowUpRight size={18} />
                      )}
                    </div>

                    {/* Tiêu đề, thông tin phụ & Tag phân loại */}
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-gray-900 leading-snug break-words">{title}</p>
                      <p className="text-[11px] sm:text-xs text-gray-400 mt-0.5 leading-snug">
                        {linkedWithdraw
                          ? `Lệnh rút #${linkedWithdraw.id} · `
                          : isReturnTx(tx)
                            ? `${txRefLabel(tx)} · `
                            : tx.orderId
                              ? `Đơn hàng #${tx.orderId} · `
                              : ''}
                        {dateStr}
                      </p>

                      {/* Tag pill dưới tiêu đề */}
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${badgeClass}`}>
                          {badgeLabel}
                        </span>
                        {withdrawStatusBadge && (
                          <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${withdrawStatusBadge.cls}`}>
                            {withdrawStatusBadge.label}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Cột số tiền & icon mở modal */}
                  <div className="flex items-center gap-2 pl-3 shrink-0">
                    <div className="text-right">
                      <div className={`text-sm sm:text-base font-bold whitespace-nowrap ${amountClass}`}>
                        {isReserve
                          ? formatVnd(Math.abs(tx.amount))
                          : formatVnd(tx.amount, true)}
                      </div>
                      <div className="text-[10px] text-gray-400 font-medium mt-0.5">
                        {isReserve
                          ? isIn
                            ? 'Đã mở khóa'
                            : 'Đang giữ chỗ'
                          : isHold
                            ? `Giữ: ${formatVnd(balanceAfter)}`
                            : `Dư: ${formatVnd(balanceAfter)}`}
                      </div>
                    </div>

                    <ChevronDown
                      size={16}
                      className="text-gray-400"
                    />
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* MODAL CHI TIẾT GIAO DỊCH (Portal ra document.body để không bao giờ bị cắt dưới header/overflow) */}
      {selectedEntry && typeof document !== 'undefined' && createPortal((() => {
        if (selectedEntry.kind === 'WITHDRAW_APPROVED') {
          const w = selectedEntry.withdraw
          const createdStr = formatBackendDate(w.createdAt)
          const processedStr = formatBackendDate(w.processedAt ?? w.createdAt)
          const last4 = w.bankAccountNumber.slice(-4)
          const bills = w.proofImageUrls?.length
            ? w.proofImageUrls
            : w.proofImageUrl
              ? [w.proofImageUrl]
              : []
          return (
            <div
              className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
              onClick={() => setSelectedEntry(null)}
            >
              <div
                className="bg-white rounded-[28px] w-full max-w-md sm:max-w-lg shadow-2xl border border-[#e6ebe0] flex flex-col max-h-[88vh] overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between px-5 py-4 border-b border-[#f0f3ec] shrink-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-black text-[#1c2216]">Chi tiết giao dịch</h3>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#e6f4ea] text-[#137333]">
                      Đã chuyển khoản
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedEntry(null)}
                    aria-label="Đóng"
                    className="w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="overflow-y-auto scrollbar-modal px-5 py-4 space-y-4">
                  {/* Hero Card */}
                  <div className="rounded-2xl bg-gradient-to-br from-[#eef8f0] via-[#f5fbf6] to-white border border-[#cfe7d5] p-4 text-center space-y-2">
                    <div className="w-11 h-11 mx-auto rounded-2xl bg-[#137333] text-white flex items-center justify-center shadow-sm">
                      <CheckCircle2 size={22} />
                    </div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#4b6352]">
                      Đã duyệt chuyển khoản
                    </p>
                    <div className="text-3xl sm:text-4xl font-black tracking-tight text-[#137333] tabular-nums">
                      {formatVnd(w.receiveAmount ?? w.amount, true)}
                    </div>
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#cfe7d5] text-xs font-bold text-[#137333] shadow-2xs">
                      <Building2 size={13} />
                      <span>
                        Cộng vào {w.bankName}
                        {last4 ? ` •••• ${last4}` : ''}
                      </span>
                    </div>
                  </div>

                  {/* Metadata Grid */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-2xl bg-[#f8faf6] border border-[#e7ece2] p-3">
                      <div className="text-[11px] font-medium text-[#6e7767]">Mã lệnh rút</div>
                      <div className="text-sm font-black text-[#1c2216] mt-0.5">#{w.id}</div>
                    </div>
                    <div className="rounded-2xl bg-[#f8faf6] border border-[#e7ece2] p-3">
                      <div className="text-[11px] font-medium text-[#6e7767]">Thời gian duyệt</div>
                      <div className="text-sm font-bold text-[#1c2216] mt-0.5 tabular-nums">{processedStr}</div>
                    </div>
                    <div className="rounded-2xl bg-[#f8faf6] border border-[#e7ece2] p-3">
                      <div className="text-[11px] font-medium text-[#6e7767]">Tài khoản nhận</div>
                      <div className="text-xs font-extrabold text-[#1c2216] mt-0.5 truncate">
                        {w.bankName} · •••• {last4}
                      </div>
                      {w.bankAccountHolder && (
                        <div className="text-[10px] text-[#6e7767] truncate mt-0.5">{w.bankAccountHolder}</div>
                      )}
                    </div>
                    <div className="rounded-2xl bg-[#f8faf6] border border-[#e7ece2] p-3">
                      <div className="text-[11px] font-medium text-[#6e7767]">Ví chính</div>
                      <div className="text-xs font-extrabold text-[#137333] mt-0.5">Không đổi (0đ)</div>
                      {selectedEntry.requestedTx?.balanceAfter != null && (
                        <div className="text-[10px] text-[#6e7767] mt-0.5 tabular-nums">
                          Dư sau tạo lệnh: {formatVnd(selectedEntry.requestedTx.balanceAfter)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Tiến trình xử lý */}
                  <div className="rounded-2xl border border-[#e7ece2] bg-white p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-black uppercase tracking-wider text-[#525e4c]">
                        Tiến trình lệnh rút #{w.id}
                      </h4>
                      <span className="text-[11px] font-bold text-[#137333]">Hoàn tất 2/2</span>
                    </div>

                    <div className="relative pl-5 space-y-3 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-0.5 before:bg-[#d5e7d9]">
                      <div className="relative flex items-center justify-between gap-2 text-xs">
                        <span className="absolute -left-5 top-0.5 w-3.5 h-3.5 rounded-full bg-[#e6f4ea] border-2 border-[#137333]" />
                        <span className="font-semibold text-[#4a5443]">1. Gửi yêu cầu &amp; trừ ví</span>
                        <span className="text-[#6e7767] font-medium tabular-nums">{createdStr}</span>
                      </div>
                      <div className="relative flex items-center justify-between gap-2 text-xs">
                        <span className="absolute -left-5 top-0.5 w-3.5 h-3.5 rounded-full bg-[#137333] border-2 border-[#137333]" />
                        <span className="font-bold text-[#137333]">2. Kế toán duyệt chuyển</span>
                        <span className="text-[#137333] font-bold tabular-nums">{processedStr}</span>
                      </div>
                    </div>

                    {w.adminNote && (
                      <div className="rounded-xl px-3 py-2 text-xs font-semibold bg-[#e6f4ea]/80 text-[#137333] border border-[#cce8d4]">
                        Phản hồi kế toán: {w.adminNote}
                      </div>
                    )}
                  </div>

                  {/* Bill chuyển khoản */}
                  {bills.length > 0 && (
                    <div className="rounded-2xl border border-[#e7ece2] bg-white p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-[#525e4c]">
                          Bill đã chuyển khoản ({bills.length})
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6e7767]">
                          <ZoomIn size={12} /> Bấm ảnh để phóng to
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2.5">
                        {bills.map((url) => (
                          <button
                            key={url}
                            type="button"
                            onClick={() => setZoomBillUrl(url)}
                            className="group relative aspect-square rounded-xl overflow-hidden border border-[#dce3d5] bg-gray-50 cursor-pointer"
                            title="Bấm để xem rõ ảnh bill chuyển khoản"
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
                  )}

                  {/* Giải thích gọn */}
                  <div className="rounded-2xl bg-[#f5f7f3] border border-[#e7ece2] px-3.5 py-2.5 flex items-start gap-2 text-[11px] text-[#5d6856] leading-relaxed">
                    <Info size={14} className="text-[#5d6856] shrink-0 mt-0.5" />
                    <span>
                      Ví chính không trừ thêm vì số tiền {formatVnd(w.amount)} đã được trừ khi bạn tạo lệnh lúc {createdStr}. Tiền thường vào ngân hàng trong 5–15 phút.
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )
        }

        const selectedTx = selectedEntry.tx
        const selCat = selectedEntry.category
        const selIsIn = selectedTx.amount >= 0
        const selIsHold = selCat === 'HOLD'
        const selIsReserve = selCat === 'RESERVE'
        const selIsCommission = selCat === 'COMMISSION'
        const selIsWithdraw = selCat === 'WITHDRAW'
        const selWithdraw = selectedEntry.linkedWithdraw
        const selWithdrawRequested = selectedTx.type === 'WITHDRAW_REQUESTED'
        const selWithdrawPending = selWithdrawRequested && selWithdraw?.status === 'PENDING'

        const selTitle = getTransactionTitle(selectedTx)
        const selDescLower = (selectedTx.description ?? '').toLowerCase()
        const selIsCodDeliveredRelease =
          selIsReserve && selIsIn && (selDescLower.includes('thành công') || selDescLower.includes('đối soát'))
        const selAbs = Math.abs(Number(selectedTx.amount || 0))
        const selBalanceAfter = selIsHold ? selectedTx.frozenAfter ?? 0 : selectedTx.balanceAfter
        const selBalanceBefore = selIsReserve
          ? selectedTx.balanceAfter
          : selIsHold
            ? Math.max(0, selBalanceAfter - selectedTx.amount)
            : selBalanceAfter - selectedTx.amount
        const selDateStr = formatBackendDate(selectedTx.createdAt)

        const selIconClass = selIsHold
          ? 'bg-[#fef3e6] text-[#b06000]'
          : selIsReserve
            ? 'bg-indigo-100 text-indigo-700'
            : selIsCommission
              ? 'bg-[#e8f0fe] text-[#1a73e8]'
              : selIsWithdraw
                ? selIsIn
                  ? 'bg-[#e6f4ea] text-[#137333]'
                  : selWithdrawPending
                    ? 'bg-[#fef3e6] text-[#b06000]'
                    : 'bg-slate-100 text-slate-600'
                : 'bg-[#e6f4ea] text-[#137333]'

        const selAmountClass = selIsHold
          ? 'text-[#b06000]'
          : selIsReserve
            ? 'text-indigo-700'
            : selIsCommission
              ? 'text-[#1a73e8]'
              : selIsWithdraw
                ? selIsIn
                  ? 'text-[#137333]'
                  : selWithdrawPending
                    ? 'text-[#b06000]'
                    : 'text-gray-900'
                : selIsIn
                  ? 'text-[#137333]'
                  : 'text-gray-900'

        const selHeaderStatus = selIsWithdraw
          ? selIsIn
            ? { label: 'Bị từ chối · Hoàn ví', cls: 'bg-rose-100 text-rose-800' }
            : selWithdrawPending
              ? { label: 'Đang chờ duyệt', cls: 'bg-[#fef3e6] text-[#b06000]' }
              : { label: 'Đã trừ ví', cls: 'bg-slate-100 text-slate-700' }
          : { label: 'Đã ghi nhận', cls: 'bg-[#e6f4ea] text-[#137333]' }

        const selBadgeClass = selIsHold
          ? 'bg-[#fef3e6] text-[#b06000]'
          : selIsReserve
            ? 'bg-indigo-100 text-indigo-800'
            : selIsCommission
              ? 'bg-[#e8f0fe] text-[#1a73e8]'
              : selIsWithdraw
                ? 'bg-rose-100 text-rose-800'
                : 'bg-[#e6f4ea] text-[#137333]'

        const selBadgeLabel = selIsHold
          ? 'Tạm giữ'
          : selIsReserve
            ? 'Ký quỹ COD'
            : selIsCommission
              ? 'Hoa hồng'
              : selIsWithdraw
                ? 'Rút tiền'
                : 'Ví chính'

        return (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
            onClick={() => setSelectedEntry(null)}
          >
            <div
              className="bg-white rounded-[28px] w-full max-w-md sm:max-w-lg shadow-2xl border border-[#e6ebe0] flex flex-col max-h-[88vh] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header cố định */}
              <div className="flex items-center justify-between px-5 py-4 border-b border-[#f0f3ec] shrink-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-black text-[#1c2216]">Chi tiết giao dịch</h3>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${selHeaderStatus.cls}`}>
                    {selHeaderStatus.label}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedEntry(null)}
                  aria-label="Đóng"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="overflow-y-auto scrollbar-modal px-5 py-4 space-y-4">
              {/* Hero Amount Card */}
              <div className="rounded-2xl bg-[#f8faf6] border border-[#e7ece2] p-4 text-center space-y-1.5">
                <div className={`w-11 h-11 mx-auto rounded-2xl flex items-center justify-center shadow-2xs ${selIconClass}`}>
                  {selIsHold ? (
                    <Clock size={20} />
                  ) : selIsReserve ? (
                    <ShieldCheck size={20} />
                  ) : selIsCommission ? (
                    <Gift size={20} />
                  ) : selIsWithdraw ? (
                    selIsIn ? (
                      <RotateCcw size={20} />
                    ) : selWithdrawPending ? (
                      <Clock size={20} />
                    ) : (
                      <ArrowUpRight size={20} />
                    )
                  ) : selIsIn ? (
                    <ArrowDownLeft size={20} />
                  ) : (
                    <ArrowUpRight size={20} />
                  )}
                </div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#6e7767]">
                  {selIsReserve ? 'Số tiền giữ chỗ / mở khóa' : selTitle}
                </p>
                <div className={`text-3xl sm:text-4xl font-black tracking-tight tabular-nums ${selAmountClass}`}>
                  {selIsReserve
                    ? selIsIn
                      ? `Mở khóa ${formatVnd(selAbs)}`
                      : `Giữ chỗ ${formatVnd(selAbs)}`
                    : formatVnd(selectedTx.amount, true)}
                </div>
                <div className="pt-1">
                  <span className={`inline-block px-3 py-0.5 rounded-full text-xs font-bold ${selBadgeClass}`}>
                    {selBadgeLabel}
                  </span>
                </div>
              </div>

              {/* Metadata Grid */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-[#f8faf6] border border-[#e7ece2] p-3">
                  <div className="text-[11px] font-medium text-[#6e7767]">Mã giao dịch</div>
                  <div className="text-sm font-black text-[#1c2216] mt-0.5">#{selectedTx.id}</div>
                </div>
                <div className="rounded-2xl bg-[#f8faf6] border border-[#e7ece2] p-3">
                  <div className="text-[11px] font-medium text-[#6e7767]">Thời gian</div>
                  <div className="text-sm font-bold text-[#1c2216] mt-0.5 tabular-nums">{selDateStr}</div>
                </div>
                <div className="rounded-2xl bg-[#f8faf6] border border-[#e7ece2] p-3">
                  <div className="text-[11px] font-medium text-[#6e7767]">
                    {isReturnTx(selectedTx) ? 'Đơn hoàn trả' : 'Đơn hàng'}
                  </div>
                  <div className="mt-0.5 text-sm">
                    {isReturnTx(selectedTx) && (
                      <span className="font-bold text-ink">
                        Hoàn trả #{selectedTx.returnId}
                        {selectedTx.orderId ? <span className="font-medium text-ink-muted"> · đơn gốc </span> : null}
                      </span>
                    )}
                    {selectedTx.orderId ? (
                      onOrderClick ? (
                        <button
                          type="button"
                          onClick={() => {
                            const oid = Number(selectedTx.orderId)
                            setSelectedEntry(null)
                            onOrderClick(oid)
                          }}
                          className="inline-flex items-center gap-1 font-bold text-[#137333] hover:underline cursor-pointer"
                        >
                          #{selectedTx.orderId}
                          <span className="text-[11px] font-medium">(Xem đơn &rarr;)</span>
                        </button>
                      ) : typeof window !== 'undefined' &&
                        (window.location.pathname.startsWith('/shipper') ||
                          window.location.pathname.startsWith('/admin')) ? (
                        <span className="text-[#1c2216] font-bold">#{selectedTx.orderId}</span>
                      ) : (
                        <Link
                          to={
                            typeof window !== 'undefined' && window.location.pathname.startsWith('/shop')
                              ? `/shop?tab=orders&search=${selectedTx.orderId}`
                              : `/orders?search=${selectedTx.orderId}`
                          }
                          onClick={() => setSelectedEntry(null)}
                          className="inline-flex items-center gap-1 font-bold text-[#137333] hover:underline"
                        >
                          #{selectedTx.orderId}
                          <span className="text-[11px] font-medium">(Xem đơn &rarr;)</span>
                        </Link>
                      )
                    ) : (
                      <span className="text-[#1c2216] font-bold">—</span>
                    )}
                  </div>
                </div>
                <div className="rounded-2xl bg-[#f8faf6] border border-[#e7ece2] p-3">
                  <div className="text-[11px] font-medium text-[#6e7767]">Hành động</div>
                  <div className="text-xs font-extrabold text-[#1c2216] mt-0.5">
                    {selIsReserve
                      ? selIsIn
                        ? selIsCodDeliveredRelease
                          ? 'Mở khóa ký quỹ (đối soát COD)'
                          : 'Hoàn hạn mức ký quỹ COD'
                        : 'Giữ chỗ ký quỹ COD'
                      : selIsHold
                        ? selIsIn
                          ? 'Cộng tiền tạm giữ'
                          : 'Gỡ tiền tạm giữ'
                        : selIsWithdraw
                          ? selIsIn
                            ? 'Hoàn tiền lệnh rút bị từ chối'
                            : selWithdrawPending
                              ? 'Trừ ví chờ kế toán duyệt'
                              : 'Trừ ví khi tạo lệnh rút'
                          : selIsIn
                            ? 'Cộng vào ví chính'
                            : 'Trừ từ ví chính'}
                  </div>
                </div>
              </div>

              {selectedTx.description && (
                <div className="rounded-2xl border border-[#e7ece2] bg-white px-4 py-3 text-xs">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#6e7767] mb-1">Nội dung</div>
                  <div className="font-semibold text-[#1c2216] break-words">{selectedTx.description}</div>
                </div>
              )}

              {/* Thông tin lệnh rút */}
              {selWithdraw && (
                selWithdrawRequested ? (
                  <div className="rounded-2xl border border-[#e7ece2] bg-white p-4 space-y-2 text-xs">
                    <h4 className="text-xs font-black uppercase tracking-wider text-[#525e4c]">
                      Thông tin lệnh rút #{selWithdraw.id}
                    </h4>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-[#6e7767]">Ngân hàng nhận</span>
                      <span className="text-[#1c2216] font-bold">
                        {selWithdraw.bankName} · •••• {selWithdraw.bankAccountNumber.slice(-4)}
                      </span>
                    </div>
                    {selWithdraw.bankAccountHolder && (
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-[#6e7767]">Chủ tài khoản</span>
                        <span className="text-[#1c2216] font-medium">{selWithdraw.bankAccountHolder}</span>
                      </div>
                    )}
                    {selWithdraw.note && (
                      <div className="flex items-start justify-between gap-4">
                        <span className="text-[#6e7767] shrink-0">Ghi chú</span>
                        <span className="text-[#1c2216] font-medium text-right break-words max-w-[240px]">
                          {selWithdraw.note}
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-black uppercase tracking-wider text-rose-900">
                        Tiến trình lệnh rút #{selWithdraw.id}
                      </h4>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                        Bị từ chối
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-[#6e7767]">1. Gửi yêu cầu &amp; trừ ví</span>
                      <span className="text-[#1c2216] font-medium tabular-nums">
                        {formatBackendDate(selWithdraw.createdAt)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-rose-700 font-bold">2. Từ chối &amp; hoàn ví</span>
                      <span className="font-bold text-rose-700 tabular-nums">
                        {formatBackendDate(selWithdraw.processedAt ?? selWithdraw.createdAt)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4 pt-2 border-t border-rose-200/70">
                      <span className="text-[#6e7767]">Ngân hàng nhận</span>
                      <span className="text-[#1c2216] font-bold">
                        {selWithdraw.bankName} · •••• {selWithdraw.bankAccountNumber.slice(-4)}
                      </span>
                    </div>
                    {selWithdraw.adminNote && (
                      <div className="rounded-xl px-3 py-2 font-semibold bg-rose-100/70 text-rose-800">
                        Phản hồi kế toán: {selWithdraw.adminNote}
                      </div>
                    )}
                  </div>
                )
              )}

              {/* Biến động số dư theo ngăn tiền */}
              <div className="rounded-2xl border border-[#e7ece2] bg-white p-4 space-y-2.5 text-xs">
                <h4 className="text-xs font-black uppercase tracking-wider text-[#525e4c]">Biến động số dư</h4>
                {selIsReserve ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-[#6e7767]">Ảnh hưởng số dư khả dụng</span>
                      <span className="font-bold text-indigo-700">
                        {selIsIn ? `+${formatVnd(selAbs)} (mở khóa)` : `Giữ chỗ ${formatVnd(selAbs)}`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4 pt-2 border-t border-[#f0f3ec]">
                      <span className="text-[#1c2216] font-bold text-sm">Ví chính</span>
                      <span className="text-[#1c2216] font-extrabold text-sm tabular-nums">
                        Không đổi · {formatVnd(selectedTx.balanceAfter)}
                      </span>
                    </div>
                  </div>
                ) : selIsHold ? (
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-[#f8faf6] p-2.5">
                      <div className="text-[10px] text-[#6e7767]">Tạm giữ trước</div>
                      <div className="text-xs font-bold text-[#1c2216] mt-0.5 tabular-nums">{formatVnd(selBalanceBefore)}</div>
                    </div>
                    <div className="rounded-xl bg-[#fef3e6]/70 p-2.5">
                      <div className="text-[10px] text-[#b06000]">Biến động</div>
                      <div className={`text-xs font-black mt-0.5 tabular-nums ${selAmountClass}`}>
                        {formatVnd(selectedTx.amount, true)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#f8faf6] p-2.5">
                      <div className="text-[10px] text-[#6e7767]">Tạm giữ sau</div>
                      <div className="text-xs font-black text-[#b06000] mt-0.5 tabular-nums">{formatVnd(selBalanceAfter)}</div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-[#f8faf6] p-2.5">
                      <div className="text-[10px] text-[#6e7767]">Trước giao dịch</div>
                      <div className="text-xs font-bold text-[#1c2216] mt-0.5 tabular-nums">{formatVnd(selBalanceBefore)}</div>
                    </div>
                    <div className="rounded-xl bg-[#f8faf6] p-2.5">
                      <div className="text-[10px] text-[#6e7767]">Biến động</div>
                      <div className={`text-xs font-black mt-0.5 tabular-nums ${selAmountClass}`}>
                        {formatVnd(selectedTx.amount, true)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#eef6e8] p-2.5">
                      <div className="text-[10px] text-[#2b5619]">Số dư sau</div>
                      <div className="text-xs font-black text-[#2b5619] mt-0.5 tabular-nums">{formatVnd(selBalanceAfter)}</div>
                    </div>
                  </div>
                )}
              </div>

              {/* Giải thích */}
              <div className="rounded-2xl bg-[#f5f7f3] border border-[#e7ece2] px-3.5 py-2.5 flex items-start gap-2 text-[11px] text-[#5d6856] leading-relaxed">
                <Info size={14} className="text-[#5d6856] shrink-0 mt-0.5" />
                <span>
                  {selIsReserve
                    ? selIsIn
                      ? selIsCodDeliveredRelease
                        ? `Đơn COD đã giao thành công: hệ thống mở khóa giữ chỗ ${formatVnd(selAbs)} và đối soát trừ tương ứng ${formatVnd(selAbs)} ở bút toán tiền mặt COD đã thu.`
                        : `Đơn không giao thành công nên bạn không thu tiền mặt. Hạn mức giữ chỗ ${formatVnd(selAbs)} đã được mở lại vào số dư khả dụng, ví chính không bị trừ.`
                      : `Giữ chỗ ${formatVnd(selAbs)} trong hạn mức khả dụng để nhận đơn COD. Tổng số dư ví chính chưa bị trừ; chỉ trừ khi giao thành công và thu tiền mặt của khách.`
                    : selIsHold
                      ? selIsIn
                        ? 'Khoản tiền đang nằm ở ngăn Tạm giữ (chưa cộng vào Ví chính). Khi đơn hàng hoặc chiến dịch hoàn tất, tiền sẽ tự động chuyển sang Ví chính.'
                        : 'Khoản tạm giữ đã được gỡ để chuyển sang Ví chính (hoặc hủy nếu đơn bị hủy/thất bại).'
                      : selectedTx.type === 'COD_CASH_COLLECTED'
                        ? `Bạn đã thu ${formatVnd(selAbs)} tiền mặt trực tiếp từ khách nên hệ thống đối soát trừ tương ứng vào Ví chính (thay cho khoản giữ chỗ trước đó).`
                        : selIsCommission
                          ? 'Khoản hoa hồng tiếp thị liên kết đã được cộng trực tiếp vào Ví chính khi người mua hoàn tất đơn hàng.'
                          : selIsWithdraw
                            ? selIsIn
                              ? 'Yêu cầu rút tiền bị từ chối nên hệ thống đã hoàn trả đủ số tiền về Ví chính.'
                              : selWithdrawPending
                                ? 'Số tiền đã được trừ tạm thời khỏi Ví chính khi bạn gửi yêu cầu. Kế toán đang kiểm tra và sẽ chuyển khoản sớm.'
                                : 'Số tiền đã được trừ khỏi Ví chính ngay tại thời điểm bạn gửi yêu cầu rút tiền.'
                            : 'Khoản tiền tác động trực tiếp vào Ví chính sau khi giao dịch hoàn thành.'}
                </span>
              </div>
              </div>
            </div>
          </div>
        )
      })(), document.body)}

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
