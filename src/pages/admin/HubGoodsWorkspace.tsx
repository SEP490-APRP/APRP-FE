import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { QRCodeSVG } from 'qrcode.react'
import {
  AlertTriangle,
  Check,
  CheckCheck,
  Download,
  ExternalLink,
  Loader2,
  Phone,
  ScanLine,
  Truck,
  Warehouse,
  X,
} from 'lucide-react'
import { adminCampaignService, adminHubService, type DeliveryHub, type PreOrderResponse } from '@/services'
import { ClaimCard } from './CampaignDamageClaims'
import { downloadLabelsPdf, isPackageToken, savedWebUrl, toLabels, traceUrl } from '@/features/campaign/packageLabels'
import { formatCrateBreakdown } from '@/features/campaign/crates'
import { formatKg, formatVnd, readyLabel } from '@/features/campaign/utils'
import { hubStateOf, matchesOrder, type HubState } from '@/features/campaign/hubGoods'
import { globalShowConfirm } from '@/components/common/Popup'
import { CustomSelect } from '@/components/common/CustomSelect'
import { HubTripTrackingModal } from '@/components/map/HubTripTrackingModal'
import { useAuth } from '@/stores'
import { getErrorMessage } from '@/utils'

const STATES: { id: HubState; label: string; shortLabel: string; chip: string; dot: string }[] = [
  { id: 'issue', label: 'Chờ đối chất', shortLabel: 'Đối chất', chip: 'bg-red-100 text-red-700', dot: 'bg-red-500' },
  { id: 'unconfirmed', label: 'Chờ xác nhận', shortLabel: 'Chờ nhận', chip: 'bg-amber-100 text-amber-800', dot: 'bg-amber-500' },
  { id: 'atHub', label: 'Đã nhận, chờ lấy', shortLabel: 'Chờ shipper', chip: 'bg-emerald-100 text-emerald-800', dot: 'bg-emerald-600' },
  { id: 'onTheWay', label: 'Chưa tới hub', shortLabel: 'Đang ra hub', chip: 'bg-gray-100 text-gray-700', dot: 'bg-gray-400' },
  { id: 'delivering', label: 'Đang giao', shortLabel: 'Đang giao', chip: 'bg-blue-100 text-blue-800', dot: 'bg-blue-500' },
  { id: 'delivered', label: 'Đã giao', shortLabel: 'Đã giao', chip: 'bg-emerald-100 text-emerald-800', dot: 'bg-emerald-500' },
  { id: 'failed', label: 'Giao thất bại', shortLabel: 'Thất bại', chip: 'bg-red-100 text-red-700', dot: 'bg-rose-500' },
]

const fmtTime = (v?: string | null) =>
  v ? new Date(v).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : ''

type WorkspaceTab = HubState | 'claims'

export interface HubGoodsWorkspaceProps {
  hub: DeliveryHub
  initialState?: HubState | null
  variant: 'inline' | 'modal'
  onClose?: () => void
}

/**
 * Màn hình vận hành hàng tại một Hub (dùng chung cho 2 chế độ):
 * - inline: nhúng thẳng trên trang /admin/hubs của Quản lý Hub (mobile-first, không cần bấm qua popup).
 * - modal: mở trong HubGoodsDialog cho Admin tổng khi cần trực hộ / đối chất từ danh sách nhiều Hub.
 */
export default function HubGoodsWorkspace({
  hub,
  initialState,
  variant,
  onClose,
}: HubGoodsWorkspaceProps) {
  const qc = useQueryClient()
  const { user } = useAuth()
  const isHubAdmin = user?.role === 'admin' && user.managedHubId != null
  const [searchParams, setSearchParams] = useSearchParams()
  const [trackingTripId, setTrackingTripId] = useState<number | null>(null)
  const [rejectingReturnId, setRejectingReturnId] = useState<number | null>(null)
  const [rejectReturnNote, setRejectReturnNote] = useState('')

  const orders = useQuery({
    queryKey: ['admin-hubs', 'orders', hub.hubId],
    queryFn: () => adminHubService.orders(hub.hubId),
    refetchInterval: 30_000,
  })
  const incomingTripsQ = useQuery({
    queryKey: ['hub-incoming-trips', hub.hubId],
    queryFn: () => adminHubService.incomingTrips(hub.hubId),
    enabled: isHubAdmin,
    refetchInterval: 30_000,
  })
  const damageClaimsQ = useQuery({
    queryKey: ['admin-damage-claims'],
    queryFn: adminCampaignService.allDamageClaims,
    refetchInterval: 30_000,
  })

  const [picked, setPicked] = useState<WorkspaceTab | null>(initialState ?? null)

  useEffect(() => {
    const raw = searchParams.get('trackTripId')
    if (isHubAdmin && raw && /^\d+$/.test(raw)) {
      setTrackingTripId(Number(raw))
    }
    const st = searchParams.get('state')
    if (st === 'unconfirmed' || st === 'issue' || st === 'delivering' || st === 'delivered' || st === 'failed') {
      setPicked(st)
      const next = new URLSearchParams(searchParams)
      next.delete('state')
      setSearchParams(next, { replace: true })
    }
  }, [isHubAdmin, searchParams])
  const [search, setSearch] = useState('')
  const [zoom, setZoom] = useState<PreOrderResponse | null>(null)
  /** Đơn đang mở ô báo thiếu / hư */
  const [reporting, setReporting] = useState<number | null>(null)
  const [issueCrates, setIssueCrates] = useState(1)
  const [issueNote, setIssueNote] = useState('')
  const [printing, setPrinting] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const scanInputRef = useRef<HTMLInputElement>(null)
  const webUrl = savedWebUrl()

  // Chỉ auto-focus ô quét mã trên thiết bị có chuột/bàn phím cứng (không tự bật bàn phím ảo che màn điện thoại)
  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches) {
      scanInputRef.current?.focus()
    }
  }, [hub.hubId])

  useEffect(() => {
    if (!zoom) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setZoom(null)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [zoom])

  const [qrDamage, setQrDamage] = useState<{
    order: PreOrderResponse
    code: string
    issue: number
    issueKg: number
    unitPrice: number
    amount: number
    note: string
  } | null>(null)
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['admin-hubs'] })
    void qc.invalidateQueries({ queryKey: ['hub-incoming-trips'] })
  }
  const fail = (e: unknown, text: string) => {
    refresh()
    setMessage({ ok: false, text: getErrorMessage(e, text) })
  }
  const receive = useMutation({
    mutationFn: (list: PreOrderResponse[]) => adminHubService.receive(hub.hubId, list.map((o) => o.preOrderId)),
    onSuccess: (_n, list) => {
      refresh()
      setMessage({
        ok: true,
        text: list.length === 1 ? `Đã nhận đơn ${list[0].code} (${list[0].recipientName}).` : `Đã nhận ${list.length} đơn.`,
      })
    },
    onError: (e) => fail(e, 'Không xác nhận được.'),
  })
  const report = useMutation({
    mutationFn: (o: PreOrderResponse) =>
      adminHubService.reportIssue(hub.hubId, o.preOrderId, { crates: issueCrates, note: issueNote.trim() }),
    onSuccess: (_r, o) => {
      setReporting(null)
      refresh()
      setMessage({ ok: true, text: `Đã báo thiếu / hư đơn ${o.code} cho tài xế.` })
    },
    onError: (e) => fail(e, 'Không gửi được báo thiếu / hư.'),
  })
  const confirmIssue = useMutation({
    mutationFn: ({ o, settlementMethod }: { o: PreOrderResponse; settlementMethod: 'WALLET' | 'QR_TRANSFER' }) =>
      adminHubService.confirmIssue(hub.hubId, o.preOrderId, settlementMethod),
    onSuccess: (_r, { o, settlementMethod }) => {
      setQrDamage(null)
      refresh()
      const intact = Math.max(0, o.crateQuantity - (o.hubIssueCrates ?? 0))
      const via = settlementMethod === 'QR_TRANSFER' ? ' (đã thu tiền tài xế qua QR)' : ' (đã trừ ví tài xế)'
      setMessage({
        ok: true,
        text:
          intact === 0
            ? `Đã huỷ đơn ${o.code} do hư hỏng toàn bộ${via} và hoàn 100% tiền cọc cho khách.`
            : `Đã chốt nhận ${intact} thùng cho đơn ${o.code} (trừ ${o.hubIssueCrates} thùng hư/thiếu)${via} và hoàn cọc dư cho khách.`,
      })
    },
    onError: (e) => fail(e, 'Không chốt nhận được đơn có sự cố.'),
  })
  const clearIssue = useMutation({
    mutationFn: (o: PreOrderResponse) => adminHubService.clearIssue(hub.hubId, o.preOrderId),
    onSuccess: (_r, o) => {
      refresh()
      setMessage({ ok: true, text: `Đã huỷ báo thiếu / hư cho đơn ${o.code}.` })
    },
    onError: (e) => fail(e, 'Không huỷ được báo thiếu / hư.'),
  })
  const confirmReturn = useMutation({
    mutationFn: (o: PreOrderResponse) => adminHubService.confirmFailedReturn(hub.hubId, o.preOrderId),
    onSuccess: (_r, o) => {
      refresh()
      setMessage({ ok: true, text: `Đã nhận lại hàng hoàn đơn ${o.code}, nhả COD shipper và hoàn 100% cọc cho khách.` })
    },
    onError: (e) => fail(e, 'Không xác nhận được hàng hoàn về hub.'),
  })
  const rejectReturn = useMutation({
    mutationFn: ({ o, note }: { o: PreOrderResponse; note: string }) =>
      adminHubService.rejectFailedReturn(hub.hubId, o.preOrderId, note),
    onSuccess: (_r, { o }) => {
      setRejectingReturnId(null)
      setRejectReturnNote('')
      refresh()
      setMessage({ ok: true, text: `Đã từ chối xác nhận hàng hoàn đơn ${o.code} và báo lại cho shipper.` })
    },
    onError: (e) => fail(e, 'Không từ chối được hàng hoàn.'),
  })

  const all = orders.data ?? []
  const hubClaims = (damageClaimsQ.data ?? []).filter((c) => c.hubId === hub.hubId || (isHubAdmin && c.hubId == null))
  const pendingClaims = hubClaims.filter((c) => c.status === 'PENDING')
  const of = (s: HubState) => all.filter((o) => hubStateOf(o) === s)
  const state: WorkspaceTab = picked ?? STATES.find((s) => of(s.id).length > 0)?.id ?? (pendingClaims.length > 0 ? 'claims' : 'unconfirmed')
  const isClaimsTab = !search.trim() && state === 'claims'
  // Đang tìm thì tìm trên mọi trạng thái
  const list = search.trim() ? all.filter((o) => matchesOrder(o, search)) : state === 'claims' ? [] : of(state)
  const issues = of('issue')
  const clean = of('unconfirmed')
  const kg = (xs: PreOrderResponse[]) => xs.reduce((s, o) => s + Number(o.totalKg ?? 0), 0)

  // Máy quét gõ mã rồi Enter: khớp đúng một đơn đang chờ thì xác nhận đã nhận
  const scan = () => {
    if (!search.trim()) return
    const found = all.filter((o) => matchesOrder(o, search))
    if (found.length !== 1) {
      setMessage({
        ok: false,
        text:
          found.length === 0
            ? 'Không có đơn nào ở hub này khớp mã vừa quét.'
            : `Có ${found.length} đơn khớp, bấm Đã nhận ở đúng đơn.`,
      })
      return
    }
    const o = found[0]
    const s = hubStateOf(o)
    setSearch('')
    setPicked(s)
    if (s === 'issue') {
      setMessage({
        ok: false,
        text: `Đơn ${o.code} đang báo thiếu / hư ở mục "Chờ đối chất". Kiểm tra và bấm chốt hoặc xác nhận bù đủ trên thẻ.`,
      })
    } else if (s !== 'unconfirmed') {
      setMessage({ ok: false, text: `Đơn ${o.code} đang ở mục "${STATES.find((x) => x.id === s)!.label}".` })
    } else {
      receive.mutate([o])
    }
  }

  const receiveAll = async () => {
    const agreed = await globalShowConfirm('Xác nhận đã nhận đủ?', 'Shipper sẽ thấy và nhận được các đơn này.', {
      confirmText: 'Đã nhận đủ',
      details: [
        `${clean.length} đơn · ${clean.reduce((s, o) => s + o.crateQuantity, 0)} thùng · ${formatKg(kg(clean))}`,
        ...(issues.length > 0 ? [`${issues.length} đơn đang báo thiếu / hư (Chờ đối chất) được giữ lại`] : []),
      ],
    })
    if (agreed) receive.mutate(clean)
  }

  const print = async (xs: PreOrderResponse[], name: string) => {
    setPrinting(true)
    try {
      await downloadLabelsPdf(toLabels(xs.filter((o) => isPackageToken(o.qrCode))), webUrl, name)
    } catch {
      setMessage({ ok: false, text: 'Không tạo được file tem, thử lại.' })
    } finally {
      setPrinting(false)
    }
  }

  const isModal = variant === 'modal'

  return (
    <div
      className={
        isModal
          ? 'flex h-full min-h-0 flex-col bg-[#f6f8f3]'
          : 'flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-[#f6f8f3] shadow-sm sm:rounded-3xl'
      }
    >
      {isModal && (
        <header className="flex shrink-0 items-start justify-between gap-3 bg-[#326318] px-4 py-3.5 text-white sm:px-5 sm:py-4">
          <div className="min-w-0">
            <h3 id="hub-goods-title" className="flex items-center gap-2 truncate text-lg font-extrabold sm:text-xl">
              <Warehouse size={20} className="shrink-0 text-[#ffea79]" />
              <span className="truncate">{hub.name}</span>
            </h3>
            <p className="truncate text-xs text-white/75">{hub.address}</p>
          </div>
          {onClose && (
            <button
              type="button"
              aria-label="Đóng"
              onClick={onClose}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
            >
              <X size={18} />
            </button>
          )}
        </header>
      )}

      {/* Dải xe tải đang vận chuyển tới Hub (chỉ dành cho Quản lý Hub được phân công) */}
      {isHubAdmin && (incomingTripsQ.data?.length ?? 0) > 0 && (
        <div className="border-b border-[#cfe6c4] bg-[#f1f8ec] px-3 py-2.5 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#326318]">
              <Truck size={16} />
              <span>Xe tải đang vận chuyển tới {hub.name} ({incomingTripsQ.data!.length})</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {incomingTripsQ.data!.map((t) => (
                <div
                  key={t.tripId}
                  className="flex items-center gap-2 rounded-xl border border-[#cfe6c4] bg-white px-3 py-1.5 text-xs shadow-2xs"
                >
                  <span className="font-extrabold text-[#1c2216]">Xe {t.tripNo}</span>
                  <span className="text-[#5f6b57] hidden sm:inline">
                    · {formatKg(t.stopKg)} · {t.stopOrderCount} đơn
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      t.stopArrived
                        ? 'bg-amber-100 text-amber-800'
                        : t.status === 'IN_TRANSIT'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {t.stopArrived ? 'Đã tới · Chờ nhận' : t.status === 'IN_TRANSIT' ? 'Đang tới Hub' : t.status === 'ARRIVED_AT_SITE' ? 'Đang bốc hàng' : 'Đang tới điểm tập kết'}
                  </span>
                  {t.trackingActive && (
                    <button
                      type="button"
                      onClick={() => setTrackingTripId(t.tripId)}
                      className="rounded-lg bg-[#326318] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#254b12]"
                    >
                      Theo dõi bản đồ
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Khu vực bộ lọc trạng thái + ô quét QR */}
      <div className="flex min-w-0 shrink-0 flex-col gap-2.5 border-b border-gray-200 bg-white px-3 py-3 sm:gap-3 sm:px-5">
        {/* Mobile (< sm): Dropdown CustomSelect 1 dòng gọn + nút nhảy nhanh chỉ khi có đơn Chờ đối chất / Chờ xác nhận */}
        <div className="flex flex-col gap-2 sm:hidden">
          {(issues.length > 0 || clean.length > 0 || pendingClaims.length > 0) && (
            <div className="flex flex-wrap gap-2">
              {issues.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setPicked('issue')
                    setSearch('')
                  }}
                  className={`inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                    !search && state === 'issue'
                      ? 'border-red-600 bg-red-600 text-white'
                      : 'border-red-200 bg-red-50 text-red-700'
                  }`}
                >
                  <AlertTriangle size={13} /> Chờ đối chất ({issues.length})
                </button>
              )}
              {clean.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setPicked('unconfirmed')
                    setSearch('')
                  }}
                  className={`inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                    !search && state === 'unconfirmed'
                      ? 'border-[#326318] bg-[#326318] text-white'
                      : 'border-amber-200 bg-amber-50 text-amber-800'
                  }`}
                >
                  <Check size={13} /> Chờ xác nhận ({clean.length})
                </button>
              )}
              {pendingClaims.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setPicked('claims')
                    setSearch('')
                  }}
                  className={`inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                    !search && state === 'claims'
                      ? 'border-rose-600 bg-rose-600 text-white'
                      : 'border-rose-200 bg-rose-50 text-rose-700'
                  }`}
                >
                  <AlertTriangle size={13} /> Khiếu nại hư ({pendingClaims.length})
                </button>
              )}
            </div>
          )}

          <CustomSelect<WorkspaceTab>
            ariaLabel="Lọc theo tình trạng hàng"
            value={state}
            onChange={(next) => {
              setPicked(next)
              setSearch('')
            }}
            options={[
              ...STATES.map((s) => {
                const items = of(s.id)
                return {
                  value: s.id as WorkspaceTab,
                  label: `${s.label} (${items.length})`,
                  sublabel: `${items.length} đơn · ${formatKg(kg(items))}`,
                  icon: <span className={`inline-block h-2.5 w-2.5 rounded-full ${s.dot}`} />,
                }
              }),
              {
                value: 'claims' as WorkspaceTab,
                label: `Khiếu nại hàng hư (${hubClaims.length})`,
                sublabel: pendingClaims.length > 0 ? `${pendingClaims.length} đơn chờ duyệt hoàn tiền` : `${hubClaims.length} yêu cầu`,
                icon: <span className="inline-block h-2.5 w-2.5 rounded-full bg-rose-600" />,
              },
            ]}
          />
        </div>

        {/* Tablet & Desktop (sm+): lưới đầy đủ kèm số kg */}
        <div
          role="tablist"
          aria-label="Tình trạng hàng"
          className="hidden gap-2 sm:grid sm:grid-cols-4 lg:grid-cols-8"
        >
          {STATES.map((s) => {
            const items = of(s.id)
            const selected = !search && state === s.id
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  setPicked(s.id)
                  setSearch('')
                }}
                className={`rounded-2xl border-2 px-3 py-2 text-left transition-colors ${
                  selected
                    ? s.id === 'issue'
                      ? 'border-red-600 bg-red-50'
                      : 'border-[#326318] bg-[#eef6e7]'
                    : s.id === 'issue' && items.length
                      ? 'border-red-200 bg-red-50/40'
                      : 'border-gray-100 bg-gray-50 hover:border-gray-200'
                }`}
              >
                <span className="block truncate text-[11px] font-bold text-gray-500">{s.label}</span>
                <span
                  className={`block text-lg font-extrabold tabular-nums ${
                    (s.id === 'issue' || s.id === 'unconfirmed') && items.length ? 'text-red-600' : 'text-gray-900'
                  }`}
                >
                  {items.length}
                </span>
                <span className="block text-[11px] text-gray-500">{formatKg(kg(items))}</span>
              </button>
            )
          })}
          <button
            type="button"
            role="tab"
            aria-selected={!search && state === 'claims'}
            onClick={() => {
              setPicked('claims')
              setSearch('')
            }}
            className={`rounded-2xl border-2 px-3 py-2 text-left transition-colors ${
              !search && state === 'claims'
                ? 'border-rose-600 bg-rose-50'
                : pendingClaims.length > 0
                  ? 'border-rose-200 bg-rose-50/40'
                  : 'border-gray-100 bg-gray-50 hover:border-gray-200'
            }`}
          >
            <span className="block truncate text-[11px] font-bold text-gray-500">Khiếu nại hư</span>
            <span className={`block text-lg font-extrabold tabular-nums ${pendingClaims.length > 0 ? 'text-rose-600' : 'text-gray-900'}`}>
              {hubClaims.length}
            </span>
            <span className="block text-[11px] text-gray-500">
              {pendingClaims.length > 0 ? `${pendingClaims.length} chờ duyệt` : '0 chờ duyệt'}
            </span>
          </button>
        </div>

        {/* Thanh quét QR / tìm đơn */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            scan()
          }}
          className="flex gap-2"
        >
          <label className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 rounded-xl border border-gray-300 bg-white px-3 focus-within:border-[#326318] focus-within:ring-2 focus-within:ring-[#326318]/15">
            <ScanLine size={16} className="shrink-0 text-gray-400" />
            <input
              ref={scanInputRef}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setMessage(null)
              }}
              aria-label="Quét hoặc nhập mã"
              placeholder="Quét QR hoặc nhập mã / SĐT"
              className="min-w-0 w-full py-2 text-sm outline-none"
            />
            {search && (
              <button
                type="button"
                aria-label="Xoá từ khoá"
                onClick={() => setSearch('')}
                className="rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X size={14} />
              </button>
            )}
          </label>
          <button
            type="submit"
            disabled={receive.isPending}
            className="min-h-[44px] shrink-0 rounded-xl bg-[#326318] px-4 text-sm font-bold text-white hover:bg-[#254d12] disabled:opacity-50"
          >
            Nhận
          </button>
        </form>

        {message && (
          <div
            role="status"
            className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-bold ${
              message.ok ? 'bg-emerald-50 text-[#254d12]' : 'bg-red-50 text-red-700'
            }`}
          >
            <span>{message.text}</span>
            <button type="button" aria-label="Đóng thông báo" onClick={() => setMessage(null)} className="shrink-0 p-0.5">
              <X size={13} />
            </button>
          </div>
        )}
      </div>

      {/* Danh sách đơn / Khiếu nại hàng hư */}
      <div className={isModal ? 'min-w-0 flex-1 overflow-y-auto px-3 py-3 sm:px-5 sm:py-4' : 'min-w-0 px-3 py-3 sm:px-5 sm:py-4'}>
        {isClaimsTab ? (
          damageClaimsQ.isPending ? (
            <div className="space-y-3">
              <div className="h-32 animate-pulse rounded-2xl bg-gray-200/70" />
            </div>
          ) : damageClaimsQ.isError ? (
            <p className="rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700">
              {getErrorMessage(damageClaimsQ.error, 'Không tải được danh sách khiếu nại hàng hư.')}
            </p>
          ) : hubClaims.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
              Chưa có yêu cầu hoàn tiền / báo hàng hư nào cho Hub này.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {hubClaims.map((c) => (
                <ClaimCard
                  key={c.claimId}
                  c={c}
                  onNotice={(n) => {
                    setMessage(n)
                    refresh()
                    qc.invalidateQueries({ queryKey: ['admin-damage-claims'] })
                  }}
                />
              ))}
            </div>
          )
        ) : orders.isPending ? (
          <div className="space-y-3">
            <div className="h-32 animate-pulse rounded-2xl bg-gray-200/70" />
            <div className="h-32 animate-pulse rounded-2xl bg-gray-200/70" />
          </div>
        ) : orders.isError ? (
          <p className="rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700">
            {getErrorMessage(orders.error, 'Không tải được hàng ở hub.')}
          </p>
        ) : list.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
            {all.length === 0 ? 'Hub này chưa có hàng chiến dịch nào.' : 'Không có đơn nào trong mục này.'}
          </p>
        ) : (
          <ul className="grid grid-cols-1 items-start gap-3 md:grid-cols-2">
            {list.map((o) => {
              const st = hubStateOf(o)
              const s = STATES.find((x) => x.id === st)!
              return (
                <li
                  key={o.preOrderId}
                  className={`flex min-w-0 w-full flex-col gap-2.5 overflow-hidden rounded-2xl border-2 bg-white p-3 shadow-2xs sm:p-3.5 ${
                    o.hubIssueNote ? 'border-red-300' : 'border-gray-100'
                  }`}
                >
                  <div className="flex min-w-0 gap-2.5 sm:gap-3">
                    {isPackageToken(o.qrCode) ? (
                      <button
                        type="button"
                        onClick={() => setZoom(o)}
                        aria-label={`Phóng to mã QR đơn ${o.code}`}
                        className="h-fit shrink-0 rounded-xl border border-gray-200 p-1.5 hover:border-[#326318]"
                      >
                        <span className="block sm:hidden">
                          <QRCodeSVG value={traceUrl(webUrl, o.qrCode)} size={64} level="M" />
                        </span>
                        <span className="hidden sm:block">
                          <QRCodeSVG value={traceUrl(webUrl, o.qrCode)} size={84} level="M" />
                        </span>
                      </button>
                    ) : (
                      <span className="flex h-[76px] w-[76px] shrink-0 items-center justify-center rounded-xl bg-gray-100 p-1 text-center text-[11px] text-gray-500 sm:h-24 sm:w-24">
                        Chưa đóng gói
                      </span>
                    )}
                    <div className="flex min-w-0 flex-1 flex-col gap-1 text-xs">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        <b className="min-w-0 break-words text-sm text-gray-900">{o.recipientName}</b>
                        <span className={`max-w-full rounded-full px-2 py-0.5 text-[11px] font-bold ${s.chip}`}>
                          {st === 'onTheWay' && o.status === 'READY' ? readyLabel(o.hubStage, s.label) : s.label}
                        </span>
                      </div>
                      <p className="break-words font-bold text-gray-800">
                        {formatCrateBreakdown(o)} = {formatKg(o.totalKg)}
                        {o.originalCrateQuantity != null && o.originalCrateQuantity > o.crateQuantity && (
                          <span className="ml-1.5 inline-block rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            gốc {o.originalCrateQuantity} thùng
                          </span>
                        )}
                      </p>
                      <p className="line-clamp-2 break-words text-gray-500 sm:truncate" title={o.campaignTitle}>
                        {o.code} · {o.campaignTitle}
                      </p>
                      <p className="line-clamp-2 break-words text-gray-500 sm:truncate" title={o.shippingAddress ?? undefined}>
                        {o.shippingAddress}
                      </p>
                      {o.recipientPhone && (
                        <a
                          href={`tel:${o.recipientPhone}`}
                          className="mt-0.5 inline-flex w-fit items-center gap-1 rounded-lg bg-[#eef6e7] px-2 py-1 font-bold text-[#326318]"
                        >
                          <Phone size={12} /> {o.recipientPhone}
                        </a>
                      )}
                    </div>
                  </div>

                  {(st === 'onTheWay' || st === 'unconfirmed' || st === 'issue') &&
                    (o.tripDriverName || o.tripNo != null) && (
                      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
                        <div className="flex min-w-0 flex-1 items-start gap-1.5 font-semibold leading-snug">
                          <Truck size={14} className="mt-0.5 shrink-0 text-amber-700" />
                          <span className="min-w-0 break-words">
                            {o.tripNo != null ? `Xe ${o.tripNo}` : 'Xe tải'}
                            {o.tripDriverName ? ` · Tài xế ${o.tripDriverName}` : ''}
                            {o.tripDriverVehicle ? ` (${o.tripDriverVehicle})` : ''}
                          </span>
                        </div>
                        {o.tripDriverPhone && (
                          <a
                            href={`tel:${o.tripDriverPhone}`}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-bold text-[#326318] shadow-2xs"
                          >
                            <Phone size={12} /> {o.tripDriverPhone}
                          </a>
                        )}
                      </div>
                    )}

                  {st === 'atHub' && (
                    <div className="flex flex-col gap-1.5 rounded-xl bg-[#eef6e7] px-3 py-2 text-xs font-semibold text-[#254d12]">
                      <p>
                        Hub nhận {fmtTime(o.hubReceivedAt)}
                        {o.hubReceivedBy ? ` · ${o.hubReceivedBy}` : ''}
                      </p>
                      {o.originalCrateQuantity != null && o.originalCrateQuantity > o.crateQuantity && (
                        <p className="rounded-lg bg-amber-100/80 px-2.5 py-1.5 text-xs font-bold text-amber-900">
                          ⚠ Đã trừ {o.originalCrateQuantity - o.crateQuantity} thùng thiếu/hư (gốc {o.originalCrateQuantity} thùng) · Hoàn cọc{' '}
                          {formatVnd(o.shortfallRefundAmount)} vào ví khách
                          {o.hubIssueNote && (
                            <span className="block font-normal text-amber-800">Lý do: {o.hubIssueNote}</span>
                          )}
                        </p>
                      )}
                      {o.shipperName ? (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <b className="text-blue-800">Shipper {o.shipperName} đã nhận đơn, chưa tới lấy</b>
                          {o.shipperPhone && (
                            <a
                              href={`tel:${o.shipperPhone}`}
                              className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-bold text-[#326318] shadow-2xs"
                            >
                              <Phone size={12} /> {o.shipperPhone}
                            </a>
                          )}
                        </div>
                      ) : (
                        <span>Chưa có shipper nhận</span>
                      )}
                    </div>
                  )}

                  {st !== 'atHub' && o.shipperName && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800">
                      <span>
                        Shipper {o.shipperName}
                        {o.pickedUpAt ? ` lấy hàng lúc ${fmtTime(o.pickedUpAt)}` : ''}
                      </span>
                      {o.shipperPhone && (
                        <a
                          href={`tel:${o.shipperPhone}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-bold text-[#326318] shadow-2xs"
                        >
                          <Phone size={12} /> {o.shipperPhone}
                        </a>
                      )}
                    </div>
                  )}

                  {st === 'issue' && o.hubIssueNote && (
                    <p className="flex items-start gap-1.5 rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
                      <AlertTriangle size={14} className="mt-0.5 shrink-0" />{' '}
                      {(o.hubIssueCrates ?? 0) > 0
                        ? `Thiếu / hư ${o.hubIssueCrates} thùng: ${o.hubIssueNote}`
                        : `Sự cố tại hub: ${o.hubIssueNote}`}
                    </p>
                  )}

                  {(st === 'unconfirmed' || st === 'issue') &&
                    (reporting === o.preOrderId ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault()
                          if (issueNote.trim()) report.mutate(o)
                        }}
                        className="flex flex-col gap-2.5 rounded-xl border border-red-200 bg-red-50/30 p-3 text-xs"
                      >
                        <label className="flex items-center justify-between gap-2 font-bold text-gray-700">
                          <span>Số thùng thiếu / hư (tối đa {o.crateQuantity})</span>
                          <input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={o.crateQuantity}
                            value={issueCrates}
                            onChange={(e) =>
                              setIssueCrates(Math.min(o.crateQuantity, Math.max(1, Number(e.target.value) || 1)))
                            }
                            className="min-h-[40px] w-20 rounded-xl border border-gray-300 bg-white px-3 py-1.5 text-center text-sm font-bold"
                          />
                        </label>
                        <input
                          value={issueNote}
                          onChange={(e) => setIssueNote(e.target.value)}
                          maxLength={500}
                          aria-label="Ghi chú thiếu / hư"
                          placeholder="Ghi rõ: thiếu thùng nào, hư ra sao"
                          className="min-h-[42px] rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setReporting(null)}
                            className="min-h-[42px] flex-1 rounded-xl border border-gray-200 bg-white px-3 font-bold text-gray-600"
                          >
                            Huỷ
                          </button>
                          <button
                            type="submit"
                            disabled={!issueNote.trim() || report.isPending}
                            className="min-h-[42px] flex-[2] rounded-xl bg-red-600 px-3 font-bold text-white disabled:opacity-40"
                          >
                            {report.isPending ? <Loader2 size={14} className="mr-1 inline animate-spin" /> : null}
                            Lưu báo hư
                          </button>
                        </div>
                      </form>
                    ) : o.hubIssueNote ? (
                      <div className="flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50/60 p-3">
                        {!(o.hubIssueCrates && o.hubIssueCrates > 0) ? (
                          <p className="text-xs font-semibold text-amber-900">
                            Đơn đang có báo sự cố chưa rõ số thùng hư. Vui lòng bấm <b>Sửa</b> để nhập số thùng hư thực tế trước khi chốt nhận phần nguyên vẹn.
                          </p>
                        ) : (() => {
                            const issue = o.hubIssueCrates
                            const intact = Math.max(0, o.crateQuantity - issue)
                            const issueKg = issue * o.crateKg
                            const driverDeduction = Math.round(issueKg * Number(o.unitPrice ?? 0))
                            return (
                              <>
                                {intact > 0 ? (
                                  <button
                                    type="button"
                                    disabled={confirmIssue.isPending || receive.isPending}
                                    onClick={async () => {
                                      const agreed = await globalShowConfirm(
                                        `Xác nhận nhận thực tế ${intact} thùng?`,
                                        `Đơn ${o.code} (${o.recipientName}) bị thiếu/hư ${issue} thùng. Bạn chốt nhận ${intact} thùng nguyên vẹn để shipper đi giao. Tiền cọc tương ứng của ${issue} thùng sẽ được hoàn vào ví người mua và hệ thống khấu trừ bồi thường ${formatVnd(driverDeduction)} từ tài xế chở ra hub.`,
                                        {
                                          confirmText: `Nhận ${intact} thùng (trừ ${issue} thùng)`,
                                          warning: true,
                                          details: [
                                            `Thực nhận: ${intact} thùng (${intact * o.crateKg} kg)`,
                                            `Thiếu / hư: ${issue} thùng (${issueKg} kg)`,
                                            `Bồi thường tài xế chở ra hub: ${formatVnd(driverDeduction)} (${issueKg} kg × ${formatVnd(o.unitPrice ?? 0)}/kg)`,
                                            `Lý do: ${o.hubIssueNote}`,
                                          ],
                                        },
                                      )
                                      if (agreed) confirmIssue.mutate({ o, settlementMethod: 'WALLET' })
                                    }}
                                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-amber-700 px-3 py-2 text-xs font-extrabold text-white hover:bg-amber-800 disabled:opacity-50"
                                  >
                                    {confirmIssue.isPending ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                                    <span>
                                      Trừ ví tài xế &amp; nhận {intact} thùng
                                    </span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={confirmIssue.isPending || receive.isPending}
                                    onClick={async () => {
                                      const agreed = await globalShowConfirm(
                                        `Huỷ đơn do hư hỏng toàn bộ?`,
                                        `Đơn ${o.code} (${o.recipientName}) bị hư hỏng / thiếu toàn bộ ${o.crateQuantity} thùng. Đơn sẽ bị huỷ, hoàn 100% cọc cho người mua và hệ thống khấu trừ bồi thường ${formatVnd(driverDeduction)} từ tài xế chở ra hub.`,
                                        {
                                          confirmText: 'Trừ ví tài xế & hoàn cọc',
                                          warning: true,
                                        details: [
                                          `Thiếu / hư: ${o.crateQuantity} thùng (${issueKg} kg)`,
                                          `Bồi thường tài xế chở ra hub: ${formatVnd(driverDeduction)} (${issueKg} kg × ${formatVnd(o.unitPrice ?? 0)}/kg)`,
                                          `Lý do: ${o.hubIssueNote}`,
                                        ],
                                      },
                                    )
                                    if (agreed) confirmIssue.mutate({ o, settlementMethod: 'WALLET' })
                                  }}
                                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-red-700 disabled:opacity-50"
                                >
                                  {confirmIssue.isPending ? <Loader2 size={14} className="animate-spin" /> : <X size={14} />}
                                  <span>Trừ ví tài xế &amp; huỷ đơn hỏng toàn bộ</span>
                                </button>
                              )}
                              {driverDeduction > 0 && (
                                <button
                                  type="button"
                                  disabled={confirmIssue.isPending || receive.isPending}
                                  onClick={() =>
                                    setQrDamage({
                                      order: o,
                                      code: o.code,
                                      issue,
                                      issueKg,
                                      unitPrice: Number(o.unitPrice ?? 0),
                                      amount: driverDeduction,
                                      note: o.hubIssueNote ?? '',
                                    })
                                  }
                                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-amber-400 bg-white px-3 py-2 text-xs font-extrabold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                                >
                                  Thu qua mã QR vào ví Admin ({formatVnd(driverDeduction)})
                                </button>
                              )}
                            </>
                          )
                        })()}
                        <div className="flex flex-wrap items-center gap-2 border-t border-amber-200 pt-2">
                          <button
                            type="button"
                            disabled={receive.isPending || confirmIssue.isPending}
                            onClick={async () => {
                              const agreed = await globalShowConfirm(
                                `Tài xế đã bù đủ ${o.crateQuantity} thùng?`,
                                `Xác nhận tài xế đã bổ sung đủ ${o.crateQuantity} thùng nguyên vẹn. Sự cố thiếu/hư sẽ được xóa và đơn được nhận đủ.`,
                                { confirmText: `Đã bù đủ ${o.crateQuantity} thùng` },
                              )
                              if (agreed) receive.mutate([o])
                            }}
                            className="inline-flex min-h-[38px] flex-1 items-center justify-center rounded-lg border border-[#326318]/30 bg-white px-2.5 text-xs font-bold text-[#326318] hover:bg-[#eef6e7] disabled:opacity-50"
                          >
                            ✓ Đã bù đủ {o.crateQuantity} thùng
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReporting(o.preOrderId)
                              setIssueCrates(o.hubIssueCrates ?? 1)
                              setIssueNote(o.hubIssueNote ?? '')
                            }}
                            className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                          >
                            Cập nhật số thiếu
                          </button>
                          <button
                            type="button"
                            disabled={clearIssue.isPending}
                            onClick={() => clearIssue.mutate(o)}
                            className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-red-200 bg-white px-3 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                          >
                            Huỷ báo
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setReporting(o.preOrderId)
                            setIssueCrates(1)
                            setIssueNote('')
                          }}
                          className="min-h-[44px] flex-1 rounded-xl border border-red-200 px-2.5 text-xs font-bold text-red-700 hover:bg-red-50"
                        >
                          Báo thiếu / hư
                        </button>
                        <button
                          type="button"
                          disabled={receive.isPending}
                          onClick={() => receive.mutate([o])}
                          className="inline-flex min-h-[44px] flex-[2] items-center justify-center gap-1.5 rounded-xl bg-[#326318] px-3 text-xs font-extrabold text-white hover:bg-[#254d12] disabled:opacity-50"
                        >
                          <Check size={15} /> Đã nhận đủ {o.crateQuantity} thùng
                        </button>
                      </div>
                    ))}
                  {o.status === 'FAILED' && o.returnToHubRequired && !o.returnedToHubAt && (
                    o.returnHandedOverAt ? (
                      <div className="flex flex-col gap-2 rounded-xl border border-rose-200 bg-rose-50/70 p-3">
                        <p className="text-xs font-bold text-rose-900">
                          Shipper đã bấm hoàn hàng lúc {fmtTime(o.returnHandedOverAt)}
                          {o.failReason ? ` (${o.failReason})` : ''} — kiểm tra hàng thực tế và xác nhận hoặc từ chối.
                        </p>
                        {rejectingReturnId === o.preOrderId ? (
                          <div className="flex flex-col gap-2">
                            <input
                              value={rejectReturnNote}
                              onChange={(e) => setRejectReturnNote(e.target.value)}
                              placeholder="Nhập lý do từ chối (VD: Chưa thấy bàn giao hàng, thiếu thùng...)"
                              className="w-full rounded-xl border border-rose-300 bg-white px-3 py-2 text-xs outline-none focus:border-rose-500"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={rejectReturn.isPending}
                                onClick={() => {
                                  setRejectingReturnId(null)
                                  setRejectReturnNote('')
                                }}
                                className="min-h-[40px] flex-1 rounded-xl border border-gray-300 bg-white px-3 text-xs font-bold text-gray-700 hover:bg-gray-50"
                              >
                                Huỷ
                              </button>
                              <button
                                type="button"
                                disabled={rejectReturn.isPending || !rejectReturnNote.trim()}
                                onClick={() => rejectReturn.mutate({ o, note: rejectReturnNote.trim() })}
                                className="inline-flex min-h-[40px] flex-[2] items-center justify-center gap-1.5 rounded-xl bg-rose-700 px-3 text-xs font-extrabold text-white hover:bg-rose-800 disabled:opacity-50"
                              >
                                {rejectReturn.isPending ? <Loader2 size={14} className="animate-spin" /> : <X size={14} />}
                                <span>Gửi từ chối cho shipper</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={confirmReturn.isPending || rejectReturn.isPending}
                              onClick={() => {
                                setRejectingReturnId(o.preOrderId)
                                setRejectReturnNote('')
                              }}
                              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-white px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                            >
                              <X size={14} />
                              <span>Từ chối</span>
                            </button>
                            <button
                              type="button"
                              disabled={confirmReturn.isPending || rejectReturn.isPending}
                              onClick={async () => {
                                const agreed = await globalShowConfirm(
                                  `Xác nhận đã nhận lại hàng hoàn đơn ${o.code}?`,
                                  `Khi xác nhận, hệ thống sẽ nhả ký quỹ COD & trả 100% cước chiều về cho shipper, đồng thời hoàn 100% tiền cọc về ví người mua (${o.recipientName}).`,
                                  { confirmText: 'Đã nhận hàng hoàn & hoàn cọc', warning: true },
                                )
                                if (agreed) confirmReturn.mutate(o)
                              }}
                              className="inline-flex min-h-[42px] flex-[2] items-center justify-center gap-1.5 rounded-xl bg-[#326318] px-3 py-2 text-xs font-extrabold text-white hover:bg-[#254d12] disabled:opacity-50"
                            >
                              {confirmReturn.isPending ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                              <span>Xác nhận nhận lại hàng hoàn</span>
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1 rounded-xl border border-amber-200 bg-amber-50/80 p-3">
                        <p className="text-xs font-bold text-amber-900">
                          Shipper đang trên đường hoàn hàng về Hub
                          {o.failReason ? ` (${o.failReason})` : ''} — chờ shipper tới Hub và bấm Đã hoàn hàng.
                        </p>
                        {o.returnRejectedNote && (
                          <p className="text-xs text-rose-700">
                            Lần trước đã từ chối: {o.returnRejectedNote}
                          </p>
                        )}
                      </div>
                    )
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {/* Thanh hành động cố định dưới đáy */}
      <footer
        className={`flex shrink-0 flex-col-reverse gap-2 border-t border-gray-200 bg-white px-3.5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between sm:px-5 ${
          isModal ? '' : 'sticky bottom-0 z-10'
        }`}
      >
        <button
          type="button"
          disabled={printing || !list.some((o) => isPackageToken(o.qrCode))}
          onClick={() => void print(list, `Tem_${hub.name}`)}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-gray-300 px-4 py-2 text-sm font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-40 sm:w-auto"
        >
          {printing ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Tải tem QR đang xem
        </button>
        {clean.length > 0 ? (
          <button
            type="button"
            disabled={receive.isPending}
            onClick={() => void receiveAll()}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#326318] px-5 py-2.5 text-sm font-extrabold text-white hover:bg-[#254d12] disabled:opacity-50 sm:w-auto"
          >
            {receive.isPending ? <Loader2 size={16} className="animate-spin" /> : <CheckCheck size={16} />} Nhận đủ tất cả ({clean.length} đơn)
          </button>
        ) : (
          <p className="text-center text-xs font-bold text-gray-700 sm:text-right sm:text-sm">
            {issues.length ? `${issues.length} đơn đang chờ đối chất thiếu / hư` : 'Không còn đơn chờ xác nhận'}
          </p>
        )}
      </footer>

      {zoom &&
        isPackageToken(zoom.qrCode) &&
        createPortal(
          <div
            className="fixed inset-0 z-[1005] flex items-center justify-center bg-black/60 p-4"
            onClick={(e) => {
              e.stopPropagation()
              setZoom(null)
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Mã QR đơn ${zoom.code}`}
              onClick={(e) => e.stopPropagation()}
              className="flex w-full max-w-sm flex-col items-center gap-3 rounded-3xl bg-white p-5 text-center sm:p-6"
            >
              <QRCodeSVG value={traceUrl(webUrl, zoom.qrCode)} size={220} level="M" />
              <p className="text-base font-extrabold text-gray-900">
                {zoom.recipientName} · {zoom.crateQuantity} thùng × {zoom.crateKg} kg
              </p>
              <p className="text-xs text-gray-500">{zoom.code}</p>
              <div className="flex w-full gap-2">
                <a
                  href={traceUrl(webUrl, zoom.qrCode)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-gray-300 py-2.5 text-sm font-bold text-gray-700"
                >
                  <ExternalLink size={14} /> Xem thông tin
                </a>
                <button
                  type="button"
                  disabled={printing}
                  onClick={() => void print([zoom], `Tem_${zoom.code}`)}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#326318] py-2.5 text-sm font-bold text-white disabled:opacity-50"
                >
                  <Download size={14} /> Tải tem
                </button>
              </div>
              <button
                type="button"
                onClick={() => setZoom(null)}
                className="min-h-[36px] px-4 text-xs font-bold text-gray-500 underline"
              >
                Đóng
              </button>
            </div>
          </div>,
          document.body,
        )}
      {qrDamage &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm" onClick={() => setQrDamage(null)}>
            <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <h3 className="text-center text-base font-extrabold text-gray-900">QR bồi thường thiếu/hư hàng</h3>
              <p className="mt-1 text-center text-xs text-gray-500">
                Đơn <span className="font-bold text-gray-800">{qrDamage.code}</span> · Thiếu/hư {qrDamage.issue} thùng ({qrDamage.issueKg} kg × {formatVnd(qrDamage.unitPrice)}/kg)
              </p>
              <div className="my-4 flex flex-col items-center rounded-2xl border border-amber-200 bg-amber-50/50 p-4">
                <img
                  src={`https://img.vietqr.io/image/MB-0901234567-compact2.png?amount=${qrDamage.amount}&addInfo=${encodeURIComponent(`BOI THUONG ${qrDamage.code} ${qrDamage.issueKg}KG`)}&accountName=CAPNONG`}
                  alt="QR bồi thường"
                  className="h-56 w-56 rounded-xl bg-white object-contain p-1 shadow-sm"
                />
                <p className="mt-3 text-lg font-black text-amber-900">{formatVnd(qrDamage.amount)}</p>
                <p className="text-[11px] font-semibold text-gray-600">Nội dung: BOI THUONG {qrDamage.code} {qrDamage.issueKg}KG</p>
                <p className="mt-1 text-center text-[11px] text-gray-500">
                  Sau khi tài xế quét QR chuyển trực tiếp vào ví Admin, bấm xác nhận bên dưới để hoàn cọc cho người mua.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={confirmIssue.isPending}
                  onClick={() => setQrDamage(null)}
                  className="flex-1 rounded-xl border border-gray-300 bg-white py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  disabled={confirmIssue.isPending}
                  onClick={() => confirmIssue.mutate({ o: qrDamage.order, settlementMethod: 'QR_TRANSFER' })}
                  className="flex-[2] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#326318] py-2.5 px-3 text-sm font-bold text-white hover:bg-[#254d12] disabled:opacity-50"
                >
                  {confirmIssue.isPending ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                  <span>Đã nhận QR &amp; hoàn cọc</span>
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
      {trackingTripId !== null && (
        <HubTripTrackingModal
          tripId={trackingTripId}
          mode="admin"
          onClose={() => {
            setTrackingTripId(null)
            if (searchParams.has('trackTripId')) {
              const next = new URLSearchParams(searchParams)
              next.delete('trackTripId')
              setSearchParams(next, { replace: true })
            }
          }}
          onGoToReceive={() => {
            setPicked('unconfirmed')
            setSearch('')
          }}
        />
      )}
    </div>
  )
}
