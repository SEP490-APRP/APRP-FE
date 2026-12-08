import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ChevronRight, Clock, Loader2, Navigation, Pencil, Phone, Plus, Power, UserPlus, Users, Warehouse, X } from 'lucide-react'
import { AddressPicker, composeAddress, EMPTY_ADDRESS, parseAddress, type AddressValue } from '@/components/common/AddressPicker'
import { adminHubService, type DeliveryHub, type HubManager } from '@/services'
import { useAuth } from '@/stores/useAuthStore'
import { getErrorMessage } from '@/utils'
import Pagination from '@/components/ui/Pagination'
import HubGoodsDialog from './HubGoodsDialog'
import HubGoodsWorkspace from './HubGoodsWorkspace'
import QuickAssignManagerModal from './QuickAssignManagerModal'
import RowActionMenu from './RowActionMenu'
import { useHubArrivalBadge } from '@/features/campaign/hooks/useHubArrivalBadge'
import type { HubState } from '@/features/campaign/hubGoods'

const KEY = ['admin-hubs'] as const
/** Số hub mỗi trang */
const PAGE_SIZE = 10

/**
 * Điểm trung chuyển (hub): xe CapNong chở thùng đã đóng gói từ điểm tập kết tới hub gần khu dân cư,
 * shipper tới hub lấy hàng và giao chặng cuối. Khi đưa đơn ra hub, hệ thống chọn hub gần người mua nhất.
 */
export default function AdminHubs() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { user } = useAuth()
  const isHubAdmin = user?.role === 'admin' && user.managedHubId != null
  const { hubs } = useHubArrivalBadge()
  const managersQuery = useQuery({
    queryKey: ['admin-hub-managers'],
    queryFn: () => adminHubService.listManagers(),
    enabled: !isHubAdmin,
  })
  const managersByHub = useMemo(() => {
    const map = new Map<number, HubManager[]>()
    for (const m of managersQuery.data ?? []) {
      if (m.hubId == null || m.status !== 'ACTIVE') continue
      const list = map.get(m.hubId) ?? []
      list.push(m)
      map.set(m.hubId, list)
    }
    return map
  }, [managersQuery.data])
  const [editing, setEditing] = useState<DeliveryHub | 'new' | null>(null)
  /** Hub đang mở hộp thoại phân công nhanh nhân sự phụ trách */
  const [assigningHub, setAssigningHub] = useState<DeliveryHub | null>(null)
  /** Hub đang mở xem hàng / trực hộ đối chất */
  const [viewing, setViewing] = useState<{ hub: DeliveryHub; initialState?: HubState } | null>(null)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  const toggle = useMutation({
    mutationFn: (h: DeliveryHub) =>
      h.active
        ? adminHubService.deactivate(h.hubId)
        : adminHubService.update(h.hubId, {
            name: h.name,
            address: h.address,
            latitude: h.latitude,
            longitude: h.longitude,
            phone: h.phone ?? undefined,
            openHours: h.openHours ?? undefined,
            note: h.note ?? undefined,
            active: true,
          }),
    onSuccess: (h) => {
      const label = /^hub\b/i.test(h.name) ? h.name : `hub ${h.name}`
      setNotice({ ok: true, text: h.active ? `Đã mở lại ${label}.` : `Đã ngưng dùng ${label}. Đơn mới sẽ không được gán vào hub này.` })
      qc.invalidateQueries({ queryKey: KEY })
    },
    onError: (e) => setNotice({ ok: false, text: getErrorMessage(e, 'Không cập nhật được hub.') }),
  })

  const all = hubs.data ?? []
  const inactiveHubIds = useMemo(
    () => new Set(all.filter((h) => !h.active).map((h) => h.hubId)),
    [all],
  )
  const active = all.filter((h) => h.active)
  const needsAttention = all.filter((h) => (h.issueOrders ?? 0) > 0 || (h.unconfirmedOrders ?? 0) > 0)
  const totalIssues = all.reduce((s, h) => s + (h.issueOrders ?? 0), 0)
  const [filter, setFilter] = useState<'all' | 'attention' | 'active' | 'off'>('all')
  const [page, setPage] = useState(0)
  // Hub có sự cố đối chất lên đầu tiên, kế tiếp là hub có đơn chờ xác nhận
  const filtered =
    filter === 'all'
      ? all
      : filter === 'attention'
        ? needsAttention
        : all.filter((h) => h.active === (filter === 'active'))
  const list = filtered
    .slice()
    .sort(
      (a, b) =>
        Number(!!b.issueOrders) - Number(!!a.issueOrders) ||
        Number(!!b.unconfirmedOrders) - Number(!!a.unconfirmedOrders),
    )
  const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE))
  const current = Math.min(page, totalPages - 1)
  const rows = list.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE)
  const pageInfo = { page: current, size: PAGE_SIZE, totalElements: list.length, totalPages, first: current === 0, last: current === totalPages - 1 }
  const filters = [
    { id: 'all', label: `Tất cả (${all.length})` },
    { id: 'attention', label: `Cần đối chất / chờ nhận (${needsAttention.length})` },
    { id: 'active', label: `Đang hoạt động (${active.length})` },
    { id: 'off', label: `Đã ngưng (${all.length - active.length})` },
  ] as const
  const action = 'inline-flex items-center gap-1 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-bold disabled:opacity-50'

  // Chế độ làm việc trực tiếp cho Quản lý Hub: nhúng thẳng màn nhận hàng / quét QR (mobile-first, không phải bấm qua bảng 820px)
  if (isHubAdmin) {
    const myHub = all[0]
    return (
      <div className="flex min-w-0 flex-col gap-3 p-3 sm:gap-5 sm:p-8">
        {hubs.isPending ? (
          <div className="space-y-3">
            <div className="h-24 animate-pulse rounded-2xl bg-gray-100" />
            <div className="h-64 animate-pulse rounded-2xl bg-gray-100" />
          </div>
        ) : hubs.isError ? (
          <div className="rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700">
            {getErrorMessage(hubs.error, 'Không tải được thông tin điểm trung chuyển phụ trách.')}
          </div>
        ) : !myHub ? (
          <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
            Tài khoản của bạn chưa được gán điểm trung chuyển nào đang hoạt động.
          </div>
        ) : (
          <>
            <section
              aria-label="Thông tin điểm trung chuyển phụ trách"
              className="min-w-0 rounded-2xl border border-[#cfe6c4] bg-gradient-to-br from-[#254d12] via-[#326318] to-[#3f7a20] p-3.5 text-white shadow-sm sm:rounded-3xl sm:p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Warehouse size={18} className="shrink-0 text-[#ffea79] sm:h-5 sm:w-5" />
                    <h2 className="truncate text-base font-extrabold tracking-tight sm:text-2xl">
                      {myHub.name}
                    </h2>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs leading-snug text-white/85 sm:text-sm">
                    {myHub.address}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    myHub.active ? 'bg-white/20 text-white' : 'bg-red-500/90 text-white'
                  }`}
                >
                  {myHub.active ? 'Hoạt động' : 'Đã ngưng'}
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
                {myHub.phone && (
                  <a
                    href={`tel:${myHub.phone}`}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 font-bold text-white hover:bg-white/25"
                  >
                    <Phone size={12} /> {myHub.phone}
                  </a>
                )}
                {myHub.openHours && (
                  <span className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 font-semibold text-white/90">
                    <Clock size={12} /> {myHub.openHours}
                  </span>
                )}
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${myHub.latitude},${myHub.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 font-bold text-white hover:bg-white/25"
                >
                  <Navigation size={12} /> Bản đồ
                </a>
              </div>
            </section>

            <HubGoodsWorkspace
              hub={myHub}
              initialState={myHub.issueOrders ? 'issue' : undefined}
              variant="inline"
            />
          </>
        )}
      </div>
    )
  }

  // Cùng bố cục với tab Chiến dịch: tiêu đề, nút chính, lọc theo trạng thái, bảng (Admin tổng)
  return (
    <div className="flex flex-col gap-5 p-3.5 sm:gap-6 sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-gray-900">
            {isHubAdmin ? 'Điểm trung chuyển phụ trách' : 'Điểm trung chuyển'}
          </h2>
          <p className="mt-1 text-sm font-medium text-gray-500">
            {isHubAdmin
              ? 'Bấm vào hub bên dưới để quét mã QR, xác nhận đã nhận hàng từ xe tải hoặc báo thiếu / hư.'
              : 'Nơi xe CapNong chở thùng tới để shipper lấy và giao tới người mua.'}
          </p>
        </div>
        {!isHubAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/admin/hub-managers')}
              className="inline-flex items-center gap-2 rounded-xl border border-[#326318] bg-white px-4 py-2.5 text-sm font-bold text-[#326318] hover:bg-[#eef6e7]"
            >
              <Users size={16} /> Nhân sự vận hành
            </button>
            <button
              type="button"
              onClick={() => setEditing('new')}
              className="inline-flex items-center gap-2 rounded-xl bg-[#326318] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#254d12]"
            >
              <Plus size={16} /> Thêm hub
            </button>
          </div>
        )}
      </div>

      {notice && (
        <div className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-medium ${notice.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>
          {notice.text}
          <button type="button" aria-label="Đóng" onClick={() => setNotice(null)} className="rounded-full p-1 hover:bg-black/5"><X size={14} /></button>
        </div>
      )}

      {!hubs.isPending && !hubs.isError && active.length === 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Chưa có hub nào đang hoạt động, đơn đưa ra hub sẽ chưa có chỗ để shipper tới lấy.
        </div>
      )}

      {!hubs.isPending && !hubs.isError && !isHubAdmin && totalIssues > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle size={17} className="shrink-0 text-red-600" />
            <span>Có {totalIssues} đơn tại hub đang báo thiếu / hư cần đối chất.</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setFilter('attention')
              setPage(0)
            }}
            className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100"
          >
            Xem các hub có sự cố
          </button>
        </div>
      )}

      {!isHubAdmin && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Lọc theo trạng thái">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              onClick={() => {
                setFilter(f.id)
                setPage(0)
              }}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-bold ${
                filter === f.id
                  ? f.id === 'attention' && totalIssues > 0
                    ? 'border-red-600 bg-red-600 text-white'
                    : 'border-[#326318] bg-[#326318] text-white'
                  : f.id === 'attention' && needsAttention.length > 0
                    ? 'border-red-200 bg-red-50 text-red-700 hover:border-red-400'
                    : 'border-gray-200 bg-white text-gray-600 hover:border-[#9ed67d]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {hubs.isPending ? (
        <div className="h-48 animate-pulse rounded-2xl bg-gray-100" />
      ) : hubs.isError ? (
        <div className="rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700">{getErrorMessage(hubs.error, 'Không tải được danh sách hub.')}</div>
      ) : list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500">
          {all.length === 0 ? 'Chưa có hub nào. Thêm hub ở điểm gần khu dân cư.' : 'Không có hub nào trong mục này.'}
        </div>
      ) : (
        <>
          {/* Mobile card list (< md) cho Admin tổng */}
          <div className="flex flex-col gap-3 md:hidden">
            {rows.map((h) => {
              const staff = managersByHub.get(h.hubId) ?? []
              return (
                <article
                  key={h.hubId}
                  onClick={() => setViewing({ hub: h, initialState: h.issueOrders ? 'issue' : undefined })}
                  className="flex cursor-pointer flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                        h.active ? 'bg-[#eef6e7] text-[#326318]' : 'bg-gray-100 text-gray-400'
                      }`}
                    >
                      <Warehouse size={20} />
                      {!!h.unconfirmedOrders && (
                        <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-extrabold text-white ring-2 ring-white">
                          {h.unconfirmedOrders}
                        </span>
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate font-bold text-gray-900">{h.name}</p>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            h.active ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {h.active ? 'Hoạt động' : 'Đã ngưng'}
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs text-gray-500">{h.address}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-600">
                        <span className="rounded-lg bg-gray-100 px-2 py-0.5 font-bold tabular-nums text-gray-800">
                          {h.waitingOrders} đơn chờ shipper
                        </span>
                        {!!h.issueOrders && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-red-100 px-2 py-0.5 font-bold text-red-700">
                            <AlertTriangle size={12} /> {h.issueOrders} sự cố
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-xs text-gray-500">
                        Phụ trách:{' '}
                        <b className="text-gray-700">
                          {staff.length > 0 ? `${staff[0].fullName}${staff.length > 1 ? ` (+${staff.length - 1})` : ''}` : 'Chưa phân công'}
                        </b>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 border-t border-gray-100 pt-2.5" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => setViewing({ hub: h, initialState: h.issueOrders ? 'issue' : h.unconfirmedOrders ? 'unconfirmed' : undefined })}
                      className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold ${
                        h.issueOrders
                          ? 'bg-red-600 text-white'
                          : 'bg-[#326318] text-white'
                      }`}
                    >
                      {h.issueOrders
                        ? `Đối chất (${h.issueOrders})`
                        : h.unconfirmedOrders
                          ? `Trực nhận (${h.unconfirmedOrders})`
                          : 'Xem hàng tại hub'}
                    </button>
                    <RowActionMenu
                      ariaLabel={`Thao tác với ${h.name}`}
                      items={[
                        {
                          label: staff.length > 0 ? 'Đổi / thêm người phụ trách' : 'Phân công nhân sự',
                          icon: <UserPlus size={14} />,
                          disabled: !h.active,
                          onClick: () => setAssigningHub(h),
                        },
                        {
                          label: 'Sửa thông tin',
                          icon: <Pencil size={14} />,
                          onClick: () => setEditing(h),
                        },
                        {
                          label: 'Xem trên bản đồ',
                          icon: <Navigation size={14} />,
                          href: `https://www.google.com/maps/search/?api=1&query=${h.latitude},${h.longitude}`,
                        },
                        {
                          label: h.active ? 'Ngưng hoạt động' : 'Mở lại hub',
                          icon: <Power size={14} />,
                          tone: h.active ? 'danger' : 'success',
                          dividerBefore: true,
                          disabled: toggle.isPending,
                          onClick: () => toggle.mutate(h),
                        },
                      ]}
                    />
                  </div>
                </article>
              )
            })}
          </div>

          {/* Desktop table (md+) */}
          <div className="hidden overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm md:block">
            <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-gray-50 text-[11px] font-bold uppercase tracking-wide text-gray-500">
              <tr>
                <th className="whitespace-nowrap px-4 py-3">Hub</th>
                <th className="whitespace-nowrap px-4 py-3">Liên hệ</th>
                {!isHubAdmin && <th className="whitespace-nowrap px-4 py-3">Người phụ trách</th>}
                <th className="whitespace-nowrap px-4 py-3 text-right">Đơn chờ shipper</th>
                <th className="whitespace-nowrap px-4 py-3">Trạng thái</th>
                <th className="whitespace-nowrap px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((h) => (
                /* Bấm vào đâu trên hàng cũng mở hàng của hub, trừ cột nút thao tác */
                <tr key={h.hubId} onClick={() => setViewing({ hub: h, initialState: h.issueOrders ? 'issue' : undefined })} className="cursor-pointer hover:bg-[#f7faf4]">
                  <td className="max-w-[420px] px-4 py-3">
                    <button type="button" title="Xem hàng ở hub này" className="flex w-full cursor-pointer items-center gap-3 text-left">
                      <span className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${h.active ? 'bg-[#eef6e7] text-[#326318]' : 'bg-gray-100 text-gray-400'}`}>
                        <Warehouse size={20} />
                        {!!h.unconfirmedOrders && (
                          <span aria-label={`${h.unconfirmedOrders} đơn chờ xác nhận`} className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-extrabold text-white ring-2 ring-white">
                            {h.unconfirmedOrders}
                          </span>
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-1.5 font-bold text-gray-900">
                          <span className="truncate">{h.name}</span>
                          {!!h.issueOrders && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-extrabold text-red-700">
                              <AlertTriangle size={11} /> {h.issueOrders} sự cố đối chất
                            </span>
                          )}
                          <ChevronRight size={15} className="shrink-0 text-[#326318]" />
                        </p>
                        <p className="truncate text-xs text-gray-500" title={h.address}>{h.address}</p>
                        {h.note && <p className="truncate text-xs italic text-gray-400" title={h.note}>{h.note}</p>}
                      </div>
                    </button>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-600">
                    <p className="flex items-center gap-1.5 tabular-nums"><Phone size={12} /> {h.phone || '—'}</p>
                    <p className="mt-1 flex items-center gap-1.5"><Clock size={12} /> {h.openHours || '—'}</p>
                  </td>
                  {!isHubAdmin && (
                    <td className="max-w-[210px] px-4 py-3 text-xs" onClick={(e) => e.stopPropagation()}>
                      {(() => {
                        const staff = managersByHub.get(h.hubId) ?? []
                        if (staff.length === 0) {
                          if (!h.active) {
                            return (
                              <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] font-semibold text-gray-500">
                                Chưa phân công
                              </span>
                            )
                          }
                          return (
                            <button
                              type="button"
                              onClick={() => setAssigningHub(h)}
                              className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800 transition-colors hover:bg-amber-100"
                            >
                              <UserPlus size={12} /> Phân công
                            </button>
                          )
                        }
                        if (!h.active) {
                          return (
                            <div className="space-y-0.5">
                              <p className="truncate font-semibold text-gray-700" title={staff.map((s) => s.fullName).join(', ')}>
                                {staff[0].fullName}
                                {staff.length > 1 ? ` (+${staff.length - 1})` : ''}
                              </p>
                              <p className="truncate text-[11px] text-gray-400">{staff[0].email}</p>
                            </div>
                          )
                        }
                        return (
                          <button
                            type="button"
                            onClick={() => setAssigningHub(h)}
                            title="Bấm để đổi hoặc thêm nhân sự phụ trách Hub này"
                            className="group block w-full space-y-0.5 rounded-lg px-1.5 py-1 -mx-1.5 text-left transition-colors hover:bg-[#eef6e7]"
                          >
                            <p className="truncate font-semibold text-gray-800 group-hover:text-[#326318]">
                              {staff[0].fullName}
                              {staff.length > 1 ? ` (+${staff.length - 1})` : ''}
                            </p>
                            <p className="truncate text-[11px] text-gray-400">{staff[0].email}</p>
                          </button>
                        )
                      })()}
                    </td>
                  )}
                  <td className="px-4 py-3 text-right font-bold tabular-nums text-gray-900">{h.waitingOrders}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ${h.active ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'}`}>
                      {h.active ? 'Đang hoạt động' : 'Đã ngưng'}
                    </span>
                  </td>
                  <td className="cursor-default px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                    {isHubAdmin ? (
                      <button
                        type="button"
                        onClick={() => setViewing({ hub: h, initialState: h.issueOrders ? 'issue' : undefined })}
                        className={`${action} border-[#326318] bg-[#326318] text-white hover:bg-[#254d12]`}
                      >
                        Nhận hàng / Quét QR
                      </button>
                    ) : (
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {!!h.issueOrders ? (
                          <button
                            type="button"
                            onClick={() => setViewing({ hub: h, initialState: 'issue' })}
                            className={`${action} border-red-200 bg-red-50 text-red-700 hover:bg-red-100`}
                          >
                            <AlertTriangle size={13} /> Đối chất ({h.issueOrders})
                          </button>
                        ) : !!h.unconfirmedOrders ? (
                          <button
                            type="button"
                            onClick={() => setViewing({ hub: h, initialState: 'unconfirmed' })}
                            className={`${action} border-[#326318]/30 bg-[#eef6e7] text-[#326318] hover:bg-[#e1f0d4]`}
                          >
                            Trực nhận ({h.unconfirmedOrders})
                          </button>
                        ) : null}
                        <RowActionMenu
                          ariaLabel={`Thao tác với ${h.name}`}
                          items={[
                            {
                              label: 'Trực hộ / Xem hàng tại hub',
                              icon: <Warehouse size={14} />,
                              onClick: () => setViewing({ hub: h, initialState: h.issueOrders ? 'issue' : undefined }),
                            },
                            {
                              label: (managersByHub.get(h.hubId)?.length ?? 0) > 0 ? 'Đổi / thêm người phụ trách' : 'Phân công nhân sự',
                              icon: <UserPlus size={14} />,
                              disabled: !h.active,
                              onClick: () => setAssigningHub(h),
                            },
                            {
                              label: 'Sửa thông tin',
                              icon: <Pencil size={14} />,
                              onClick: () => setEditing(h),
                            },
                            {
                              label: 'Xem trên bản đồ',
                              icon: <Navigation size={14} />,
                              href: `https://www.google.com/maps/search/?api=1&query=${h.latitude},${h.longitude}`,
                            },
                            {
                              label: h.active ? 'Ngưng hoạt động' : 'Mở lại hub',
                              icon: <Power size={14} />,
                              tone: h.active ? 'danger' : 'success',
                              dividerBefore: true,
                              disabled: toggle.isPending,
                              onClick: () => toggle.mutate(h),
                            },
                          ]}
                        />
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
      {!hubs.isPending && !hubs.isError && <Pagination pageInfo={pageInfo} onPageChange={setPage} />}

      {viewing && (
        <HubGoodsDialog
          hub={viewing.hub}
          initialState={viewing.initialState}
          onClose={() => setViewing(null)}
        />
      )}

      {!isHubAdmin && assigningHub && (
        <QuickAssignManagerModal
          target={{
            scopeType: 'HUB',
            hubId: assigningHub.hubId,
            hubName: assigningHub.name,
            hubAddress: assigningHub.address,
          }}
          inactiveHubIds={inactiveHubIds}
          onClose={() => setAssigningHub(null)}
          onAssigned={(text) => setNotice({ ok: true, text })}
        />
      )}

      {!isHubAdmin && editing && (
        <HubDialog
          hub={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(h, created) => {
            setEditing(null)
            setNotice({ ok: true, text: created ? `Đã thêm hub ${h.name}.` : `Đã lưu hub ${h.name}.` })
            qc.invalidateQueries({ queryKey: KEY })
          }}
        />
      )}
    </div>
  )
}

function HubDialog({ hub, onClose, onSaved }: { hub: DeliveryHub | null; onClose: () => void; onSaved: (h: DeliveryHub, created: boolean) => void }) {
  const qc = useQueryClient()
  const [name, setName] = useState(hub?.name ?? '')
  const [address, setAddress] = useState<AddressValue>(
    hub ? { ...EMPTY_ADDRESS, detail: hub.address, lat: hub.latitude, lng: hub.longitude } : EMPTY_ADDRESS,
  )
  const [phone, setPhone] = useState(hub?.phone ?? '')
  const [openHours, setOpenHours] = useState(hub?.openHours ?? '6:00 – 20:00')
  const [note, setNote] = useState(hub?.note ?? '')
  const [tried, setTried] = useState(false)

  // Sửa hub: tách địa chỉ đã lưu về tỉnh / phường để ô chọn hiện đúng
  useEffect(() => {
    if (!hub) return
    parseAddress(qc, hub.address, { lat: hub.latitude, lng: hub.longitude }).then(setAddress).catch(() => undefined)
  }, [hub, qc])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const fullAddress = composeAddress(address)
  const errors = {
    name: !name.trim() ? 'Nhập tên hub' : null,
    address: !fullAddress.trim() ? 'Chọn địa chỉ hub' : null,
    pin: address.lat == null || address.lng == null ? 'Ghim vị trí hub trên bản đồ' : null,
  }
  const valid = Object.values(errors).every((e) => !e)

  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: name.trim(),
        address: fullAddress,
        latitude: address.lat as number,
        longitude: address.lng as number,
        phone: phone.trim() || undefined,
        openHours: openHours.trim() || undefined,
        note: note.trim() || undefined,
      }
      return hub ? adminHubService.update(hub.hubId, body) : adminHubService.create(body)
    },
    onSuccess: (h) => onSaved(h, !hub),
  })

  const input = 'w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm focus:border-[#4a7c2f] focus:outline-none'

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/45 sm:items-center sm:p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className="flex max-h-[96dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:rounded-3xl sm:pb-0">
        <header className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
          <h3 className="text-lg font-black text-gray-900">{hub ? `Sửa ${/^hub\b/i.test(hub.name) ? hub.name : `hub ${hub.name}`}` : 'Thêm điểm trung chuyển'}</h3>
          <button type="button" aria-label="Đóng" onClick={onClose} className="rounded-full p-2 text-gray-500 hover:bg-gray-100"><X size={18} /></button>
        </header>
        <form
          className="flex flex-col gap-4 overflow-y-auto px-6 py-5"
          onSubmit={(e) => {
            e.preventDefault()
            setTried(true)
            if (valid) save.mutate()
          }}
        >
          <label className="text-xs font-bold text-gray-700">
            Tên hub
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={150} placeholder="Vd: Hub Thủ Đức" className={`mt-1.5 ${input}`} />
            {tried && errors.name && <span className="mt-1 block text-xs font-semibold text-red-600">{errors.name}</span>}
          </label>
          <div>
            <p className="mb-1.5 text-xs font-bold text-gray-700">Địa chỉ và vị trí trên bản đồ</p>
            <AddressPicker value={address} onChange={setAddress} required />
            {tried && (errors.address || errors.pin) && <p className="mt-1 text-xs font-semibold text-red-600">{errors.address ?? errors.pin}</p>}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-bold text-gray-700">
              Số điện thoại người trực
              <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" className={`mt-1.5 ${input}`} />
            </label>
            <label className="text-xs font-bold text-gray-700">
              Giờ nhận / giao hàng
              <input value={openHours} onChange={(e) => setOpenHours(e.target.value)} placeholder="6:00 – 20:00" className={`mt-1.5 ${input}`} />
            </label>
          </div>
          <label className="text-xs font-bold text-gray-700">
            Ghi chú cho shipper (tuỳ chọn)
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} placeholder="Vd: vào cổng sau, gọi trước 10 phút" className={`mt-1.5 ${input}`} />
          </label>
          {save.isError && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{getErrorMessage(save.error, 'Không lưu được hub.')}</p>}
          <button type="submit" disabled={save.isPending} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#326318] px-4 py-3 text-sm font-bold text-white disabled:opacity-50">
            {save.isPending && <Loader2 size={16} className="animate-spin" />} {hub ? 'Lưu thay đổi' : 'Thêm hub'}
          </button>
        </form>
      </div>
    </div>,
    document.body,
  )
}
