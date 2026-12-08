import { useCallback, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, CalendarClock, Check, CheckCircle2, Clock, Loader2, Map as MapIcon, MapPinCheck, Navigation, PackageCheck, Truck, Undo2 } from 'lucide-react'
import { shipperHubTripService, type HubTrip } from '@/services'
import HubTripBoxesDialog, { boxesLeft } from './HubTripBoxes'
import PhotoConfirm from './PhotoConfirm'
import { formatKg, formatVnd } from '@/features/campaign/utils'
import { HubTripTrackingModal } from '@/components/map/HubTripTrackingModal'
import { globalShowConfirm } from '@/components/common/Popup'

const fmtDay = (v?: string | null) => (v ? new Date(`${v.slice(0, 10)}T00:00:00`).toLocaleDateString('vi-VN') : 'chưa rõ ngày')

const STATUS: Record<string, { label: string; cls: string }> = {
  OPEN: { label: 'Đang chờ tài xế', cls: 'bg-[#ffea79] text-[#4a3f00]' },
  ACCEPTED: { label: 'Đã nhận lịch', cls: 'bg-white text-[#326318]' },
  ARRIVED_AT_SITE: { label: 'Tại điểm tập kết', cls: 'bg-amber-100 text-amber-900' },
  IN_TRANSIT: { label: 'Đang chở ra hub', cls: 'bg-blue-100 text-blue-900' },
  DELIVERED: { label: 'Đã giao tới hub', cls: 'bg-emerald-100 text-emerald-900' },
  CANCELLED: { label: 'Đã huỷ', cls: 'bg-neutral-200 text-neutral-700' },
}

/** 4 chặng của một chuyến đã nhận; số = số chặng đã chạm mốc */
const STEPS = ['Đã nhận', 'Tới điểm tập kết', 'Bốc hàng', 'Tới hub']
const STEP_AT: Record<string, number> = { ACCEPTED: 1, ARRIVED_AT_SITE: 2, IN_TRANSIT: 3, DELIVERED: 4 }

type Kind = 'accept' | 'decline' | 'release'

const mapsTo = (lat?: number | null, lng?: number | null) =>
  lat != null && lng != null ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}` : null

function readBrowserPosition(): Promise<{ latitude?: number; longitude?: number }> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve({})
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      () => resolve({}),
      { enableHighAccuracy: true, timeout: 4000, maximumAge: 15000 },
    )
  })
}

/** Chuyến chở hàng chiến dịch từ điểm tập kết ra hub: nhận lịch, check-in điểm tập kết, lấy hàng, giao tới hub */
export default function HubTripsSection({ onError }: { onError: (e: unknown) => void }) {
  const qc = useQueryClient()
  const [loadingId, setLoadingId] = useState<number | null>(null)
  const [qrTrip, setQrTrip] = useState<HubTrip | null>(null)
  const [trackingTripId, setTrackingTripId] = useState<number | null>(null)
  const [lastPos, setLastPos] = useState<{ latitude: number; longitude: number; isFake: boolean; updatedAt: number } | null>(null)

  const open = useQuery({ queryKey: ['shipper-hub-trips', 'open'], queryFn: shipperHubTripService.open, refetchInterval: 30_000 })
  const mine = useQuery({ queryKey: ['shipper-hub-trips', 'mine'], queryFn: shipperHubTripService.mine, refetchInterval: 30_000 })
  const refresh = () => qc.invalidateQueries({ queryKey: ['shipper-hub-trips'] })

  const resolveCoords = async () => {
    const fresh = await readBrowserPosition()
    if (fresh.latitude != null && fresh.longitude != null && !lastPos?.isFake) {
      return fresh
    }
    if (lastPos && Date.now() - lastPos.updatedAt < 120_000) {
      return { latitude: lastPos.latitude, longitude: lastPos.longitude }
    }
    return fresh
  }

  const handleTrackingPosChange = useCallback((latitude: number, longitude: number, isFake = false) => {
    setLastPos({ latitude, longitude, isFake, updatedAt: Date.now() })
  }, [])

  const act = useMutation({
    mutationFn: ({ id, kind }: { id: number; kind: Kind }) => shipperHubTripService[kind](id),
    onSuccess: refresh,
    onError: (e) => {
      onError(e)
      refresh()
    },
  })

  const arriveSite = useMutation({
    mutationFn: async (id: number) => shipperHubTripService.arriveSite(id, await resolveCoords()),
    onSuccess: refresh,
    onError: (e) => {
      onError(e)
      refresh()
    },
  })

  const start = useMutation({
    mutationFn: async ({ id, photo, onOk }: { id: number; photo: string; onOk?: () => void }) => {
      const res = await shipperHubTripService.start(id, photo, await resolveCoords())
      return { res, onOk }
    },
    onSuccess: (data) => {
      setLastPos(null)
      data.onOk?.()
      refresh()
    },
    onError: (e) => {
      onError(e)
      refresh()
    },
  })

  const arrive = useMutation({
    mutationFn: async ({ id, hubId, photo }: { id: number; hubId: number; photo: string }) =>
      shipperHubTripService.arriveStop(id, hubId, photo, await resolveCoords()),
    onSuccess: () => {
      setLastPos(null)
      refresh()
    },
    onError: (e) => {
      onError(e)
      refresh()
    },
  })

  const loadConfirm = (t: HubTrip, done?: () => void) => (
    <PhotoConfirm
      alt={`Ảnh hàng lên xe ${t.tripNo}`}
      captureLabel="Chụp ảnh hàng trên xe"
      confirmLabel="Bắt đầu chạy ra hub"
      busy={start.isPending}
      onConfirm={(photo) => start.mutate({ id: t.tripId, photo, onOk: done })}
      onError={onError}
    />
  )

  const mineActive = (mine.data ?? []).filter((t) => t.status !== 'DELIVERED' && t.status !== 'CANCELLED')
  const loadingTrip = mineActive.find((t) => t.tripId === loadingId && t.status === 'ARRIVED_AT_SITE')
  const mineDone = (mine.data ?? []).filter((t) => t.status === 'DELIVERED').slice(0, 5)
  const openList = (open.data ?? []).filter((t) => !t.declined)
  const declinedList = (open.data ?? []).filter((t) => t.declined)
  if (!open.isPending && !mine.isPending && (open.data ?? []).length === 0 && (mine.data ?? []).length === 0) return null

  const tooEarly = (t: HubTrip) => !!t.pickupDate && new Date(`${t.pickupDate.slice(0, 10)}T00:00:00`).getTime() > Date.now()
  const isReleaseLocked = (t: HubTrip) => t.confirmed && !tooEarly(t)

  const handleAction = async (kind: Kind, t: HubTrip) => {
    if (kind === 'release') {
      const ok = await globalShowConfirm(
        `Trả lịch Xe ${t.tripNo}?`,
        'Chuyến sẽ được mở lại để tài xế khác nhận.',
        { confirmText: 'Xác nhận trả lịch', danger: true },
      )
      if (!ok) return
    }
    act.mutate({ id: t.tripId, kind })
  }

  const btn = (label: string, icon: ReactNode, kind: Kind, t: HubTrip, tone: 'main' | 'quiet' = 'main') => {
    const busy = act.isPending && act.variables?.id === t.tripId && act.variables.kind === kind
    return (
      <button
        key={kind}
        type="button"
        disabled={act.isPending}
        onClick={() => void handleAction(kind, t)}
        className={`inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-black transition disabled:opacity-50 ${
          tone === 'main' ? 'flex-[2] bg-[#326318] text-white hover:bg-[#254d12]' : 'flex-1 border border-gray-300 text-gray-700 hover:border-red-300 hover:bg-red-50 hover:text-red-700'
        }`}
      >
        {busy ? <Loader2 size={16} className="animate-spin" /> : icon} {label}
      </button>
    )
  }

  const card = (t: HubTrip, actions: ReactNode) => {
    const st = STATUS[t.status] ?? STATUS.OPEN
    const step = STEP_AT[t.status]
    return (
      <article key={t.tripId} aria-label={`Chuyến xe ${t.tripNo}`} className="flex flex-col overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
        <header className="flex items-start justify-between gap-3 bg-[#326318] px-5 py-4 text-white">
          <div className="min-w-0">
            <p className="truncate text-xs text-white/75" title={t.campaignTitle}>{t.campaignTitle}</p>
            <h4 className="text-2xl font-black">Xe {t.tripNo}</h4>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm">
              <CalendarClock size={15} className="text-[#ffea79]" /> Cần xe ngày <b>{fmtDay(t.pickupDate)}</b>
            </p>
          </div>
          <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-black ${st.cls}`}>{st.label}</span>
        </header>

        <dl className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)] divide-x divide-gray-100 border-b border-gray-100">
          <div className="px-5 py-3">
            <dt className="text-xs text-gray-500">{t.paidAt ? 'Bạn đã nhận' : 'Bạn nhận'}</dt>
            <dd className="text-2xl font-black tabular-nums text-[#326318]">{formatVnd(t.netAmount)}</dd>
            <dd className="text-[11px] text-gray-400">{t.serviceFeeRate > 0 ? `Cước ${formatVnd(t.feeAmount)}, phí ${Math.round(t.serviceFeeRate * 100)}%` : 'Đủ cước theo bảng giá xe tải'}</dd>
          </div>
          <div className="px-4 py-3">
            <dt className="text-xs text-gray-500">Chở</dt>
            <dd className="text-xl font-black tabular-nums text-gray-900">{formatKg(t.totalKg)}</dd>
          </div>
          <div className="px-4 py-3">
            <dt className="text-xs text-gray-500">Quãng đường</dt>
            <dd className="text-xl font-black tabular-nums text-gray-900">{t.routeKm != null ? `${Math.round(t.routeKm)} km` : '—'}</dd>
          </div>
        </dl>

        {(t.penaltyAmount ?? 0) > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-100 bg-red-50 px-5 py-2.5 text-xs font-semibold text-red-800">
            <span>Thiếu/hư hàng cần bồi thường: <b>{formatVnd(t.penaltyAmount ?? 0)}</b></span>
            <button
              type="button"
              onClick={() => setQrTrip(t)}
              className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-700"
            >
              Quét QR bồi thường
            </button>
          </div>
        )}

        {qrTrip?.tripId === t.tripId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm" onClick={() => setQrTrip(null)}>
            <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <h3 className="text-center text-base font-extrabold text-gray-900">QR bồi thường thiếu/hư hàng</h3>
              <p className="mt-1 text-center text-xs text-gray-500">Xe {t.tripNo} · {t.campaignTitle}</p>
              <div className="my-4 flex flex-col items-center rounded-2xl border border-red-200 bg-red-50/40 p-4">
                <img
                  src={`https://img.vietqr.io/image/MB-0901234567-compact2.png?amount=${Math.round(t.penaltyAmount ?? 0)}&addInfo=${encodeURIComponent(`BOI THUONG XE ${t.tripNo}`)}&accountName=CAPNONG`}
                  alt="QR bồi thường"
                  className="h-56 w-56 rounded-xl bg-white object-contain p-1 shadow-sm"
                />
                <p className="mt-3 text-lg font-black text-red-700">{formatVnd(t.penaltyAmount ?? 0)}</p>
                <p className="text-[11px] font-semibold text-gray-600">Nội dung: BOI THUONG XE {t.tripNo}</p>
              </div>
              <button
                type="button"
                onClick={() => setQrTrip(null)}
                className="w-full rounded-xl bg-[#326318] py-2.5 text-sm font-bold text-white hover:bg-[#254d12]"
              >
                Đóng
              </button>
            </div>
          </div>
        )}

        <ol aria-label="Lộ trình" className="flex-1 px-5 py-4">
          <Stop
            mark={<PackageCheck size={15} />}
            markCls="bg-amber-500"
            kicker="Lấy hàng"
            title={t.collectionSiteName || 'Điểm tập kết'}
            address={t.collectionSiteAddress}
            href={mapsTo(t.collectionSiteLatitude, t.collectionSiteLongitude)}
            last={t.stops.length === 0}
            footer={t.loadPhotoUrl ? (
              <a href={t.loadPhotoUrl} target="_blank" rel="noreferrer" aria-label="Xem ảnh hàng lên xe">
                <img src={t.loadPhotoUrl} alt="Ảnh hàng lên xe" className="h-14 w-14 rounded-xl border border-gray-200 object-cover" />
              </a>
            ) : t.arrivedAtSiteAt ? (
              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                <Check size={12} /> Đã tới điểm tập kết lúc {new Date(t.arrivedAtSiteAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
              </span>
            ) : null}
          />
          {t.stops.map((s, i) => (
            <Stop
              key={`${s.hubId}-${i}`}
              mark={i + 1}
              markCls="bg-[#326318]"
              kicker={`Giao ${formatKg(s.kg)}${s.orderCount ? ` · ${s.orderCount} đơn` : ''}`}
              title={s.hubName || 'Hub'}
              address={s.hubAddress}
              href={mapsTo(s.hubLatitude, s.hubLongitude)}
              last={i === t.stops.length - 1}
              footer={(() => {
                const prevPending = t.stops.slice(0, i).find((prev) => !prev.arrivedAt)
                if (s.arrivedAt) {
                  return (
                    <span className="flex flex-wrap items-center gap-2">
                      {s.photoUrl && (
                        <a href={s.photoUrl} target="_blank" rel="noreferrer" aria-label={`Xem ảnh giao tại ${s.hubName}`}>
                          <img src={s.photoUrl} alt={`Ảnh giao tại ${s.hubName}`} className="h-14 w-14 rounded-xl border border-gray-200 object-cover" />
                        </a>
                      )}
                      {s.confirmed ? (
                        <span className="inline-flex w-fit items-center gap-1 rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                          <Check size={13} /> Đã tới hub lúc {new Date(s.arrivedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} · Admin hub đã xác nhận xong
                        </span>
                      ) : (
                        <span className="inline-flex w-fit items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">
                          <Clock size={13} /> Đã tới hub lúc {new Date(s.arrivedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} · Chờ admin kiểm nhận (có thể chạy tiếp)
                        </span>
                      )}
                    </span>
                  )
                }
                if (t.status === 'IN_TRANSIT' && s.hubId != null) {
                  if (prevPending) {
                    return (
                      <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800">
                        Cần hoàn tất giao hàng tại {prevPending.hubName || 'hub trước'} mới được giao tới hub này.
                      </p>
                    )
                  }
                  return (
                    <PhotoConfirm
                      alt={`Ảnh giao hàng tại ${s.hubName}`}
                      captureLabel="Chụp ảnh hàng tại hub"
                      confirmLabel={`Đã giao tới ${s.hubName}`}
                      busy={arrive.isPending && arrive.variables?.hubId === s.hubId}
                      onConfirm={(photo) => arrive.mutate({ id: t.tripId, hubId: s.hubId as number, photo })}
                      onError={onError}
                    />
                  )
                }
                return null
              })()}
            />
          ))}
        </ol>

        <footer className="flex flex-col gap-3 border-t border-gray-100 bg-gray-50 px-5 py-4">
          {step != null && (
            <ol aria-label="Tiến độ chuyến" className="grid grid-cols-4 gap-2">
              {STEPS.map((label, i) => (
                <li key={label} className={`flex items-center gap-1 border-t-4 pt-1.5 text-[11px] font-bold ${i < step ? 'border-[#326318] text-[#326318]' : 'border-gray-200 text-gray-400'}`}>
                  {i < step && <Check size={12} className="shrink-0" />} <span className="truncate">{label}</span>
                </li>
              ))}
            </ol>
          )}
          {!t.confirmed && t.status !== 'DELIVERED' && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">Kế hoạch dự kiến, CapNong xác nhận sau khi cân hàng tại điểm tập kết.</p>
          )}
          {t.status === 'ARRIVED_AT_SITE' && t.shortageReportedAt && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {t.shortagePhotoUrl && (
                <a href={t.shortagePhotoUrl} target="_blank" rel="noreferrer" className="shrink-0">
                  <img src={t.shortagePhotoUrl} alt="Ảnh báo thiếu hàng" className="h-10 w-10 rounded-lg border border-amber-300 object-cover" />
                </a>
              )}
              <div className="min-w-0 flex-1">
                <p className="font-black">Đã báo thiếu hàng tại điểm tập kết · Đang chờ Admin xử lý</p>
                {t.shortageNote && <p className="mt-0.5 text-[11px] text-amber-800">Ghi chú: {t.shortageNote}</p>}
              </div>
            </div>
          )}
          {t.status === 'ARRIVED_AT_SITE' && !t.shortageReportedAt && t.shortageResolution === 'PARTIAL_DEPARTED' && (
            <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
              Admin đã chốt chạy theo số thùng thực nhận. Bạn hãy chụp ảnh và bấm Bắt đầu chạy ra hub.
            </p>
          )}
          {t.status === 'ARRIVED_AT_SITE' && !t.shortageReportedAt && t.shortageResolution === 'RESTOCKED' && (
            <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
              Điểm tập kết đã bù đủ hàng. Bạn hãy kiểm tra, chọn đủ thùng rồi bấm Bắt đầu chạy ra hub.
            </p>
          )}
          {t.status === 'ARRIVED_AT_SITE' && !t.shortageReportedAt && (t.boxTotal ?? 0) > 0 && boxesLeft(t) === 0 && (
            <button type="button" onClick={() => setLoadingId(t.tripId)} className="text-left text-xs font-bold text-[#326318] underline">
              Đã nhận đủ {t.boxTotal} thùng · Xem lại hàng
            </button>
          )}
          {t.status === 'ARRIVED_AT_SITE' && !t.shortageReportedAt && boxesLeft(t) === 0 && loadConfirm(t)}
          <div className="flex flex-wrap gap-2">{actions}</div>
        </footer>
      </article>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {loadingTrip && (
        <HubTripBoxesDialog
          t={loadingTrip}
          onClose={() => setLoadingId(null)}
          onChanged={refresh}
          onError={onError}
          confirm={loadConfirm(loadingTrip, () => setLoadingId(null))}
        />
      )}
      {trackingTripId !== null && (
        <HubTripTrackingModal
          tripId={trackingTripId}
          mode="shipper"
          onClose={() => setTrackingTripId(null)}
          onPositionChange={handleTrackingPosChange}
        />
      )}
      <div>
        <h3 className="flex items-center gap-2 text-xl font-black uppercase tracking-tight text-gray-900">
          <Truck className="size-5 text-primary" /> Chuyến chở hàng ra hub
        </h3>
        <p className="text-sm text-gray-500">Lấy hàng ở điểm tập kết, chở tới các hub. Shipper tại hub giao tiếp tới nhà người mua.</p>
      </div>

      {mineActive.length > 0 && (
        <section className="flex flex-col gap-3">
          <p className="text-sm font-black text-gray-800">Chuyến của bạn ({mineActive.length})</p>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            {mineActive.map((t) =>
              card(
                t,
                <>
                  {t.status === 'ACCEPTED' && !isReleaseLocked(t) && (
                    <>
                      {btn('Trả lịch chuyến', <Undo2 size={16} />, 'release', t, 'quiet')}
                      <span className="flex flex-[2] items-center justify-center rounded-2xl bg-gray-200 px-3 py-3 text-center text-xs font-bold text-gray-600">
                        {tooEarly(t) ? `Lấy hàng từ ngày ${fmtDay(t.pickupDate)}` : 'Chờ chốt xe để lấy hàng'}
                      </span>
                    </>
                  )}
                  {t.status === 'ACCEPTED' && isReleaseLocked(t) && (
                    <div className="flex w-full flex-col gap-2">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setTrackingTripId(t.tripId)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-[#326318] bg-white px-3 py-3 text-xs font-black text-[#326318] hover:bg-[#f1f8ec]"
                        >
                          <MapIcon size={15} /> Bản đồ & GPS
                        </button>
                        <button
                          type="button"
                          disabled={arriveSite.isPending}
                          onClick={() => arriveSite.mutate(t.tripId)}
                          className="inline-flex flex-[1.6] items-center justify-center gap-1.5 rounded-2xl bg-[#326318] px-4 py-3 text-sm font-black text-white hover:bg-[#254d12] disabled:opacity-50"
                        >
                          {arriveSite.isPending && arriveSite.variables === t.tripId ? <Loader2 size={16} className="animate-spin" /> : <MapPinCheck size={16} />}
                          Đã tới điểm tập kết
                        </button>
                      </div>
                      <p className="text-center text-[11px] text-gray-500">
                        Cần đứng trong bán kính 500m quanh điểm tập kết để check-in. Gặp sự cố? Liên hệ Admin điều phối.
                      </p>
                    </div>
                  )}
                  {t.status === 'ARRIVED_AT_SITE' && (
                    <div className="flex w-full gap-2">
                      <button
                        type="button"
                        onClick={() => setTrackingTripId(t.tripId)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-[#326318] bg-white px-3 py-3 text-xs font-black text-[#326318] hover:bg-[#f1f8ec]"
                      >
                        <MapIcon size={15} /> Bản đồ & GPS
                      </button>
                      {!t.shortageReportedAt && boxesLeft(t) > 0 && (
                        <button
                          type="button"
                          onClick={() => setLoadingId(t.tripId)}
                          className="inline-flex flex-[1.6] items-center justify-center gap-2 rounded-2xl bg-[#326318] px-4 py-3 text-sm font-black text-white hover:bg-[#254d12]"
                        >
                          <PackageCheck size={16} /> Nhận hàng ({t.boxLoaded ?? 0}/{t.boxTotal ?? 0} thùng)
                        </button>
                      )}
                    </div>
                  )}
                  {t.status === 'IN_TRANSIT' && (
                    <div className="flex w-full flex-col gap-2">
                      <button
                        type="button"
                        onClick={() => setTrackingTripId(t.tripId)}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[#326318] bg-white px-4 py-2.5 text-xs font-black text-[#326318] hover:bg-[#f1f8ec]"
                      >
                        <MapIcon size={15} /> Mở bản đồ tuyến & chia sẻ GPS
                      </button>
                      <span className="flex items-center justify-center rounded-2xl bg-blue-50 px-3 py-2.5 text-center text-xs font-bold text-blue-900">
                        Đã tới {t.stops.filter((s) => s.arrivedAt).length}/{t.stops.length} hub. Admin tại Hub duyệt nhận đủ hàng hệ thống sẽ tự động giải ngân cước vào ví của bạn.
                      </span>
                    </div>
                  )}
                </>,
              ),
            )}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <p className="text-sm font-black text-gray-800">Chuyến đang chờ tài xế ({openList.length})</p>
        {open.isPending ? (
          <div className="h-24 animate-pulse rounded-2xl bg-gray-100" />
        ) : openList.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-gray-200 bg-white p-5 text-center text-sm text-gray-400">Chưa có chuyến nào đang kêu gọi.</p>
        ) : (
          <div className="grid items-start gap-4 lg:grid-cols-2">
            {openList.map((t) =>
              card(
                t,
                <>
                  {btn('Không nhận', <Ban size={16} />, 'decline', t, 'quiet')}
                  {btn('Nhận chuyến', <CheckCircle2 size={16} />, 'accept', t)}
                </>,
              ),
            )}
          </div>
        )}
      </section>

      {declinedList.length > 0 && (
        <details className="rounded-2xl border border-gray-200 bg-white">
          <summary className="cursor-pointer px-4 py-3 text-sm font-bold text-gray-600">Chuyến bạn không nhận ({declinedList.length})</summary>
          <ul className="divide-y divide-gray-100 border-t border-gray-100">
            {declinedList.map((t) => (
              <li key={t.tripId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="min-w-0">
                  <b className="text-gray-900">Xe {t.tripNo} · {formatKg(t.totalKg)} · {formatVnd(t.netAmount)}</b>
                  <span className="block truncate text-xs text-gray-500">{t.stops.map((s) => s.hubName).join(', ')}</span>
                </span>
                <button
                  type="button"
                  disabled={act.isPending}
                  onClick={() => act.mutate({ id: t.tripId, kind: 'accept' })}
                  className="rounded-xl border border-[#326318] px-3 py-1.5 text-xs font-black text-[#326318] disabled:opacity-50"
                >
                  Nhận lại
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      {mineDone.length > 0 && (
        <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-100 bg-white text-sm">
          {mineDone.map((t) => (
            <li key={t.tripId} className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="font-bold text-gray-800">Xe {t.tripNo} · {t.campaignTitle}</span>
              <span className="text-xs font-bold text-emerald-700">Đã giao tới hub · {formatKg(t.totalKg)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Stop({ mark, markCls, kicker, title, address, href, last, footer }: {
  mark: ReactNode
  markCls: string
  kicker: string
  title: string
  address?: string | null
  href: string | null
  last: boolean
  footer?: ReactNode
}) {
  return (
    <li className="flex gap-3">
      <span className="flex flex-col items-center">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-black text-white ${markCls}`}>{mark}</span>
        {!last && <span className="my-1 w-0.5 flex-1 bg-gray-200" />}
      </span>
      <span className={`min-w-0 flex-1 ${last ? '' : 'pb-4'}`}>
        <span className="block text-xs font-bold text-gray-500">{kicker}</span>
        <span className="block text-sm font-black text-gray-900">{title}</span>
        {address && <span className="block text-xs text-gray-500">{address}</span>}
        {footer && <span className="mt-2 block">{footer}</span>}
      </span>
      {href && (
        <a href={href} target="_blank" rel="noreferrer" aria-label={`Chỉ đường tới ${title}`} className="inline-flex h-fit shrink-0 items-center gap-1 rounded-xl border border-gray-200 px-2.5 py-1.5 text-xs font-bold text-gray-700 hover:border-[#326318] hover:text-[#326318]">
          <Navigation size={13} /> Chỉ đường
        </a>
      )}
    </li>
  )
}
