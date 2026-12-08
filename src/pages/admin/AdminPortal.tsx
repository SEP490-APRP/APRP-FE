import {
  Suspense,
  lazy,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type LazyExoticComponent,
} from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import { adminCampaignService, type CampaignResponse } from '@/services'
import { ReviewOrderDetailModal } from '@/features/review/components/ReviewOrderDetailModal'
import {
  Banknote,
  CheckCircle2,
  Flame,
  Warehouse,
  BarChart3,
  Bell,
  ChevronDown,
  Gavel,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  Newspaper,
  PackageCheck,
  Search,
  Shield,
  ShieldCheck,
  Store,
  Truck,
  UserCog,
  UserX,
  Wallet,
  Ticket,
  Star,
  type LucideIcon,
} from 'lucide-react'
import type { AuthUser } from '@/features/auth'
import { authService, buildSessionUser } from '@/services/auth.service'
import { useAuth, useChatStore, useNotificationStore } from '@/stores'
import NotificationDropdown from '@/components/layout/Header/NotificationDropdown'
import { Button, LinkButton } from '@/components/ui/Button'
import logoIcon from '@/assets/logo-icon.png'
import { Drawer } from '@/components/ui/Drawer'
import { Skeleton, TableSkeleton } from '@/components/ui/Skeleton'
import { EmptyState } from '@/components/ui/StateViews'
import { cn } from '@/utils'
import { useNewProposalBadge } from '@/features/campaign/hooks/useNewProposalBadge'
import { useHubArrivalBadge } from '@/features/campaign/hooks/useHubArrivalBadge'
import { useDisputeBadge } from '@/features/campaign/hooks/useDisputeBadge'
import { useCampaignAlertBadges } from '@/features/campaign/hooks/useCampaignAlertBadges'

/* ------------------------------------------------------------------ */
/* Tách code theo tab: người mua không phải tải ~250KB code admin       */
/* ------------------------------------------------------------------ */

const TABS = {
  overview: {
    name: 'Bảng tổng quan',
    icon: LayoutDashboard,
    page: lazy(() => import('./Dashboard')),
  },
  'user-report': {
    name: 'Báo cáo người dùng',
    icon: BarChart3,
    page: lazy(() => import('./UserReport')),
  },
  kyc: {
    name: 'Duyệt hồ sơ',
    icon: ShieldCheck,
    page: lazy(() => import('./KYCApproval')),
  },
  products: {
    name: 'Duyệt nông sản',
    icon: PackageCheck,
    page: lazy(() => import('./ProductApproval')),
  },
  disputes: { name: 'Khiếu nại & Hoàn tiền', icon: Gavel, page: lazy(() => import('./Disputes')) },
  shops: { name: 'Giám sát Cửa hàng', icon: Store, page: lazy(() => import('./ShopMonitoring')) },
  shippers: {
    name: 'Quản lý Giao hàng',
    icon: Truck,
    page: lazy(() => import('./ShipperManagement')),
  },
  'bad-buyers': {
    name: 'Cảnh báo người mua',
    icon: UserX,
    page: lazy(() => import('./BadBuyers')),
  },
  'hub-managers': {
    name: 'Nhân sự vận hành',
    icon: UserCog,
    page: lazy(() => import('./AdminHubManagers')),
  },
  cod: {
    name: 'Đối soát COD Giao hàng',
    icon: Banknote,
    page: lazy(() => import('./CodSettlement')),
  },
  campaigns: {
    name: 'Chiến dịch giải cứu',
    icon: Flame,
    page: lazy(() => import('./AdminCampaigns')),
  },
  hubs: {
    name: 'Điểm trung chuyển (Hub)',
    icon: Warehouse,
    page: lazy(() => import('./AdminHubs')),
  },
  wallet: { name: 'Ví sàn & Rút tiền', icon: Wallet, page: lazy(() => import('./AdminWallet')) },
  vouchers: {
    name: 'Mã giảm giá',
    icon: Ticket,
    page: lazy(() => import('./VoucherManagement')),
  },
  news: { name: 'Quản lý tin tức', icon: Newspaper, page: lazy(() => import('./NewsManagement')) },
  notifications: {
    name: 'Gửi thông báo',
    icon: Bell,
    page: lazy(() => import('./NotificationManagement')),
  },
  messages: {
    name: 'Tin nhắn hỗ trợ',
    icon: MessageSquare,
    page: lazy(() => import('./Messages')),
  },
  reviews: {
    name: 'Giám sát Đánh giá',
    icon: Star,
    page: lazy(() => import('./ReviewMonitoring')),
  },
} satisfies Record<
  string,
  { name: string; icon: LucideIcon; page: LazyExoticComponent<ComponentType>; badge?: string }
>

export type AdminTabId = keyof typeof TABS

const SECTIONS: { title: string; items: AdminTabId[] }[] = [
  { title: 'Tổng quan & Báo cáo', items: ['overview', 'user-report'] },
  { title: 'Kiểm duyệt & Đánh giá', items: ['kyc', 'products', 'disputes', 'reviews'] },
  { title: 'Thành viên', items: ['shops', 'shippers', 'bad-buyers', 'hub-managers'] },
  { title: 'Chiến dịch', items: ['campaigns', 'hubs'] },
  { title: 'Tài chính & Khuyến mãi', items: ['wallet', 'vouchers'] },
  { title: 'Truyền thông & CSKH', items: ['news', 'notifications', 'messages'] },
]

const isTabId = (value: string): value is AdminTabId => value in TABS

/** Đọc tab từ URL (/admin/products hoặc #/admin/products) để F5 hoặc chia sẻ link vẫn giữ đúng trang. */
function tabFromUrl(pathname: string, hash: string): AdminTabId {
  const pathSegment = pathname.startsWith('/admin/') ? pathname.split('/')[2] : ''
  const hashSegment = hash.split('/')[2] ?? ''
  const segment = pathSegment || hashSegment
  if (segment === 'campaign-proposals') return 'campaigns'
  return isTabId(segment) ? segment : 'overview'
}

type AdminPortalProps = {
  user?: AuthUser | null
  onLogout?: () => void
  onNavigateStore?: () => void
  /** Giữ để tương thích với App.tsx; hiện chưa dùng trong portal. */
  onInfo?: (message: string) => void
}

export default function AdminPortal({ user, onLogout, onNavigateStore }: AdminPortalProps) {
  const { user: storeUser, token, setUser, logout } = useAuth()
  const activeUser = user ?? storeUser
  const isHubAdmin = activeUser?.role === 'admin' && activeUser.managedHubId != null
  const isCampaignAdmin = activeUser?.role === 'admin' && activeUser.managedCampaignId != null
  const isSubAdmin = isHubAdmin || isCampaignAdmin
  const { unreadTotal, loadConversations, loadUnreadCount, initRealtime } = useChatStore()
  // Số đề xuất chiến dịch mới từ shop, admin mở tab xem rồi thì mất
  const { count: newProposals } = useNewProposalBadge(!isSubAdmin)
  // Số đơn xe tải đã giao tới hub đang chờ xác nhận
  const { count: newArrivals } = useHubArrivalBadge(!isCampaignAdmin)
  // Số khiếu nại sàn + báo hàng hư chiến dịch chờ xử lý
  const { count: disputeCount, pendingDamageClaims } = useDisputeBadge(!isSubAdmin)
  // Số thông báo chưa đọc thuộc từng chiến dịch (báo thiếu, lỗi tại hub, xe từ chối...)
  const { totalUnread: unreadCampaignNotis } = useCampaignAlertBadges()
  const campaignAlertCount = (isSubAdmin ? 0 : newProposals + pendingDamageClaims) + unreadCampaignNotis
  const { unreadCount, isOpen: notifOpen, setIsOpen: setNotifOpen } = useNotificationStore()
  const routerNavigate = useNavigate()
  const routerLocation = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const urlTab = tabFromUrl(routerLocation.pathname, routerLocation.hash)
  const tab: AdminTabId = isHubAdmin ? 'hubs' : isCampaignAdmin ? 'campaigns' : urlTab
  const rawOrderIdParam = searchParams.get('orderId') || (routerLocation.pathname === '/admin/orders' ? searchParams.get('search') : null)
  const parsedOrderIdParam = rawOrderIdParam ? Number(rawOrderIdParam) : NaN
  const deepLinkedOrderId = Number.isInteger(parsedOrderIdParam) && parsedOrderIdParam > 0 ? parsedOrderIdParam : null
  const clearDeepLinkedOrder = () => {
    const next = new URLSearchParams(searchParams)
    next.delete('orderId')
    if (routerLocation.pathname === '/admin/orders') next.delete('search')
    setSearchParams(next, { replace: true })
  }
  const [navOpen, setNavOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('capnong_admin_collapsed_sections')
      return saved ? (JSON.parse(saved) as Record<string, boolean>) : {}
    } catch {
      return {}
    }
  })

  const toggleSection = (title: string) => {
    setCollapsedSections((prev) => {
      const next = { ...prev, [title]: !prev[title] }
      try {
        localStorage.setItem('capnong_admin_collapsed_sections', JSON.stringify(next))
      } catch {
        // Ignore storage errors in restricted environments
      }
      return next
    })
  }

  const totalAlerts = (unreadCount || 0) + (unreadTotal || 0)
  const [isBellRinging, setIsBellRinging] = useState(false)
  const prevTotalAlertsRef = useRef(totalAlerts)

  useEffect(() => {
    if (totalAlerts > prevTotalAlertsRef.current) {
      prevTotalAlertsRef.current = totalAlerts
      setIsBellRinging(true)
      const timer = setTimeout(() => {
        setIsBellRinging(false)
      }, 2000)
      return () => clearTimeout(timer)
    }
    prevTotalAlertsRef.current = totalAlerts
  }, [totalAlerts])

  useEffect(() => {
    if (!token) return
    let cancelled = false
    authService
      .getMyInfo()
      .then((res) => {
        if (cancelled || !res.result) return
        const fresh = buildSessionUser(res.result)
        setUser(fresh)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        const code = (err as { data?: { code?: number }; response?: { data?: { code?: number } } })?.data?.code
          ?? (err as { response?: { data?: { code?: number } } })?.response?.data?.code
        if (code === 1026 || code === 1022) {
          logout()
        }
      })
    return () => {
      cancelled = true
    }
  }, [token, setUser, logout])

  useEffect(() => {
    if (token && !isSubAdmin) {
      initRealtime(token)
      loadConversations()
      loadUnreadCount()
    }
  }, [token, isSubAdmin, initRealtime, loadConversations, loadUnreadCount])

  useEffect(() => {
    if (isHubAdmin && urlTab !== 'hubs') {
      routerNavigate('/admin/hubs', { replace: true })
    } else if (isCampaignAdmin && urlTab !== 'campaigns') {
      routerNavigate('/admin/campaigns', { replace: true })
    }
  }, [isHubAdmin, isCampaignAdmin, urlTab, routerNavigate])

  // Chặn ở UI. Server vẫn phải kiểm tra quyền ở từng API, đây chỉ là lớp hiển thị.
  if (!activeUser || activeUser.role !== 'admin') {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-paper p-4">
        <EmptyState
          className="w-full max-w-md"
          icon={<Shield size={30} />}
          title="Bạn không có quyền truy cập"
          description="Trang quản trị chỉ dành cho tài khoản Admin. Vui lòng đăng nhập bằng tài khoản phù hợp."
          action={
            <LinkButton href="/dang-nhap" leftIcon={<LogIn size={16} aria-hidden />}>
              Đăng nhập
            </LinkButton>
          }
        />
      </main>
    )
  }

  const current = TABS[tab]
  const Page = current.page

  const navigateTab = (id: AdminTabId) => {
    routerNavigate(`/admin/${id}`)
    setNavOpen(false)
  }

  const visibleSections = isHubAdmin
    ? [{ title: 'Điểm trung chuyển', items: ['hubs'] as AdminTabId[] }]
    : isCampaignAdmin
      ? [{ title: 'Chiến dịch phụ trách', items: ['campaigns'] as AdminTabId[] }]
      : SECTIONS

  const nav = (
    <nav aria-label="Menu quản trị" className="flex flex-col gap-3">
      {visibleSections.map((section) => {
        const isCollapsed = Boolean(collapsedSections[section.title])
        const hasActiveChild = section.items.includes(tab)
        return (
          <div key={section.title}>
            <button
              type="button"
              onClick={() => toggleSection(section.title)}
              aria-expanded={!isCollapsed}
              className={cn(
                'flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-left text-caption font-bold uppercase tracking-wider transition-colors cursor-pointer',
                'hover:bg-neutral-50 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-600',
                hasActiveChild && isCollapsed ? 'text-leaf-700' : 'text-ink-subtle',
              )}
            >
              <span>{section.title}</span>
              <ChevronDown
                size={14}
                aria-hidden
                className={cn(
                  'shrink-0 transition-transform duration-200',
                  isCollapsed && '-rotate-90',
                )}
              />
            </button>
            {!isCollapsed && (
              <ul className="mt-1.5 flex flex-col gap-1">
                {section.items.map((id) => {
                  const item: (typeof TABS)[AdminTabId] = TABS[id]
                  const Icon = item.icon
                  const active = id === tab
                  return (
                    <li key={id}>
                      <a
                        href={`/admin/${id}`}
                        onClick={(e) => {
                          e.preventDefault()
                          navigateTab(id)
                        }}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-600',
                          active
                            ? 'bg-leaf-700 text-white'
                            : 'text-ink-muted hover:bg-leaf-50 hover:text-ink',
                        )}
                      >
                        <Icon size={18} className="shrink-0" aria-hidden />
                        <span className="flex-1 truncate">{item.name}</span>
                        {id === 'messages' && unreadTotal > 0 ? (
                          <span className="rounded-full px-2 py-0.5 text-caption font-bold bg-rose-500 text-white animate-pulse">
                            {unreadTotal}
                          </span>
                        ) : id === 'disputes' && disputeCount > 0 ? (
                          <span className="rounded-full bg-rose-500 px-2 py-0.5 text-caption font-bold text-white animate-pulse" aria-label={`${disputeCount} khiếu nại / hoàn tiền cần xử lý`}>
                            {disputeCount}
                          </span>
                        ) : id === 'campaigns' && campaignAlertCount > 0 ? (
                          <span className="rounded-full bg-rose-500 px-2 py-0.5 text-caption font-bold text-white animate-pulse" aria-label={`${campaignAlertCount} đề xuất / báo hư cần xử lý`}>
                            {campaignAlertCount}
                          </span>
                        ) : id === 'hubs' && newArrivals > 0 ? (
                          <span className="rounded-full bg-rose-500 px-2 py-0.5 text-caption font-bold text-white" aria-label={`${newArrivals} đơn chờ hub xác nhận`}>
                            {newArrivals}
                          </span>
                        ) : 'badge' in item && (item as { badge?: React.ReactNode }).badge ? (
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-caption font-bold',
                              active ? 'bg-white/20' : 'bg-leaf-100 text-leaf-800',
                            )}
                          >
                            {(item as { badge?: React.ReactNode }).badge}
                          </span>
                        ) : null}
                      </a>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        )
      })}
    </nav>
  )

  const displayName =
    !activeUser.name || activeUser.name.toLowerCase() === 'admin'
      ? 'Quản trị viên'
      : activeUser.name

  const initials =
    !activeUser.name || activeUser.name.toLowerCase() === 'admin'
      ? 'QTV'
      : activeUser.name
        .split(/\s+/)
        .slice(-2)
        .map((w) => w[0]?.toUpperCase())
        .join('')

  const accountSubtitle = isHubAdmin
    ? `Quản lý Hub · ${activeUser.managedHubName || `#${activeUser.managedHubId}`}`
    : isCampaignAdmin
      ? `Quản lý Chiến dịch · ${activeUser.managedCampaignCode || activeUser.managedCampaignTitle || `#${activeUser.managedCampaignId}`}`
      : 'Toàn quyền hệ thống'

  const handleLogout = onLogout ?? logout

  const drawerFooter = (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-leaf-800 text-caption font-bold text-white shadow-xs"
          aria-hidden
        >
          {initials || 'QTV'}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-ink">{displayName}</p>
          <p className="truncate text-xs text-ink-muted">{accountSubtitle}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => {
          setNavOpen(false)
          handleLogout()
        }}
        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50/70 px-4 py-2.5 text-sm font-bold text-red-700 transition-colors hover:bg-red-100"
      >
        <LogOut size={16} aria-hidden /> Đăng xuất
      </button>
    </div>
  )

  return (
    <div className="fixed inset-0 flex overflow-hidden bg-paper text-ink">
      {/* Sidebar cố định chỉ từ lg; dưới lg là Drawer để nội dung có đủ bề ngang */}
      <aside className="hidden w-72 shrink-0 flex-col border-r border-line bg-white lg:flex">
        <div className="flex items-center gap-3 border-b border-line p-5">
          <img src={logoIcon} alt="CapNong" className="h-10 w-10 object-contain" />
          <div>
            <p className="text-base font-black uppercase leading-none">CapNong</p>
            <p className="mt-1 text-caption font-bold uppercase tracking-wider text-leaf-700">
              Trung tâm quản trị
            </p>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{nav}</div>
        <div className="flex items-center gap-3 border-t border-line p-4">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-leaf-800 text-caption font-bold text-white shadow-xs"
            aria-hidden
          >
            {initials || 'QTV'}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">{displayName}</p>
            <p className="truncate text-caption text-ink-muted">{accountSubtitle}</p>
          </div>
          <Button variant="ghost" size="icon" onClick={handleLogout} aria-label="Đăng xuất">
            <LogOut size={18} aria-hidden />
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-line bg-white px-3 sm:h-16 sm:gap-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="shrink-0 lg:hidden"
              onClick={() => setNavOpen(true)}
              aria-label="Mở menu quản trị"
              aria-expanded={navOpen}
            >
              <Menu size={20} aria-hidden />
            </Button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-extrabold text-ink sm:text-lg">
                {current.name}
              </h1>
              {isSubAdmin && (
                <p className="truncate text-[11px] font-medium text-leaf-700 sm:hidden">
                  {accountSubtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2 sm:gap-4">
            {/* Thanh tìm kiếm nhanh: chỉ hiện cho Admin tổng (2 vai trò vận hành có ô tìm riêng trong trang) */}
            {!isSubAdmin && (
              <div className="relative hidden sm:block sm:w-56 md:w-72">
                <Search
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted"
                  aria-hidden
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm kiếm nhanh đơn hàng, tài khoản..."
                  className="w-full rounded-full bg-[#f4f7f1] py-2 pl-9 pr-4 text-xs font-medium text-ink placeholder:text-ink-muted outline-none transition-all focus:bg-white focus:ring-2 focus:ring-leaf-600 focus:border-transparent"
                />
              </div>
            )}

            {/* Chuông thông báo Admin */}
            <div className="relative">
              <button
                type="button"
                className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#f4f7f1] text-[#555d4e] transition-colors hover:bg-[#eaf0e6] hover:text-[#326318] cursor-pointer"
                aria-label="Thông báo hệ thống"
                title={`Thông báo (${unreadCount} thông báo, ${unreadTotal} tin nhắn)`}
                onClick={() => setNotifOpen(!notifOpen)}
              >
                <Bell size={18} className={isBellRinging ? 'animate-bell-ring text-leaf-700' : ''} />
                {totalAlerts > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-extrabold text-white ring-2 ring-white animate-pulse">
                    {totalAlerts > 99 ? '99+' : totalAlerts}
                  </span>
                )}
              </button>
              <NotificationDropdown
                isOpen={notifOpen}
                onClose={() => setNotifOpen(false)}
                messagesHref="/admin/messages"
                viewAllHref={isSubAdmin ? null : '/admin/notifications'}
              />
            </div>

            {/* Profile Admin tóm tắt */}
            <div className="hidden sm:flex items-center gap-2.5 pl-2 border-l border-line">
              <div className="text-right">
                <p className="text-xs font-bold text-ink leading-tight">{displayName}</p>
                <p className="text-[11px] font-semibold text-leaf-700 leading-tight">
                  {isHubAdmin
                    ? 'Quản lý điểm trung chuyển'
                    : isCampaignAdmin
                      ? 'Quản lý chiến dịch'
                      : 'Toàn quyền hệ thống'}
                </p>
              </div>
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-leaf-800 text-caption font-bold text-white shadow-xs"
                aria-hidden
              >
                {initials || 'QTV'}
              </span>
            </div>

            {/* Nút avatar nhanh trên mobile để mở Drawer / đăng xuất */}
            <button
              type="button"
              onClick={() => setNavOpen(true)}
              aria-label="Tài khoản và đăng xuất"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-leaf-800 text-caption font-bold text-white shadow-xs sm:hidden"
            >
              {initials || 'QTV'}
            </button>
          </div>
        </header>

        <main
          className={cn(
            'flex-1 min-h-0 min-w-0',
            tab === 'messages' ? 'overflow-hidden flex flex-col' : 'overflow-y-auto overflow-x-hidden',
          )}
        >
          {/* key={tab}: mỗi tab mount mới, không giữ state lỗi của tab trước */}
          <Suspense key={tab} fallback={<AdminPageSkeleton />}>
            <Page />
          </Suspense>
        </main>
      </div>

      <Drawer
        open={navOpen}
        side="left"
        title="Menu quản trị"
        footer={drawerFooter}
        onClose={() => setNavOpen(false)}
      >
        {nav}
      </Drawer>
      {!isHubAdmin && <AdminCampaignCongratsModal />}
      <ReviewOrderDetailModal
        orderId={deepLinkedOrderId}
        isOpen={deepLinkedOrderId !== null}
        onClose={clearDeepLinkedOrder}
      />
    </div>
  )
}

function AdminCampaignCongratsModal() {
  const navigate = useNavigate()
  const [congrats, setCongrats] = useState<CampaignResponse | null>(null)
  const completedQ = useQuery({
    queryKey: ['admin-campaigns', 'completed-check'],
    queryFn: () => adminCampaignService.list('COMPLETED', 0, 5),
  })
  useEffect(() => {
    const completed = (completedQ.data?.content ?? []).find((r) => r.status === 'COMPLETED')
    if (!completed) return
    try {
      const key = 'capnong_celebrated_campaigns'
      const seen: number[] = JSON.parse(localStorage.getItem(key) || '[]')
      if (!seen.includes(completed.campaignId)) {
        localStorage.setItem(key, JSON.stringify([...seen, completed.campaignId]))
        setCongrats(completed)
      }
    } catch { /* ignore */ }
  }, [completedQ.data])

  if (!congrats) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="bg-gradient-to-br from-[#326318] via-[#3f7a20] to-[#5a9e31] px-6 py-6 text-center text-white">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-md">
            <CheckCircle2 size={36} className="text-white" />
          </div>
          <span className="inline-block rounded-full bg-white/20 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider">
            Chiến dịch hoàn thành
          </span>
          <h3 className="mt-2 text-xl font-extrabold leading-snug">
            Chúc mừng giải cứu thành công!
          </h3>
        </div>
        <div className="p-6">
          <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4 text-center">
            <p className="text-base font-extrabold text-gray-900">{congrats.title}</p>
            <p className="mt-0.5 text-xs font-semibold text-emerald-700">{congrats.code}</p>
            <p className="mt-2 text-xs leading-relaxed text-gray-600">
              Toàn bộ đơn hàng đã được giao tới người mua, hệ thống đã tự động hoàn tất và chi trả đầy đủ cho các nhà vườn.
            </p>
          </div>
          <div className="mt-5 flex gap-2.5">
            <button
              type="button"
              onClick={() => setCongrats(null)}
              className="flex-1 rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-bold text-gray-600 hover:bg-gray-50"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={() => {
                const targetId = congrats.campaignId
                setCongrats(null)
                navigate(`/admin/campaigns?id=${targetId}`)
              }}
              className="flex-[1.5] rounded-xl bg-[#326318] px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#254d12]"
            >
              Xem báo cáo chiến dịch
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function AdminPageSkeleton() {
  return (
    <div className="flex flex-col gap-6 p-4 sm:p-8" role="status" aria-label="Đang tải trang">
      <Skeleton className="h-8 w-64" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-card" />
        ))}
      </div>
      <div className="rounded-card border border-line bg-white">
        <TableSkeleton />
      </div>
    </div>
  )
}

