import { lazy, Suspense, useEffect } from 'react'
import { useLocation, useNavigate, useParams, Navigate } from 'react-router-dom'
import { Smartphone, Home as HomeIcon, LogIn } from 'lucide-react'
import { useStorefront } from '@/app/layouts/StorefrontLayout'
import RequireRole from './RequireRole'
import { LinkButton } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/StateViews'
import type { AuthUser } from '@/types/auth.types'
import { useAuth } from '@/stores'
import { authService } from '@/services'

// Import và re-export PageLoading từ RootLayout để sử dụng trong nội bộ và cho bên ngoài
import { PageLoading } from '@/app/layouts/RootLayout'
export { PageLoading }

// ---- Lazy-loaded page chunks (Tải theo nhu cầu, code-splitting tự động) ----
const Home = lazy(() => import('@/pages/Home'))
const Fresh = lazy(() => import('@/pages/Fresh'))
const Combos = lazy(() => import('@/pages/Combos'))
const ComboDetail = lazy(() => import('@/pages/combo/ComboDetail'))
const FarmerStoriesPage = lazy(() => import('@/pages/FarmerStoriesPage'))
const PrivacyPolicy = lazy(() => import('@/pages/PrivacyPolicy'))
const ProductDetail = lazy(() => import('@/pages/product/ProductDetail'))
const ShopPage = lazy(() => import('@/pages/product/ShopPage'))
const ShopVouchers = lazy(() => import('@/pages/product/ShopVouchers'))
const AuthPage = lazy(() => import('@/pages/AuthPage/AuthPage'))
const ForgotPasswordPage = lazy(() => import('@/pages/AuthPage/ForgotPasswordPage'))
const ChangePasswordPage = lazy(() => import('@/pages/AuthPage/ChangePasswordPage'))
const OtpVerificationPage = lazy(() => import('@/pages/AuthPage/OtpVerificationPage'))
const OAuthSuccessPage = lazy(() => import('@/pages/AuthPage/OAuthSuccessPage'))
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'))
const AdminPortal = lazy(() => import('@/pages/admin/AdminPortal'))
const FarmerPortal = lazy(() => import('@/pages/farmer/FarmerPortal'))
const ShopOrdersPage = lazy(() => import('@/pages/ShopOrdersPage/ShopOrdersPage').then((m) => ({ default: m.ShopOrdersPage })))
const CartPage = lazy(() => import('@/pages/CartPage'))
const CheckoutPage = lazy(() => import('@/pages/CheckoutPage'))
const PaymentResultPage = lazy(() => import('@/pages/PaymentResultPage'))
const BuyerOrdersPage = lazy(() => import('@/pages/BuyerOrdersPage'))
const MyVouchersPage = lazy(() => import('@/pages/MyVouchersPage/MyVouchersPage'))
const MyWalletPage = lazy(() => import('@/pages/MyWalletPage/MyWalletPage'))
const ProfilePage = lazy(() => import('@/pages/ProfilePage'))
const ShipperDashboard = lazy(() => import('@/pages/shipper/Dashboard'))
const MealPlanPage = lazy(() => import('@/pages/MealPlanPage'))
const CampaignsPage = lazy(() => import('@/pages/CampaignsPage'))
const CampaignDetailPage = lazy(() => import('@/pages/CampaignDetailPage'))
const TracePage = lazy(() => import('@/pages/TracePage'))
const BuyerMessagesPage = lazy(() => import('@/pages/chat/BuyerMessagesPage'))
const ReferralRedirectPage = lazy(() => import('@/pages/ReferralRedirectPage'))

const DEFAULT_PRODUCT_ID = '701'
const DEFAULT_SHOP_ID = '101'

function preloadPortalChunk(target: string) {
  if (target.startsWith('/shop')) {
    void import('@/pages/farmer/FarmerPortal')
  } else if (target.startsWith('/admin')) {
    void import('@/pages/admin/AdminPortal')
  } else if (target.startsWith('/shipper')) {
    void import('@/pages/shipper/Dashboard')
  }
}

/**
 * Điều hướng sang Portal riêng (Shop / Admin / Shipper) với màn hình loading toàn trang
 * thay vì render null của <Navigate />, tránh lộ khung Header/Footer Buyer trống rỗng
 * trong lúc React 19 startTransition tải lazy chunk của Portal.
 */
function PortalRedirect({ to }: { to: string }) {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()

  useEffect(() => {
    preloadPortalChunk(to)
    if (`${pathname}${search}` !== to) {
      navigate(to, { replace: true })
    }
  }, [navigate, pathname, search, to])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-paper-warm">
      <PageLoading />
    </div>
  )
}

function resolvePostLoginTarget(user: AuthUser, state: unknown): string {
  const role = user.role?.toLowerCase()
  const defaultTarget =
    role === 'admin'
      ? '/admin'
      : role === 'shop'
        ? '/shop'
        : role === 'shipper'
          ? '/shipper'
          : '/'

  const fromLocation = (state as { from?: { pathname?: string; search?: string } } | null)?.from
  const fromPath = fromLocation?.pathname
  if (!fromPath || fromPath === '/dang-nhap' || fromPath === '/dang-ky' || fromPath === '/') {
    return defaultTarget
  }

  const isTargetingAdmin = fromPath.startsWith('/admin')
  const isTargetingShop = fromPath.startsWith('/shop')
  const isTargetingShipper = fromPath.startsWith('/shipper')

  if (role === 'shop' && !isTargetingShop) return '/shop'
  if (role === 'admin' && !isTargetingAdmin) return '/admin'
  if (role === 'shipper' && !isTargetingShipper) return '/shipper'
  if ((isTargetingAdmin && role !== 'admin') || (isTargetingShop && role !== 'shop') || (isTargetingShipper && role !== 'shipper')) {
    return defaultTarget
  }

  return `${fromPath}${fromLocation?.search ?? ''}`
}

// ---- Storefront Route Adapters (Truyền state/handlers từ StorefrontLayout xuống pages) ----

export function HomeRoute() {
  const { user } = useAuth()
  const { onAdd, onInfo, cart } = useStorefront()

  if (user?.role === 'shop') {
    return <PortalRedirect to="/shop" />
  }
  if (user?.role === 'admin') {
    return <PortalRedirect to="/admin" />
  }
  if (user?.role === 'shipper') {
    return <PortalRedirect to="/shipper" />
  }
  return <Home onAdd={onAdd} onInfo={onInfo} cart={cart} />
}

export function FreshRoute() {
  const { query, setQuery, onAdd, onInfo, cart } = useStorefront()
  return <Fresh query={query} setQuery={setQuery} onAdd={onAdd} onInfo={onInfo} cart={cart} />
}

export function CombosRoute() {
  const { onAdd, onInfo } = useStorefront()
  return <Combos onAdd={onAdd} onInfo={onInfo} />
}

export function ComboDetailRoute() {
  return <ComboDetail />
}
export function StoriesRoute() {
  const { onAdd, onInfo } = useStorefront()
  return <FarmerStoriesPage onAdd={onAdd} onInfo={onInfo} />
}

export function CampaignsRoute() {
  return <CampaignsPage />
}

export function CampaignDetailRoute() {
  return <CampaignDetailPage />
}

export function TraceRoute() {
  return <TracePage />
}

export function PrivacyRoute() {
  const navigate = useNavigate()
  return <PrivacyPolicy onNavigateHome={() => navigate('/')} />
}

export function ProductRoute() {
  const { productId = DEFAULT_PRODUCT_ID } = useParams()
  const navigate = useNavigate()
  return <ProductDetail productId={productId} onBack={() => navigate('/')} />
}

export function ShopRoute() {
  const { shopId = DEFAULT_SHOP_ID } = useParams()
  const navigate = useNavigate()
  return <ShopPage shopId={shopId} onBack={() => navigate('/')} />
}

export function ShopVouchersRoute() {
  const { shopId = DEFAULT_SHOP_ID } = useParams()
  const navigate = useNavigate()
  return <ShopVouchers shopId={shopId} onBack={() => navigate(`/cua-hang/${shopId}`)} />
}

export function MyVouchersRoute() {
  const { user } = useAuth()
  if (user?.role === 'shop') {
    return <PortalRedirect to="/shop?tab=vouchers" />
  }
  if (user?.role === 'admin') {
    return <PortalRedirect to="/admin" />
  }
  if (user?.role === 'shipper') {
    return <PortalRedirect to="/shipper" />
  }
  return (
    <RequireRole roles={['buyer']} audience="khách mua hàng">
      <div className="pt-6">
        <MyVouchersPage />
      </div>
    </RequireRole>
  )
}

/** Ví giới thiệu của Khách Mua. Shop / Shipper / Admin có trang ví riêng. */
export function MyWalletRoute() {
  const { user } = useAuth()
  if (user?.role === 'shop') return <PortalRedirect to="/shop?tab=wallet" />
  if (user?.role === 'admin') return <PortalRedirect to="/admin/wallet" />
  if (user?.role === 'shipper') return <PortalRedirect to="/shipper" />
  return (
    <RequireRole roles={['buyer']} audience="khách mua hàng">
      <div className="pt-6">
        <MyWalletPage />
      </div>
    </RequireRole>
  )
}

/** Chuyển hướng & Phân giải link tiếp thị CapNong */
export function ReferralRedirectRoute() {
  return (
    <Suspense fallback={<PageLoading />}>
      <ReferralRedirectPage />
    </Suspense>
  )
}

export function AuthRoute({ mode }: { mode: 'login' | 'register' }) {
  const { user } = useAuth()
  const { pathname, search, state } = useLocation()
  const navigate = useNavigate()

  // Nếu người dùng đã đăng nhập, tự động chuyển về portal tương ứng (kèm overlay loading toàn màn hình để không lộ Header/Footer trống)
  if (user) {
    const target = resolvePostLoginTarget(user, state)
    if (target.startsWith('/shop') || target.startsWith('/admin') || target.startsWith('/shipper')) {
      return <PortalRedirect to={target} />
    }
    return <Navigate to={target} replace />
  }

  const initialRole =
    search.includes('role=shop') || search.includes('ban-nong-san')
      ? 'shop'
      : search.includes('role=shipper')
        ? 'shipper'
        : 'buyer'

  return (
    <AuthPage
      key={pathname + search}
      initialMode={mode}
      initialRole={initialRole}
      onLoginSuccess={(loggedInUser: AuthUser) => {
        const target = resolvePostLoginTarget(loggedInUser, state)
        preloadPortalChunk(target)
        navigate(target, { replace: true })
      }}
    />
  )
}

export function ForgotPasswordRoute() {
  const { user } = useAuth()
  if (user) {
    const role = user.role?.toLowerCase()
    const target = role === 'admin' ? '/admin' : role === 'shop' ? '/shop' : role === 'shipper' ? '/shipper' : '/'
    if (target !== '/') return <PortalRedirect to={target} />
    return <Navigate to={target} replace />
  }
  return <ForgotPasswordPage />
}

export function ChangePasswordRoute() {
  return (
    <RequireRole roles={['buyer', 'shop', 'shipper', 'admin']} audience="người dùng đã đăng nhập">
      <Suspense fallback={<PageLoading />}>
        <ChangePasswordPage />
      </Suspense>
    </RequireRole>
  )
}

export function OtpVerificationRoute() {
  return <OtpVerificationPage />
}

export function OAuthSuccessRoute() {
  return (
    <Suspense fallback={<PageLoading />}>
      <OAuthSuccessPage />
    </Suspense>
  )
}

// ---- Portals với Role Guards ----

function usePortalProps() {
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  return {
    user,
    onNavigateStore: () => navigate('/'),
    onLogout: async () => {
      await authService.logout()
      logout()
      await navigate('/')
    },
  }
}

export function AdminRoute() {
  return (
    <RequireRole roles={['admin']} audience="tài khoản Admin" loginHref="/dang-nhap?role=admin">
      <Suspense fallback={<PageLoading />}>
        <AdminPortal {...usePortalProps()} />
      </Suspense>
    </RequireRole>
  )
}

export function SellerRoute() {
  return (
    <RequireRole roles={['shop']} audience="tài khoản Nhà vườn" loginHref="/dang-nhap?role=shop">
      <Suspense fallback={<PageLoading />}>
        <FarmerPortal {...usePortalProps()} />
      </Suspense>
    </RequireRole>
  )
}

export function ShopOrdersRoute() {
  return (
    <RequireRole roles={['shop']} audience="tài khoản Nhà vườn" loginHref="/dang-nhap?role=shop">
      <Suspense fallback={<PageLoading />}>
        <ShopOrdersPage />
      </Suspense>
    </RequireRole>
  )
}

export function CartRoute() {
  return <CartPage />
}

export function CheckoutRoute() {
  return (
    <RequireRole
      roles={['buyer']}
      audience="khách mua hàng"
      loginHref="/dang-nhap"
    >
      <CheckoutPage />
    </RequireRole>
  )
}

export function PaymentResultRoute() {
  return <PaymentResultPage />
}

export function BuyerOrdersRoute() {
  const { user } = useAuth()
  if (user?.role === 'shop') {
    return <PortalRedirect to="/shop/orders" />
  }
  if (user?.role === 'admin') {
    return <PortalRedirect to="/admin" />
  }
  if (user?.role === 'shipper') {
    return <PortalRedirect to="/shipper" />
  }
  return (
    <RequireRole
      roles={['buyer']}
      audience="khách mua hàng"
      loginHref="/dang-nhap"
    >
      <BuyerOrdersPage />
    </RequireRole>
  )
}

export function ProfileRoute() {
  const { user } = useAuth()
  if (user?.role === 'shop') {
    return <PortalRedirect to="/shop?tab=profile" />
  }
  if (user?.role === 'admin') {
    return <PortalRedirect to="/admin" />
  }
  if (user?.role === 'shipper') {
    return <PortalRedirect to="/shipper" />
  }
  return (
    <RequireRole
      roles={['buyer']}
      audience="người dùng"
      loginHref="/dang-nhap"
    >
      <ProfilePage />
    </RequireRole>
  )
}

export function ShipperRoute() {
  const { user, logout } = useAuth()

  useEffect(() => {
    if (user?.role?.toLowerCase() === 'shipper') {
      logout()
    }
  }, [user, logout])

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#fbf9f4] p-4">
      <EmptyState
        className="w-full max-w-md rounded-3xl border border-[#e5e2da] bg-white p-8 text-center shadow-sm"
        icon={<Smartphone size={36} className="mx-auto text-[#2d6f78]" />}
        title="Vui lòng tải ứng dụng để sử dụng"
        description="Cổng Tài xế (Shipper) không hỗ trợ truy cập trên trình duyệt web. Vui lòng tải ứng dụng CapNong trên điện thoại để đăng nhập và nhận đơn giao hàng."
        action={
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <LinkButton href="/" variant="secondary" leftIcon={<HomeIcon size={15} />}>
              Về trang chủ
            </LinkButton>
            <LinkButton href="/dang-nhap" variant="outline" leftIcon={<LogIn size={15} />}>
              Đăng nhập tài khoản khác
            </LinkButton>
          </div>
        }
      />
    </main>
  )
}

export function MealPlanRoute() {
  const { user } = useAuth()
  if (user?.role === 'shop') {
    return <PortalRedirect to="/shop" />
  }
  if (user?.role === 'admin') {
    return <PortalRedirect to="/admin" />
  }
  if (user?.role === 'shipper') {
    return <PortalRedirect to="/shipper" />
  }
  return (
    <Suspense fallback={<PageLoading />}>
      <MealPlanPage />
    </Suspense>
  )
}

export function BuyerMessagesRoute() {
  const { user } = useAuth()

  // Nếu tài khoản là Shop hoặc Admin thì tự động chuyển đến trang tin nhắn chuyên dụng tương ứng
  if (user?.role === 'shop') {
    return <PortalRedirect to="/shop?tab=messages" />
  }
  if (user?.role === 'admin') {
    return <PortalRedirect to="/admin/messages" />
  }
  if (user?.role === 'shipper') {
    return <PortalRedirect to="/shipper" />
  }

  return (
    <RequireRole
      roles={['buyer']}
      audience="người dùng đã đăng nhập"
      loginHref="/dang-nhap"
    >
      <Suspense fallback={<PageLoading />}>
        <BuyerMessagesPage />
      </Suspense>
    </RequireRole>
  )
}

const HOME_SECTION_IDS = [
  'fresh',
  'combos',
  'farmer-story',
  'ai-features',
  'categories',
  'today-rescue',
  'process',
  'reviews',
  'danh-muc',
  'giai-cuu-hom-nay',
  'quy-trinh',
  'cong-dong-tieu-dung',
  'dang-ky-dong-hanh',
  'newsletter-contact',
] as const

const isHomeSection = (segment?: string) =>
  (HOME_SECTION_IDS as readonly string[]).includes(segment ?? '')

export function SectionOrNotFound() {
  const { '*': segment } = useParams()
  return isHomeSection(segment) ? <HomeRoute /> : <NotFoundPage />
}
