import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  Building2,
  Flame,
  Loader2,
  Lock,
  Mail,
  Pencil,
  Phone,
  RotateCcw,
  Search,
  Trash2,
  Unlock,
  UserPlus,
  Users,
  Warehouse,
  X,
} from 'lucide-react'
import {
  adminCampaignService,
  adminHubService,
  type CampaignResponse,
  type CampaignStatus,
  type DeliveryHub,
  type HubManager,
  type SubAdminScopeType,
} from '@/services'
import { globalShowConfirm } from '@/components/common/Popup'
import { CustomSelect } from '@/components/common/CustomSelect'
import Pagination from '@/components/ui/Pagination'
import RowActionMenu from './RowActionMenu'
import { getErrorMessage } from '@/utils'

export const HUB_MANAGERS_KEY = ['admin-hub-managers'] as const
const HUBS_KEY = ['admin-hubs'] as const
const CAMPAIGNS_KEY = ['admin-campaigns', 'for-sub-admins'] as const
const PAGE_SIZE = 10

type ScopeFilter = 'ALL' | SubAdminScopeType
type StatusFilter = 'ALL' | 'ACTIVE' | 'LOCKED'

const CAMPAIGN_STATUS_LABEL: Record<CampaignStatus, string> = {
  DRAFT: 'Chuẩn bị',
  ACTIVE: 'Đang mở đặt trước',
  THRESHOLD_MET: 'Đủ ngưỡng',
  FULFILLING: 'Đang gom hàng',
  COMPLETED: 'Đã hoàn tất',
  CANCELLED: 'Đã huỷ',
}

const isAssignableCampaign = (c: CampaignResponse) =>
  c.status !== 'COMPLETED' && c.status !== 'CANCELLED'

const scopeOf = (m: HubManager): SubAdminScopeType =>
  m.scopeType ?? (m.campaignId != null && m.hubId == null ? 'CAMPAIGN' : 'HUB')

const fmtDate = (v?: string | null) =>
  v
    ? new Date(v).toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : '—'

const initialsOf = (name?: string | null) => {
  if (!name?.trim()) return 'AC'
  return name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
}

/**
 * Trang quản lý nhân sự Admin con (chỉ dành cho Admin tổng):
 * - Admin Hub (gắn 1 điểm trung chuyển): nhận hàng, quét QR, đối soát sự cố tại Hub.
 * - Admin Chiến dịch (gắn 1 chiến dịch giải cứu): duyệt nhà vườn, cân hàng, đóng gói, gọi xe ra hub.
 */
export default function AdminHubManagers() {
  const qc = useQueryClient()
  const managersQuery = useQuery({
    queryKey: HUB_MANAGERS_KEY,
    queryFn: () => adminHubService.listManagers(),
  })
  const hubsQuery = useQuery({
    queryKey: HUBS_KEY,
    queryFn: () => adminHubService.list(false),
  })
  const campaignsQuery = useQuery({
    queryKey: CAMPAIGNS_KEY,
    queryFn: () => adminCampaignService.list(undefined, 0, 100),
  })

  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('ALL')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')
  const [hubFilter, setHubFilter] = useState<number>(0)
  const [campaignFilter, setCampaignFilter] = useState<number>(0)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)
  const [modal, setModal] = useState<
    | { mode: 'create'; presetScope?: SubAdminScopeType; presetHubId?: number }
    | { mode: 'edit'; manager: HubManager; activateOnSave?: boolean }
    | null
  >(null)

  const managers = managersQuery.data ?? []
  const hubs = hubsQuery.data ?? []
  const campaigns = campaignsQuery.data?.content ?? []
  const activeHubs = useMemo(() => hubs.filter((h) => h.active), [hubs])
  const assignableCampaigns = useMemo(() => campaigns.filter(isAssignableCampaign), [campaigns])

  const hubMap = useMemo(() => {
    const map = new Map<number, DeliveryHub>()
    for (const h of hubs) map.set(h.hubId, h)
    return map
  }, [hubs])

  const campaignMap = useMemo(() => {
    const map = new Map<number, CampaignResponse>()
    for (const c of campaigns) map.set(c.campaignId, c)
    return map
  }, [campaigns])

  // Các Hub đang hoạt động nhưng chưa có nhân sự ACTIVE phụ trách
  const uncoveredHubs = useMemo(() => {
    const coveredIds = new Set(
      managers
        .filter((m) => m.status === 'ACTIVE' && scopeOf(m) === 'HUB' && m.hubId != null)
        .map((m) => m.hubId as number),
    )
    return activeHubs.filter((h) => !coveredIds.has(h.hubId))
  }, [activeHubs, managers])

  const hubAdminCount = managers.filter((m) => scopeOf(m) === 'HUB').length
  const campaignAdminCount = managers.filter((m) => scopeOf(m) === 'CAMPAIGN').length

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return managers.filter((m) => {
      const sc = scopeOf(m)
      if (scopeFilter !== 'ALL' && sc !== scopeFilter) return false
      if (statusFilter === 'ACTIVE' && m.status !== 'ACTIVE') return false
      if (statusFilter === 'LOCKED' && m.status === 'ACTIVE') return false
      if (hubFilter > 0 && m.hubId !== hubFilter) return false
      if (campaignFilter > 0 && m.campaignId !== campaignFilter) return false
      if (q) {
        const hay = `${m.fullName} ${m.email} ${m.phoneNumber ?? ''} ${m.hubName ?? ''} ${m.campaignCode ?? ''} ${m.campaignTitle ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [managers, scopeFilter, statusFilter, hubFilter, campaignFilter, search])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages - 1)
  const rows = filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE)
  const pageInfo = {
    page: currentPage,
    size: PAGE_SIZE,
    totalElements: filtered.length,
    totalPages,
    first: currentPage === 0,
    last: currentPage === totalPages - 1,
  }

  const hasActiveFilter =
    scopeFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    hubFilter > 0 ||
    campaignFilter > 0 ||
    search.trim() !== ''

  const toggleStatus = useMutation({
    mutationFn: ({ userId, status }: { userId: number; status: 'ACTIVE' | 'LOCKED' }) =>
      adminHubService.updateManager(userId, { status }),
    onSuccess: (updated) => {
      setNotice({
        ok: true,
        text:
          updated.status === 'ACTIVE'
            ? `Đã mở khoá tài khoản ${updated.fullName} (${updated.email}).`
            : `Đã khoá tài khoản ${updated.fullName}. Phiên đăng nhập hiện tại sẽ bị chặn ngay lập tức.`,
      })
      qc.invalidateQueries({ queryKey: HUB_MANAGERS_KEY })
    },
    onError: (e) => setNotice({ ok: false, text: getErrorMessage(e, 'Không cập nhật được trạng thái tài khoản.') }),
  })

  const deleteMutation = useMutation({
    mutationFn: (m: HubManager) => adminHubService.deleteManager(m.userId),
    onSuccess: (_void, m) => {
      setNotice({
        ok: true,
        text: `Đã xoá hẳn tài khoản ${m.fullName} (${m.email}).`,
      })
      qc.invalidateQueries({ queryKey: HUB_MANAGERS_KEY })
      qc.invalidateQueries({ queryKey: HUBS_KEY })
    },
    onError: (e) => setNotice({ ok: false, text: getErrorMessage(e, 'Không xoá được tài khoản nhân sự.') }),
  })

  const handleToggleLock = async (m: HubManager) => {
    const locking = m.status === 'ACTIVE'
    if (!locking && m.hubId == null && m.campaignId == null) {
      setModal({ mode: 'edit', manager: m, activateOnSave: true })
      return
    }
    const isCamp = scopeOf(m) === 'CAMPAIGN'
    const scopeLabel = isCamp
      ? `chiến dịch ${m.campaignTitle || m.campaignCode || ''}`
      : `Hub ${m.hubName ?? ''}`
    const ok = await globalShowConfirm(
      locking ? 'Khoá tài khoản nhân sự' : 'Mở khoá tài khoản nhân sự',
      locking
        ? `Bạn có chắc muốn khoá tài khoản "${m.fullName}" (${m.email})? Nhân sự này sẽ lập tức mất quyền truy cập ${scopeLabel}.`
        : `Mở khoá lại tài khoản "${m.fullName}" (${m.email}) để tiếp tục phụ trách ${scopeLabel}?`,
    )
    if (!ok) return
    toggleStatus.mutate({ userId: m.userId, status: locking ? 'LOCKED' : 'ACTIVE' })
  }

  const handleDeleteManager = async (m: HubManager, canDeleteDirectly: boolean) => {
    const isCamp = scopeOf(m) === 'CAMPAIGN'
    if (!canDeleteDirectly) {
      setNotice({
        ok: false,
        text: isCamp
          ? `Tài khoản "${m.fullName}" đang hoạt động trên chiến dịch chưa đóng. Hãy Khoá tài khoản trước (hoặc chờ chiến dịch kết thúc) rồi xoá.`
          : `Tài khoản "${m.fullName}" đang trực ${m.hubName ?? 'Hub'} đang hoạt động. Hãy Khoá tài khoản trước rồi mới xoá.`,
      })
      return
    }
    const scopeLabel = isCamp
      ? `chiến dịch ${m.campaignTitle || m.campaignCode || ''}`
      : `Hub ${m.hubName ?? ''}`
    const ok = await globalShowConfirm(
      'Xoá vĩnh viễn tài khoản nhân sự',
      `Bạn có chắc muốn xoá hẳn tài khoản "${m.fullName}" (${m.email}) phụ trách ${scopeLabel}? Hành động này không thể hoàn tác và sẽ giải phóng email/SĐT để tái sử dụng.`,
    )
    if (!ok) return
    deleteMutation.mutate(m)
  }

  const clearFilters = () => {
    setScopeFilter('ALL')
    setStatusFilter('ALL')
    setHubFilter(0)
    setCampaignFilter(0)
    setSearch('')
    setPage(0)
  }

  const canCreateAny = activeHubs.length > 0 || assignableCampaigns.length > 0

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-gray-900">
            Nhân sự vận hành
          </h2>
          <p className="mt-1 text-sm font-normal text-gray-500">
            Phân công nhân sự trực điểm trung chuyển (Quản lý Hub) và điều hành thu gom, đóng gói chiến dịch giải cứu (Quản lý Chiến dịch).
          </p>
        </div>
        <button
          type="button"
          disabled={!canCreateAny}
          onClick={() => setModal({ mode: 'create' })}
          className="inline-flex items-center gap-2 rounded-xl bg-[#326318] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#254d12] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <UserPlus size={16} /> Thêm nhân sự
        </button>
      </div>

      {/* Notice */}
      {notice && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-medium ${
            notice.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            aria-label="Đóng thông báo"
            onClick={() => setNotice(null)}
            className="rounded-full p-1 hover:bg-black/5"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500">Tổng nhân sự</span>
            <Users size={16} className="text-[#326318]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-gray-900">{managers.length}</p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500">Quản lý Hub</span>
            <Warehouse size={16} className="text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-emerald-700">{hubAdminCount}</p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500">Quản lý Chiến dịch</span>
            <Flame size={16} className="text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-amber-700">{campaignAdminCount}</p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500">Hub chưa có người trực</span>
            <Building2 size={16} className={uncoveredHubs.length > 0 ? 'text-amber-600' : 'text-gray-400'} />
          </div>
          <p
            className={`mt-2 text-2xl font-extrabold tabular-nums ${
              uncoveredHubs.length > 0 ? 'text-amber-700' : 'text-gray-900'
            }`}
          >
            {uncoveredHubs.length}
          </p>
        </div>
      </div>

      {/* Warning banner if active hubs have no assigned manager */}
      {!hubsQuery.isPending && !managersQuery.isPending && uncoveredHubs.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold">
                Có {uncoveredHubs.length} điểm trung chuyển đang hoạt động chưa có nhân sự trực:
              </p>
              <p className="mt-0.5 text-xs text-amber-800">
                {uncoveredHubs.map((h) => h.name).join(' · ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setModal({ mode: 'create', presetScope: 'HUB', presetHubId: uncoveredHubs[0].hubId })}
            className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
          >
            Phân công ngay
          </button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Lọc theo vai trò">
          {(
            [
              { id: 'ALL', label: `Tất cả (${managers.length})` },
              { id: 'HUB', label: `Quản lý Hub (${hubAdminCount})` },
              { id: 'CAMPAIGN', label: `Quản lý Chiến dịch (${campaignAdminCount})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={scopeFilter === f.id}
              onClick={() => {
                setScopeFilter(f.id)
                if (f.id === 'HUB') setCampaignFilter(0)
                if (f.id === 'CAMPAIGN') setHubFilter(0)
                setPage(0)
              }}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                scopeFilter === f.id
                  ? 'border-[#326318] bg-[#326318] text-white'
                  : 'border-gray-200 bg-white text-gray-600 hover:border-[#9ed67d]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-40">
            <CustomSelect<StatusFilter>
              ariaLabel="Lọc theo trạng thái"
              value={statusFilter}
              onChange={(v) => {
                setStatusFilter(v)
                setPage(0)
              }}
              options={[
                { value: 'ALL', label: 'Mọi trạng thái' },
                { value: 'ACTIVE', label: 'Đang hoạt động' },
                { value: 'LOCKED', label: 'Đã khoá' },
              ]}
            />
          </div>

          {scopeFilter !== 'CAMPAIGN' && (
            <div className="w-52">
              <CustomSelect<number>
                ariaLabel="Lọc theo Hub"
                value={hubFilter}
                menuMinWidth={260}
                onChange={(v) => {
                  setHubFilter(v)
                  setPage(0)
                }}
                options={[
                  { value: 0, label: `Tất cả Hub (${hubs.length})` },
                  ...hubs.map((h) => ({
                    value: h.hubId,
                    label: `${h.name}${!h.active ? ' (Đã ngưng)' : ''}`,
                    sublabel: h.address || undefined,
                  })),
                ]}
              />
            </div>
          )}

          {scopeFilter === 'CAMPAIGN' && (
            <div className="w-60">
              <CustomSelect<number>
                ariaLabel="Lọc theo chiến dịch"
                value={campaignFilter}
                menuMinWidth={320}
                onChange={(v) => {
                  setCampaignFilter(v)
                  setPage(0)
                }}
                options={[
                  { value: 0, label: `Tất cả chiến dịch (${campaigns.length})` },
                  ...campaigns.map((c) => ({
                    value: c.campaignId,
                    label: c.title,
                    sublabel: `${c.code} · ${CAMPAIGN_STATUS_LABEL[c.status]}`,
                  })),
                ]}
              />
            </div>
          )}

          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(0)
              }}
              placeholder="Tìm tên, email, SĐT, hub, chiến dịch..."
              className="w-56 rounded-xl border border-gray-200 bg-white py-2 pl-9 pr-3 text-xs text-gray-800 placeholder:text-gray-400 focus:border-[#326318] focus:outline-none sm:w-64"
            />
          </div>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-600 hover:bg-gray-50"
            >
              <RotateCcw size={13} /> Xoá lọc
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      {managersQuery.isPending ? (
        <div className="space-y-2 rounded-2xl border border-gray-200 bg-white p-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-gray-100" />
          ))}
        </div>
      ) : managersQuery.isError ? (
        <div className="rounded-xl bg-red-50 p-4 text-sm font-semibold text-red-700">
          {getErrorMessage(managersQuery.error, 'Không tải được danh sách nhân sự vận hành.')}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500">
          {managers.length === 0
            ? 'Chưa có nhân sự vận hành nào. Bấm "Thêm nhân sự" để phân công phụ trách Hub hoặc Chiến dịch.'
            : 'Không tìm thấy nhân sự phù hợp với bộ lọc hiện tại.'}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold text-gray-500">
              <tr>
                <th className="px-4 py-3">Nhân sự</th>
                <th className="px-4 py-3">Vai trò</th>
                <th className="px-4 py-3">Phạm vi phụ trách</th>
                <th className="px-4 py-3">Liên hệ</th>
                <th className="px-4 py-3">Ngày tạo</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((m) => {
                const sc = scopeOf(m)
                const isCamp = sc === 'CAMPAIGN'
                const hub = m.hubId != null ? hubMap.get(m.hubId) : undefined
                const campaign = m.campaignId != null ? campaignMap.get(m.campaignId) : undefined
                const campaignClosed =
                  campaign != null && (campaign.status === 'COMPLETED' || campaign.status === 'CANCELLED')
                const canDeleteManager =
                  m.status === 'LOCKED' || campaignClosed || (hub != null && !hub.active)

                return (
                  <tr key={m.userId} className="hover:bg-[#f7faf4]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ${
                            m.status !== 'ACTIVE'
                              ? 'bg-gray-100 text-gray-500'
                              : isCamp
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-[#eef6e7] text-[#326318]'
                          }`}
                        >
                          {initialsOf(m.fullName)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-bold text-gray-900">{m.fullName}</p>
                          <p className="text-xs text-gray-400">ID #{m.userId}</p>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {isCamp ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">
                          <Flame size={12} /> Quản lý Chiến dịch
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eef6e7] px-2.5 py-1 text-xs font-semibold text-[#326318]">
                          <Warehouse size={12} /> Quản lý Hub
                        </span>
                      )}
                    </td>
                    <td className="max-w-[290px] px-4 py-3">
                      {isCamp ? (
                        <>
                          <p className="truncate font-semibold text-gray-900" title={m.campaignTitle ?? undefined}>
                            {m.campaignTitle || (m.campaignId != null ? `Chiến dịch #${m.campaignId}` : '—')}
                          </p>
                          <p className="truncate text-xs text-gray-500">
                            {m.campaignCode ? `${m.campaignCode}` : ''}
                            {campaign ? ` · ${CAMPAIGN_STATUS_LABEL[campaign.status]}` : ''}
                          </p>
                          {campaignClosed && (
                            <span className="mt-0.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                              Chiến dịch đã đóng — có thể đổi chiến dịch hoặc xoá
                            </span>
                          )}
                        </>
                      ) : (
                        <>
                          <p className="truncate font-semibold text-gray-900">
                            {m.hubName || (m.hubId != null ? `Hub #${m.hubId}` : '—')}
                          </p>
                          {hub?.address && (
                            <p className="truncate text-xs text-gray-500" title={hub.address}>
                              {hub.address}
                            </p>
                          )}
                          {hub && !hub.active && (
                            <span className="mt-0.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                              Hub đã ngưng
                            </span>
                          )}
                        </>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-600">
                      <p className="flex items-center gap-1.5">
                        <Mail size={12} className="text-gray-400" /> {m.email}
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 tabular-nums">
                        <Phone size={12} className="text-gray-400" /> {m.phoneNumber || '—'}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-gray-500">
                      {fmtDate(m.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          m.status === 'ACTIVE'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {m.status === 'ACTIVE' ? 'Đang hoạt động' : 'Đã khoá'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <RowActionMenu
                        ariaLabel={`Thao tác với ${m.fullName}`}
                        items={[
                          {
                            label: 'Sửa thông tin / Đổi phân công',
                            icon: <Pencil size={14} />,
                            onClick: () => setModal({ mode: 'edit', manager: m }),
                          },
                          {
                            label:
                              m.status === 'ACTIVE'
                                ? 'Khoá tài khoản'
                                : m.hubId == null && m.campaignId == null
                                  ? 'Phân công & Mở khoá'
                                  : 'Mở khoá tài khoản',
                            icon: m.status === 'ACTIVE' ? <Lock size={14} /> : <Unlock size={14} />,
                            tone: m.status === 'ACTIVE' ? 'danger' : 'success',
                            dividerBefore: true,
                            disabled: toggleStatus.isPending || deleteMutation.isPending,
                            onClick: () => void handleToggleLock(m),
                          },
                          {
                            label: 'Xoá tài khoản',
                            icon: <Trash2 size={14} />,
                            tone: 'danger',
                            disabled: deleteMutation.isPending || toggleStatus.isPending,
                            onClick: () => void handleDeleteManager(m, canDeleteManager),
                          },
                        ]}
                      />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {!managersQuery.isPending && !managersQuery.isError && filtered.length > 0 && (
        <Pagination pageInfo={pageInfo} onPageChange={setPage} />
      )}

      {modal && (
        <HubManagerFormModal
          modal={modal}
          hubs={hubs}
          activeHubs={activeHubs}
          campaigns={campaigns}
          assignableCampaigns={assignableCampaigns}
          onClose={() => setModal(null)}
          onSaved={(saved, created, activated) => {
            setModal(null)
            const isCamp = scopeOf(saved) === 'CAMPAIGN'
            const targetName = isCamp
              ? `chiến dịch ${saved.campaignTitle || saved.campaignCode || `#${saved.campaignId}`}`
              : `Hub ${saved.hubName ?? `#${saved.hubId}`}`
            setNotice({
              ok: true,
              text: created
                ? `Đã tạo tài khoản ${isCamp ? 'Quản lý Chiến dịch' : 'Quản lý Hub'} ${saved.fullName} (${saved.email}) phụ trách ${targetName}.`
                : activated
                  ? `Đã phân công & mở khoá tài khoản ${saved.fullName} (${saved.email}) → ${targetName}.`
                  : `Đã cập nhật phân công nhân sự ${saved.fullName} → ${targetName}.`,
            })
            qc.invalidateQueries({ queryKey: HUB_MANAGERS_KEY })
          }}
        />
      )}
    </div>
  )
}

function HubManagerFormModal({
  modal,
  hubs,
  activeHubs,
  campaigns,
  assignableCampaigns,
  onClose,
  onSaved,
}: {
  modal:
    | { mode: 'create'; presetScope?: SubAdminScopeType; presetHubId?: number }
    | { mode: 'edit'; manager: HubManager; activateOnSave?: boolean }
  hubs: DeliveryHub[]
  activeHubs: DeliveryHub[]
  campaigns: CampaignResponse[]
  assignableCampaigns: CampaignResponse[]
  onClose: () => void
  onSaved: (m: HubManager, created: boolean, activated: boolean) => void
}) {
  const isEdit = modal.mode === 'edit'
  const activateOnSave = modal.mode === 'edit' && Boolean(modal.activateOnSave)
  const existing = isEdit ? modal.manager : null
  const initialScope: SubAdminScopeType =
    modal.mode === 'edit'
      ? scopeOf(modal.manager)
      : modal.presetScope ?? (activeHubs.length > 0 ? 'HUB' : 'CAMPAIGN')

  const [scopeType, setScopeType] = useState<SubAdminScopeType>(initialScope)
  const [fullName, setFullName] = useState(existing?.fullName ?? '')
  const [email, setEmail] = useState(existing?.email ?? '')
  const [password, setPassword] = useState('')
  const [phoneNumber, setPhoneNumber] = useState(existing?.phoneNumber ?? '')
  const [hubId, setHubId] = useState<number>(
    existing?.hubId ?? (!isEdit ? modal.presetHubId : undefined) ?? activeHubs[0]?.hubId ?? 0,
  )
  const [campaignId, setCampaignId] = useState<number>(
    existing?.campaignId ?? assignableCampaigns[0]?.campaignId ?? 0,
  )
  const [tried, setTried] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  const selectableHubs = useMemo(() => {
    if (!isEdit || !existing?.hubId) return activeHubs
    const hasExisting = activeHubs.some((h) => h.hubId === existing.hubId)
    if (hasExisting) return activeHubs
    const oldHub = hubs.find((h) => h.hubId === existing.hubId)
    return oldHub ? [oldHub, ...activeHubs] : activeHubs
  }, [isEdit, existing?.hubId, activeHubs, hubs])

  const selectableCampaigns = useMemo(() => {
    if (!isEdit || !existing?.campaignId) return assignableCampaigns
    const hasExisting = assignableCampaigns.some((c) => c.campaignId === existing.campaignId)
    if (hasExisting) return assignableCampaigns
    const oldCamp = campaigns.find((c) => c.campaignId === existing.campaignId)
    return oldCamp ? [oldCamp, ...assignableCampaigns] : assignableCampaigns
  }, [isEdit, existing?.campaignId, assignableCampaigns, campaigns])

  const errors = {
    fullName: !fullName.trim() ? 'Nhập họ tên nhân sự' : null,
    email:
      !isEdit && (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
        ? 'Nhập email hợp lệ'
        : null,
    password: !isEdit && password.length < 8 ? 'Mật khẩu tối thiểu 8 ký tự' : null,
    target:
      scopeType === 'HUB'
        ? !hubId
          ? 'Chọn điểm trung chuyển phụ trách'
          : null
        : !campaignId
          ? 'Chọn chiến dịch phụ trách'
          : null,
  }
  const valid = Object.values(errors).every((e) => !e)

  const save = useMutation({
    mutationFn: () =>
      isEdit && existing
        ? adminHubService.updateManager(existing.userId, {
            fullName: fullName.trim(),
            phoneNumber: phoneNumber.trim(),
            scopeType,
            ...(scopeType === 'HUB' ? { hubId } : { campaignId }),
            ...(activateOnSave ? { status: 'ACTIVE' as const } : {}),
          })
        : adminHubService.createManager({
            email: email.trim(),
            password,
            fullName: fullName.trim(),
            phoneNumber: phoneNumber.trim() || undefined,
            scopeType,
            ...(scopeType === 'HUB' ? { hubId } : { campaignId }),
          }),
    onSuccess: (res) => onSaved(res, !isEdit, activateOnSave),
    onError: (e) => setErrorText(getErrorMessage(e, 'Không lưu được thông tin nhân sự.')),
  })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    setErrorText(null)
    if (!valid || save.isPending) return
    save.mutate()
  }

  const targetEmpty =
    scopeType === 'HUB' ? selectableHubs.length === 0 : selectableCampaigns.length === 0

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={
          activateOnSave
            ? 'Phân công & Mở khoá nhân sự'
            : isEdit
              ? 'Chỉnh sửa nhân sự vận hành'
              : 'Thêm nhân sự vận hành'
        }
        className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-6 py-4">
          <div>
            <h3 className="text-lg font-bold text-gray-900">
              {activateOnSave
                ? 'Phân công & Mở khoá nhân sự'
                : isEdit
                  ? 'Chỉnh sửa nhân sự vận hành'
                  : 'Thêm nhân sự vận hành'}
            </h3>
            <p className="text-xs text-gray-500">
              {activateOnSave
                ? 'Nhân sự này chưa được gắn Hub/Chiến dịch. Hãy chọn phạm vi phụ trách để mở khoá tài khoản.'
                : isEdit
                  ? 'Cập nhật thông tin liên hệ hoặc điều chuyển sang Hub / Chiến dịch khác (có hiệu lực ngay).'
                  : 'Tài khoản được kích hoạt ngay và chỉ có quyền vận hành đúng phạm vi được phân công.'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-4 p-6">
          {errorText && (
            <div className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
              {errorText}
            </div>
          )}

          {/* Scope selector */}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-gray-700">Loại phụ trách *</label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setScopeType('HUB')
                  if (!hubId && activeHubs[0]) setHubId(activeHubs[0].hubId)
                }}
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                  scopeType === 'HUB'
                    ? 'border-[#326318] bg-[#f4f9ef] text-[#326318]'
                    : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
                }`}
              >
                <Warehouse size={18} className="mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-bold">Quản lý Hub</p>
                  <p className="mt-0.5 text-xs font-normal opacity-80">Trực nhận hàng &amp; giao shipper lẻ tại 1 Hub</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setScopeType('CAMPAIGN')
                  if (!campaignId && assignableCampaigns[0]) setCampaignId(assignableCampaigns[0].campaignId)
                }}
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                  scopeType === 'CAMPAIGN'
                    ? 'border-amber-600 bg-amber-50 text-amber-900'
                    : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
                }`}
              >
                <Flame size={18} className="mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-bold">Quản lý Chiến dịch</p>
                  <p className="mt-0.5 text-xs font-normal opacity-80">Thu gom, cân hàng, đóng gói &amp; điều phối 1 chiến dịch</p>
                </div>
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-gray-700">Họ tên *</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nguyễn Văn A"
              className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:border-[#326318] focus:outline-none"
            />
            {tried && errors.fullName && <p className="mt-1 text-xs text-red-600">{errors.fullName}</p>}
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-gray-700">Email đăng nhập *</label>
            <input
              type="email"
              value={email}
              disabled={isEdit}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={scopeType === 'CAMPAIGN' ? 'chiendich.01@capnong.vn' : 'hub.thuduc@capnong.vn'}
              className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:border-[#326318] focus:outline-none disabled:bg-gray-100 disabled:text-gray-500"
            />
            {tried && errors.email && <p className="mt-1 text-xs text-red-600">{errors.email}</p>}
          </div>

          {!isEdit && (
            <div>
              <label className="mb-1 block text-xs font-bold text-gray-700">Mật khẩu *</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Tối thiểu 8 ký tự"
                className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:border-[#326318] focus:outline-none"
              />
              {tried && errors.password && <p className="mt-1 text-xs text-red-600">{errors.password}</p>}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-gray-700">Số điện thoại</label>
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="0901234567"
                className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:border-[#326318] focus:outline-none"
              />
            </div>

            <div>
              {scopeType === 'HUB' ? (
                <>
                  <label className="mb-1 block text-xs font-bold text-gray-700">Hub phụ trách *</label>
                  <CustomSelect<number>
                    ariaLabel="Hub phụ trách"
                    value={hubId}
                    onChange={setHubId}
                    placeholder="Chọn điểm trung chuyển..."
                    menuMinWidth={280}
                    error={Boolean(tried && errors.target)}
                    options={selectableHubs.map((h) => ({
                      value: h.hubId,
                      label: `${h.name}${!h.active ? ' (Đã ngưng)' : ''}`,
                      sublabel: h.address || undefined,
                    }))}
                  />
                </>
              ) : (
                <>
                  <label className="mb-1 block text-xs font-bold text-gray-700">Chiến dịch phụ trách *</label>
                  <CustomSelect<number>
                    ariaLabel="Chiến dịch phụ trách"
                    value={campaignId}
                    onChange={setCampaignId}
                    placeholder="Chọn chiến dịch..."
                    menuMinWidth={320}
                    error={Boolean(tried && errors.target)}
                    options={selectableCampaigns.map((c) => ({
                      value: c.campaignId,
                      label: c.title,
                      sublabel: `${c.code} · ${CAMPAIGN_STATUS_LABEL[c.status]}`,
                    }))}
                  />
                </>
              )}
              {tried && errors.target && <p className="mt-1 text-xs text-red-600">{errors.target}</p>}
            </div>
          </div>

          {scopeType === 'CAMPAIGN' && (
            <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              Quản lý Chiến dịch chỉ thao tác được trên đúng chiến dịch được gán (không được tạo/huỷ chiến dịch hay duyệt hoàn tiền báo hư từ ví sàn).
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-gray-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-bold text-gray-600 hover:bg-gray-50"
            >
              Huỷ
            </button>
            <button
              type="submit"
              disabled={save.isPending || targetEmpty}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#326318] px-5 py-2 text-sm font-bold text-white hover:bg-[#254d12] disabled:opacity-50"
            >
              {save.isPending && <Loader2 size={15} className="animate-spin" />}
              {activateOnSave ? 'Phân công & Mở khoá' : isEdit ? 'Lưu thay đổi' : 'Tạo tài khoản'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
