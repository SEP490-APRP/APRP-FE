import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { FileText, Loader2, X, Package, RotateCcw, Store, Truck, Clock } from 'lucide-react'
import * as orderService from '@/services/order.service'
import type { OrderResponse } from '@/types/order.types'
import { formatOrderStatus } from '../review.constants'
import { Button } from '@/components/ui/Button'

interface ReviewOrderDetailModalProps {
  orderId: number | null
  isOpen: boolean
  onClose: () => void
}

function formatPaymentMethod(method?: string | null): string {
  switch ((method ?? '').toUpperCase()) {
    case 'PAYOS':
      return 'Chuyển khoản VietQR (PayOS)'
    case 'WALLET':
      return 'Ví CapNong'
    case 'TRANSFER':
    case 'BANK_TRANSFER':
      return 'Chuyển khoản ngân hàng'
    case 'COD':
      return 'Thanh toán tiền mặt khi nhận hàng (COD)'
    default:
      return method || 'Chưa xác định'
  }
}

function formatDateTime(value?: string | null): string | null {
  if (!value) return null
  const d = new Date(value)
  return Number.isNaN(d.getTime())
    ? null
    : d.toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })
}

export function ReviewOrderDetailModal({
  orderId,
  isOpen,
  onClose,
}: ReviewOrderDetailModalProps) {
  const [order, setOrder] = useState<OrderResponse | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    if (!isOpen || !orderId) {
      setOrder(null)
      return
    }

    let isMounted = true
    setIsLoading(true)

    orderService
      .getOrderById(orderId)
      .then((data) => {
        if (isMounted) setOrder(data)
      })
      .catch((err) => {
        console.error('Lỗi tải chi tiết đơn hàng:', err)
        if (isMounted) setOrder(null)
      })
      .finally(() => {
        if (isMounted) setIsLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [isOpen, orderId])

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, onClose])

  if (!isOpen || typeof document === 'undefined') return null

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[105] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl max-w-lg w-full max-h-[88vh] overflow-hidden flex flex-col shadow-2xl border border-[#e2e8dc]"
      >
        {/* Header cố định */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#f1f4ed] shrink-0">
          <div className="flex items-center gap-2">
            <FileText className="text-[#326318]" size={18} />
            <h4 className="text-sm sm:text-base font-bold text-[#1c2216]">
              {order ? `Chi Tiết Đơn Hàng #${order.orderId ?? order.id}` : `Chi Tiết Đơn Hàng #${orderId ?? ''}`}
            </h4>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="size-8 rounded-full bg-[#f4f7f1] hover:bg-[#eaf0e6] flex items-center justify-center text-[#555d4e] transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Thân modal cuộn mượt */}
        <div className="flex-1 min-h-0 overflow-y-auto scrollbar-modal px-5 py-4 space-y-3.5 text-xs">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-12 gap-2">
              <Loader2 className="size-6 text-[#326318] animate-spin" />
              <p className="text-xs text-[#7e8779] font-medium">Đang tải chi tiết đơn hàng...</p>
            </div>
          ) : order ? (() => {
            const items = order.items || []
            const hasReturnedItems = items.some((it) => it.isRequestedReturn) || Boolean(order.refundAmount && order.refundAmount > 0)
            const itemsSubtotal = items.reduce(
              (sum, it) => sum + Number(it.subtotal ?? Number(it.unitPrice || 0) * Number(it.quantity || 0)),
              0,
            )
            const shippingFee = Number(order.shippingFee ?? 0)
            const voucherDiscount = Number(order.voucherDiscountAmount ?? 0)
            const totalAmount = Number(order.totalAmount ?? 0)
            const refundAmount = Number(order.refundAmount ?? 0)
            const walletPaid = Number(order.walletPaidAmount ?? 0)
            const amountDue = Number(order.amountDue ?? 0)
            const createdStr = formatDateTime(order.createdAt)
            const deliveredStr = formatDateTime(order.deliveredAt)

            return (
              <>
                {/* Trạng thái & Hình thức thanh toán */}
                <div className="flex items-start justify-between gap-3 p-3 rounded-2xl bg-[#f9faf7] border border-[#e8ece3]">
                  <div className="min-w-0">
                    <span className="text-[11px] text-[#7e8779] block">Trạng thái:</span>
                    <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                      <span
                        className={`font-bold ${
                          order.status === 'CANCELLED' || order.status === 'FAILED'
                            ? 'text-rose-600'
                            : 'text-emerald-700'
                        }`}
                      >
                        {formatOrderStatus(order.status)}
                      </span>
                      {hasReturnedItems && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                          <RotateCcw size={10} /> Có hoàn tiền
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[11px] text-[#7e8779] block">Thanh toán:</span>
                    <span className="font-bold text-[#1c2216] mt-0.5 block">
                      {formatPaymentMethod(order.paymentMethod)}
                    </span>
                    {walletPaid > 0 && (order.paymentMethod ?? '').toUpperCase() !== 'WALLET' && (
                      <span className="text-[10px] text-[#7e8779] block">
                        Ví đã trả {walletPaid.toLocaleString('vi-VN')} đ · còn {amountDue.toLocaleString('vi-VN')} đ
                      </span>
                    )}
                  </div>
                </div>

                {/* Thời gian tạo & giao nếu có */}
                {(createdStr || deliveredStr) && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 rounded-xl bg-gray-50 border border-gray-100 text-[11px] text-gray-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} className="text-gray-400" />
                      Tạo đơn: <strong className="text-gray-700">{createdStr ?? '—'}</strong>
                    </span>
                    {deliveredStr && (
                      <span>
                        Giao lúc: <strong className="text-gray-700">{deliveredStr}</strong>
                      </span>
                    )}
                  </div>
                )}

                {/* Thông tin giao hàng */}
                <div className="p-3.5 rounded-2xl bg-[#fafcf9] border border-[#edf3e8] space-y-1">
                  <span className="text-[10px] font-bold text-[#326318] uppercase tracking-wider block mb-1">
                    Thông Tin Giao Hàng
                  </span>
                  <p className="text-[#1c2216]">
                    <strong className="text-[#454d40]">Khách hàng:</strong> {order.recipientName}
                  </p>
                  <p className="text-[#1c2216]">
                    <strong className="text-[#454d40]">Số điện thoại:</strong> {order.recipientPhone}
                  </p>
                  <p className="text-[#1c2216]">
                    <strong className="text-[#454d40]">Địa chỉ nhận:</strong> {order.shippingAddress}
                  </p>
                  {order.note && (
                    <p className="text-amber-800 pt-0.5">
                      <strong>Ghi chú:</strong> {order.note}
                    </p>
                  )}
                </div>

                {/* Đối tác liên quan (Nhà vườn & Tài xế) */}
                {(order.shopName || order.shipperName) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {order.shopName && (
                      <div className="p-2.5 rounded-xl bg-white border border-gray-100">
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-gray-400 uppercase">
                          <Store size={11} /> Nhà vườn
                        </span>
                        <p className="font-bold text-[#1c2216] mt-0.5 leading-snug break-words">{order.shopName}</p>
                        {order.shopPhone && <p className="text-[11px] text-gray-500">{order.shopPhone}</p>}
                      </div>
                    )}
                    <div className="p-2.5 rounded-xl bg-white border border-gray-100">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-gray-400 uppercase">
                        <Truck size={11} /> Tài xế giao hàng
                      </span>
                      <p className="font-bold text-[#1c2216] mt-0.5 leading-snug break-words">
                        {order.shipperName || 'Chưa phân công tài xế'}
                      </p>
                    </div>
                  </div>
                )}

                {/* Danh sách sản phẩm trong đơn */}
                <div className="space-y-1.5">
                  <span className="text-[10px] font-bold text-[#326318] uppercase tracking-wider block">
                    Danh Sách Mặt Hàng Trong Đơn ({items.length})
                  </span>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto scrollbar-modal pr-0.5">
                    {items.map((it, idx) => {
                      const name = it.itemName || it.productName || it.mysteryBoxType || 'Nông sản'
                      const isReturned = Boolean(it.isRequestedReturn)
                      const lineSubtotal = Number(it.subtotal ?? Number(it.unitPrice || 0) * Number(it.quantity || 0))
                      return (
                        <div
                          key={it.orderDetailId || idx}
                          className={`flex items-center justify-between gap-2.5 p-2.5 rounded-xl border transition-colors ${
                            isReturned
                              ? 'bg-rose-50/70 border-rose-200'
                              : 'bg-neutral-50 border-neutral-100'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {it.imageUrl ? (
                              <img
                                src={it.imageUrl}
                                alt={name}
                                className={`size-10 rounded-lg object-cover border shrink-0 ${
                                  isReturned ? 'border-rose-300 opacity-90' : 'border-[#dbe6d4]'
                                }`}
                              />
                            ) : (
                              <div
                                className={`size-10 rounded-lg flex items-center justify-center shrink-0 ${
                                  isReturned ? 'bg-rose-100 text-rose-700' : 'bg-[#eef5ea] text-[#326318]'
                                }`}
                              >
                                <Package size={16} />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-[#1c2216] leading-snug break-words">{name}</span>
                                {isReturned && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-100 text-rose-700 border border-rose-300 shrink-0">
                                    <RotateCcw size={9} /> Đã hoàn trả
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-[#747e70] block whitespace-nowrap">
                                Số lượng: <strong className="text-[#1c2216]">{it.quantity}</strong> ×{' '}
                                {(it.unitPrice || 0).toLocaleString('vi-VN')}&nbsp;đ
                              </span>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <strong
                              className={`text-xs whitespace-nowrap block tabular-nums ${
                                isReturned ? 'line-through text-gray-400 font-medium' : 'text-[#1c2216]'
                              }`}
                            >
                              {lineSubtotal.toLocaleString('vi-VN')}&nbsp;đ
                            </strong>
                            {isReturned && (
                              <span className="text-[10px] font-bold text-rose-600 block">Đã hoàn tiền</span>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Chi tiết thanh toán đầy đủ: Tiền hàng + Phí vận chuyển - Giảm giá = Tổng thanh toán */}
                <div className="p-3.5 rounded-2xl bg-[#f4f8f0] border border-[#d6e5ce] space-y-1.5">
                  <span className="text-[10px] font-bold text-[#326318] uppercase tracking-wider block">
                    Chi Tiết Thanh Toán
                  </span>

                  <div className="flex justify-between items-center text-gray-600">
                    <span>Tiền hàng ({items.length} mặt hàng)</span>
                    <span className="font-bold text-[#1c2216] tabular-nums">
                      {itemsSubtotal.toLocaleString('vi-VN')}&nbsp;đ
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-gray-600">
                    <span>Phí vận chuyển</span>
                    <span className="font-bold text-[#1c2216] tabular-nums">
                      {shippingFee > 0 ? `+${shippingFee.toLocaleString('vi-VN')}\u00A0đ` : '0\u00A0đ'}
                    </span>
                  </div>

                  {voucherDiscount > 0 && (
                    <div className="flex justify-between items-center text-rose-600 font-semibold">
                      <span>Giảm giá voucher</span>
                      <span className="tabular-nums">-{voucherDiscount.toLocaleString('vi-VN')}&nbsp;đ</span>
                    </div>
                  )}

                  <div className="pt-2 mt-1 border-t border-[#d6e5ce] flex justify-between items-center">
                    <span className="font-bold text-[#1c2216]">Tổng khách thanh toán</span>
                    <strong className="text-sm sm:text-base font-black text-[#326318] tabular-nums">
                      {totalAmount.toLocaleString('vi-VN')}&nbsp;đ
                    </strong>
                  </div>

                  {refundAmount > 0 && (
                    <div className="mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 font-bold">
                          <RotateCcw size={12} className="text-amber-700" />
                          Đã hoàn trả cho khách
                        </span>
                        <strong className="font-black text-amber-800 tabular-nums">
                          {refundAmount.toLocaleString('vi-VN')}&nbsp;đ
                        </strong>
                      </div>
                      {order.refundReason && (
                        <p className="text-[11px] text-amber-800">{order.refundReason}</p>
                      )}
                    </div>
                  )}
                </div>
              </>
            )
          })() : (
            <div className="text-center py-8 text-xs text-rose-500 font-medium">
              Không thể tải thông tin đơn hàng này hoặc đơn đã bị hủy.
            </div>
          )}
        </div>

        {/* Footer cố định */}
        <div className="px-5 py-3 border-t border-[#f1f4ed] bg-[#fafcf9] text-right shrink-0">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            className="px-5 py-1.5 text-xs font-bold rounded-xl"
          >
            Đóng
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
