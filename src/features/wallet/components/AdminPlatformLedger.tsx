import { useEffect, useMemo, useState } from 'react'
import { History, Undo2, Percent, ExternalLink, Search } from 'lucide-react'
import { formatBackendDate, formatVnd } from '@/services/wallet.service'
import { useMyWallet, usePlatformWalletTransactions, useRefundsDue } from '../hooks/useWalletQueries'
import { WalletTransactionList } from './WalletTransactionList'
import { OrderSettlementCard } from './OrderSettlementCard'
import { PaginationBar } from './PaginationBar'
import { ReviewOrderDetailModal } from '@/features/review/components/ReviewOrderDetailModal'

const REFUND_ORDER_STATUS_LABEL: Record<string, string> = {
  CANCELLED: 'Đã hủy',
  FAILED: 'Giao thất bại',
  RETURNED: 'Đã hoàn hàng',
  REFUNDED: 'Đã hoàn tiền',
  DELIVERED: 'Đã giao',
  COMPLETED: 'Hoàn tất',
  PENDING: 'Chờ xác nhận',
  SHIPPING: 'Đang giao',
}

const REFUND_PAYMENT_LABEL: Record<string, string> = {
  PAYOS: 'PayOS',
  WALLET: 'Ví CapNong',
  COD: 'COD',
  BANK_TRANSFER: 'Chuyển khoản',
}

const DEFAULT_LEDGER_PAGE_SIZE = 10
const REFUND_PAGE_SIZE = 10

/** Admin: sổ cái ví sàn, tra cứu chia tiền theo đơn, lịch sử hoàn tiền (tất cả đều có phân trang gọn) */
export function AdminPlatformLedger() {
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(DEFAULT_LEDGER_PAGE_SIZE)
  const [refundPage, setRefundPage] = useState(0)
  const [refundSearch, setRefundSearch] = useState('')
  const [lookupInput, setLookupInput] = useState('')
  const [lookupId, setLookupId] = useState<number | null>(null)
  const [viewingOrderId, setViewingOrderId] = useState<number | null>(null)

  const platform = useMyWallet()
  const txQuery = usePlatformWalletTransactions(page, pageSize)
  const refunds = useRefundsDue()
  const txPage = txQuery.data

  useEffect(() => {
    setPage(0)
  }, [pageSize])

  useEffect(() => {
    setRefundPage(0)
  }, [refundSearch])

  const allRefunds = refunds.data ?? []
  const filteredRefunds = useMemo(() => {
    const q = refundSearch.trim().toLowerCase()
    if (!q) return allRefunds
    const cleanId = q.replace(/^#/, '')
    return allRefunds.filter(
      (r) =>
        String(r.orderId).includes(cleanId) ||
        (r.buyerName ?? '').toLowerCase().includes(q) ||
        (r.buyerEmail ?? '').toLowerCase().includes(q) ||
        (r.refundReason ?? '').toLowerCase().includes(q),
    )
  }, [allRefunds, refundSearch])

  const pagedRefunds = useMemo(
    () => filteredRefunds.slice(refundPage * REFUND_PAGE_SIZE, (refundPage + 1) * REFUND_PAGE_SIZE),
    [filteredRefunds, refundPage],
  )

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Cột trái (7/12): Sổ cái biến động ví sàn — 8 bút toán/trang */}
      <div className="xl:col-span-7 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <History className="size-4 text-emerald-700" />
            <div>
              <h3 className="text-base font-bold text-gray-900">Sổ cái biến động ví sàn</h3>
              <p className="text-[11px] text-gray-400">
                Bộ lọc phân loại áp dụng trên {txPage?.content?.length ?? pageSize} bút toán của trang hiện tại
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full">
            <Percent className="size-3" />
            Phí dịch vụ đã thu: {formatVnd(platform.data?.commissionEarned ?? 0)}
          </div>
        </div>

        <WalletTransactionList
          items={txPage?.content ?? []}
          isLoading={txQuery.isLoading}
          mainBalance={platform.data?.balance ?? 0}
          frozenBalance={platform.data?.frozenBalance ?? 0}
          showHoldTab={true}
          onOrderClick={(orderId) => {
            setViewingOrderId(orderId)
            setLookupId(orderId)
            setLookupInput(String(orderId))
          }}
          emptyText="Chưa có đơn nào được chia tiền."
        />

        {txPage && (
          <PaginationBar
            page={page}
            totalItems={txPage.totalElements ?? 0}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="bút toán"
          />
        )}
      </div>

      {/* Cột phải (5/12): Tra cứu chia tiền + Lịch sử hoàn tiền có phân trang */}
      <div className="xl:col-span-5 space-y-6">
        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-3">
          <div>
            <h3 className="text-base font-bold text-gray-900">Tra cứu chia tiền theo đơn</h3>
            <p className="text-[11px] text-gray-400">Xem tỷ lệ chia cho Nhà vườn, Tài xế và Sàn của từng đơn hàng</p>
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              const id = Number(lookupInput.replace(/\D/g, ''))
              setLookupId(id > 0 ? id : null)
            }}
          >
            <input
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value)}
              placeholder="Nhập mã đơn, ví dụ 7"
              className="flex-1 px-3.5 py-2 rounded-xl border border-gray-200 text-xs outline-none focus:border-[#326318]"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#326318] hover:bg-[#254b12] text-white text-xs font-bold cursor-pointer transition-colors"
            >
              Tra cứu
            </button>
          </form>
          {lookupId && <OrderSettlementCard key={lookupId} orderId={lookupId} viewer="ADMIN" />}
        </div>

        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Undo2 className="size-4 text-amber-600" />
              <h3 className="text-base font-bold text-gray-900">Đơn đã hoàn tiền cho khách</h3>
              {allRefunds.length > 0 && (
                <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                  {allRefunds.length} đơn
                </span>
              )}
            </div>
          </div>

          <p className="text-xs text-gray-500">
            Tiền hoàn trả do hủy đơn hoặc trả hàng đã được cộng trực tiếp về ví người mua.
          </p>

          {allRefunds.length > 0 && (
            <div className="relative">
              <Search className="size-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={refundSearch}
                onChange={(e) => setRefundSearch(e.target.value)}
                placeholder="Tìm mã đơn, tên khách, lý do..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-[#326318] focus:bg-white"
              />
            </div>
          )}

          {refunds.isLoading ? (
            <p className="text-xs text-gray-400 py-4 text-center">Đang tải danh sách hoàn tiền...</p>
          ) : pagedRefunds.length === 0 ? (
            <p className="text-xs text-gray-400 py-6 text-center">
              {allRefunds.length === 0
                ? 'Chưa có đơn nào phát sinh hoàn tiền.'
                : 'Không tìm thấy đơn hoàn tiền phù hợp.'}
            </p>
          ) : (
            <div className="divide-y divide-gray-100">
              {pagedRefunds.map((r) => (
                <div key={r.orderId} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          setViewingOrderId(r.orderId)
                          setLookupId(r.orderId)
                          setLookupInput(String(r.orderId))
                        }}
                        className="text-xs sm:text-sm font-black text-emerald-700 hover:text-emerald-800 hover:underline inline-flex items-center gap-1 cursor-pointer"
                        title="Bấm để xem chi tiết đơn hàng & bảng chia tiền"
                      >
                        <span>Đơn #{r.orderId}</span>
                        <ExternalLink size={11} />
                      </button>
                      <span className="text-xs font-bold text-gray-700 break-words">
                        · {r.buyerName || r.buyerEmail || `Người mua #${r.buyerId}`}
                      </span>
                    </div>
                    {r.refundReason && (
                      <p className="text-xs text-gray-500 leading-snug break-words mt-0.5">
                        {r.refundReason}
                      </p>
                    )}
                    <p className="text-[10px] text-gray-400 mt-0.5">
                      {(r.orderStatus && REFUND_ORDER_STATUS_LABEL[r.orderStatus]) || r.orderStatus || '—'} ·{' '}
                      {(r.paymentMethod && REFUND_PAYMENT_LABEL[r.paymentMethod]) || r.paymentMethod || '—'} ·{' '}
                      {formatBackendDate(r.createdAt)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-xs sm:text-sm font-black text-gray-900 tabular-nums">
                      {formatVnd(r.refundAmount)}
                    </span>
                    <span className="block text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded mt-0.5">
                      Đã hoàn ví
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {filteredRefunds.length > REFUND_PAGE_SIZE && (
            <PaginationBar
              page={refundPage}
              totalItems={filteredRefunds.length}
              pageSize={REFUND_PAGE_SIZE}
              onPageChange={setRefundPage}
              itemLabel="đơn"
            />
          )}
        </div>
      </div>

      {/* Modal Chi Tiết Đơn Hàng */}
      <ReviewOrderDetailModal
        orderId={viewingOrderId}
        isOpen={Boolean(viewingOrderId)}
        onClose={() => setViewingOrderId(null)}
      />
    </div>
  )
}
