import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  ExternalLink,
  Flame,
  Loader2,
  Lock,
  Search,
  Unlock,
  UserCheck,
  UserPlus,
  Warehouse,
  X,
} from 'lucide-react'
import { adminHubService, type HubManager, type SubAdminScopeType } from '@/services'
import { getErrorMessage } from '@/utils'
import { HUB_MANAGERS_KEY } from './AdminHubManagers'

export type QuickAssignTarget =
  | {
      scopeType: 'HUB'
      hubId: number
      hubName: string
      hubAddress?: string | null
    }
  | {
      scopeType: 'CAMPAIGN'
      campaignId: number
      campaignCode: string
      campaignTitle: string
      siteName?: string | null
    }

const scopeOf = (m: HubManager): SubAdminScopeType =>
  m.scopeType ?? (m.campaignId != null && m.hubId == null ? 'CAMPAIGN' : 'HUB')

const initialsOf = (name?: string | null) => {
  if (!name?.trim()) return 'AC'
  return name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
}

const isAssignedToTarget = (m: HubManager, target: QuickAssignTarget) =>
  target.scopeType === 'HUB'
    ? scopeOf(m) === 'HUB' && m.hubId === target.hubId
    : scopeOf(m) === 'CAMPAIGN' && m.campaignId === target.campaignId

const currentAssignmentLabel = (m: HubManager) => {
  if (scopeOf(m) === 'CAMPAIGN') {
    if (m.campaignTitle || m.campaignCode) {
      return `Chiến dịch: ${m.campaignTitle || m.campaignCode}`
    }
    return 'Chưa gắn chiến dịch'
  }
  return m.hubName ? `Hub: ${m.hubName}` : 'Chưa gắn Hub'
}

/**
 * Hộp thoại thao tác nhanh (Quick Action) ngay trên bảng Điểm trung chuyển & Chiến dịch giải cứu:
 * - Xem nhanh nhân sự đang phụ trách (kèm khoá / mở khoá nhanh).
 * - Điều động nhân sự vận hành có sẵn sang phụ trách mục tiêu này, hoặc tạo mới tài khoản gắn thẳng vào mục tiêu.
 */
export default function QuickAssignManagerModal({
  target,
  closedCampaignIds,
  inactiveHubIds,
  onClose,
  onAssigned,
}: {
  target: QuickAssignTarget
  /** Tập ID chiến dịch đã COMPLETED/CANCELLED để nhận diện nhân sự đang rảnh */
  closedCampaignIds?: ReadonlySet<number>
  /** Tập ID hub đã ngưng hoạt động để nhận diện nhân sự đang rảnh */
  inactiveHubIds?: ReadonlySet<number>
  onClose: () => void
  onAssigned?: (message: string) => void
}) {
  const qc = useQueryClient()
  const navigate = useNavigate()

  const managersQuery = useQuery({
    queryKey: HUB_MANAGERS_KEY,
    queryFn: () => adminHubService.listManagers(),
  })

  const allManagers = managersQuery.data ?? []

  const currentManagers = useMemo(
    () => allManagers.filter((m) => isAssignedToTarget(m, target)),
    [allManagers, target],
  )

  const isFreeOrIdle = (m: HubManager) => {
    if (m.status !== 'ACTIVE') return true
    if (scopeOf(m) === 'CAMPAIGN') {
      return m.campaignId == null || Boolean(closedCampaignIds?.has(m.campaignId))
    }
    return m.hubId == null || Boolean(inactiveHubIds?.has(m.hubId))
  }

  const candidateManagers = useMemo(() => {
    return allManagers
      .filter((m) => scopeOf(m) === target.scopeType && !isAssignedToTarget(m, target))
      .slice()
      .sort((a, b) => Number(isFreeOrIdle(b)) - Number(isFreeOrIdle(a)) || a.fullName.localeCompare(b.fullName, 'vi'))
  }, [allManagers, target, closedCampaignIds, inactiveHubIds])

  const [tab, setTab] = useState<'existing' | 'create'>(() =>
    candidateManagers.length > 0 ? 'existing' : 'create',
  )
  const [hasSwitchedTab, setHasSwitchedTab] = useState(false)

  useEffect(() => {
    if (!hasSwitchedTab && !managersQuery.isPending) {
      setTab(candidateManagers.length > 0 ? 'existing' : 'create')
    }
  }, [candidateManagers.length, hasSwitchedTab, managersQuery.isPending])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  const [search, setSearch] = useState('')
  const [selectedUserId, setSelectedUserId] = useState<number>(0)

  const filteredCandidates = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return candidateManagers
    return candidateManagers.filter((m) =>
      `${m.fullName} ${m.email} ${m.phoneNumber ?? ''} ${m.hubName ?? ''} ${m.campaignCode ?? ''} ${m.campaignTitle ?? ''}`
        .toLowerCase()
        .includes(q),
    )
  }, [candidateManagers, search])

  useEffect(() => {
    if (filteredCandidates.length > 0 && !filteredCandidates.some((m) => m.userId === selectedUserId)) {
      setSelectedUserId(filteredCandidates[0].userId)
    } else if (filteredCandidates.length === 0) {
      setSelectedUserId(0)
    }
  }, [filteredCandidates, selectedUserId])

  const selectedCandidate = useMemo(
    () => candidateManagers.find((m) => m.userId === selectedUserId) ?? null,
    [candidateManagers, selectedUserId],
  )
  const crossScopeBlocked = Boolean(
    selectedCandidate &&
      selectedCandidate.status === 'ACTIVE' &&
      !isFreeOrIdle(selectedCandidate) &&
      scopeOf(selectedCandidate) !== target.scopeType,
  )

  // Form tạo mới
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [tried, setTried] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)
  const [localNotice, setLocalNotice] = useState<string | null>(null)

  const targetDisplayName =
    target.scopeType === 'HUB'
      ? `Hub ${target.hubName}`
      : `chiến dịch ${target.campaignTitle || target.campaignCode}`

  const createErrors = {
    fullName: !fullName.trim() ? 'Nhập họ tên nhân sự' : null,
    email:
      !email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
        ? 'Nhập email hợp lệ'
        : null,
    password: password.length < 8 ? 'Mật khẩu tối thiểu 8 ký tự' : null,
  }
  const createValid = Object.values(createErrors).every((e) => !e)

  const assignExisting = useMutation({
    mutationFn: (m: HubManager) =>
      adminHubService.updateManager(m.userId, {
        scopeType: target.scopeType,
        ...(target.scopeType === 'HUB' ? { hubId: target.hubId } : { campaignId: target.campaignId }),
        status: 'ACTIVE',
      }),
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: HUB_MANAGERS_KEY })
      const msg = `Đã phân công ${saved.fullName} (${saved.email}) phụ trách ${targetDisplayName}.`
      onAssigned?.(msg)
      onClose()
    },
    onError: (e) => setErrorText(getErrorMessage(e, 'Không thể điều động nhân sự.')),
  })

  const createNew = useMutation({
    mutationFn: () =>
      adminHubService.createManager({
        email: email.trim(),
        password,
        fullName: fullName.trim(),
        phoneNumber: phoneNumber.trim() || undefined,
        scopeType: target.scopeType,
        ...(target.scopeType === 'HUB' ? { hubId: target.hubId } : { campaignId: target.campaignId }),
      }),
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: HUB_MANAGERS_KEY })
      const msg = `Đã tạo và phân công ${saved.fullName} (${saved.email}) phụ trách ${targetDisplayName}.`
      onAssigned?.(msg)
      onClose()
    },
    onError: (e) => setErrorText(getErrorMessage(e, 'Không tạo được tài khoản nhân sự.')),
  })

  const toggleLock = useMutation({
    mutationFn: (m: HubManager) =>
      adminHubService.updateManager(m.userId, {
        status: m.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE',
      }),
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: HUB_MANAGERS_KEY })
      setLocalNotice(
        saved.status === 'ACTIVE'
          ? `Đã mở khoá tài khoản ${saved.fullName}.`
          : `Đã tạm khoá quyền truy cập của ${saved.fullName}.`,
      )
    },
    onError: (e) => setErrorText(getErrorMessage(e, 'Không đổi được trạng thái tài khoản.')),
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setErrorText(null)
    setLocalNotice(null)
    if (tab === 'existing') {
      if (!selectedCandidate || crossScopeBlocked || assignExisting.isPending) return
      assignExisting.mutate(selectedCandidate)
    } else {
      setTried(true)
      if (!createValid || createNew.isPending) return
      createNew.mutate()
    }
  }

  const isPending = assignExisting.isPending || createNew.isPending

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Phân công nhân sự cho ${targetDisplayName}`}
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                  target.scopeType === 'HUB'
                    ? 'bg-[#eef6e7] text-[#326318]'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {target.scopeType === 'HUB' ? <Warehouse size={17} /> : <Flame size={17} />}
              </span>
              <div className="min-w-0">
                <h3 className="text-base font-extrabold text-gray-900">Phân công nhân sự phụ trách</h3>
                <p className="truncate text-xs font-semibold text-gray-600">
                  {target.scopeType === 'HUB'
                    ? target.hubName
                    : `${target.campaignCode} · ${target.campaignTitle}`}
                </p>
              </div>
            </div>
            {(target.scopeType === 'HUB' ? target.hubAddress : target.siteName) && (
              <p className="mt-1.5 truncate text-xs text-gray-500">
                {target.scopeType === 'HUB' ? target.hubAddress : `Điểm tập kết: ${target.siteName}`}
              </p>
            )}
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

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <div className="space-y-4 p-6">
            {errorText && (
              <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                {errorText}
              </div>
            )}
            {localNotice && (
              <div className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                {localNotice}
              </div>
            )}

            {/* Nhân sự hiện tại */}
            <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wide text-gray-500">
                  Đang phụ trách ({currentManagers.filter((m) => m.status === 'ACTIVE').length})
                </span>
                {currentManagers.length > 0 && (
                  <span className="text-[11px] text-gray-400">Có thể gán thêm hoặc thay người</span>
                )}
              </div>

              {managersQuery.isPending ? (
                <div className="mt-2 h-10 animate-pulse rounded-lg bg-gray-200/70" />
              ) : currentManagers.length === 0 ? (
                <p className="mt-1.5 text-xs text-gray-500">
                  Chưa có nhân sự nào được phân công phụ trách.
                </p>
              ) : (
                <div className="mt-2.5 space-y-2">
                  {currentManagers.map((m) => (
                    <div
                      key={m.userId}
                      className="flex items-center justify-between gap-2.5 rounded-xl border border-gray-200 bg-white px-3 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                            m.status === 'ACTIVE'
                              ? 'bg-[#eef6e7] text-[#326318]'
                              : 'bg-gray-100 text-gray-400'
                          }`}
                        >
                          {initialsOf(m.fullName)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-xs font-bold text-gray-900">{m.fullName}</p>
                            <span
                              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                m.status === 'ACTIVE'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-red-100 text-red-700'
                              }`}
                            >
                              {m.status === 'ACTIVE' ? 'Hoạt động' : 'Đang khoá'}
                            </span>
                          </div>
                          <p className="truncate text-[11px] text-gray-500">
                            {m.email}
                            {m.phoneNumber ? ` · ${m.phoneNumber}` : ''}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={toggleLock.isPending}
                        onClick={() => toggleLock.mutate(m)}
                        title={m.status === 'ACTIVE' ? 'Tạm khoá quyền truy cập' : 'Mở khoá lại'}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors disabled:opacity-50 ${
                          m.status === 'ACTIVE'
                            ? 'border-gray-200 bg-white text-gray-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        }`}
                      >
                        {m.status === 'ACTIVE' ? <Lock size={12} /> : <Unlock size={12} />}
                        {m.status === 'ACTIVE' ? 'Khoá' : 'Mở'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Mode tabs */}
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-gray-100 p-1" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'existing'}
                onClick={() => {
                  setHasSwitchedTab(true)
                  setTab('existing')
                  setErrorText(null)
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                  tab === 'existing'
                    ? 'bg-white text-[#326318] shadow-xs'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <UserCheck size={14} /> Chọn nhân sự sẵn có ({candidateManagers.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'create'}
                onClick={() => {
                  setHasSwitchedTab(true)
                  setTab('create')
                  setErrorText(null)
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                  tab === 'create'
                    ? 'bg-white text-[#326318] shadow-xs'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <UserPlus size={14} /> Tạo tài khoản mới
              </button>
            </div>

            {tab === 'existing' ? (
              <div className="space-y-3">
                {candidateManagers.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50/50 p-5 text-center">
                    <p className="text-xs font-semibold text-gray-600">
                      Chưa có tài khoản nhân sự vận hành nào khác để điều động.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setHasSwitchedTab(true)
                        setTab('create')
                      }}
                      className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#326318] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#254d12]"
                    >
                      <UserPlus size={13} /> Tạo nhân sự mới ngay
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="relative">
                      <Search
                        size={14}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                      />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Tìm theo tên, email, SĐT hoặc nơi đang phụ trách..."
                        className="w-full rounded-xl border border-gray-200 py-2 pl-8 pr-3 text-xs focus:border-[#326318] focus:outline-none"
                      />
                    </div>

                    {filteredCandidates.length === 0 ? (
                      <p className="py-4 text-center text-xs text-gray-500">
                        Không tìm thấy nhân sự phù hợp với từ khoá.
                      </p>
                    ) : (
                      <div className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
                        {filteredCandidates.map((m) => {
                          const selected = m.userId === selectedUserId
                          const idle = isFreeOrIdle(m)
                          return (
                            <button
                              key={m.userId}
                              type="button"
                              onClick={() => setSelectedUserId(m.userId)}
                              className={`flex w-full items-center justify-between gap-2.5 rounded-xl border p-2.5 text-left transition-colors ${
                                selected
                                  ? 'border-[#326318] bg-[#f4f9ef]'
                                  : 'border-gray-200 bg-white hover:border-gray-300'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate text-xs font-bold text-gray-900">
                                    {m.fullName}
                                  </span>
                                  {idle ? (
                                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                      {m.status !== 'ACTIVE' ? 'Đang khoá · Sẵn sàng mở lại' : 'Sẵn sàng điều động'}
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                      <ArrowRightLeft size={10} /> Đang bận nơi khác
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 truncate text-[11px] text-gray-500">
                                  {m.email} · {currentAssignmentLabel(m)}
                                </p>
                              </div>
                              <span
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                                  selected
                                    ? 'border-[#326318] bg-[#326318] text-white'
                                    : 'border-gray-300 bg-white'
                                }`}
                              >
                                {selected && <Check size={12} />}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    )}

                    {selectedCandidate && !isFreeOrIdle(selectedCandidate) && (
                      <div
                        className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                          crossScopeBlocked
                            ? 'border-red-200 bg-red-50 text-red-800'
                            : 'border-amber-200 bg-amber-50 text-amber-900'
                        }`}
                      >
                        <AlertTriangle
                          size={15}
                          className={`mt-0.5 shrink-0 ${crossScopeBlocked ? 'text-red-600' : 'text-amber-600'}`}
                        />
                        <span>
                          {crossScopeBlocked ? (
                            <>
                              <b>{selectedCandidate.fullName}</b> đang hoạt động ở{' '}
                              <b>{currentAssignmentLabel(selectedCandidate)}</b>. Không thể chuyển chéo trực tiếp
                              giữa Hub và Chiến dịch khi nơi cũ chưa đóng — hãy khoá tài khoản này trước hoặc chọn
                              nhân sự khác.
                            </>
                          ) : (
                            <>
                              <b>{selectedCandidate.fullName}</b> đang phụ trách{' '}
                              <b>{currentAssignmentLabel(selectedCandidate)}</b>. Khi xác nhận, tài khoản này sẽ
                              được điều chuyển sang <b>{targetDisplayName}</b> (nếu nơi cũ đang chạy và chỉ còn
                              1 người trực, hệ thống sẽ yêu cầu gán người thay thế trước).
                            </>
                          )}
                        </span>
                      </div>
                    )}
                  </>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-gray-700">Họ tên nhân sự *</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nguyễn Văn A"
                    className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-[#326318] focus:outline-none"
                  />
                  {tried && createErrors.fullName && (
                    <p className="mt-1 text-xs text-red-600">{createErrors.fullName}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-gray-700">Email đăng nhập *</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={
                        target.scopeType === 'CAMPAIGN'
                          ? 'chiendich@capnong.vn'
                          : 'hub@capnong.vn'
                      }
                      className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-[#326318] focus:outline-none"
                    />
                    {tried && createErrors.email && (
                      <p className="mt-1 text-xs text-red-600">{createErrors.email}</p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-gray-700">Số điện thoại</label>
                    <input
                      type="tel"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="0901234567"
                      className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-[#326318] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-gray-700">Mật khẩu khởi tạo *</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Tối thiểu 8 ký tự"
                    className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:border-[#326318] focus:outline-none"
                  />
                  {tried && createErrors.password && (
                    <p className="mt-1 text-xs text-red-600">{createErrors.password}</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 bg-gray-50/60 px-6 py-3.5">
            <button
              type="button"
              onClick={() => {
                onClose()
                navigate('/admin/hub-managers')
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-gray-500 hover:text-[#326318]"
            >
              Tất cả nhân sự <ExternalLink size={12} />
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-bold text-gray-600 hover:bg-gray-50"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={isPending || (tab === 'existing' && (!selectedCandidate || crossScopeBlocked))}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#326318] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#254d12] disabled:opacity-50"
              >
                {isPending && <Loader2 size={14} className="animate-spin" />}
                {tab === 'existing' ? 'Phân công ngay' : 'Tạo & Phân công'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
