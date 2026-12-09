import React, { useState, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  Wallet,
  Loader2,
  AlertCircle,
  Clock,
  CheckCircle2,
  RefreshCw,
  Search,
  Copy,
  Check,
  X,
  Eye,
  LayoutDashboard,
  FileSpreadsheet,
  ImagePlus,
  Trash2,
} from 'lucide-react'
import type { OverviewPeriod, WithdrawRequestResponse } from '@/services'
import {
  AdminPlatformLedger,
  AdminWalletKpiStrip,
  AdminWalletOverview,
  OVERVIEW_PERIODS,
  PaginationBar,
  useAdminWalletOverview,
  useConfirmWithdraw,
  useCreateWithdrawQr,
  usePlatformOverview,
  useRejectWithdraw,
  walletKeys,
} from '@/features/wallet'
import { globalShowAlert } from '@/components/common/Popup'
import { getErrorMessage } from '@/utils'

type AdminWalletSection = 'overview' | 'withdraw' | 'ledger'
type WithdrawOwnerKind = 'SHIPPER' | 'BUYER' | 'SHOP'
type RoleFilter = 'ALL' | WithdrawOwnerKind
type HistoryStatusFilter = 'ALL' | 'SUCCESS' | 'REJECTED'

const VALID_SECTIONS: AdminWalletSection[] = ['overview', 'withdraw', 'ledger']

const ROLE_LABEL: Record<WithdrawOwnerKind, string> = {
  SHOP: 'Nhà vườn',
  SHIPPER: 'Tài xế',
  BUYER: 'Người mua',
}

const REJECT_PRESETS = [
  'Số tài khoản ngân hàng chưa chính xác',
  'Tên chủ tài khoản chưa khớp hồ sơ',
  'Tài khoản nhận tiền tạm khóa giao dịch',
  'Ngân hàng thụ hưởng tạm bảo trì, vui lòng gửi lại sau',
]

function getWithdrawOwnerLabel(req: WithdrawRequestResponse): string {
  if (req.ownerName) return req.ownerName
  if (req.shipperId) return `Tài xế #${req.shipperId}`
  if (req.buyerId) return `Người mua #${req.buyerId}`
  if (req.shopOwnerId) return `Nhà vườn #${req.shopOwnerId}`
  if (req.walletType === 'MEMBER' || req.walletType === 'BUYER') return `Người mua #${req.walletId}`
  if (req.walletType === 'SHIPPER') return `Tài xế #${req.walletId}`
  if (req.walletType === 'SHOP') return `Nhà vườn #${req.walletId}`
  return `Ví #${req.walletId}`
}

function getWithdrawOwnerKind(req: WithdrawRequestResponse): WithdrawOwnerKind {
  if (req.shipperId || req.walletType === 'SHIPPER') return 'SHIPPER'
  if (req.buyerId || req.walletType === 'MEMBER' || req.walletType === 'BUYER') return 'BUYER'
  return 'SHOP'
}

function getWithdrawKindBadgeClass(kind: WithdrawOwnerKind): string {
  if (kind === 'SHIPPER') return 'bg-blue-50 text-blue-700'
  if (kind === 'BUYER') return 'bg-emerald-50 text-emerald-700'
  return 'bg-purple-50 text-purple-700'
}

function formatDateTime(value?: string | null): string {
  if (!value) return '—'
  const d = new Date(value)
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })
}

const EMPTY_REQUESTS: WithdrawRequestResponse[] = []

const AdminWallet: React.FC = () => {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()

  const rawSection = searchParams.get('section') as AdminWalletSection | null
  const activeSection: AdminWalletSection =
    rawSection && VALID_SECTIONS.includes(rawSection) ? rawSection : 'overview'

  const setActiveSection = (section: AdminWalletSection) => {
    const next = new URLSearchParams(searchParams)
    if (section === 'overview') next.delete('section')
    else next.set('section', section)
    setSearchParams(next, { replace: true })
  }

  const [period, setPeriod] = useState<OverviewPeriod>('30D')

  const [isQrModalOpen, setIsQrModalOpen] = useState(false)
  const [qrRequest, setQrRequest] = useState<WithdrawRequestResponse | null>(null)
  const [qrUrl, setQrUrl] = useState<string | null>(null)
  const [copiedField, setCopiedField] = useState<string | null>(null)

  const [isConfirmTransferModalOpen, setIsConfirmTransferModalOpen] = useState(false)
  const [confirmTransferReq, setConfirmTransferReq] = useState<WithdrawRequestResponse | null>(null)
  const [confirmTransferNote, setConfirmTransferNote] = useState('')
  const [confirmProofFiles, setConfirmProofFiles] = useState<File[]>([])
  const [confirmProofPreviews, setConfirmProofPreviews] = useState<string[]>([])
  const [confirmProofError, setConfirmProofError] = useState<string | null>(null)
  const [zoomBillUrl, setZoomBillUrl] = useState<string | null>(null)

  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false)
  const [rejectReq, setRejectReq] = useState<WithdrawRequestResponse | null>(null)
  const [rejectNote, setRejectNote] = useState('')

  const [detailReq, setDetailReq] = useState<WithdrawRequestResponse | null>(null)

  const [activeWithdrawTab, setActiveWithdrawTab] = useState<'PENDING' | 'HISTORY'>('PENDING')
  const [historyFilter, setHistoryFilter] = useState<HistoryStatusFilter>('ALL')
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [withdrawPage, setWithdrawPage] = useState(0)
  const [withdrawPageSize, setWithdrawPageSize] = useState(8)
  const [isRefreshing, setIsRefreshing] = useState(false)

  const platformOverview = usePlatformOverview(period)
  const overview = useAdminWalletOverview()
  const createQr = useCreateWithdrawQr()
  const confirmWithdraw = useConfirmWithdraw()
  const rejectWithdraw = useRejectWithdraw()

  const pendingRequests = overview.data?.pending ?? EMPTY_REQUESTS
  const allWithdrawals = overview.data?.history ?? EMPTY_REQUESTS

  // Tách bạch hoàn toàn tab "Lịch sử đã xử lý" khỏi các lệnh PENDING
  const processedHistory = useMemo(
    () => allWithdrawals.filter((h) => h.status !== 'PENDING'),
    [allWithdrawals],
  )

  const isLoading = overview.isPending
  const error = overview.isError
    ? 'Mất kết nối tải dữ liệu hoặc chưa có dữ liệu. Vui lòng thử lại sau.'
    : null
  const isProcessing = createQr.isPending || confirmWithdraw.isPending || rejectWithdraw.isPending

  // Reset phân trang rút tiền về trang 1 khi thay đổi bộ lọc / tab con / từ khóa
  useEffect(() => {
    setWithdrawPage(0)
  }, [activeWithdrawTab, historyFilter, roleFilter, searchQuery, withdrawPageSize])

  const clearConfirmProofs = (urls: string[]) => {
    for (const u of urls) {
      URL.revokeObjectURL(u)
    }
    setConfirmProofFiles([])
    setConfirmProofPreviews([])
    setConfirmProofError(null)
  }

  // Đóng modal khi nhấn ESC
  useEffect(() => {
    const hasModal =
      Boolean(zoomBillUrl) ||
      isQrModalOpen ||
      isConfirmTransferModalOpen ||
      isRejectModalOpen ||
      Boolean(detailReq)
    if (!hasModal) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (zoomBillUrl) {
        setZoomBillUrl(null)
      } else if (isConfirmTransferModalOpen && !isProcessing) {
        setIsConfirmTransferModalOpen(false)
        setConfirmTransferReq(null)
        setConfirmTransferNote('')
        clearConfirmProofs(confirmProofPreviews)
      } else if (isRejectModalOpen && !isProcessing) {
        setIsRejectModalOpen(false)
        setRejectReq(null)
        setRejectNote('')
      } else if (isQrModalOpen) {
        setIsQrModalOpen(false)
        setQrUrl(null)
        setQrRequest(null)
      } else if (detailReq) {
        setDetailReq(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [zoomBillUrl, isQrModalOpen, isConfirmTransferModalOpen, isRejectModalOpen, detailReq, isProcessing, confirmProofPreviews])

  // PayOS chuyển hướng về kèm ?withdrawId=...: đồng bộ kết quả giải ngân một lần khi mở trang.
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search)
    const withdrawId = urlParams.get('withdrawId')
    const cancel = urlParams.get('cancel')
    if (!withdrawId) return

    window.history.replaceState(null, '', window.location.pathname)
    if (cancel === 'true') {
      globalShowAlert('Đã huỷ giao dịch chuyển khoản trên PayOS', 'Thông báo', 'info')
      return
    }
    confirmWithdraw
      .mutateAsync({ requestId: Number(withdrawId), note: 'Đã giải ngân qua giao diện PayOS' })
      .then(() => globalShowAlert('Giải ngân PayOS thành công', 'Thành công', 'success'))
      .catch((err: unknown) =>
        globalShowAlert(getErrorMessage(err, 'Lỗi khi đồng bộ kết quả PayOS'), 'Lỗi', 'error'),
      )
    // Chỉ chạy một lần khi mở trang.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleRefreshAll = async () => {
    setIsRefreshing(true)
    try {
      await queryClient.invalidateQueries({ queryKey: walletKeys.all })
    } finally {
      setIsRefreshing(false)
    }
  }

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedField(key)
      setTimeout(() => setCopiedField(null), 1800)
    } catch {
      // ignore clipboard error
    }
  }

  const handleApprove = async (req: WithdrawRequestResponse) => {
    try {
      const res = await createQr.mutateAsync(req.id)
      if (res.result) {
        setQrRequest(req)
        setQrUrl(res.result.qrCodeUrl || null)
        setIsQrModalOpen(true)
      } else {
        globalShowAlert('Không thể tạo mã QR, vui lòng thử lại', 'Lỗi', 'error')
      }
    } catch (err) {
      globalShowAlert(getErrorMessage(err, 'Có lỗi khi tạo mã QR'), 'Lỗi', 'error')
    }
  }

  const handleConfirmTransferClick = (req: WithdrawRequestResponse | null) => {
    if (!req) return
    clearConfirmProofs(confirmProofPreviews)
    setConfirmTransferReq(req)
    setConfirmTransferNote(
      `Đã chuyển khoản đủ ${(req.receiveAmount ?? req.amount).toLocaleString('vi-VN')}đ qua ${req.bankName}`,
    )
    setIsConfirmTransferModalOpen(true)
  }

  const handleSelectProofFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (picked.length === 0) return

    const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])
    const maxBytes = 5 * 1024 * 1024
    const validFiles: File[] = []
    for (const f of picked) {
      if (!allowedTypes.has(f.type)) {
        setConfirmProofError('Chỉ hỗ trợ ảnh định dạng JPG, PNG hoặc WEBP.')
        return
      }
      if (f.size > maxBytes) {
        setConfirmProofError('Mỗi ảnh bill không được vượt quá 5MB.')
        return
      }
      validFiles.push(f)
    }

    const remaining = Math.max(0, 3 - confirmProofFiles.length)
    const toAdd = validFiles.slice(0, remaining)
    if (toAdd.length === 0) {
      setConfirmProofError('Tối đa 3 ảnh bill chuyển khoản.')
      return
    }
    const newUrls = toAdd.map((f) => URL.createObjectURL(f))
    setConfirmProofFiles((prev) => [...prev, ...toAdd])
    setConfirmProofPreviews((prev) => [...prev, ...newUrls])
    setConfirmProofError(null)
  }

  const handleRemoveProofFile = (idx: number) => {
    const url = confirmProofPreviews[idx]
    if (url) URL.revokeObjectURL(url)
    setConfirmProofFiles((prev) => prev.filter((_, i) => i !== idx))
    setConfirmProofPreviews((prev) => prev.filter((_, i) => i !== idx))
  }

  const handleConfirmTransferSubmit = async () => {
    if (!confirmTransferReq) return
    if (confirmProofFiles.length === 0) {
      setConfirmProofError('Vui lòng tải lên ảnh bill đã chuyển khoản trước khi xác nhận.')
      return
    }

    try {
      await confirmWithdraw.mutateAsync({
        requestId: confirmTransferReq.id,
        note: confirmTransferNote.trim() || undefined,
        files: confirmProofFiles,
      })
      globalShowAlert(
        `Đã xác nhận chuyển khoản thành công cho lệnh rút #${confirmTransferReq.id}`,
        'Thành công',
        'success',
      )
      setIsConfirmTransferModalOpen(false)
      setConfirmTransferReq(null)
      setConfirmTransferNote('')
      clearConfirmProofs(confirmProofPreviews)
      setIsQrModalOpen(false)
      setQrUrl(null)
      setQrRequest(null)
    } catch (err) {
      globalShowAlert(getErrorMessage(err, 'Có lỗi khi xác nhận chuyển khoản'), 'Lỗi', 'error')
    }
  }

  const handleOpenReject = (req: WithdrawRequestResponse) => {
    setRejectReq(req)
    setRejectNote('')
    setIsRejectModalOpen(true)
  }

  const submitReject = async () => {
    if (!rejectReq || !rejectNote.trim()) {
      globalShowAlert('Vui lòng nhập lý do từ chối', 'Lỗi', 'error')
      return
    }

    try {
      await rejectWithdraw.mutateAsync({
        requestId: rejectReq.id,
        note: rejectNote.trim(),
      })
      globalShowAlert(`Đã từ chối lệnh rút #${rejectReq.id} và hoàn tiền về ví`, 'Thành công', 'success')
      setIsRejectModalOpen(false)
      setRejectNote('')
      setRejectReq(null)
    } catch (err) {
      globalShowAlert(getErrorMessage(err, 'Có lỗi khi từ chối yêu cầu'), 'Lỗi', 'error')
    }
  }

  // Thống kê tổng hợp tách bạch 3 nhóm
  const completedCount = processedHistory.filter((h) => h.status === 'SUCCESS').length
  const rejectedCount = processedHistory.filter((h) => h.status === 'REJECTED').length
  const totalWithdrawn = processedHistory
    .filter((h) => h.status === 'SUCCESS')
    .reduce((sum, h) => sum + h.amount, 0)
  const totalPending = pendingRequests.reduce((sum, req) => sum + req.amount, 0)
  const totalRejected = processedHistory
    .filter((h) => h.status === 'REJECTED')
    .reduce((sum, h) => sum + h.amount, 0)

  const activeSourceList = activeWithdrawTab === 'PENDING' ? pendingRequests : processedHistory

  const roleCounts = useMemo(() => {
    const counts = { ALL: activeSourceList.length, SHOP: 0, SHIPPER: 0, BUYER: 0 }
    for (const item of activeSourceList) {
      counts[getWithdrawOwnerKind(item)]++
    }
    return counts
  }, [activeSourceList])

  const matchesSearchAndRole = (item: WithdrawRequestResponse) => {
    if (roleFilter !== 'ALL' && getWithdrawOwnerKind(item) !== roleFilter) return false
    const q = searchQuery.trim().toLowerCase()
    if (!q) return true
    const cleanQ = q.replace(/^#/, '')
    return (
      String(item.id).includes(cleanQ) ||
      getWithdrawOwnerLabel(item).toLowerCase().includes(q) ||
      (item.bankAccountNumber ?? '').toLowerCase().includes(q) ||
      (item.bankName ?? '').toLowerCase().includes(q) ||
      (item.bankAccountName ?? '').toLowerCase().includes(q)
    )
  }

  const filteredPending = useMemo(
    () => pendingRequests.filter(matchesSearchAndRole),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pendingRequests, roleFilter, searchQuery],
  )

  const filteredHistory = useMemo(
    () =>
      processedHistory.filter((tx) => {
        if (historyFilter !== 'ALL' && tx.status !== historyFilter) return false
        return matchesSearchAndRole(tx)
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [processedHistory, historyFilter, roleFilter, searchQuery],
  )

  const pagedPending = useMemo(
    () => filteredPending.slice(withdrawPage * withdrawPageSize, (withdrawPage + 1) * withdrawPageSize),
    [filteredPending, withdrawPage, withdrawPageSize],
  )

  const pagedHistory = useMemo(
    () => filteredHistory.slice(withdrawPage * withdrawPageSize, (withdrawPage + 1) * withdrawPageSize),
    [filteredHistory, withdrawPage, withdrawPageSize],
  )

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[600px] gap-4">
        <Loader2 className="size-10 text-primary animate-spin" />
        <p className="text-gray-400 font-bold uppercase tracking-widest text-xs">
          Đang tải dữ liệu ví sàn...
        </p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6 lg:p-8 space-y-6">
      {/* Header cố định đầu trang: Tiêu đề + Bộ chọn kỳ + Làm mới */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Quản lý Ví Sàn & Rút Tiền</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Theo dõi dòng tiền sàn, đối soát chia tiền theo đơn và duyệt lệnh rút của thành viên
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-white p-1 shadow-2xs">
            <span className="hidden sm:inline pl-2 pr-1 text-[11px] font-semibold text-gray-400">
              Kỳ thống kê:
            </span>
            {OVERVIEW_PERIODS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setPeriod(p.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  period === p.key
                    ? 'bg-[#326318] text-white'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={isRefreshing || overview.isFetching || platformOverview.isFetching}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-gray-200 hover:bg-gray-50 rounded-xl text-xs font-bold text-gray-700 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`size-4 ${
                isRefreshing || overview.isFetching || platformOverview.isFetching ? 'animate-spin' : ''
              }`}
            />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-100 p-4 rounded-2xl flex items-center gap-3 text-red-600 font-semibold">
          <AlertCircle className="size-5 shrink-0" />
          {error}
        </div>
      )}

      {/* 4 KPI cốt lõi bấm nhảy nhanh tới từng khu vực */}
      <AdminWalletKpiStrip
        data={platformOverview.data}
        period={period}
        isLoading={platformOverview.isLoading}
        isError={platformOverview.isError}
        onRetry={() => void platformOverview.refetch()}
        pendingWithdrawCount={pendingRequests.length}
        pendingWithdrawAmount={totalPending}
        onJumpToSection={setActiveSection}
      />

      {/* Thanh 3 Tab nghiệp vụ (lưu query ?section= để F5 không mất) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 pb-3">
        <div className="inline-flex flex-nowrap items-center gap-1.5 overflow-x-auto scrollbar-none bg-white p-1.5 rounded-2xl border border-gray-100 shadow-2xs">
          <button
            type="button"
            onClick={() => setActiveSection('overview')}
            className={`shrink-0 whitespace-nowrap inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeSection === 'overview'
                ? 'bg-[#326318] text-white shadow-2xs'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            <LayoutDashboard size={15} />
            <span>Tổng quan & Đối tác</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('withdraw')}
            className={`shrink-0 whitespace-nowrap inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeSection === 'withdraw'
                ? 'bg-[#326318] text-white shadow-2xs'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            <Wallet size={15} />
            <span>Yêu cầu rút tiền</span>
            {pendingRequests.length > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                  activeSection === 'withdraw'
                    ? 'bg-amber-300 text-gray-900'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {pendingRequests.length} chờ
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('ledger')}
            className={`shrink-0 whitespace-nowrap inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeSection === 'ledger'
                ? 'bg-[#326318] text-white shadow-2xs'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            <FileSpreadsheet size={15} />
            <span>Sổ cái & Đối soát đơn</span>
          </button>
        </div>

        <span className="text-[11px] text-gray-400 font-medium">
          {activeSection === 'overview'
            ? 'Thống kê hoa hồng, giá trị đơn & phân trang theo đối tác'
            : activeSection === 'withdraw'
              ? 'Duyệt VietQR, xác nhận chuyển khoản & tra cứu lịch sử rút'
              : 'Sổ cái 8 bút toán/trang, tra cứu chia tiền & đơn hoàn tiền'}
        </span>
      </div>

      {/* TAB 1: TỔNG QUAN & ĐỐI TÁC */}
      {activeSection === 'overview' && (
        <AdminWalletOverview
          data={platformOverview.data}
          period={period}
          isLoading={platformOverview.isLoading}
        />
      )}

      {/* TAB 2: YÊU CẦU RÚT TIỀN */}
      {activeSection === 'withdraw' && (
        <div className="space-y-6">
          {/* Dải thống kê gọn 3 chỉ số rút tiền */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white px-5 py-4 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Đã chuyển khoản</p>
                <p className="text-xl font-black text-gray-900 mt-0.5 tabular-nums">
                  {totalWithdrawn.toLocaleString('vi-VN')} đ
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#e6f4ea] text-[#137333] text-xs font-bold">
                {completedCount} lệnh
              </span>
            </div>

            <div className="bg-white px-5 py-4 rounded-2xl border border-amber-100 shadow-sm flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold text-amber-700 uppercase tracking-wider">Đang chờ duyệt</p>
                <p className="text-xl font-black text-amber-600 mt-0.5 tabular-nums">
                  {totalPending.toLocaleString('vi-VN')} đ
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                {pendingRequests.length} lệnh
              </span>
            </div>

            <div className="bg-white px-5 py-4 rounded-2xl border border-gray-100 shadow-sm flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Bị từ chối · Hoàn ví</p>
                <p className="text-xl font-black text-gray-900 mt-0.5 tabular-nums">
                  {totalRejected.toLocaleString('vi-VN')} đ
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-700 text-xs font-bold">
                {rejectedCount} lệnh
              </span>
            </div>
          </div>

          {/* Bảng quản lý yêu cầu rút tiền có phân trang */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="size-9 bg-amber-50 rounded-xl flex items-center justify-center">
                  <Wallet className="size-4 text-amber-600" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-sm">Danh sách lệnh rút tiền</h3>
                  <p className="text-xs text-gray-400">
                    Duyệt giải ngân qua VietQR, ghi chú kế toán và tra cứu lịch sử rút tiền
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 bg-gray-100/80 p-1 rounded-xl border border-gray-100">
                <button
                  type="button"
                  onClick={() => setActiveWithdrawTab('PENDING')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                    activeWithdrawTab === 'PENDING'
                      ? 'bg-white text-gray-900 shadow-xs'
                      : 'text-gray-500 hover:text-gray-900'
                  }`}
                >
                  <Clock className="size-3.5 text-amber-500" />
                  Chờ duyệt
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                      pendingRequests.length > 0 ? 'bg-amber-100 text-amber-700' : 'bg-gray-200 text-gray-600'
                    }`}
                  >
                    {pendingRequests.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveWithdrawTab('HISTORY')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                    activeWithdrawTab === 'HISTORY'
                      ? 'bg-white text-gray-900 shadow-xs'
                      : 'text-gray-500 hover:text-gray-900'
                  }`}
                >
                  <CheckCircle2 className="size-3.5 text-emerald-600" />
                  Lịch sử đã xử lý
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-gray-200 text-gray-600">
                    {processedHistory.length}
                  </span>
                </button>
              </div>
            </div>

            {/* Thanh tìm kiếm + lọc theo vai trò + lọc trạng thái */}
            <div className="px-6 py-3 bg-gray-50/60 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="size-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm mã lệnh, tên chủ ví, số tài khoản..."
                    className="pl-8 pr-3 py-1.5 text-xs bg-white border border-gray-200 rounded-xl outline-none focus:border-[#326318] w-52"
                  />
                </div>

                <div className="flex flex-nowrap items-center gap-1 overflow-x-auto scrollbar-none">
                  {(
                    [
                      { key: 'ALL', label: `Tất cả (${roleCounts.ALL})` },
                      { key: 'SHOP', label: `Nhà vườn (${roleCounts.SHOP})` },
                      { key: 'SHIPPER', label: `Tài xế (${roleCounts.SHIPPER})` },
                      { key: 'BUYER', label: `Người mua (${roleCounts.BUYER})` },
                    ] as { key: RoleFilter; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setRoleFilter(item.key)}
                      className={`shrink-0 whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer border ${
                        roleFilter === item.key
                          ? 'bg-[#e6f4ea] text-[#137333] border-emerald-300'
                          : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {activeWithdrawTab === 'HISTORY' && (
                <div className="flex flex-nowrap items-center gap-1 overflow-x-auto scrollbar-none">
                  {(
                    [
                      { key: 'ALL', label: `Tất cả (${processedHistory.length})`, active: 'bg-gray-900 text-white border-gray-900' },
                      { key: 'SUCCESS', label: `Đã chuyển (${completedCount})`, active: 'bg-[#e8f5e1] text-[#2b5619] border-[#cbe5bd]' },
                      { key: 'REJECTED', label: `Từ chối (${rejectedCount})`, active: 'bg-[#fdeeed] text-[#c5221f] border-[#fac8c6]' },
                    ] as { key: HistoryStatusFilter; label: string; active: string }[]
                  ).map((st) => (
                    <button
                      key={st.key}
                      type="button"
                      onClick={() => setHistoryFilter(st.key)}
                      className={`shrink-0 whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer border ${
                        historyFilter === st.key
                          ? st.active
                          : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* TAB CON 1: CHỜ DUYỆT */}
            {activeWithdrawTab === 'PENDING' && (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="bg-gray-50/50 border-b border-gray-100">
                        <th className="px-5 py-2.5 text-left text-xs font-bold text-gray-400 uppercase tracking-wider">
                          Mã / Chủ ví
                        </th>
                        <th className="px-4 py-2.5 text-left text-xs font-bold text-gray-400 uppercase tracking-wider">
                          Vai trò
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-bold text-gray-400 uppercase tracking-wider">
                          Số tiền rút
                        </th>
                        <th className="px-4 py-2.5 text-left text-xs font-bold text-gray-400 uppercase tracking-wider">
                          Thông tin ngân hàng
                        </th>
                        <th className="px-4 py-2.5 text-left text-xs font-bold text-gray-400 uppercase tracking-wider">
                          Thời gian tạo
                        </th>
                        <th className="px-5 py-2.5 text-center text-xs font-bold text-gray-400 uppercase tracking-wider">
                          Thao tác
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {pagedPending.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-6 py-10 text-center">
                            <div className="flex flex-col items-center justify-center gap-2">
                              <Wallet className="size-9 text-gray-300" />
                              <p className="text-sm font-medium text-gray-500">
                                {pendingRequests.length === 0
                                  ? 'Không có yêu cầu rút tiền nào đang chờ xử lý.'
                                  : 'Không tìm thấy yêu cầu phù hợp với bộ lọc.'}
                              </p>
                              {pendingRequests.length > 0 && (searchQuery || roleFilter !== 'ALL') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSearchQuery('')
                                    setRoleFilter('ALL')
                                  }}
                                  className="px-3 py-1 rounded-full bg-gray-100 hover:bg-gray-200 text-xs font-bold text-gray-700 cursor-pointer"
                                >
                                  Xóa bộ lọc
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ) : (
                        pagedPending.map((req) => {
                          const kind = getWithdrawOwnerKind(req)
                          const netAmount = req.receiveAmount ?? req.amount
                          const hasDiffNet = Math.abs(Number(netAmount) - Number(req.amount)) > 0
                          return (
                            <tr
                              key={req.id}
                              onClick={() => setDetailReq(req)}
                              className="hover:bg-gray-50/70 transition-colors cursor-pointer"
                            >
                              <td className="px-5 py-3">
                                <div className="flex flex-col">
                                  <span className="text-sm font-bold text-gray-900">
                                    {getWithdrawOwnerLabel(req)}
                                  </span>
                                  <span className="text-xs text-gray-400">
                                    Lệnh #{req.id} · Ví #{req.walletId}
                                  </span>
                                  {req.note && (
                                    <span className="text-[11px] text-gray-500 italic mt-0.5 break-words">
                                      “{req.note}”
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={`px-2.5 py-0.5 text-xs font-bold rounded-full ${getWithdrawKindBadgeClass(kind)}`}
                                >
                                  {ROLE_LABEL[kind]}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">
                                <span className="text-sm font-extrabold text-gray-900 block">
                                  {(req.amount || 0).toLocaleString('vi-VN')}&nbsp;đ
                                </span>
                                {hasDiffNet && (
                                  <span className="text-[11px] font-semibold text-[#137333]">
                                    Thực chuyển: {Number(netAmount).toLocaleString('vi-VN')}&nbsp;đ
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                <div className="text-xs leading-tight">
                                  <div className="flex items-center gap-1">
                                    <p className="font-bold text-gray-700">{req.bankAccountNumber || '—'}</p>
                                    {req.bankAccountNumber && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          void handleCopy(`row-acc-${req.id}`, req.bankAccountNumber)
                                        }}
                                        title="Sao chép số tài khoản"
                                        className="p-0.5 rounded hover:bg-gray-100 text-gray-400 hover:text-gray-700 cursor-pointer"
                                      >
                                        {copiedField === `row-acc-${req.id}` ? (
                                          <Check size={12} className="text-[#137333]" />
                                        ) : (
                                          <Copy size={12} />
                                        )}
                                      </button>
                                    )}
                                  </div>
                                  <p className="text-gray-400 uppercase">{req.bankName || 'Chưa cung cấp'}</p>
                                  {req.bankAccountName && (
                                    <p className="text-gray-600 font-semibold uppercase">{req.bankAccountName}</p>
                                  )}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-xs text-gray-500 font-medium whitespace-nowrap">
                                {formatDateTime(req.createdAt)}
                              </td>
                              <td className="px-5 py-3">
                                <div className="flex items-center justify-center gap-2">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      void handleApprove(req)
                                    }}
                                    disabled={isProcessing}
                                    className="px-3 py-1.5 bg-[#326318] text-white text-xs font-bold rounded-xl hover:bg-[#254b12] disabled:opacity-50 transition-colors cursor-pointer"
                                  >
                                    Duyệt & QR
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      handleOpenReject(req)
                                    }}
                                    disabled={isProcessing}
                                    className="px-3 py-1.5 bg-white border border-red-200 text-red-600 text-xs font-bold rounded-xl hover:bg-red-50 disabled:opacity-50 transition-colors cursor-pointer"
                                  >
                                    Từ chối
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      setDetailReq(req)
                                    }}
                                    title="Xem chi tiết lệnh rút"
                                    className="p-1.5 rounded-xl border border-gray-200 text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
                                  >
                                    <Eye className="size-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="px-5 pb-4">
                  <PaginationBar
                    page={withdrawPage}
                    totalItems={filteredPending.length}
                    pageSize={withdrawPageSize}
                    onPageChange={setWithdrawPage}
                    onPageSizeChange={setWithdrawPageSize}
                    itemLabel="lệnh chờ"
                  />
                </div>
              </>
            )}

            {/* TAB CON 2: LỊCH SỬ ĐÃ XỬ LÝ */}
            {activeWithdrawTab === 'HISTORY' && (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="bg-gray-50/50 border-b border-gray-100">
                        <th className="px-5 py-2.5 text-left text-xs font-bold text-gray-400 uppercase tracking-wider">
                          Mã / Chủ ví
                        </th>
                        <th className="px-4 py-2.5 text-left text-xs font-bold text-gray-400 uppercase tracking-wider">
                          Vai trò
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-bold text-gray-400 uppercase tracking-wider">
                          Số tiền
                        </th>
                        <th className="px-4 py-2.5 text-left text-xs font-bold text-gray-400 uppercase tracking-wider">
                          Thông tin ngân hàng
                        </th>
                        <th className="px-4 py-2.5 text-left text-xs font-bold text-gray-400 uppercase tracking-wider">
                          Thời gian xử lý
                        </th>
                        <th className="px-4 py-2.5 text-left text-xs font-bold text-gray-400 uppercase tracking-wider">
                          Trạng thái
                        </th>
                        <th className="px-4 py-2.5 text-left text-xs font-bold text-gray-400 uppercase tracking-wider">
                          Phản hồi kế toán
                        </th>
                        <th className="px-4 py-2.5 text-center text-xs font-bold text-gray-400 uppercase tracking-wider">
                          Chi tiết
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {pagedHistory.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-6 py-10 text-center">
                            <div className="flex flex-col items-center justify-center gap-2">
                              <CheckCircle2 className="size-9 text-gray-300" />
                              <p className="text-sm font-medium text-gray-500">
                                {processedHistory.length === 0
                                  ? 'Chưa có lệnh rút tiền nào được xử lý.'
                                  : 'Không tìm thấy lệnh rút phù hợp với bộ lọc.'}
                              </p>
                              {processedHistory.length > 0 &&
                                (searchQuery || roleFilter !== 'ALL' || historyFilter !== 'ALL') && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSearchQuery('')
                                      setRoleFilter('ALL')
                                      setHistoryFilter('ALL')
                                    }}
                                    className="px-3 py-1 rounded-full bg-gray-100 hover:bg-gray-200 text-xs font-bold text-gray-700 cursor-pointer"
                                  >
                                    Xóa bộ lọc
                                  </button>
                                )}
                            </div>
                          </td>
                        </tr>
                      ) : (
                        pagedHistory.map((tx) => {
                          const kind = getWithdrawOwnerKind(tx)
                          const isSuccess = tx.status === 'SUCCESS'
                          return (
                            <tr
                              key={tx.id}
                              onClick={() => setDetailReq(tx)}
                              className="hover:bg-gray-50/70 transition-colors cursor-pointer"
                            >
                              <td className="px-5 py-3">
                                <div className="flex flex-col">
                                  <span className="text-sm font-bold text-gray-900">
                                    {getWithdrawOwnerLabel(tx)}
                                  </span>
                                  <span className="text-xs text-gray-400">
                                    Lệnh #{tx.id} · Ví #{tx.walletId}
                                  </span>
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={`px-2.5 py-0.5 text-xs font-bold rounded-full ${getWithdrawKindBadgeClass(kind)}`}
                                >
                                  {ROLE_LABEL[kind]}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right text-sm font-bold text-gray-900 whitespace-nowrap tabular-nums">
                                {(tx.amount || 0).toLocaleString('vi-VN')}&nbsp;đ
                              </td>
                              <td className="px-4 py-3">
                                <div className="text-xs leading-tight">
                                  <p className="font-bold text-gray-700">{tx.bankAccountNumber || '—'}</p>
                                  <p className="text-gray-400 uppercase">{tx.bankName || 'Chưa cung cấp'}</p>
                                  {tx.bankAccountName && (
                                    <p className="text-gray-600 font-semibold uppercase">{tx.bankAccountName}</p>
                                  )}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                                {formatDateTime(tx.processedAt || tx.createdAt)}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                    isSuccess
                                      ? 'bg-[#e6f4ea] text-[#137333]'
                                      : 'bg-rose-100 text-rose-800'
                                  }`}
                                >
                                  {isSuccess ? 'Đã chuyển khoản' : 'Bị từ chối'}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-xs text-gray-600 max-w-[240px]">
                                <p className="leading-snug break-words">{tx.adminNote || tx.note || '—'}</p>
                              </td>
                              <td className="px-4 py-3 text-center">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setDetailReq(tx)
                                  }}
                                  title="Xem đầy đủ chi tiết"
                                  className="p-1.5 rounded-xl border border-gray-200 text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer"
                                >
                                  <Eye className="size-4" />
                                </button>
                              </td>
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="px-5 pb-4">
                  <PaginationBar
                    page={withdrawPage}
                    totalItems={filteredHistory.length}
                    pageSize={withdrawPageSize}
                    onPageChange={setWithdrawPage}
                    onPageSizeChange={setWithdrawPageSize}
                    itemLabel="lệnh đã xử lý"
                  />
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SỔ CÁI & ĐỐI SOÁT ĐƠN */}
      {activeSection === 'ledger' && <AdminPlatformLedger />}

      {/* MODAL CHI TIẾT LỆNH RÚT */}
      {detailReq &&
        typeof document !== 'undefined' &&
        createPortal(
          (() => {
            const kind = getWithdrawOwnerKind(detailReq)
            const isSuccess = detailReq.status === 'SUCCESS'
            const isRejected = detailReq.status === 'REJECTED'
            return (
              <div
                className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
                onClick={() => setDetailReq(null)}
              >
                <div
                  className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-gray-100 flex flex-col max-h-[85vh] overflow-hidden"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 shrink-0">
                    <div>
                      <h3 className="text-base font-bold text-gray-900">Chi tiết lệnh rút #{detailReq.id}</h3>
                      <p className="text-xs text-gray-400">
                        {getWithdrawOwnerLabel(detailReq)} · {ROLE_LABEL[kind]}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          isSuccess
                            ? 'bg-[#e6f4ea] text-[#137333]'
                            : isRejected
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-[#fef3e6] text-[#b06000]'
                        }`}
                      >
                        {isSuccess ? 'Đã chuyển khoản' : isRejected ? 'Bị từ chối' : 'Chờ duyệt'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDetailReq(null)}
                        className="w-7 h-7 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
                      >
                        <X size={18} />
                      </button>
                    </div>
                  </div>

                  <div className="overflow-y-auto scrollbar-modal px-5 py-4 space-y-4 text-xs">
                    <div className="text-center py-2 rounded-2xl bg-gray-50 border border-gray-100">
                      <p className="text-gray-400 font-medium">Số tiền rút</p>
                      <p className="text-2xl font-extrabold text-gray-900 mt-0.5 tabular-nums">
                        {(detailReq.amount || 0).toLocaleString('vi-VN')} đ
                      </p>
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        Thực chuyển ngân hàng:{' '}
                        <strong className="text-[#137333] tabular-nums">
                          {(detailReq.receiveAmount ?? detailReq.amount).toLocaleString('vi-VN')} đ
                        </strong>
                      </p>
                    </div>

                    <div className="space-y-2 border-t border-gray-100 pt-3">
                      <h4 className="text-sm font-bold text-gray-900">Tài khoản thụ hưởng</h4>
                      <div className="flex justify-between gap-4">
                        <span className="text-gray-400">Ngân hàng</span>
                        <span className="font-bold text-gray-900">{detailReq.bankName || '—'}</span>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="text-gray-400">Số tài khoản</span>
                        <span className="font-bold text-gray-900">{detailReq.bankAccountNumber || '—'}</span>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="text-gray-400">Chủ tài khoản</span>
                        <span className="font-bold text-gray-900 uppercase">
                          {detailReq.bankAccountName || '—'}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2 border-t border-gray-100 pt-3">
                      <h4 className="text-sm font-bold text-gray-900">Mốc thời gian & Ghi chú</h4>
                      <div className="flex justify-between gap-4">
                        <span className="text-gray-400">Thời gian gửi yêu cầu</span>
                        <span className="font-medium text-gray-900">{formatDateTime(detailReq.createdAt)}</span>
                      </div>
                      {detailReq.processedAt && (
                        <div className="flex justify-between gap-4">
                          <span className="text-gray-400">Thời gian xử lý</span>
                          <span className="font-medium text-gray-900">{formatDateTime(detailReq.processedAt)}</span>
                        </div>
                      )}
                      {detailReq.note && (
                        <div className="rounded-xl bg-gray-50 border border-gray-100 px-3 py-2 text-gray-700">
                          <span className="font-bold text-gray-500 block mb-0.5">Ghi chú người rút:</span>
                          {detailReq.note}
                        </div>
                      )}
                      {detailReq.adminNote && (
                        <div
                          className={`rounded-xl px-3 py-2 font-semibold ${
                            isSuccess ? 'bg-[#e6f4ea] text-[#137333]' : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          <span className="block text-[11px] opacity-80 mb-0.5">Phản hồi kế toán:</span>
                          {detailReq.adminNote}
                        </div>
                      )}
                      {(() => {
                        const bills = detailReq.proofImageUrls?.length
                          ? detailReq.proofImageUrls
                          : detailReq.proofImageUrl
                            ? [detailReq.proofImageUrl]
                            : []
                        if (bills.length === 0) return null
                        return (
                          <div className="pt-2 space-y-1.5">
                            <span className="block text-xs font-bold text-gray-700">
                              Bill đã chuyển khoản ({bills.length})
                            </span>
                            <div className="grid grid-cols-3 gap-2">
                              {bills.map((url) => (
                                <button
                                  key={url}
                                  type="button"
                                  onClick={() => setZoomBillUrl(url)}
                                  className="group relative aspect-square rounded-xl overflow-hidden border border-gray-200 bg-gray-50 cursor-pointer"
                                  title="Bấm để phóng to ảnh bill"
                                >
                                  <img
                                    src={url}
                                    alt="Bill chuyển khoản"
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                  />
                                </button>
                              ))}
                            </div>
                          </div>
                        )
                      })()}
                    </div>

                    {detailReq.status === 'PENDING' && (
                      <div className="flex gap-2.5 pt-2 border-t border-gray-100">
                        <button
                          type="button"
                          disabled={isProcessing}
                          onClick={() => {
                            const target = detailReq
                            setDetailReq(null)
                            void handleApprove(target)
                          }}
                          className="flex-1 py-2.5 bg-[#326318] text-white rounded-xl font-bold hover:bg-[#254b12] cursor-pointer disabled:opacity-50"
                        >
                          Duyệt & Mở QR
                        </button>
                        <button
                          type="button"
                          disabled={isProcessing}
                          onClick={() => {
                            const target = detailReq
                            setDetailReq(null)
                            handleOpenReject(target)
                          }}
                          className="flex-1 py-2.5 bg-white border border-red-200 text-red-600 rounded-xl font-bold hover:bg-red-50 cursor-pointer disabled:opacity-50"
                        >
                          Từ chối lệnh
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          })(),
          document.body,
        )}

      {/* MODAL MÃ QR CHUYỂN KHOẢN */}
      {isQrModalOpen &&
        qrUrl &&
        qrRequest &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
            onClick={() => {
              setIsQrModalOpen(false)
              setQrUrl(null)
              setQrRequest(null)
            }}
          >
            <div
              className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-gray-100 flex flex-col max-h-[88vh] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0">
                <div>
                  <h3 className="text-lg font-extrabold text-gray-900">Mã QR Chuyển Khoản</h3>
                  <p className="text-xs text-gray-500">
                    Lệnh rút #{qrRequest.id} · {getWithdrawOwnerLabel(qrRequest)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsQrModalOpen(false)
                    setQrUrl(null)
                    setQrRequest(null)
                  }}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="overflow-y-auto scrollbar-modal px-6 py-4 space-y-4">
                <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100 flex items-center justify-center">
                  <img src={qrUrl} alt="Mã VietQR chuyển khoản" className="w-56 h-56 object-contain" />
                </div>

                <div className="bg-emerald-50/70 border border-emerald-100 rounded-2xl p-4 space-y-2 text-xs">
                  <p className="text-[11px] font-bold text-[#2b5619] uppercase tracking-wider">
                    Thông tin chuyển khoản
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-gray-500">Số tiền</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-extrabold text-gray-900 tabular-nums">
                        {(qrRequest.receiveAmount ?? qrRequest.amount).toLocaleString('vi-VN')} đ
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy('amount', String(Math.round(qrRequest.receiveAmount ?? qrRequest.amount)))
                        }
                        className="p-1 rounded hover:bg-emerald-100 text-[#2b5619] cursor-pointer"
                        title="Sao chép số tiền"
                      >
                        {copiedField === 'amount' ? <Check size={13} /> : <Copy size={13} />}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-gray-500">Ngân hàng</span>
                    <span className="font-bold text-gray-900">{qrRequest.bankName}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-gray-500">Số tài khoản</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-gray-900">{qrRequest.bankAccountNumber}</span>
                      <button
                        type="button"
                        onClick={() => void handleCopy('acc', qrRequest.bankAccountNumber)}
                        className="p-1 rounded hover:bg-emerald-100 text-[#2b5619] cursor-pointer"
                        title="Sao chép số tài khoản"
                      >
                        {copiedField === 'acc' ? <Check size={13} /> : <Copy size={13} />}
                      </button>
                    </div>
                  </div>
                  {qrRequest.bankAccountName && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-gray-500">Chủ tài khoản</span>
                      <span className="font-bold text-gray-900 uppercase">{qrRequest.bankAccountName}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-emerald-200/60">
                    <span className="text-gray-500">Nội dung chuyển khoản</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-[#2b5619]">CapNong RutTien {qrRequest.id}</span>
                      <button
                        type="button"
                        onClick={() => void handleCopy('memo', `CapNong RutTien ${qrRequest.id}`)}
                        className="p-1 rounded hover:bg-emerald-100 text-[#2b5619] cursor-pointer"
                        title="Sao chép nội dung chuyển khoản"
                      >
                        {copiedField === 'memo' ? <Check size={13} /> : <Copy size={13} />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => handleConfirmTransferClick(qrRequest)}
                    className="flex-1 py-3 bg-[#326318] text-white rounded-2xl text-xs font-extrabold shadow-sm hover:bg-[#254b12] transition-colors cursor-pointer"
                  >
                    ĐÃ CHUYỂN KHOẢN
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsQrModalOpen(false)
                      setQrUrl(null)
                      setQrRequest(null)
                    }}
                    className="px-5 py-3 bg-gray-100 text-gray-600 text-xs font-bold rounded-2xl hover:bg-gray-200 transition-colors cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* MODAL XÁC NHẬN ĐÃ CHUYỂN KHOẢN */}
      {isConfirmTransferModalOpen &&
        confirmTransferReq &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
            onClick={() => {
              if (isProcessing) return
              setIsConfirmTransferModalOpen(false)
              setConfirmTransferReq(null)
              setConfirmTransferNote('')
              clearConfirmProofs(confirmProofPreviews)
            }}
          >
            <div
              className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-gray-100 flex flex-col max-h-[85vh] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0">
                <div>
                  <h3 className="text-base font-extrabold text-gray-900">
                    Xác nhận đã chuyển khoản #{confirmTransferReq.id}
                  </h3>
                  <p className="text-xs text-gray-500">
                    {getWithdrawOwnerLabel(confirmTransferReq)} ·{' '}
                    {(confirmTransferReq.receiveAmount ?? confirmTransferReq.amount).toLocaleString('vi-VN')} đ
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => {
                    setIsConfirmTransferModalOpen(false)
                    setConfirmTransferReq(null)
                    setConfirmTransferNote('')
                    clearConfirmProofs(confirmProofPreviews)
                  }}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="overflow-y-auto scrollbar-modal px-6 py-4 space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-gray-700">
                      Bill hình ảnh đã chuyển khoản <span className="text-red-500">*</span>
                    </label>
                    <span className="text-[11px] text-gray-400">{confirmProofFiles.length}/3 ảnh</span>
                  </div>

                  {confirmProofPreviews.length > 0 && (
                    <div className="grid grid-cols-3 gap-2.5 mb-2.5">
                      {confirmProofPreviews.map((previewUrl, idx) => (
                        <div
                          key={previewUrl}
                          className="relative group aspect-square rounded-2xl overflow-hidden border border-gray-200 bg-gray-50"
                        >
                          <img
                            src={previewUrl}
                            alt={`Bill chuyển khoản ${idx + 1}`}
                            onClick={() => setZoomBillUrl(previewUrl)}
                            className="w-full h-full object-cover cursor-zoom-in"
                          />
                          <button
                            type="button"
                            disabled={isProcessing}
                            onClick={() => handleRemoveProofFile(idx)}
                            aria-label="Xoá ảnh bill"
                            className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-red-600 transition-colors cursor-pointer"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {confirmProofFiles.length < 3 && (
                    <label className="flex flex-col items-center justify-center gap-1.5 px-4 py-4 rounded-2xl border-2 border-dashed border-[#cfe2c4] bg-[#f7fbf4] hover:bg-[#eef6e8] transition-colors cursor-pointer">
                      <ImagePlus size={20} className="text-[#326318]" />
                      <span className="text-xs font-bold text-[#254b12]">
                        Tải lên ảnh bill chuyển khoản
                      </span>
                      <span className="text-[11px] text-gray-500">
                        JPG, PNG hoặc WEBP (tối đa 5MB/ảnh, hiển thị cho chủ ví đối soát)
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        disabled={isProcessing}
                        onChange={handleSelectProofFiles}
                        className="hidden"
                      />
                    </label>
                  )}

                  {confirmProofError && (
                    <p className="mt-1.5 text-[11px] font-bold text-red-600">{confirmProofError}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Phản hồi kế toán / Mã giao dịch (hiển thị cho chủ ví)
                  </label>
                  <textarea
                    value={confirmTransferNote}
                    onChange={(e) => setConfirmTransferNote(e.target.value)}
                    rows={3}
                    className="w-full px-3.5 py-2.5 text-xs bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:border-[#326318] focus:bg-white transition-all resize-none"
                    placeholder="VD: Đã chuyển khoản đủ qua VietinBank — MGD FT2633..."
                  />
                </div>

                <div className="flex gap-3">
                  <button
                    type="button"
                    disabled={isProcessing || confirmProofFiles.length === 0}
                    onClick={handleConfirmTransferSubmit}
                    className="flex-1 py-3 bg-[#326318] text-white rounded-2xl text-xs font-extrabold hover:bg-[#254b12] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isProcessing ? 'Đang tải bill & xác nhận...' : 'XÁC NHẬN ĐÃ CHUYỂN'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsConfirmTransferModalOpen(false)
                      setConfirmTransferReq(null)
                      setConfirmTransferNote('')
                      clearConfirmProofs(confirmProofPreviews)
                    }}
                    disabled={isProcessing}
                    className="px-5 py-3 bg-gray-100 text-gray-600 text-xs font-bold rounded-2xl hover:bg-gray-200 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Hủy
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* MODAL TỪ CHỐI LỆNH RÚT */}
      {isRejectModalOpen &&
        rejectReq &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
            onClick={() => {
              if (isProcessing) return
              setIsRejectModalOpen(false)
              setRejectNote('')
              setRejectReq(null)
            }}
          >
            <div
              className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-gray-100 flex flex-col max-h-[85vh] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0">
                <div>
                  <h3 className="text-base font-extrabold text-gray-900">
                    Từ chối lệnh rút #{rejectReq.id}
                  </h3>
                  <p className="text-xs text-gray-500">
                    Hệ thống sẽ tự động hoàn {(rejectReq.amount || 0).toLocaleString('vi-VN')} đ về ví của{' '}
                    {getWithdrawOwnerLabel(rejectReq)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => {
                    setIsRejectModalOpen(false)
                    setRejectNote('')
                    setRejectReq(null)
                  }}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="overflow-y-auto scrollbar-modal px-6 py-4 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Chọn nhanh lý do phổ biến
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {REJECT_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setRejectNote(preset)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                          rejectNote === preset
                            ? 'bg-rose-50 border-rose-300 text-rose-700'
                            : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Lý do từ chối <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    value={rejectNote}
                    onChange={(e) => setRejectNote(e.target.value)}
                    rows={3}
                    className="w-full px-3.5 py-2.5 text-xs bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:border-red-400 focus:bg-white transition-all resize-none"
                    placeholder="Nhập lý do rõ ràng để chủ ví chỉnh sửa thông tin và rút lại..."
                  />
                </div>

                <div className="flex gap-3">
                  <button
                    type="button"
                    disabled={isProcessing || !rejectNote.trim()}
                    onClick={submitReject}
                    className="flex-1 py-3 bg-red-600 text-white rounded-2xl text-xs font-extrabold hover:bg-red-700 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isProcessing ? 'Đang xử lý...' : 'XÁC NHẬN TỪ CHỐI & HOÀN VÍ'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsRejectModalOpen(false)
                      setRejectNote('')
                      setRejectReq(null)
                    }}
                    disabled={isProcessing}
                    className="px-5 py-3 bg-gray-100 text-gray-600 text-xs font-bold rounded-2xl hover:bg-gray-200 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Hủy
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* LIGHTBOX XEM ẢNH BILL CHUYỂN KHOẢN */}
      {zoomBillUrl &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/80"
            onClick={() => setZoomBillUrl(null)}
          >
            <button
              type="button"
              onClick={() => setZoomBillUrl(null)}
              aria-label="Đóng ảnh bill"
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <X size={20} />
            </button>
            <img
              src={zoomBillUrl}
              alt="Bill chuyển khoản phóng to"
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[90vh] rounded-2xl object-contain shadow-2xl"
            />
          </div>,
          document.body,
        )}
    </div>
  )
}

export default AdminWallet
