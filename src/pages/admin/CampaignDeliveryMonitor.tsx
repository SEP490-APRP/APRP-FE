import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Package,
  RefreshCw,
  Search,
  Truck,
  Warehouse,
} from 'lucide-react'
import {
  adminCampaignService,
  adminHubTripService,
  type CampaignResponse,
  type HubTrip,
  type PreOrderResponse,
} from '@/services'
import { formatKg, formatVnd } from '@/features/campaign/utils'
import { CustomSelect } from '@/components/common/CustomSelect'

const TRIP_STATUS: Record<string, { label: string; cls: string }> = {
  OPEN: { label: 'Chờ tài xế', cls: 'bg-amber-100 text-amber-800' },
  ACCEPTED: { label: 'Đã nhận chuyến', cls: 'bg-sky-100 text-sky-800' },
  ARRIVED_AT_SITE: { label: 'Tại điểm tập kết', cls: 'bg-amber-100 text-amber-900' },
  IN_TRANSIT: { label: 'Đang chở ra hub', cls: 'bg-blue-100 text-blue-800' },
  DELIVERED: { label: 'Đã tới hub', cls: 'bg-emerald-100 text-emerald-800' },
}

type OrderFilter = 'ALL' | 'WAITING' | 'SHIPPING' | 'DELIVERED' | 'FAILED'

function orderStateOf(o: PreOrderResponse) {
  if (o.status === 'FAILED') return { id: 'FAILED' as const, label: 'Giao thất bại', cls: 'bg-rose-100 text-rose-700' }
  if (o.status === 'DELIVERED') return { id: 'DELIVERED' as const, label: 'Đã giao', cls: 'bg-emerald-100 text-emerald-800' }
  if (o.status === 'SHIPPING') return { id: 'SHIPPING' as const, label: 'Đang giao', cls: 'bg-blue-100 text-blue-800' }
  if (o.status === 'READY' && o.fulfillmentMethod !== 'PICKUP') {
    if (o.hubReceivedAt) return { id: 'WAITING' as const, label: 'Chờ shipper lấy', cls: 'bg-amber-100 text-amber-800' }
    return { id: 'WAITING' as const, label: 'Chờ hub xác nhận', cls: 'bg-gray-100 text-gray-700' }
  }
  return { id: 'WAITING' as const, label: o.status, cls: 'bg-gray-100 text-gray-700' }
}

/** Tab "Giao hàng Chiến dịch" trong Quản lý Giao hàng của Admin */
export default function CampaignDeliveryMonitor() {
  const navigate = useNavigate()
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [subTab, setSubTab] = useState<'trips' | 'orders'>('trips')
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('ALL')
  const [search, setSearch] = useState('')

  const campaignsQ = useQuery({
    queryKey: ['admin-campaigns-delivery-list'],
    queryFn: () => adminCampaignService.list(undefined, 0, 50),
    refetchInterval: 30_000,
  })

  const campaigns = useMemo(() => {
    const list = campaignsQ.data?.content ?? []
    return list.filter((c) => ['THRESHOLD_MET', 'FULFILLING', 'COMPLETED'].includes(c.status))
  }, [campaignsQ.data])

  const activeCampaign: CampaignResponse | undefined = useMemo(() => {
    if (!campaigns.length) return undefined
    if (selectedId != null) {
      const found = campaigns.find((c) => c.campaignId === selectedId)
      if (found) return found
    }
    return campaigns.find((c) => c.status === 'FULFILLING') ?? campaigns[0]
  }, [campaigns, selectedId])

  const cid = activeCampaign?.campaignId

  const tripsQ = useQuery({
    queryKey: ['admin-campaigns', 'hub-trips', cid],
    queryFn: () => adminHubTripService.list(cid!),
    enabled: cid != null,
    refetchInterval: 30_000,
  })

  const ordersQ = useQuery({
    queryKey: ['admin-campaign-orders', cid],
    queryFn: () => adminCampaignService.preOrders(cid!),
    enabled: cid != null,
    refetchInterval: 30_000,
  })

  const trips: HubTrip[] = useMemo(
    () => (tripsQ.data ?? []).filter((t) => t.status !== 'CANCELLED'),
    [tripsQ.data],
  )

  const deliveryOrders: PreOrderResponse[] = useMemo(
    () =>
      (ordersQ.data ?? []).filter(
        (o) =>
          o.fulfillmentMethod !== 'PICKUP' &&
          ['READY', 'SHIPPING', 'DELIVERED', 'FAILED'].includes(o.status),
      ),
    [ordersQ.data],
  )

  const filteredOrders = useMemo(() => {
    const q = search.toLowerCase().trim()
    return deliveryOrders.filter((o) => {
      const st = orderStateOf(o)
      if (orderFilter !== 'ALL' && st.id !== orderFilter) return false
      if (!q) return true
      return (
        o.code.toLowerCase().includes(q) ||
        (o.recipientName ?? '').toLowerCase().includes(q) ||
        (o.recipientPhone ?? '').toLowerCase().includes(q) ||
        (o.hubName ?? '').toLowerCase().includes(q) ||
        (o.shipperName ?? '').toLowerCase().includes(q)
      )
    })
  }, [deliveryOrders, orderFilter, search])

  const refresh = () => {
    void campaignsQ.refetch()
    if (cid != null) {
      void tripsQ.refetch()
      void ordersQ.refetch()
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Chọn chiến dịch + Làm mới */}
      <div className="flex flex-col gap-3 rounded-3xl border border-gray-100 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-1.5">
          <label htmlFor="campaign-delivery-select" className="text-xs font-black uppercase tracking-wider text-gray-500">
            Chọn chiến dịch giải cứu đang vận chuyển
          </label>
          {campaigns.length === 0 && !campaignsQ.isPending ? (
            <p className="text-sm font-semibold text-gray-500">Chưa có chiến dịch nào đang ở giai đoạn vận chuyển.</p>
          ) : (
            <div className="w-full max-w-xl">
              <CustomSelect<number>
                id="campaign-delivery-select"
                ariaLabel="Chọn chiến dịch giải cứu đang vận chuyển"
                value={cid ?? 0}
                onChange={(v) => v > 0 && setSelectedId(v)}
                placeholder="Chọn chiến dịch..."
                options={campaigns.map((c) => ({
                  value: c.campaignId,
                  label: c.title,
                  sublabel: `${c.code} · ${c.status === 'COMPLETED' ? 'Hoàn tất' : c.status === 'FULFILLING' ? 'Đang vận chuyển' : 'Đủ ngưỡng'}`,
                }))}
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeCampaign && (
            <button
              type="button"
              onClick={() => navigate('/admin/campaigns')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#326318] px-3.5 py-2 text-xs font-bold text-[#326318] hover:bg-[#eef6e7]"
            >
              <ExternalLink size={14} /> Mở trang Chiến dịch
            </button>
          )}
          <button
            type="button"
            onClick={refresh}
            disabled={campaignsQ.isFetching || tripsQ.isFetching || ordersQ.isFetching}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gray-100 px-3.5 py-2 text-xs font-bold text-gray-700 hover:bg-gray-200"
          >
            <RefreshCw size={14} className={tripsQ.isFetching || ordersQ.isFetching ? 'animate-spin' : ''} /> Làm mới
          </button>
        </div>
      </div>

      {activeCampaign && (
        <>
          {/* Thống kê nhanh */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatBox label="Chuyến xe ra hub" value={`${trips.filter((t) => t.status === 'DELIVERED').length}/${trips.length} đã tới`} icon={<Truck size={18} className="text-[#326318]" />} />
            <StatBox label="Chờ shipper lấy tại hub" value={`${deliveryOrders.filter((o) => o.status === 'READY' && o.hubReceivedAt).length} đơn`} icon={<Warehouse size={18} className="text-amber-600" />} />
            <StatBox label="Shipper đang giao" value={`${deliveryOrders.filter((o) => o.status === 'SHIPPING').length} đơn`} icon={<Package size={18} className="text-blue-600" />} />
            <StatBox label="Đã giao thành công" value={`${deliveryOrders.filter((o) => o.status === 'DELIVERED').length}/${deliveryOrders.length} đơn`} icon={<CheckCircle2 size={18} className="text-emerald-600" />} />
          </div>

          {/* Sub-tabs: Xe ra hub / Đơn giao lẻ */}
          <div className="flex gap-2 border-b border-gray-200">
            <button
              type="button"
              onClick={() => setSubTab('trips')}
              className={`-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-black ${
                subTab === 'trips' ? 'border-[#326318] text-[#326318]' : 'border-transparent text-gray-500 hover:text-gray-800'
              }`}
            >
              <Truck size={16} /> Chuyến xe tải ra Hub ({trips.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('orders')}
              className={`-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-black ${
                subTab === 'orders' ? 'border-[#326318] text-[#326318]' : 'border-transparent text-gray-500 hover:text-gray-800'
              }`}
            >
              <Package size={16} /> Đơn giao lẻ từ Hub ({deliveryOrders.length})
            </button>
          </div>

          {subTab === 'trips' ? (
            trips.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
                Chiến dịch này chưa có chuyến xe chở hàng ra hub nào.
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {trips.map((t) => {
                  const st = TRIP_STATUS[t.status] ?? TRIP_STATUS.OPEN
                  const deposited = (t.depositAmount ?? 0) > 0
                  const penalty = t.penaltyAmount ?? 0
                  return (
                    <div key={t.tripId} className="flex flex-col gap-3 rounded-3xl border border-gray-200 bg-white p-5 shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#326318] text-xs font-black text-white">
                              {t.tripNo}
                            </span>
                            <h4 className="text-base font-black text-gray-900">Xe {t.tripNo} · {formatKg(t.totalKg)}</h4>
                          </div>
                          <p className="mt-1 text-xs text-gray-500">
                            {t.driverName ? `${t.driverName}${t.driverPhone ? ` · ${t.driverPhone}` : ''}${t.vehicleNumber ? ` · ${t.vehicleNumber}` : ''}` : 'Chưa có tài xế nhận'}
                          </p>
                        </div>
                        <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${st.cls}`}>{st.label}</span>
                      </div>

                      {t.shortageReportedAt && (
                        <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
                          <AlertTriangle size={15} className="shrink-0 text-amber-600" />
                          Tài xế báo thiếu hàng tại điểm tập kết ({t.boxLoaded ?? 0}/{t.boxTotal ?? 0} thùng)
                        </div>
                      )}

                      <div className="flex flex-wrap gap-1.5">
                        {t.stops.map((s, idx) => (
                          <span
                            key={`${s.hubId}-${idx}`}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                              s.arrivedAt ? 'bg-emerald-50 text-emerald-800' : 'bg-gray-100 text-gray-700'
                            }`}
                          >
                            {s.hubName} ({formatKg(s.kg)}) {s.arrivedAt ? '✓' : ''}
                          </span>
                        ))}
                      </div>

                      <div className="flex items-center justify-between gap-2 rounded-2xl bg-gray-50 p-3 text-xs">
                        <div>
                          <span className="text-gray-500">Cước chuyến</span>
                          <p className="font-black text-[#326318]">{formatVnd(t.netAmount)} {t.paidAt ? '· Đã giải ngân' : ''}</p>
                        </div>
                        {(deposited || penalty > 0) && (
                          <div className="text-right">
                            {deposited && (
                              <>
                                <span className="text-gray-500">Cọc hàng</span>
                                <p className="font-black text-gray-900">
                                  {t.depositReleasedAt
                                    ? `Đã hoàn ${formatVnd((t.depositAmount ?? 0) - penalty)}`
                                    : `Đang cọc ${formatVnd(t.depositAmount ?? 0)}`}
                                </p>
                              </>
                            )}
                            {penalty > 0 && <p className="font-bold text-rose-600">Trừ thiếu/hư: {formatVnd(penalty)}</p>}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          ) : (
            <div className="flex flex-col gap-4 rounded-3xl border border-gray-100 bg-white p-5 shadow-sm">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="flex flex-wrap gap-1.5">
                  {([
                    ['ALL', 'Tất cả'],
                    ['WAITING', 'Chờ lấy tại hub'],
                    ['SHIPPING', 'Đang giao'],
                    ['DELIVERED', 'Đã giao'],
                    ['FAILED', 'Thất bại'],
                  ] as const).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setOrderFilter(id)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-black ${
                        orderFilter === id ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="relative w-full sm:w-64">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Tìm mã đơn, khách, hub, shipper..."
                    className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2 pl-8 pr-3 text-xs outline-none focus:border-[#326318] focus:bg-white"
                  />
                </div>
              </div>

              {filteredOrders.length === 0 ? (
                <p className="py-10 text-center text-sm text-gray-500">Không có đơn giao hàng nào khớp bộ lọc.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-gray-100 text-[11px] font-black uppercase text-gray-400">
                        <th className="py-2.5 pr-3">Mã đơn</th>
                        <th className="py-2.5 px-3">Khách hàng</th>
                        <th className="py-2.5 px-3">Hub</th>
                        <th className="py-2.5 px-3">Số lượng</th>
                        <th className="py-2.5 px-3">Shipper</th>
                        <th className="py-2.5 px-3 text-right">Thu hộ (COD)</th>
                        <th className="py-2.5 pl-3 text-right">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {filteredOrders.map((o) => {
                        const st = orderStateOf(o)
                        return (
                          <tr key={o.preOrderId} className="hover:bg-gray-50/70">
                            <td className="py-3 pr-3 font-black text-gray-900">{o.code}</td>
                            <td className="py-3 px-3">
                              <p className="font-bold text-gray-800">{o.recipientName}</p>
                              <p className="text-[11px] text-gray-500">{o.recipientPhone}</p>
                            </td>
                            <td className="py-3 px-3 font-semibold text-gray-700">{o.hubName ?? '—'}</td>
                            <td className="py-3 px-3 tabular-nums">{o.crateQuantity} thùng · {formatKg(o.totalKg)}</td>
                            <td className="py-3 px-3">
                              {o.shipperName ? (
                                <>
                                  <p className="font-bold text-gray-800">{o.shipperName}</p>
                                  {o.shipperPhone && <p className="text-[11px] text-gray-500">{o.shipperPhone}</p>}
                                </>
                              ) : (
                                <span className="text-gray-400">Chưa có shipper</span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right font-bold tabular-nums">{formatVnd(o.remainingAmount)}</td>
                            <td className="py-3 pl-3 text-right">
                              <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${st.cls}`}>
                                {st.label}
                              </span>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function StatBox({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gray-50">{icon}</div>
      <div className="min-w-0">
        <p className="truncate text-[11px] font-bold uppercase text-gray-400">{label}</p>
        <p className="truncate text-base font-black text-gray-900">{value}</p>
      </div>
    </div>
  )
}
