import { Fragment, useMemo, type ReactNode } from 'react'
import { AlertTriangle, BadgeCheck, CheckCircle2, ChevronRight, ClipboardList, Package, ShoppingBag, Sprout, Truck, Undo2, Wallet, Warehouse } from 'lucide-react'
import type { CampaignResponse, FarmRegistrationResponse, PreOrderResponse } from '@/services'
import { formatKg, formatVnd } from '@/features/campaign/utils'
import CampaignSection, { ProgressBar } from './CampaignSection'

const ymd = (v?: string | null) => (v ? v.slice(0, 10) : null)
const fmtDay = (v?: string | null) => (v ? new Date(`${v.slice(0, 10)}T00:00:00`).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }) : '—')
const daysBetween = (from: string, to: string) => Math.round((new Date(`${to}T00:00:00`).getTime() - new Date(`${from}T00:00:00`).getTime()) / 86_400_000)

/** Các chặng của đơn đặt trước theo thứ tự đi từ điểm tập kết tới người mua */
const STAGES = [
  { status: 'DEPOSIT_PAID', label: 'Chờ gói', Icon: ClipboardList },
  { status: 'PROCESSING', label: 'Đã gói', Icon: Package },
  { status: 'READY', label: 'Tại hub', Icon: Warehouse },
  { status: 'SHIPPING', label: 'Đang giao', Icon: Truck },
  { status: 'DELIVERED', label: 'Đã giao', Icon: CheckCircle2 },
] as const

/**
 * Tiến độ giao hàng bằng hình: đơn đang ở chặng nào, đã giải cứu được bao nhiêu so với mục tiêu, tiền và mốc ngày.
 * Chiến dịch hoàn tất thì là kết quả cuối.
 */
export default function CampaignResultPanel({ c, orders, regs }: { c: CampaignResponse; orders: PreOrderResponse[]; regs: FarmRegistrationResponse[] }) {
  const done = c.status === 'COMPLETED'
  const s = useMemo(() => {
    const approved = regs.filter((r) => r.status === 'APPROVED')
    // Đã chốt xe mà hàng chưa tới hub thì vẫn tính ở chặng "Đã gói"
    const stageOf = (o: PreOrderResponse) =>
      o.status === 'READY' && (o.hubStage === 'AT_SITE' || o.hubStage === 'ON_THE_WAY') ? 'PROCESSING' : o.status
    const of = (status: string) => orders.filter((o) => stageOf(o) === status)
    const sum = (xs: PreOrderResponse[], f: (o: PreOrderResponse) => number) => xs.reduce((n, o) => n + f(o), 0)
    const delivered = of('DELIVERED')
    const cancelled = of('CANCELLED').length

    // Tổng hợp các đơn có sự cố: thiếu/hư tại hub, giảm thùng, giao thất bại, huỷ đơn, khách báo hư
    type IssueLog = {
      id: number
      code: string
      hubName: string
      recipient: string
      tag: string
      tagCls: string
      detail: string
      refund: number
      lostKg: number
    }
    const issueLogs: IssueLog[] = []
    for (const o of orders) {
      const hub = o.hubName || 'Điểm tập kết'
      const recipient = o.recipientName || o.buyerName || 'Khách hàng'
      const orig = o.originalCrateQuantity
      const reducedCrates = orig != null && orig > o.crateQuantity ? orig - o.crateQuantity : 0
      const activeIssue = o.hubIssueCrates ?? 0

      if (o.status === 'FAILED') {
        issueLogs.push({
          id: o.preOrderId,
          code: o.code,
          hubName: hub,
          recipient,
          tag: 'Giao thất bại',
          tagCls: 'bg-red-100 text-red-700',
          detail: `${o.crateQuantity} thùng (${formatKg(o.totalKg)})${o.failReason ? ` · Lý do: ${o.failReason}` : ''}${o.shipperName ? ` · Shipper: ${o.shipperName}` : ''}`,
          refund: Number(o.shortfallRefundAmount ?? 0),
          lostKg: Number(o.totalKg ?? 0),
        })
      } else if (o.status === 'CANCELLED') {
        const lostKg = orig != null ? orig * o.crateKg : Number(o.totalKg ?? 0)
        issueLogs.push({
          id: o.preOrderId,
          code: o.code,
          hubName: hub,
          recipient,
          tag: 'Đã huỷ / Hoàn cọc',
          tagCls: 'bg-gray-100 text-gray-700',
          detail: `${orig ?? o.crateQuantity} thùng (${formatKg(lostKg)})${o.cancelReason ? ` · ${o.cancelReason}` : ''}`,
          refund: Number(o.shortfallRefundAmount ?? 0),
          lostKg,
        })
      } else if (activeIssue > 0 || o.hubIssueNote || reducedCrates > 0) {
        const crates = reducedCrates > 0 ? reducedCrates : activeIssue
        const lostKg = crates * o.crateKg
        const settled = reducedCrates > 0 || !!o.hubReceivedAt
        issueLogs.push({
          id: o.preOrderId,
          code: o.code,
          hubName: hub,
          recipient,
          tag: settled ? 'Giao thiếu / đã chốt' : 'Báo thiếu / hư tại hub',
          tagCls: settled ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-700',
          detail: `${crates > 0 ? `Thiếu/hư ${crates} thùng (${formatKg(lostKg)})` : 'Có ghi chú sự cố'}${o.hubIssueNote ? ` · Lý do: ${o.hubIssueNote}` : ''}`,
          refund: Number(o.shortfallRefundAmount ?? 0),
          lostKg,
        })
      } else if (Number(o.damageRefundTotal ?? 0) > 0 || Number(o.damageClaimKg ?? 0) > 0) {
        const lostKg = Number(o.damageClaimKg ?? 0)
        issueLogs.push({
          id: o.preOrderId,
          code: o.code,
          hubName: hub,
          recipient,
          tag: 'Khách báo hư',
          tagCls: 'bg-amber-100 text-amber-800',
          detail: `Hư ${formatKg(lostKg)}`,
          refund: Number(o.damageRefundTotal ?? 0),
          lostKg,
        })
      }
    }
    const returnedKg = issueLogs.reduce((n, l) => n + l.lostKg, 0)

    return {
      stages: STAGES.map((st) => {
        const list = of(st.status)
        return { ...st, count: list.length, kg: sum(list, (o) => Number(o.totalKg ?? 0)) }
      }),
      rescuedKg: sum(delivered, (o) => Number(o.totalKg ?? 0)),
      rescuedValue: sum(delivered, (o) => Number(o.totalAmount ?? 0)),
      depositCollected: sum(orders.filter((o) => o.status !== 'PENDING' && o.status !== 'CANCELLED'), (o) => Number(o.depositAmount ?? 0)),
      delivered: delivered.length,
      failed: of('FAILED').length,
      cancelled,
      total: orders.length - cancelled,
      refunded: sum(orders, (o) => Number(o.shortfallRefundAmount ?? 0) + Number(o.damageRefundTotal ?? 0)),
      payout: approved.reduce((n, r) => n + Number(r.payoutAmount ?? 0), 0),
      issueLogs,
      returnedKg,
      lastDelivered: delivered.map((o) => ymd(o.deliveredAt)).filter((d): d is string => !!d).sort().pop() ?? null,
    }
  }, [orders, regs])

  const target = Number(c.targetVolumeKg ?? 0)
  const pct = target > 0 ? Math.min(100, (s.rescuedKg / target) * 100) : 0
  const finish = ymd(c.finishDate)
  const lateDays = finish && s.lastDelivered ? daysBetween(finish, s.lastDelivered) : null
  const allDelivered = s.total > 0 && s.delivered === s.total

  return (
    <CampaignSection
      icon={done ? <BadgeCheck size={20} /> : <Truck size={20} />}
      title={done ? 'Kết quả chiến dịch' : 'Tiến độ giao hàng'}
      badge={`Đã giao ${s.delivered}/${s.total} đơn`}
      badgeTone={s.failed > 0 || (lateDays ?? 0) > 0 ? 'amber' : allDelivered ? 'green' : 'gray'}
    >
      <div className="flex flex-col gap-5 pt-4">
        {/* Đơn đang ở chặng nào */}
        <ol className="flex items-stretch gap-1 overflow-x-auto" aria-label="Số đơn theo chặng">
          {s.stages.map((st, i) => {
            const active = st.count > 0
            return (
              <Fragment key={st.status}>
                {i > 0 && <li aria-hidden="true" className="flex items-center text-gray-300"><ChevronRight size={16} /></li>}
                <li className={`flex min-w-[88px] flex-1 flex-col items-center gap-1 rounded-2xl px-2 py-3 ${active ? 'bg-[#eef6e7]' : 'bg-gray-50'}`}>
                  <span className={`flex h-10 w-10 items-center justify-center rounded-full ${active ? 'bg-[#326318] text-white' : 'bg-white text-gray-300'}`}>
                    <st.Icon size={18} />
                  </span>
                  <span className={`text-2xl font-black leading-none tabular-nums ${active ? 'text-gray-900' : 'text-gray-300'}`}>{st.count}</span>
                  <span className={`whitespace-nowrap text-xs font-bold ${active ? 'text-[#326318]' : 'text-gray-400'}`}>{st.label}</span>
                  <span className="text-[11px] tabular-nums text-gray-500">{active ? formatKg(st.kg) : ' '}</span>
                </li>
              </Fragment>
            )
          })}
        </ol>

        {(s.failed > 0 || s.cancelled > 0) && (
          <div className="flex flex-wrap gap-2 text-xs font-bold">
            {s.failed > 0 && <span className="rounded-full bg-red-100 px-3 py-1 text-red-700">{s.failed} đơn thất bại</span>}
            {s.cancelled > 0 && <span className="rounded-full bg-gray-100 px-3 py-1 text-gray-600">{s.cancelled} đơn đã huỷ</span>}
          </div>
        )}

        {/* Giải cứu so với mục tiêu */}
        <div className="flex flex-col gap-2">
          <div className="flex items-end justify-between gap-3">
            <p className="flex items-center gap-1.5 text-sm font-bold text-gray-600"><Sprout size={16} className="text-[#326318]" /> Đã giải cứu</p>
            <p className="tabular-nums">
              <span className="text-2xl font-black text-[#326318]">{formatKg(s.rescuedKg)}</span>
              <span className="text-sm font-bold text-gray-400"> / {formatKg(target)}</span>
            </p>
          </div>
          <ProgressBar percent={pct} />
        </div>

        {/* Tiền */}
        <div className="grid gap-3 sm:grid-cols-3">
          <Money icon={<ShoppingBag size={18} />} label="Hàng đã giao" value={formatVnd(s.rescuedValue)} tone="bg-[#eef6e7] text-[#326318]" />
          <Money icon={<Wallet size={18} />} label="Tiền cọc đã thu" value={formatVnd(s.depositCollected)} tone="bg-amber-50 text-amber-700" />
          <Money icon={<Undo2 size={18} />} label="Hoàn tiền người mua" value={formatVnd(s.refunded)} tone="bg-sky-50 text-sky-700" />
        </div>

        {/* Mốc ngày */}
        <ol className="grid grid-cols-3 rounded-2xl border border-gray-100 py-3" aria-label="Mốc ngày">
          <Milestone label="Đóng tập kết" value={fmtDay(c.endDate)} reached={!!c.endDate && new Date(`${c.endDate.slice(0, 10)}T23:59:59`).getTime() <= Date.now()} />
          <Milestone label="Kết thúc chiến dịch" value={done && c.completedAt ? fmtDay(c.completedAt) : 'Chờ hoàn tất'} reached={done} />
          <Milestone
            label={lateDays == null ? 'Giao xong' : lateDays > 0 ? `Trễ ${lateDays} ngày` : lateDays < 0 ? `Sớm ${-lateDays} ngày` : 'Đúng hạn'}
            value={allDelivered ? fmtDay(s.lastDelivered) : '—'}
            reached={allDelivered}
            late={(lateDays ?? 0) > 0}
          />
        </ol>

        {/* Nhật ký sự cố / giao thiếu tại Hub */}
        <div className="rounded-2xl border border-gray-100 bg-gray-50/70 p-4">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-gray-600">
              <AlertTriangle size={14} className="text-amber-600" />
              Nhật ký giao thiếu / hư / hoàn hàng ({s.issueLogs.length})
            </h4>
          </div>
          {s.issueLogs.length === 0 ? (
            <p className="text-xs text-gray-500">Chưa có đơn nào bị thiếu, hư hỏng hoặc giao thất bại.</p>
          ) : (
            <ul className="divide-y divide-gray-200/70">
              {s.issueLogs.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-black text-gray-900">{l.code}</span>
                      <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-bold text-[#326318] border border-gray-200">{l.hubName}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${l.tagCls}`}>{l.tag}</span>
                    </div>
                    <p className="mt-1 text-gray-600">
                      <b>{l.recipient}</b> · {l.detail}
                    </p>
                  </div>
                  {l.refund > 0 && (
                    <span className="shrink-0 rounded-lg bg-sky-50 px-2.5 py-1 font-bold text-sky-800">
                      Hoàn {formatVnd(l.refund)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </CampaignSection>
  )
}

function Money({ icon, label, value, tone }: { icon: ReactNode; label: string; value: string; tone: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-gray-100 p-3">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone}`}>{icon}</span>
      <div className="min-w-0">
        <p className="text-xs font-bold text-gray-500">{label}</p>
        <p className="truncate text-lg font-black tabular-nums text-gray-900">{value}</p>
      </div>
    </div>
  )
}

function Milestone({ label, value, reached, late }: { label: string; value: string; reached: boolean; late?: boolean }) {
  const dot = late ? 'border-red-600 bg-red-600' : reached ? 'border-[#326318] bg-[#326318]' : 'border-gray-300 bg-white'
  return (
    <li className="relative flex flex-col items-center gap-1 before:absolute before:left-0 before:right-0 before:top-[7px] before:h-0.5 before:bg-gray-200 first:before:left-1/2 last:before:right-1/2">
      <span className={`relative h-4 w-4 rounded-full border-2 ${dot}`} />
      <span className="text-base font-black tabular-nums text-gray-900">{value}</span>
      <span className={`text-center text-xs font-bold ${late ? 'text-red-600' : 'text-gray-500'}`}>{label}</span>
    </li>
  )
}
