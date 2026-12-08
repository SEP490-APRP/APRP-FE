import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CreditCard,
  Flame,
  ChevronRight,
  XCircle,
  Clock,
  CheckCircle2,
  Truck,
  PackageCheck,
  AlertCircle,
  Scale,
  Eye,
  ListChecks,
  Phone,
  Warehouse,
} from 'lucide-react'
import { DamageClaimDialog } from './DamageClaimDialog'
import { Button } from '@/components/ui/Button'
import Modal from '@/components/ui/Modal'
import logoIcon from '@/assets/logo-icon.png'
import type { PreOrderResponse } from '@/services'
import { formatCrateBreakdown } from '@/features/campaign/crates'
import {
  buildPreOrderTimeline,
  PRE_ORDER_TAB_STATUSES,
  resolvePreOrderDisplay,
  type PreOrderSemanticTone,
} from '@/features/campaign/preOrderStatus'

export { PRE_ORDER_TAB_STATUSES }

const BADGE_CLS: Record<PreOrderSemanticTone, string> = {
  amber: 'bg-amber-50 text-amber-700 border-amber-300',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  sky: 'bg-sky-50 text-sky-700 border-sky-200',
  blue: 'bg-blue-50 text-blue-700 border-blue-200',
  rose: 'bg-rose-50 text-rose-700 border-rose-200',
  neutral: 'bg-neutral-100 text-neutral-600 border-neutral-200',
}

const CALLOUT_CLS: Record<PreOrderSemanticTone, { box: string; iconBg: string; title: string; desc: string }> = {
  amber: {
    box: 'bg-amber-50/80 border-amber-200',
    iconBg: 'bg-amber-500 text-white',
    title: 'text-amber-950',
    desc: 'text-amber-800',
  },
  emerald: {
    box: 'bg-[#f1f8ec] border-[#cfe6c4]',
    iconBg: 'bg-[#326318] text-white',
    title: 'text-[#1c2216]',
    desc: 'text-[#4a7c2f]',
  },
  sky: {
    box: 'bg-sky-50/80 border-sky-200',
    iconBg: 'bg-sky-600 text-white',
    title: 'text-sky-950',
    desc: 'text-sky-800',
  },
  blue: {
    box: 'bg-blue-50/80 border-blue-200',
    iconBg: 'bg-blue-600 text-white',
    title: 'text-blue-950',
    desc: 'text-blue-800',
  },
  rose: {
    box: 'bg-rose-50/80 border-rose-200',
    iconBg: 'bg-rose-600 text-white',
    title: 'text-rose-950',
    desc: 'text-rose-800',
  },
  neutral: {
    box: 'bg-neutral-50 border-neutral-200',
    iconBg: 'bg-neutral-600 text-white',
    title: 'text-ink',
    desc: 'text-ink-muted',
  },
}

const vnd = (n?: number | null) => `${Math.round(Number(n ?? 0)).toLocaleString('vi-VN')}đ`

function badgeIcon(code: string) {
  if (code === 'AWAITING_DEPOSIT') return <Clock size={13} className="animate-pulse" />
  if (code === 'IN_TRANSIT_TO_HUB' || code === 'OUT_FOR_DELIVERY' || code === 'SHIPPER_ASSIGNED') return <Truck size={13} />
  if (code === 'PACKED' || code === 'WAITING_TRUCK' || code === 'AT_HUB_CHECKING') return <PackageCheck size={13} />
  if (code === 'AT_HUB_ISSUE' || code === 'FAILED') return <AlertCircle size={13} />
  if (code === 'CANCELLED') return <XCircle size={13} />
  return <CheckCircle2 size={13} />
}

function calloutIcon(code: string) {
  if (code === 'IN_TRANSIT_TO_HUB' || code === 'OUT_FOR_DELIVERY' || code === 'SHIPPER_ASSIGNED') return <Truck size={16} />
  if (code === 'AT_HUB_CHECKING' || code === 'WAITING_SHIPPER') return <Warehouse size={16} />
  if (code === 'AT_HUB_ISSUE' || code === 'FAILED') return <AlertCircle size={16} />
  if (code === 'AWAITING_DEPOSIT') return <Clock size={16} />
  return <PackageCheck size={16} />
}

export const PreOrderCard: React.FC<{
  p: PreOrderResponse
  onCancel: (p: PreOrderResponse) => void
  cancelling: boolean
  /** Sau khi gửi báo hư: tải lại danh sách và báo cho người mua */
  onChanged?: (message: string) => void
}> = ({ p, onCancel, cancelling, onChanged }) => {
  const [claiming, setClaiming] = useState(false)
  const [viewingPod, setViewingPod] = useState(false)
  const [viewingTimeline, setViewingTimeline] = useState(false)

  // Báo hàng hư (không hoàn hàng): trong 24h sau khi nhận, chưa có yêu cầu đang chờ duyệt
  const claimOpen =
    p.status === 'DELIVERED' &&
    !!p.damageClaimDeadline &&
    Date.parse(p.damageClaimDeadline) > Date.now() &&
    p.damageClaimStatus !== 'PENDING'
  const damageRefund = Number(p.damageRefundTotal ?? 0)

  const display = resolvePreOrderDisplay(p)
  const calloutTheme = CALLOUT_CLS[display.tone]
  const unpaid = p.status === 'PENDING'
  const reduced = p.originalCrateQuantity != null && p.originalCrateQuantity > p.crateQuantity
  const refund =
    Number(p.shortfallRefundAmount ?? 0) > 0
      ? Number(p.shortfallRefundAmount ?? 0)
      : p.depositStatus === 'REFUNDED'
        ? Number(p.depositAmount ?? 0)
        : 0
  const remainingDue =
    p.status === 'DEPOSIT_PAID' ||
    p.status === 'PROCESSING' ||
    p.status === 'READY' ||
    p.status === 'SHIPPING'

  const timeline = buildPreOrderTimeline(p)
  const showCallout = p.status !== 'PENDING'

  return (
    <div
      className={`bg-white rounded-3xl border transition-all overflow-hidden ${
        unpaid ? 'border-amber-300 shadow-md ring-1 ring-amber-200' : 'border-line hover:border-neutral-300 shadow-sm'
      }`}
    >
      {/* Header: chiến dịch & trạng thái */}
      <div className="px-6 py-4 bg-orange-50/50 border-b border-line flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-white border border-orange-200 flex items-center justify-center text-orange-600 shrink-0">
            <Flame size={16} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-black uppercase tracking-wide px-2 py-0.5 rounded-full bg-orange-500 text-white">
                Chiến dịch
              </span>
              <Link
                to={`/chien-dich/${p.campaignId}`}
                className="font-bold text-ink text-sm hover:text-[#326318] hover:underline flex items-center gap-1 min-w-0"
              >
                <span className="truncate max-w-[260px] sm:max-w-[420px]">{p.campaignTitle}</span>
                <ChevronRight size={14} className="text-ink-muted shrink-0" />
              </Link>
            </div>
            <span className="text-xs text-ink-muted">
              Mã đặt trước: <span className="font-mono font-semibold text-ink">{p.code}</span>
              {p.createdAt && ` · ${new Date(p.createdAt).toLocaleString('vi-VN')}`}
            </span>
          </div>
        </div>
        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${BADGE_CLS[display.tone]}`}>
          {badgeIcon(display.code)}
          {display.badgeLabel}
        </span>
      </div>

      {/* Nội dung thùng */}
      <div className="p-6 flex items-center gap-4">
        <div className="w-16 h-16 rounded-xl border border-line bg-[#f7faf4] flex items-center justify-center shrink-0">
          <img src={logoIcon} alt="" className="w-10 h-10 object-contain" />
        </div>
        <div className="flex-1 min-w-0">
          <h4 className="font-semibold text-sm text-ink">
            {formatCrateBreakdown(p)}
            <span className="text-ink-muted font-normal"> · tổng {p.totalKg} kg</span>
          </h4>
          <p className="text-xs text-ink-muted mt-0.5">
            Đơn giá {vnd(p.unitPrice)}/kg ·{' '}
            {p.fulfillmentMethod === 'PICKUP'
              ? `tự đến lấy tại ${p.collectionSiteName || 'điểm tập kết'}`
              : `giao về ${p.shippingAddress || 'địa chỉ của bạn'} · phí giao ${Number(p.shippingFee ?? 0) > 0 ? vnd(p.shippingFee ?? 0) : 'miễn phí'}`}
          </p>
          {Number(p.shippingDiscountAmount ?? 0) > 0 && (
            <p className="mt-1.5 inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
              Gom đơn cùng phường: giảm {vnd(p.shippingDiscountAmount ?? 0)} phí giao
            </p>
          )}
          {reduced && (
            <p className="mt-1.5 inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
              {p.hubIssueNote
                ? `Điều chỉnh từ ${p.originalCrateQuantity} còn ${p.crateQuantity} thùng do thiếu / hư khi vận chuyển (${p.hubIssueNote}) · Đã hoàn ${vnd(p.shortfallRefundAmount ?? 0)} cọc vào ví`
                : `Giảm từ ${p.originalCrateQuantity} còn ${p.crateQuantity} thùng do nhà vườn thiếu hàng${Number(p.shortfallRefundAmount ?? 0) > 0 ? ` · Đã hoàn ${vnd(p.shortfallRefundAmount ?? 0)} cọc vào ví` : ''}`}
            </p>
          )}
        </div>
        <div className="text-right shrink-0">
          <p className="text-sm font-bold tabular-nums text-[#326318]">{vnd(p.totalAmount)}</p>
        </div>
      </div>

      {/* Tiến trình đa chặng (6 bước DELIVERY / 3 bước PICKUP) */}
      {display.stepIndex >= 0 && (
        <div className="px-6 pb-4">
          <ol className={`grid gap-1.5 ${display.steps.length === 3 ? 'grid-cols-3' : 'grid-cols-3 sm:grid-cols-6'}`}>
            {display.steps.map((label, i) => {
              const done = i <= display.stepIndex
              const current = i === display.stepIndex
              return (
                <li key={label} className="flex flex-col gap-1">
                  <span
                    className={`h-1.5 rounded-full transition-colors ${
                      current ? 'bg-[#326318]' : done ? 'bg-emerald-500' : 'bg-neutral-200'
                    }`}
                  />
                  <span className={`text-[11px] leading-tight ${current ? 'font-bold text-[#326318]' : done ? 'font-semibold text-emerald-800' : 'font-medium text-ink-muted'}`}>
                    {label}
                  </span>
                </li>
              )
            })}
          </ol>
        </div>
      )}

      {p.damageClaimStatus && (
        <p
          className={`mx-6 mb-4 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${
            p.damageClaimStatus === 'PENDING'
              ? 'bg-amber-50 text-amber-800'
              : p.damageClaimStatus === 'APPROVED'
                ? 'bg-emerald-50 text-emerald-800'
                : 'bg-rose-50 text-rose-700'
          }`}
        >
          <Scale size={14} />
          {p.damageClaimStatus === 'PENDING'
            ? `Đã báo hư ${p.damageClaimKg} kg · CapNong đang xem ảnh`
            : p.damageClaimStatus === 'APPROVED'
              ? `Báo hư được duyệt ${p.damageClaimKg} kg · đã hoàn ${vnd(damageRefund)} vào ví`
              : 'Báo hư gần nhất bị từ chối, xem lý do trong thông báo'}
        </p>
      )}

      {/* Khối thông báo trạng thái chi tiết (KHÔNG có nút Map, đồng bộ với badge) */}
      {showCallout && (
        <div className={`mx-6 mb-4 rounded-2xl border p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs ${calloutTheme.box}`}>
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${calloutTheme.iconBg}`}>
              {calloutIcon(display.code)}
            </div>
            <div className="min-w-0">
              <p className={`font-bold text-sm ${calloutTheme.title}`}>{display.calloutTitle}</p>
              <p className={`text-[11px] mt-0.5 leading-relaxed ${calloutTheme.desc}`}>{display.calloutDesc}</p>
              {(display.code === 'SHIPPER_ASSIGNED' || display.code === 'OUT_FOR_DELIVERY') && p.shipperPhone && (
                <a
                  href={`tel:${p.shipperPhone}`}
                  className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-white/90 border border-blue-200 px-2.5 py-1 text-[11px] font-bold text-blue-800 hover:bg-white"
                >
                  <Phone size={11} /> Gọi shipper {p.shipperPhone}
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Kết thúc giữ khối Callout thống nhất, không lặp lại dòng Lý do ở ngoài */}
      {!showCallout && (p.cancelReason || p.failReason) && (
        <p className="mx-6 mb-4 rounded-xl bg-neutral-50 border border-line px-3 py-2 text-xs text-ink-muted">
          Lý do: {p.cancelReason || p.failReason}
        </p>
      )}

      {/* Footer: tiền & hành động */}
      <div className="px-6 py-4 border-t border-line bg-neutral-50/40 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-ink-muted space-y-0.5 tabular-nums">
          <p>
            {unpaid ? 'Cần cọc' : 'Đã cọc'}: <span className="font-bold text-ink">{vnd(p.depositAmount)}</span>
            {remainingDue && (
              <>
                {' · '}Trả khi nhận: <span className="font-bold text-ink">{vnd(p.remainingAmount)}</span>
              </>
            )}
          </p>
          {refund > 0 && <p className="font-semibold text-rose-600">Đã hoàn {vnd(refund)} vào ví</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {timeline.length > 0 && (
            <Button
              variant="secondary"
              onClick={() => setViewingTimeline(true)}
              className="gap-1.5 px-3 py-2 text-xs rounded-xl text-[#326318] bg-[#f1f8ec] hover:bg-[#e3f1da] border-[#cfe6c4] cursor-pointer"
            >
              <ListChecks size={14} />
              Hành trình đơn hàng
            </Button>
          )}

          {/* Đã giao -> Xem ảnh bằng chứng giao hàng (PoD) nếu có */}
          {p.status === 'DELIVERED' && p.podImageUrl && (
            <Button
              variant="secondary"
              onClick={() => setViewingPod(true)}
              className="gap-1 px-3 py-2 text-xs rounded-xl text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border-emerald-300 cursor-pointer"
            >
              <Eye size={13} />
              Ảnh giao hàng
            </Button>
          )}

          {claimOpen && (
            <Button
              variant="secondary"
              onClick={() => setClaiming(true)}
              className="gap-1 px-3 py-2 text-xs rounded-xl text-amber-700 hover:bg-amber-50 border-amber-300 cursor-pointer"
            >
              <Scale size={14} />
              Báo hàng hư
            </Button>
          )}
          {unpaid && p.checkoutUrl && (
            <Button
              variant="primary"
              onClick={() => (window.location.href = p.checkoutUrl!)}
              className="gap-1.5 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-xl shadow-md shadow-amber-500/20"
            >
              <CreditCard size={14} />
              Thanh toán cọc
            </Button>
          )}
          {unpaid && (
            <Button
              variant="secondary"
              onClick={() => onCancel(p)}
              disabled={cancelling}
              className="gap-1 px-3 py-2 text-xs rounded-xl text-rose-600 hover:bg-rose-50 border-rose-200 cursor-pointer"
            >
              <XCircle size={14} />
              {cancelling ? 'Đang hủy...' : 'Hủy đơn'}
            </Button>
          )}
          <Link
            to={`/chien-dich/${p.campaignId}`}
            className="px-3 py-2 text-xs font-semibold rounded-xl text-ink-muted hover:text-ink hover:bg-neutral-100 transition-colors"
          >
            Xem chiến dịch
          </Link>
        </div>
      </div>

      {claiming && (
        <DamageClaimDialog
          p={p}
          onClose={() => setClaiming(false)}
          onDone={(msg) => {
            setClaiming(false)
            onChanged?.(msg)
          }}
        />
      )}

      {viewingPod && p.podImageUrl && (
        <Modal title="Ảnh xác nhận giao hàng (PoD)" onClose={() => setViewingPod(false)}>
          <div className="space-y-3 p-1">
            <p className="text-xs text-ink-muted">
              Ảnh do tài xế chụp xác nhận khi bàn giao nông sản chiến dịch đến bạn:
              {p.shippingAddress && <span className="block font-semibold text-ink mt-0.5">{p.shippingAddress}</span>}
            </p>
            <div className="rounded-2xl overflow-hidden border border-line bg-neutral-100 flex items-center justify-center max-h-[65vh]">
              <img src={p.podImageUrl} alt="Ảnh giao hàng" className="max-h-[60vh] w-auto object-contain rounded-xl" />
            </div>
            <div className="flex justify-end pt-2">
              <Button variant="secondary" onClick={() => setViewingPod(false)} className="rounded-xl text-xs">
                Đóng
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {viewingTimeline && (
        <Modal title={`Hành trình đơn ${p.code}`} onClose={() => setViewingTimeline(false)}>
          <div className="space-y-4 p-1">
            <div className={`rounded-2xl border p-3 ${calloutTheme.box}`}>
              <p className={`text-xs font-bold ${calloutTheme.title}`}>{display.badgeLabel}</p>
              <p className={`text-xs mt-0.5 ${calloutTheme.desc}`}>{display.calloutDesc}</p>
            </div>
            <ol className="space-y-3">
              {timeline.map((item, idx) => (
                <li key={item.key} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span
                      className={`mt-1 h-2.5 w-2.5 rounded-full ${
                        idx === 0 ? 'bg-[#326318] ring-4 ring-[#e3f1da]' : 'bg-neutral-300'
                      }`}
                    />
                    {idx < timeline.length - 1 && <span className="my-1 w-0.5 flex-1 bg-line" />}
                  </div>
                  <div className="pb-2 min-w-0 flex-1">
                    <p className={`text-xs font-bold ${idx === 0 ? 'text-[#326318]' : 'text-ink'}`}>{item.title}</p>
                    {item.desc && <p className="text-xs text-ink-muted mt-0.5">{item.desc}</p>}
                    <p className="text-[11px] text-ink-subtle mt-0.5 tabular-nums">
                      {new Date(item.at).toLocaleString('vi-VN')}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="flex justify-end pt-1">
              <Button variant="secondary" onClick={() => setViewingTimeline(false)} className="rounded-xl text-xs">
                Đóng
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
