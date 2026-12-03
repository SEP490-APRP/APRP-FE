import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  Pencil,
  Phone,
  RotateCcw,
  Search,
  Unlock,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { adminHubService, type DeliveryHub, type HubManager } from '@/services'
import { globalShowConfirm } from '@/components/common/Popup'
import Pagination from '@/components/ui/Pagination'
import RowActionMenu from './RowActionMenu'
import { getErrorMessage } from '@/utils'

export const HUB_MANAGERS_KEY = ['admin-hub-managers'] as const
const HUBS_KEY = ['admin-hubs'] as const
const PAGE_SIZE = 10

type StatusFilter = 'ALL' | 'ACTIVE' | 'LOCKED'

const fmtDate = (v?: string | null) =>
  v
    ? new Date(v).toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : '—'

const initialsOf = (name?: string | null) => {
  if (!name?.trim()) return 'AH'
  return name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
}

/**
 * Trang quản lý nhân sự Admin khu vực / Admin Hub (chỉ dành cho Admin tổng).
 * Mỗi nhân sự dùng chung role ADMIN nhưng gắn cố định 1 Hub, chỉ có quyền nhận hàng & báo sự cố tại Hub đó.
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

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')
  const [hubFilter, setHubFilter] = useState<number>(0)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)
  const [modal, setModal] = useState<
    | { mode: 'create'; presetHubId?: number }
    | { mode: 'edit'; manager: HubManager }
    | null
  >(null)

  const managers = managersQuery.data ?? []
  const hubs = hubsQuery.data ?? []
  const activeHubs = useMemo(() => hubs.filter((h) => h.active), [hubs])

  const hubMap = useMemo(() => {
    const map = new Map<number, DeliveryHub>()
    for (const h of hubs) map.set(h.hubId, h)
    return map
  }, [hubs])

  // Các Hub đang hoạt động nhưng chưa có nhân sự nào ở trạng thái ACTIVE phụ trách
  const uncoveredHubs = useMemo(() => {
    const coveredIds = new Set(
      managers.filter((m) => m.status === 'ACTIVE' && m.hubId != null).map((m) => m.hubId as number),
    )
    return activeHubs.filter((h) => !coveredIds.has(h.hubId))
  }, [activeHubs, managers])

  const activeCount = managers.filter((m) => m.status === 'ACTIVE').length
  const lockedCount = managers.filter((m) => m.status !== 'ACTIVE').length

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return managers.filter((m) => {
      if (statusFilter === 'ACTIVE' && m.status !== 'ACTIVE') return false
      if (statusFilter === 'LOCKED' && m.status === 'ACTIVE') return false
      if (hubFilter > 0 && m.hubId !== hubFilter) return false
      if (q) {
        const hay = `${m.fullName} ${m.email} ${m.phoneNumber ?? ''} ${m.hubName ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [managers, statusFilter, hubFilter, search])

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

  const hasActiveFilter = statusFilter !== 'ALL' || hubFilter > 0 || search.trim() !== ''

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

  const handleToggleLock = async (m: HubManager) => {
    const locking = m.status === 'ACTIVE'
    const ok = await globalShowConfirm(
      locking ? 'Khoá tài khoản Admin Hub' : 'Mở khoá tài khoản Admin Hub',
      locking
        ? `Bạn có chắc muốn khoá tài khoản "${m.fullName}" (${m.email})? Nhân sự này sẽ lập tức mất quyền truy cập Hub ${m.hubName ?? ''}.`
        : `Mở khoá lại tài khoản "${m.fullName}" (${m.email}) để tiếp tục phụ trách ${m.hubName ?? 'hub'}?`,
    )
    if (!ok) return
    toggleStatus.mutate({ userId: m.userId, status: locking ? 'LOCKED' : 'ACTIVE' })
  }

  const clearFilters = () => {
    setStatusFilter('ALL')
    setHubFilter(0)
    setSearch('')
    setPage(0)
  }

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-black uppercase text-gray-900 sm:text-3xl">
            Nhân sự Admin Hub
          </h2>
          <p className="mt-1 text-sm font-medium text-gray-500">
            Quản lý tài khoản trực điểm trung chuyển (Hub). Mỗi nhân sự chỉ thấy và xác nhận nhận hàng tại đúng Hub được phân công.
          </p>
        </div>
        <button
          type="button"
          disabled={activeHubs.length === 0}
          onClick={() => setModal({ mode: 'create' })}
          className="inline-flex items-center gap-2 rounded-xl bg-[#326318] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#254d12] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <UserPlus size={16} /> Thêm nhân sự Hub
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
            <span className="text-xs font-bold uppercase tracking-wide text-gray-500">Tổng nhân sự</span>
            <Users size={16} className="text-[#326318]" />
          </div>
          <p className="mt-2 text-2xl font-black tabular-nums text-gray-900">{managers.length}</p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-gray-500">Đang hoạt động</span>
            <CheckCircle2 size={16} className="text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-black tabular-nums text-emerald-700">{activeCount}</p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-gray-500">Đã khoá</span>
            <Lock size={16} className="text-red-500" />
          </div>
          <p className="mt-2 text-2xl font-black tabular-nums text-red-600">{lockedCount}</p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-gray-500">Hub chưa có người trực</span>
            <Building2 size={16} className={uncoveredHubs.length > 0 ? 'text-amber-600' : 'text-gray-400'} />
          </div>
          <p
            className={`mt-2 text-2xl font-black tabular-nums ${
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
            onClick={() => setModal({ mode: 'create', presetHubId: uncoveredHubs[0].hubId })}
            className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
          >
            Phân công ngay
          </button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Lọc theo trạng thái">
          {(
            [
              { id: 'ALL', label: `Tất cả (${managers.length})` },
              { id: 'ACTIVE', label: `Đang hoạt động (${activeCount})` },
              { id: 'LOCKED', label: `Đã khoá (${lockedCount})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={statusFilter === f.id}
              onClick={() => {
                setStatusFilter(f.id)
                setPage(0)
              }}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors ${
                statusFilter === f.id
                  ? 'border-[#326318] bg-[#326318] text-white'
                  : 'border-gray-200 bg-white text-gray-600 hover:border-[#9ed67d]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Lọc theo Hub"
            value={hubFilter}
            onChange={(e) => {
              setHubFilter(Number(e.target.value))
              setPage(0)
            }}
            className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 focus:border-[#326318] focus:outline-none"
          >
            <option value={0}>Tất cả Hub ({hubs.length})</option>
            {hubs.map((h) => (
              <option key={h.hubId} value={h.hubId}>
                {h.name} {!h.active ? '(Đã ngưng)' : ''}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(0)
              }}
              placeholder="Tìm tên, email, SĐT, hub..."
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
          {getErrorMessage(managersQuery.error, 'Không tải được danh sách nhân sự Admin Hub.')}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500">
          {managers.length === 0
            ? 'Chưa có nhân sự Admin Hub nào. Bấm "Thêm nhân sự Hub" để phân công người trực điểm trung chuyển.'
            : 'Không tìm thấy nhân sự phù hợp với bộ lọc hiện tại.'}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-gray-50 text-[11px] font-bold uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-4 py-3">Nhân sự</th>
                <th className="px-4 py-3">Liên hệ</th>
                <th className="px-4 py-3">Hub phụ trách</th>
                <th className="px-4 py-3">Ngày tạo</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((m) => {
                const hub = m.hubId != null ? hubMap.get(m.hubId) : undefined
                return (
                  <tr key={m.userId} className="hover:bg-[#f7faf4]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ${
                            m.status === 'ACTIVE'
                              ? 'bg-[#eef6e7] text-[#326318]'
                              : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          {initialsOf(m.fullName)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-bold text-gray-900">{m.fullName}</p>
                          <p className="text-xs text-gray-400">ID #{m.userId} · Quyền trực Hub</p>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-600">
                      <p className="flex items-center gap-1.5">
                        <Mail size={12} className="text-gray-400" /> {m.email}
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 tabular-nums">
                        <Phone size={12} className="text-gray-400" /> {m.phoneNumber || '—'}
                      </p>
                    </td>
                    <td className="max-w-[280px] px-4 py-3">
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
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-gray-500">
                      {fmtDate(m.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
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
                            label: 'Sửa thông tin / Đổi Hub',
                            icon: <Pencil size={14} />,
                            onClick: () => setModal({ mode: 'edit', manager: m }),
                          },
                          {
                            label: m.status === 'ACTIVE' ? 'Khoá tài khoản' : 'Mở khoá tài khoản',
                            icon: m.status === 'ACTIVE' ? <Lock size={14} /> : <Unlock size={14} />,
                            tone: m.status === 'ACTIVE' ? 'danger' : 'success',
                            dividerBefore: true,
                            disabled: toggleStatus.isPending,
                            onClick: () => void handleToggleLock(m),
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
          onClose={() => setModal(null)}
          onSaved={(saved, created) => {
            setModal(null)
            setNotice({
              ok: true,
              text: created
                ? `Đã tạo tài khoản Admin Hub ${saved.fullName} (${saved.email}) phụ trách ${saved.hubName}.`
                : `Đã cập nhật thông tin nhân sự ${saved.fullName} (${saved.hubName ?? '—'}).`,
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
  onClose,
  onSaved,
}: {
  modal: { mode: 'create'; presetHubId?: number } | { mode: 'edit'; manager: HubManager }
  hubs: DeliveryHub[]
  activeHubs: DeliveryHub[]
  onClose: () => void
  onSaved: (m: HubManager, created: boolean) => void
}) {
  const isEdit = modal.mode === 'edit'
  const existing = isEdit ? modal.manager : null

  const [fullName, setFullName] = useState(existing?.fullName ?? '')
  const [email, setEmail] = useState(existing?.email ?? '')
  const [password, setPassword] = useState('')
  const [phoneNumber, setPhoneNumber] = useState(existing?.phoneNumber ?? '')
  const [hubId, setHubId] = useState<number>(
    existing?.hubId ?? (!isEdit ? modal.presetHubId : undefined) ?? activeHubs[0]?.hubId ?? 0,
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

  const errors = {
    fullName: !fullName.trim() ? 'Nhập họ tên nhân sự' : null,
    email:
      !isEdit && (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
        ? 'Nhập email hợp lệ'
        : null,
    password: !isEdit && password.length < 8 ? 'Mật khẩu tối thiểu 8 ký tự' : null,
    hubId: !hubId ? 'Chọn điểm trung chuyển phụ trách' : null,
  }
  const valid = Object.values(errors).every((e) => !e)

  const save = useMutation({
    mutationFn: () =>
      isEdit && existing
        ? adminHubService.updateManager(existing.userId, {
            fullName: fullName.trim(),
            phoneNumber: phoneNumber.trim(),
            hubId,
          })
        : adminHubService.createManager({
            email: email.trim(),
            password,
            fullName: fullName.trim(),
            phoneNumber: phoneNumber.trim() || undefined,
            hubId,
          }),
    onSuccess: (res) => onSaved(res, !isEdit),
    onError: (e) => setErrorText(getErrorMessage(e, 'Không lưu được thông tin nhân sự.')),
  })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    setErrorText(null)
    if (!valid || save.isPending) return
    save.mutate()
  }

  const selectableHubs = isEdit ? hubs : activeHubs

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEdit ? 'Chỉnh sửa nhân sự Admin Hub' : 'Thêm nhân sự Admin Hub'}
        className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-6 py-4">
          <div>
            <h3 className="text-lg font-extrabold text-gray-900">
              {isEdit ? 'Chỉnh sửa nhân sự Admin Hub' : 'Thêm nhân sự Admin Hub'}
            </h3>
            <p className="text-xs text-gray-500">
              {isEdit
                ? 'Cập nhật thông tin liên hệ hoặc điều chuyển Hub phụ trách (có hiệu lực ngay).'
                : 'Tài khoản được kích hoạt ngay, chỉ có quyền vận hành trên đúng Hub được chọn.'}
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
              placeholder="hub.thuduc@capnong.vn"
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
              <label className="mb-1 block text-xs font-bold text-gray-700">Hub phụ trách *</label>
              <select
                value={hubId}
                onChange={(e) => setHubId(Number(e.target.value))}
                className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm focus:border-[#326318] focus:outline-none"
              >
                <option value={0}>-- Chọn điểm trung chuyển --</option>
                {selectableHubs.map((h) => (
                  <option key={h.hubId} value={h.hubId}>
                    {h.name} {!h.active ? '(Đã ngưng)' : ''}
                  </option>
                ))}
              </select>
              {tried && errors.hubId && <p className="mt-1 text-xs text-red-600">{errors.hubId}</p>}
            </div>
          </div>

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
              disabled={save.isPending || selectableHubs.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#326318] px-5 py-2 text-sm font-bold text-white hover:bg-[#254d12] disabled:opacity-50"
            >
              {save.isPending && <Loader2 size={15} className="animate-spin" />}
              {isEdit ? 'Lưu thay đổi' : 'Tạo tài khoản'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
