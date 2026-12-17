import {
  Banknote,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Gift,
  Link2,
  MousePointer,
  Package,
  PackageCheck,
  Plus,
  RefreshCw,
  Share2,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  TrendingUp,
  Users,
  Wallet as WalletIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  MyWithdrawalList,
  PaginationBar,
  TopupDialog,
  useConfirmTopup,
  useMyWallet,
  useMyWalletTransactions,
  useMyWithdrawals,
  WalletTransactionList,
  WithdrawDialog,
} from '@/features/wallet'
import { buildReferralShareUrl, copyToClipboard } from '@/utils'
import { getErrorMessage } from '@/utils/errors'
import {
  useMyReferralCommissions,
  useMyReferralLinks,
  useReferralDashboard,
} from '@/features/referral'
import { formatVnd } from '@/services/wallet.service'
import type { ReferralTargetType } from '@/services'

const PAGE_SIZE = 10

const formatRate = (rate?: number) => {
  if (rate == null) return '2%'
  const pct = rate > 1 ? rate : rate * 100
  return `${Number(pct.toFixed(1))}%`
}

const getTargetMeta = (targetType: ReferralTargetType, targetId: number) => {
  switch (targetType) {
    case 'PRODUCT':
      return { label: 'Sản phẩm', path: `/san-pham/${targetId}`, Icon: ShoppingBag }
    case 'BUILD_COMBO':
      return { label: 'Combo', path: `/combo/${targetId}`, Icon: Package }
    case 'MYSTERY_BOX':
      return { label: 'Túi mù', path: `/mystery-box/${targetId}`, Icon: Gift }
    case 'SHOP':
    default:
      return { label: 'Nhà vườn', path: `/cua-hang/${targetId}`, Icon: Store }
  }
}

const formatDateText = (dateVal?: unknown) => {
  if (!dateVal) return 'Gần đây'
  if (Array.isArray(dateVal)) {
    const [y, mo, d, h = 0, mi = 0] = dateVal
    const date = new Date(y, mo - 1, d, h, mi)
    return Number.isNaN(date.getTime()) ? 'Gần đây' : date.toLocaleDateString('vi-VN')
  }
  const date = new Date(dateVal as string | number)
  return Number.isNaN(date.getTime()) ? 'Gần đây' : date.toLocaleDateString('vi-VN')
}

/** Các bước nhận hoa hồng, theo đặc tả Social Commerce & Referral Wallet */
const STEPS = [
  {
    icon: ShoppingBag,
    title: 'Chia sẻ nông sản',
    text: 'Sao chép link tiếp thị tại trang sản phẩm, combo, túi mù hoặc nhà vườn bạn yêu thích.',
  },
  {
    icon: Link2,
    title: 'Gửi link cho bạn bè',
    text: 'Chia sẻ qua Zalo, Facebook, Messenger hoặc tin nhắn cho bạn bè.',
  },
  {
    icon: Users,
    title: 'Nhận hoa hồng tự động',
    text: 'Khi bạn bè mua hàng thành công và hết hạn đổi trả, hoa hồng được tự động cộng vào ví này.',
  },
] as const

export default function MyWalletPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const initialTab = searchParams.get('tab') === 'affiliate' ? 'affiliate' : 'overview'
  const [activeTab, setActiveTabState] = useState<'overview' | 'affiliate'>(initialTab)
  const [page, setPage] = useState(0)
  const [linksPage, setLinksPage] = useState(0)
  const [commissionsPage, setCommissionsPage] = useState(0)
  const [withdrawOpen, setWithdrawOpen] = useState(false)
  const [topupOpen, setTopupOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [copiedCode, setCopiedCode] = useState<string | null>(null)
  const confirmTopup = useConfirmTopup()
  const handledOrderCode = useRef<string | null>(null)

  useEffect(() => {
    const tabParam = searchParams.get('tab')
    if (tabParam === 'affiliate' && activeTab !== 'affiliate') {
      setActiveTabState('affiliate')
    } else if (tabParam !== 'affiliate' && activeTab !== 'overview') {
      setActiveTabState('overview')
    }
  }, [searchParams]) // eslint-disable-line react-hooks/exhaustive-deps

  const setActiveTab = (tab: 'overview' | 'affiliate') => {
    setActiveTabState(tab)
    const next = new URLSearchParams(searchParams)
    if (tab === 'affiliate') {
      next.set('tab', 'affiliate')
    } else {
      next.delete('tab')
    }
    setSearchParams(next, { replace: true })
  }

  useEffect(() => {
    const orderCode = searchParams.get('orderCode')
    if (!orderCode || handledOrderCode.current === orderCode) return
    handledOrderCode.current = orderCode
    const clear = () => {
      const next = new URLSearchParams(searchParams)
      ;['orderCode', 'code', 'id', 'cancel', 'status'].forEach((k) => next.delete(k))
      setSearchParams(next, { replace: true })
    }
    confirmTopup.mutate(orderCode, {
      onSuccess: (t) =>
        setNotice(
          t.status === 'PAID'
            ? `Đã nạp thành công ${formatVnd(t.amount)} vào ví CapNong.`
            : t.status === 'CANCELLED'
              ? 'Lệnh nạp tiền qua PayOS đã bị huỷ, số dư ví không thay đổi.'
              : 'Đang chờ PayOS xác nhận thanh toán. Bấm Làm mới sau ít phút.',
        ),
      onError: (err) => setNotice(getErrorMessage(err, 'Không kiểm tra được lệnh nạp tiền. Vui lòng thử lại.')),
      onSettled: clear,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  // Wallet queries
  const walletQuery = useMyWallet()
  const txQuery = useMyWalletTransactions(page, PAGE_SIZE)
  const withdrawalsQuery = useMyWithdrawals()
  const w = walletQuery.data
  const availableBalance = Number(w?.availableBalance ?? w?.balance ?? 0)
  const pendingWithdrawTotal = (withdrawalsQuery.data ?? [])
    .filter((item) => item.status === 'PENDING')
    .reduce((sum, item) => sum + Number(item.amount || 0), 0)
  const tx = txQuery.data
  const totalPages = tx?.totalPages ?? 0

  // Referral queries
  const dashboardQuery = useReferralDashboard()
  const linksQuery = useMyReferralLinks({ page: linksPage, size: 10 })
  const commissionsQuery = useMyReferralCommissions({ page: commissionsPage, size: 10 })

  const d = dashboardQuery.data
  const links = linksQuery.data
  const commissions = commissionsQuery.data

  const refresh = () => {
    void walletQuery.refetch()
    void txQuery.refetch()
    void withdrawalsQuery.refetch()
    void dashboardQuery.refetch()
    void linksQuery.refetch()
    void commissionsQuery.refetch()
  }

  const handleCopyLink = async (code: string, shareUrl: string) => {
    const finalUrl = buildReferralShareUrl(code, shareUrl)
    const ok = await copyToClipboard(finalUrl)
    if (ok) {
      setCopiedCode(code)
      setTimeout(() => setCopiedCode(null), 2000)
    } else {
      setNotice('Không thể sao chép liên kết. Vui lòng thử lại.')
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 pb-16 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-[#1c2216] md:text-3xl">Ví của tôi & Tiếp thị</h1>
          <p className="mt-1 text-sm text-[#6e7767]">
            Quản lý số dư, lịch sử biến động và thu nhập từ chương trình Tiếp thị liên kết CapNong.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={refresh}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#e8ece3] bg-white px-3 py-2 text-xs font-bold text-[#326318] hover:bg-[#f3f6ef]"
          >
            <RefreshCw
              size={14}
              className={walletQuery.isFetching || dashboardQuery.isFetching ? 'animate-spin' : ''}
            />
            Làm mới
          </button>
          <button
            type="button"
            onClick={() => setTopupOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#326318] bg-white px-4 py-2 text-xs font-black text-[#326318] hover:bg-[#f3f6ef]"
          >
            <Plus size={14} />
            Nạp tiền PayOS
          </button>
          <button
            type="button"
            onClick={() => setWithdrawOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#326318] px-4 py-2 text-xs font-black text-white hover:bg-[#254b12]"
          >
            <Banknote size={14} />
            Rút tiền
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-2xl bg-[#e8f5e1] p-3 text-xs font-bold text-[#326318]">{notice}</div>
      )}

      {/* Primary Balance Cards */}
      {walletQuery.isError ? (
        <div className="rounded-3xl border border-red-100 bg-red-50 p-6 text-sm text-red-700">
          Không tải được ví. Vui lòng thử lại sau.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="space-y-3 rounded-3xl bg-gradient-to-br from-[#326318] to-[#1f420e] p-6 text-white shadow-md">
            <div className="flex items-center justify-between text-xs opacity-90">
              <span className="font-bold tracking-wider">SỐ DƯ KHẢ DỤNG</span>
              <WalletIcon size={20} />
            </div>
            <div className="text-3xl font-black">{walletQuery.isLoading ? '...' : formatVnd(availableBalance)}</div>
            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-black/15 p-2.5 text-xs border border-white/10">
              <div className="min-w-0">
                <div className="text-[10px] text-amber-200/90 font-medium">Đang chờ rút</div>
                <div className="font-bold text-amber-200 mt-0.5 whitespace-nowrap tabular-nums">{formatVnd(pendingWithdrawTotal)}</div>
              </div>
              <div className="min-w-0 border-l border-white/15 pl-2">
                <div className="text-[10px] text-emerald-100/80 font-medium">Đã rút ngân hàng</div>
                <div className="font-bold text-white mt-0.5 whitespace-nowrap tabular-nums">{formatVnd(w?.totalWithdrawn)}</div>
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-3xl border border-[#e8ece3] bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold text-[#7c8676]">
              <span>TỔNG THU NHẬP ĐÃ NHẬN</span>
              <TrendingUp size={18} className="text-[#326318]" />
            </div>
            <div className="text-2xl font-black text-[#1c2216]">
              {walletQuery.isLoading ? '...' : formatVnd(w?.totalRevenueAllTime)}
            </div>
            <p className="text-[11px] text-[#6e7767]">Bao gồm hoa hồng tiếp thị và các khoản hoàn tiền</p>
          </div>

          <div className="space-y-3 rounded-3xl border border-amber-100 bg-amber-50 p-6">
            <div className="flex items-center justify-between text-xs font-bold text-amber-700">
              <span>HOA HỒNG ĐANG CHỜ DUYỆT</span>
              <Clock size={18} />
            </div>
            <div className="text-2xl font-black text-amber-700">
              {dashboardQuery.isLoading ? '...' : formatVnd(d?.pendingCommission ?? 0)}
            </div>
            <p className="text-[11px] text-amber-700/80">
              Tự động cộng vào ví sau khi đơn hàng giao thành công và hết hạn đổi trả
            </p>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex border-b border-[#e8ece3] text-sm font-bold">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`flex items-center gap-2 border-b-2 px-6 py-3 transition ${
            activeTab === 'overview'
              ? 'border-[#326318] text-[#326318]'
              : 'border-transparent text-[#6e7767] hover:text-[#1c2216]'
          }`}
        >
          <WalletIcon size={16} />
          Tổng quan ví & Giao dịch
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('affiliate')}
          className={`flex items-center gap-2 border-b-2 px-6 py-3 transition ${
            activeTab === 'affiliate'
              ? 'border-[#326318] text-[#326318]'
              : 'border-transparent text-[#6e7767] hover:text-[#1c2216]'
          }`}
        >
          <Sparkles size={16} className="text-[#326318]" />
          Tiếp thị liên kết (Affiliate)
          {d && d.pendingCommission > 0 && (
            <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] text-white">
              Chờ duyệt
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: OVERVIEW & WALLET TRANSACTIONS */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <div className="space-y-4 rounded-3xl border border-[#e8ece3] bg-white p-6 shadow-sm lg:col-span-2">
            <div className="flex items-center gap-2">
              <Gift size={18} className="text-[#8a4e1d]" />
              <h2 className="text-base font-black text-[#1c2216]">Cách kiếm tiền cùng CapNong</h2>
            </div>
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <div key={title} className="flex gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#eaf5e1] text-[#326318]">
                  <Icon size={18} />
                </span>
                <div>
                  <p className="text-sm font-bold text-[#1c2216]">
                    {i + 1}. {title}
                  </p>
                  <p className="text-xs text-[#6e7767]">{text}</p>
                </div>
              </div>
            ))}
            <div className="border-t border-[#f1f4ed] pt-3">
              <h3 className="text-sm font-black text-[#1c2216]">Lệnh rút tiền gần đây</h3>
              <MyWithdrawalList limit={3} />
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('affiliate')}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[#326318] py-2.5 text-sm font-bold text-[#326318] hover:bg-[#f3f6ef]"
            >
              <Share2 size={16} />
              Xem link tiếp thị của tôi
            </button>
          </div>

          <div className="rounded-3xl border border-[#e8ece3] bg-white p-6 shadow-sm lg:col-span-3">
            <WalletTransactionList
              items={tx?.content ?? []}
              withdrawals={withdrawalsQuery.data}
              isLoading={txQuery.isLoading}
              showCommissionTab={true}
              emptyText="Chưa có giao dịch. Hoa hồng giới thiệu sẽ hiện ở đây khi bạn bè mua hàng qua link của bạn."
            />
            {totalPages > 1 && (
              <div className="mt-3 flex items-center justify-end gap-2 text-xs">
                <button
                  type="button"
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="rounded-lg border border-[#e8ece3] px-3 py-1.5 font-bold disabled:opacity-40"
                >
                  Trước
                </button>
                <span className="text-[#6e7767]">
                  {page + 1}/{totalPages}
                </span>
                <button
                  type="button"
                  disabled={page + 1 >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg border border-[#e8ece3] px-3 py-1.5 font-bold disabled:opacity-40"
                >
                  Sau
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: AFFILIATE DASHBOARD & COMMISSIONS */}
      {activeTab === 'affiliate' && (
        <div className="space-y-6">
          {/* Performance Stats */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-3xl border border-[#e8ece3] bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-bold text-[#7c8676]">
                <MousePointer size={16} className="text-[#326318]" />
                LƯỢT CLICK
              </div>
              <p className="mt-2 text-2xl font-black text-[#1c2216]">{d?.totalClicks ?? 0}</p>
              <p className="mt-1 text-[11px] text-[#6e7767]">Lượt truy cập qua link</p>
            </div>

            <div className="rounded-3xl border border-[#e8ece3] bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-bold text-[#7c8676]">
                <PackageCheck size={16} className="text-[#326318]" />
                ĐƠN THÀNH CÔNG
              </div>
              <p className="mt-2 text-2xl font-black text-[#1c2216]">{d?.totalOrders ?? 0}</p>
              <p className="mt-1 text-[11px] text-[#6e7767]">Đơn hàng được chốt</p>
            </div>

            <div className="rounded-3xl border border-[#e8ece3] bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-bold text-[#7c8676]">
                <TrendingUp size={16} className="text-[#326318]" />
                TỔNG HOA HỒNG
              </div>
              <p className="mt-2 text-2xl font-black text-[#326318]">{formatVnd(d?.totalEarned ?? 0)}</p>
              <p className="mt-1 text-[11px] text-[#6e7767]">Đã cộng vào ví</p>
            </div>

            <div className="rounded-3xl border border-[#e8ece3] bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2 text-xs font-bold text-[#7c8676]">
                <Tag size={16} className="text-[#326318]" />
                TỶ LỆ HOA HỒNG
              </div>
              <p className="mt-2 text-2xl font-black text-[#1c2216]">
                {formatRate(d?.defaultCommissionRate)}
              </p>
              <p className="mt-1 text-[11px] text-[#6e7767]">
                Hiệu lực 7 ngày · Không giới hạn đơn
              </p>
            </div>
          </div>

          {dashboardQuery.isError && (
            <div className="flex items-center justify-between rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-xs text-red-700">
              <span>Không tải được thống kê tiếp thị liên kết.</span>
              <button
                type="button"
                onClick={() => void dashboardQuery.refetch()}
                className="font-bold underline cursor-pointer"
              >
                Thử lại
              </button>
            </div>
          )}

          {/* Section: My Referral Links */}
          <div className="rounded-3xl border border-[#e8ece3] bg-white p-6 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-black text-[#1c2216]">Liên kết tiếp thị của tôi</h2>
                <p className="text-xs text-[#6e7767]">
                  Các sản phẩm, combo, túi mù và nhà vườn bạn đã tạo link để chia sẻ.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/nong-san-tuoi')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#eaf5e1] px-3 py-1.5 text-xs font-bold text-[#326318] hover:bg-[#d8edd0]"
              >
                <ShoppingBag size={14} />
                Khám phá nông sản để chia sẻ
              </button>
            </div>

            {linksQuery.isLoading ? (
              <div className="py-8 text-center text-sm text-[#6e7767]">Đang tải danh sách liên kết...</div>
            ) : linksQuery.isError ? (
              <div className="rounded-2xl border border-red-100 bg-red-50 p-6 text-center text-xs text-red-700">
                <p>Không tải được danh sách liên kết tiếp thị.</p>
                <button
                  type="button"
                  onClick={() => void linksQuery.refetch()}
                  className="mt-2 rounded-lg bg-white px-3 py-1.5 font-bold text-red-700 border border-red-200 cursor-pointer"
                >
                  Thử lại
                </button>
              </div>
            ) : !links?.content || links.content.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#e8ece3] p-8 text-center">
                <Share2 className="mx-auto h-10 w-10 text-[#858f7e]" />
                <p className="mt-2 text-sm font-bold text-[#1c2216]">Bạn chưa tạo liên kết nào</p>
                <p className="mt-1 text-xs text-[#6e7767]">
                  Vào trang sản phẩm, combo, túi mù hoặc nhà vườn bất kỳ và bấm nút Chia sẻ để nhận hoa hồng{' '}
                  {formatRate(d?.defaultCommissionRate)}.
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {links.content.map((item) => {
                    const meta = getTargetMeta(item.targetType, item.targetId)
                    const TargetIcon = meta.Icon
                    return (
                      <div
                        key={item.id}
                        className="flex flex-col justify-between rounded-2xl border border-[#f1f4ed] bg-[#fbfcfb] p-4 transition hover:border-[#326318]"
                      >
                        <div className="flex gap-3">
                          {item.targetImageUrl ? (
                            <img
                              src={item.targetImageUrl}
                              alt={item.targetName}
                              className="h-16 w-16 shrink-0 rounded-xl object-cover"
                            />
                          ) : (
                            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-[#eaf5e1] text-[#326318]">
                              <TargetIcon size={24} />
                            </div>
                          )}
                          <div className="flex-1 overflow-hidden">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="rounded bg-[#e8ece3] px-1.5 py-0.5 text-[10px] font-bold text-[#326318]">
                                {meta.label}
                              </span>
                              <span className="rounded bg-[#eaf5e1] px-1.5 py-0.5 text-[10px] font-bold text-[#326318]">
                                {formatRate(item.commissionRate ?? d?.defaultCommissionRate)}
                              </span>
                              {!item.isActive && (
                                <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                                  Tạm ngưng
                                </span>
                              )}
                            </div>
                            <h4 className="mt-1 break-words text-sm font-bold leading-snug text-[#1c2216]">
                              {item.targetName}
                            </h4>
                            <div className="mt-1 flex items-center gap-3 text-[11px] text-[#6e7767]">
                              <span>Click: <strong className="text-[#1c2216]">{item.clicksCount}</strong></span>
                              <span>Tạo: {formatDateText(item.createdAt)}</span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#f1f4ed] pt-2">
                          <span className="font-mono text-xs font-bold text-[#326318]">{item.referralCode}</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => navigate(meta.path)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#e8ece3] bg-white px-2.5 py-1 text-xs font-bold text-[#1c2216] hover:bg-[#f3f6ef] cursor-pointer"
                              title="Mở trang đối tượng"
                            >
                              <ExternalLink size={12} />
                              Xem
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleCopyLink(item.referralCode, item.shareUrl)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#326318] px-2.5 py-1 text-xs font-bold text-[#326318] hover:bg-[#eaf5e1] cursor-pointer"
                            >
                              {copiedCode === item.referralCode ? (
                                <>
                                  <Check size={12} className="text-[#326318]" />
                                  Đã chép
                                </>
                              ) : (
                                <>
                                  <Copy size={12} />
                                  Sao chép link
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
                <div className="mt-3">
                  <PaginationBar
                    page={linksPage}
                    totalItems={links.totalElements ?? links.content.length}
                    pageSize={PAGE_SIZE}
                    onPageChange={setLinksPage}
                    itemLabel="liên kết"
                  />
                </div>
              </>
            )}
          </div>

          {/* Section: Detailed Commission History */}
          <div className="rounded-3xl border border-[#e8ece3] bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-black text-[#1c2216]">Lịch sử hoa hồng chi tiết</h2>
                <p className="text-xs text-[#6e7767]">
                  Theo dõi từng dòng đơn hàng đã phát sinh hoa hồng giới thiệu.
                </p>
              </div>
              <span className="text-xs text-[#858f7e]">{commissions?.totalElements ?? 0} bản ghi</span>
            </div>

            {commissionsQuery.isLoading ? (
              <div className="py-8 text-center text-sm text-[#6e7767]">Đang tải lịch sử hoa hồng...</div>
            ) : commissionsQuery.isError ? (
              <div className="rounded-2xl border border-red-100 bg-red-50 p-6 text-center text-xs text-red-700">
                <p>Không tải được lịch sử hoa hồng.</p>
                <button
                  type="button"
                  onClick={() => void commissionsQuery.refetch()}
                  className="mt-2 rounded-lg bg-white px-3 py-1.5 font-bold text-red-700 border border-red-200 cursor-pointer"
                >
                  Thử lại
                </button>
              </div>
            ) : !commissions?.content || commissions.content.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6e7767]">
                Chưa có hoa hồng phát sinh. Hãy tiếp tục chia sẻ link để kiếm thêm thu nhập!
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#f1f4ed] text-[11px] font-bold uppercase tracking-wider text-[#7c8676]">
                        <th className="pb-3">Mã đơn / Thời gian</th>
                        <th className="pb-3">Sản phẩm</th>
                        <th className="pb-3 text-right">Giá tính hoa hồng</th>
                        <th className="pb-3 text-right">Tỷ lệ</th>
                        <th className="pb-3 text-right">Hoa hồng</th>
                        <th className="pb-3 text-center">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f8faf6]">
                      {commissions.content.map((c) => (
                        <tr key={c.id} className="hover:bg-[#fafbfa]">
                          <td className="py-3 font-medium">
                            <div className="font-bold text-[#1c2216]">#{c.orderId}</div>
                            <div className="text-[10px] text-[#858f7e]">
                              {formatDateText(c.createdAt)}
                            </div>
                          </td>
                          <td className="py-3">
                            <span className="font-bold text-[#1c2216] leading-snug break-words">{c.productName}</span>
                          </td>
                          <td className="py-3 text-right font-mono text-[#6e7767]">
                            {formatVnd(c.baseAmount)}
                          </td>
                          <td className="py-3 text-right font-medium text-[#6e7767]">
                            {formatRate(c.commissionRate)}
                          </td>
                          <td className="py-3 text-right font-mono font-bold text-[#326318]">
                            +{formatVnd(c.commissionAmount)}
                          </td>
                          <td className="py-3 text-center">
                            {c.status === 'COMPLETED' && (
                              <span className="inline-flex rounded-full bg-[#eaf5e1] px-2 py-0.5 text-[10px] font-bold text-[#326318]">
                                Đã vào ví
                              </span>
                            )}
                            {c.status === 'PENDING' && (
                              <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                Chờ quyết toán
                              </span>
                            )}
                            {c.status === 'CANCELLED' && (
                              <span className="inline-flex rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                                Đã hủy
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="mt-3">
                  <PaginationBar
                    page={commissionsPage}
                    totalItems={commissions.totalElements ?? commissions.content.length}
                    pageSize={PAGE_SIZE}
                    onPageChange={setCommissionsPage}
                    itemLabel="bản ghi"
                  />
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Topup & Withdraw Modals */}
      <TopupDialog
        open={topupOpen}
        onClose={() => setTopupOpen(false)}
        returnPath={typeof window !== 'undefined' ? window.location.pathname : '/my-wallet'}
        description="Thanh toán qua PayOS (chuyển khoản ngân hàng / quét mã VietQR). Tiền sẽ được cộng vào ví CapNong ngay sau khi thanh toán thành công để dùng đặt đơn hàng hoặc đặt cọc chiến dịch."
      />
      <WithdrawDialog open={withdrawOpen} onClose={() => setWithdrawOpen(false)} onSuccess={setNotice} />
    </div>
  )
}
