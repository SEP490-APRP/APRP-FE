import { CheckCircle2, Loader2 } from 'lucide-react'
import { formatBackendDate, formatVnd, type OrderSettlementResponse } from '@/services/wallet.service'
import { useOrderSettlement, useSettleOrder } from '../hooks/useWalletQueries'
import { globalShowAlert, globalShowConfirm } from '@/components/common/Popup'
import { getErrorMessage } from '@/utils'

interface OrderSettlementCardProps {
  orderId: number
  /** Ẩn phần của sàn (ví dụ khi Shop xem) */
  viewer?: 'SHOP' | 'SHIPPER' | 'ADMIN'
}

const pct = (rate: number) => `${Math.round(rate * 1000) / 10}%`

function Row({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: 'minus' | 'plus' }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <span className={`text-xs ${strong ? 'font-bold text-[#1c2216]' : 'text-[#6e7767]'}`}>{label}</span>
      <span
        className={`text-xs ${strong ? 'font-black' : 'font-semibold'} ${
          tone === 'minus' ? 'text-[#c5221f]' : tone === 'plus' ? 'text-[#326318]' : 'text-[#1c2216]'
        }`}
      >
        {value}
      </span>
    </div>
  )
}

function Body({ s, viewer }: { s: OrderSettlementResponse; viewer: 'SHOP' | 'SHIPPER' | 'ADMIN' }) {
  const settleOrder = useSettleOrder()
  const showShop = viewer !== 'SHIPPER'
  const showShipper = viewer !== 'SHOP'
  const canAdminSettle =
    viewer === 'ADMIN' &&
    !s.settled &&
    (s.orderStatus === 'COMPLETED' || s.orderStatus === 'REFUNDED')

  const handleSettle = async () => {
    if (
      !(await globalShowConfirm(
        'Quyết toán đơn hàng',
        `Xác nhận quyết toán và giải ngân tiền tạm giữ của đơn #${s.orderId} về ví chính ngay bây giờ?`,
      ))
    ) {
      return
    }
    try {
      await settleOrder.mutateAsync(s.orderId)
      globalShowAlert(`Đã quyết toán xong đơn #${s.orderId}`, 'Thành công', 'success')
    } catch (err) {
      globalShowAlert(getErrorMessage(err, 'Không thể quyết toán đơn này (có thể còn khiếu nại đang mở)'), 'Lỗi', 'error')
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-black text-[#1c2216]">Chia tiền đơn #{s.orderId}</h4>
        <span
          className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
            s.settled ? 'bg-[#eaf5e1] text-[#326318]' : 'bg-amber-50 text-amber-700'
          }`}
        >
          {s.settled ? `Đã quyết toán · ${formatBackendDate(s.settledAt)}` : 'Dự kiến (về ví khi hoàn tất đơn)'}
        </span>
      </div>

      {showShop && (
        <div className="rounded-2xl border border-[#e8ece3] p-3">
          <Row label="Tiền hàng" value={formatVnd(s.goodsAmount)} />
          {s.shopVoucherDiscount > 0 && (
            <Row label="Mã giảm giá của cửa hàng (cửa hàng chịu)" value={formatVnd(-s.shopVoucherDiscount)} tone="minus" />
          )}
          {s.platformVoucherDiscount > 0 && (
            <Row label="Mã giảm giá sàn (sàn bù, cửa hàng không mất)" value={formatVnd(s.platformVoucherDiscount)} />
          )}
          <Row label={`Phí dịch vụ nông dân ${pct(s.farmerFeeRate)}`} value={formatVnd(-s.farmerFee)} tone="minus" />
          <Row label="Shop nhận" value={formatVnd(s.shopReceive)} strong tone="plus" />
        </div>
      )}

      {showShipper && (
        <div className="rounded-2xl border border-[#e8ece3] p-3">
          <Row label="Cước giao hàng" value={formatVnd(s.shippingFee)} />
          {s.platformFreeshipDiscount > 0 && (
            <Row label="Giảm phí ship sàn (sàn bù cho shipper)" value={formatVnd(s.platformFreeshipDiscount)} />
          )}
          <Row label={`Phí dịch vụ giao hàng ${pct(s.shipperFeeRate)}`} value={formatVnd(-s.shipperFee)} tone="minus" />
          <Row
            label={s.shipper?.name ? `Shipper nhận (${s.shipper.name})` : 'Shipper nhận'}
            value={formatVnd(s.shipperReceive)}
            strong
            tone="plus"
          />
          {s.paymentMethod === 'COD' && s.codAmount != null && (
            <Row
              label={s.codSettled ? 'Tiền mặt COD đã nộp về sàn' : 'Tiền mặt COD shipper đang giữ'}
              value={formatVnd(s.codAmount)}
            />
          )}
        </div>
      )}

      {viewer === 'ADMIN' && (
        <div className="rounded-2xl bg-[#f6f8f3] p-3">
          <Row label="Khách trả" value={formatVnd(s.buyerPaid)} />
          <Row
            label={s.platformReceive < 0 ? 'Sàn bù cước hoàn cho Shipper' : 'Sàn nhận'}
            value={formatVnd(s.platformReceive)}
            strong
            tone={s.platformReceive < 0 ? 'minus' : 'plus'}
          />
          {s.refundAmount ? (
            <Row label={`Cần hoàn cho khách${s.refundReason ? `: ${s.refundReason}` : ''}`} value={formatVnd(s.refundAmount)} tone="minus" />
          ) : null}
        </div>
      )}

      {canAdminSettle && (
        <button
          type="button"
          disabled={settleOrder.isPending}
          onClick={() => void handleSettle()}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#326318] hover:bg-[#254b12] px-4 py-2 text-xs font-bold text-white shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
        >
          {settleOrder.isPending ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <CheckCircle2 size={14} />
          )}
          <span>{settleOrder.isPending ? 'Đang quyết toán...' : 'Quyết toán & giải ngân ngay'}</span>
        </button>
      )}
    </div>
  )
}

/** Bảng chia tiền 1 đơn: tiền hàng, voucher, phí dịch vụ, tiền Shop / Shipper / Sàn nhận */
export function OrderSettlementCard({ orderId, viewer = 'SHOP' }: OrderSettlementCardProps) {
  const { data, isLoading, error } = useOrderSettlement(orderId)
  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-xs text-[#6e7767] py-3">
        <Loader2 size={14} className="animate-spin" /> Đang tính tiền chia...
      </div>
    )
  }
  if (error || !data) {
    return <p className="text-xs text-[#858f7e] py-2">Chưa xem được bảng chia tiền của đơn này.</p>
  }
  return <Body s={data} viewer={viewer} />
}
