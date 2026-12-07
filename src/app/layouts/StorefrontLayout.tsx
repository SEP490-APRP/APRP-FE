import { useState, useEffect, Suspense } from 'react'
import { Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom'
import { CheckCircle2, Info, AlertCircle, AlertTriangle, X } from 'lucide-react'
import Header from '@/components/layout/Header'
import Footer from '@/components/layout/Footer'
import Modal from '@/components/ui/Modal'
import { useAddToCart, useMyCart } from '@/features/cart'
import { useReferralClaim } from '@/features/referral'
import { cartCount, useAuth, useCartStore, useUiStore, useChatStore, type Cart } from '@/stores'
import { authService } from '@/services'
import { PageLoading } from './RootLayout'

export type StorefrontContext = {
  cart: Cart
  query: string
  setQuery: (query: string) => void
  /** Thêm 1 đơn vị sản phẩm/combo/túi mù vào giỏ, báo toast. */
  onAdd: (id: string | number, itemType?: string) => void
  onInfo: (title: string) => void
}

export const useStorefront = () => useOutletContext<StorefrontContext>()

/** Mục menu đang active trên Header (giữ đúng quy tắc của App.tsx cũ). */
function headerRoute(pathname: string): string {
  if (/^\/cua-hang\/[^/]+\/voucher/.test(pathname)) return pathname
  if (/^\/(nong-san-tuoi|san-pham|cua-hang)/.test(pathname)) return '/nong-san-tuoi'
  if (pathname.startsWith('/combo-tui-mu') || pathname.startsWith('/combo') || pathname.startsWith('/mystery-box') || pathname.startsWith('/tui-mu')) return '/combo-tui-mu'
  if (pathname.startsWith('/ke-hoach-an-uong')) return '/ke-hoach-an-uong'
  if (pathname.startsWith('/cau-chuyen-nong-dan')) return '/cau-chuyen-nong-dan'
  if (/^\/(dang-nhap|dang-ky)/.test(pathname)) return '/dang-nhap'
  return pathname
}

export default function StorefrontLayout() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { user, token, logout, setUser } = useAuth()
  const { initRealtime, loadConversations, loadUnreadCount } = useChatStore()
  const isSubAdmin =
    user?.role === 'admin' && (user.managedHubId != null || user.managedCampaignId != null)

  // Tự động claim mã tiếp thị liên kết đang chờ (pending) sau khi đăng nhập
  useReferralClaim()

  // Đồng bộ kết nối WebSocket và tin nhắn chưa đọc cho người dùng trên Storefront (chặn với nhân sự vận hành)
  useEffect(() => {
    if (user && token && !isSubAdmin) {
      initRealtime(token)
      loadConversations()
      loadUnreadCount()
    }
  }, [user?.id, isSubAdmin, token, initRealtime, loadConversations, loadUnreadCount])

  // Đồng bộ ảnh đại diện từ backend nếu session chưa có avatar
  useEffect(() => {
    if (user && !user.avatar) {
      authService
        .getMyInfo()
        .then((res) => {
          const avatar = res.result?.logoUrl || res.result?.avatar
          if (avatar && avatar !== user.avatar) {
            setUser({
              ...user,
              avatar,
            })
          }
        })
        .catch(() => { })
    }
  }, [user?.id])
  const cart = useCartStore((s) => s.items)
  const changeQuantity = useCartStore((s) => s.changeQuantity)
  const {
    toast,
    toastType,
    toastAction,
    info,
    cartOpen,
    showToast,
    hideToast,
    showInfo,
    hideInfo,
    openCart,
  } = useUiStore()
  const [query, setQuery] = useState('')

  const myCartQuery = useMyCart()
  const addToCartMutation = useAddToCart()

  const dbCartCount =
    myCartQuery.data?.shopCarts?.reduce(
      (acc: number, sc) => acc + (sc.items?.reduce((sum: number, item) => sum + item.quantity, 0) ?? 0),
      0,
    ) ?? 0

  const currentCount = user ? dbCartCount : cartCount(cart)

  const onAdd = (id: string | number, itemType: string = 'PRODUCT') => {
    const idNum = Number(id)
    if (!isNaN(idNum) && idNum > 0) {
      if (!user) {
        navigate('/dang-nhap', { state: { from: { pathname } } })
        showToast('Vui lòng đăng nhập để thêm vào giỏ hàng.', 'info')
        return
      }
      addToCartMutation.mutate(
        { itemType, itemId: idNum, quantity: 1 },
        {
          onSuccess: () => {
            showToast('Đã thêm vào giỏ hàng thành công!', 'success', {
              action: { label: 'Xem giỏ', onClick: openCart },
            })
          },
          onError: (err: any) => {
            const msg = err?.data?.message || err?.response?.data?.message || err?.message || 'Không thể thêm vào giỏ. Vui lòng thử lại.'
            showToast(msg, 'error')
          },
        },
      )
      return
    }

    if (user) {
      showToast(
        'Mục xem trước này chưa liên kết với nhà vườn cụ thể. Vui lòng chọn nông sản từ danh sách nhà vườn.',
        'warning',
      )
      return
    }

    navigate('/dang-nhap', { state: { from: { pathname } } })
    showToast('Vui lòng đăng nhập để thêm vào giỏ hàng.', 'info')
  }

  const handleLogout = async () => {
    try {
      await authService.logout()
    } catch {
      // Ignore network errors on logout
    }
    logout()
    showToast('Bạn đã đăng xuất khỏi hệ thống CapNong.', 'info')
    navigate('/')
  }

  // Lắng nghe sự kiện "open-chat-with-user" từ trang sản phẩm / gian hàng để điều hướng sang /tin-nhan
  useEffect(() => {
    const handleOpenChat = (e: Event) => {
      const customEvent = e as CustomEvent<{ userId: number; userName?: string }>
      if (customEvent.detail?.userId) {
        navigate(`/tin-nhan?chatId=${customEvent.detail.userId}`)
      }
    }
    window.addEventListener('open-chat-with-user', handleOpenChat)
    return () => window.removeEventListener('open-chat-with-user', handleOpenChat)
  }, [navigate])

  const isFresh = pathname.startsWith('/nong-san-tuoi')
  const isChatPage =
    pathname.startsWith('/tin-nhan') ||
    pathname.startsWith('/chat') ||
    pathname.startsWith('/messages')
  const context: StorefrontContext = { cart, query, setQuery, onAdd, onInfo: showInfo }

  return (
    <div className="min-h-screen flex flex-col bg-paper-warm">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-leaf-700 focus:text-white focus:rounded-xl focus:shadow-xl focus:font-bold focus:outline-none"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main-content')?.focus()
        }}
      >
        Đến nội dung chính
      </a>

      <Header
        route={headerRoute(pathname)}
        count={currentCount}
        user={user}
        onLogout={handleLogout}
        onSearch={(s) => {
          setQuery(s)
          if (isFresh) document.getElementById('san-pham')?.scrollIntoView({ behavior: 'smooth' })
          else navigate(`/nong-san-tuoi${s ? `?keyword=${encodeURIComponent(s)}` : ''}`)
        }}
        onCart={() => openCart()}
        onInfo={showInfo}
      />

      <main id="main-content" tabIndex={-1} className={`flex-1 flex flex-col ${isChatPage ? 'overflow-hidden' : ''}`}>
        <Suspense fallback={<PageLoading />}>
          <Outlet context={context} />
          {!isChatPage && <Footer onInfo={showInfo} />}
        </Suspense>
      </main>

      {toast && (
        <div
          className={`toast ${
            toastType === 'error'
              ? 'toast-error'
              : toastType === 'warning'
                ? 'toast-warning'
                : toastType === 'info'
                  ? 'toast-info'
                  : ''
          }`}
          role="status"
        >
          {toastType === 'error' ? (
            <AlertCircle size={20} className="text-rose-300 shrink-0" />
          ) : toastType === 'warning' ? (
            <AlertTriangle size={20} className="text-amber-300 shrink-0" />
          ) : toastType === 'info' ? (
            <Info size={20} className="text-sky-300 shrink-0" />
          ) : (
            <CheckCircle2 size={20} className="text-emerald-300 shrink-0" />
          )}
          <span className="flex-1">{toast}</span>
          {toastAction && (
            <button
              type="button"
              onClick={() => {
                hideToast()
                toastAction.onClick()
              }}
              className="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-bold text-white hover:bg-white/25 transition"
            >
              {toastAction.label}
            </button>
          )}
          <button
            type="button"
            onClick={hideToast}
            aria-label="Đóng thông báo"
            className="ml-0.5 inline-flex h-6 w-6 items-center justify-center rounded-full text-white/75 hover:bg-white/15 hover:text-white transition"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {info && (
        <Modal title={info} onClose={hideInfo}>
          <div className="info-content">
            <Info size={32} />
            <p>
              Đây là giao diện trải nghiệm CapNong. Tính năng <strong>{info.toLowerCase()}</strong>{' '}
              chưa kết nối dịch vụ thực tế.
            </p>
            <p>
              Bạn có thể thử tìm kiếm, lọc nông sản, chọn combo, đăng ký vai trò
              Buyer/Shop/Shipper/Admin và quản lý giỏ hàng ngay trên website.
            </p>
            <button className="btn btn-green" onClick={hideInfo}>
              Đã hiểu
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
