import React, { useState, useMemo } from 'react'
import {
  Bell,
  CheckCheck,
  Trash2,
  Clock,
  Inbox,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ShoppingBag,
  Wallet,
  ArrowRight,
  Flame,
} from 'lucide-react'
import { useNotificationStore } from '@/stores'
import { ShopPageHeader } from '@/features/shop'
import {
  classifyShopNotification,
  type ShopNotificationAction,
  type ShopNotificationCategory,
  type ShopNotificationTone,
} from '@/features/shop/utils/shopNotifications'

interface NotificationsProps {
  onOpenOrderPrep?: (orderId: string) => void
  onOpenOrderDetail?: (orderId: string) => void
  onOpenDispute?: (opts: { returnId?: string | null; orderId?: string | null }) => void
  onNavigateTab?: (tabId: string) => void
  onNavigateToProducts?: (keyword?: string) => void
  onNavigateToCampaigns?: (view?: 'calls' | 'mine' | 'propose') => void
}

type NotificationFilter = 'ALL' | 'UNREAD' | 'ORDERS' | 'RETURNS' | 'CAMPAIGNS' | 'WALLET_PRODUCTS'

const TONE_ICON_STYLES: Record<ShopNotificationTone, string> = {
  campaign: 'bg-orange-50 text-orange-600 border-orange-200',
  approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  dispute: 'bg-amber-50 text-amber-700 border-amber-200',
  wallet: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  order: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  system: 'bg-gray-50 text-gray-600 border-gray-200',
}

const CATEGORY_BADGE_STYLES: Record<ShopNotificationCategory, string> = {
  ORDERS: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  RETURNS: 'bg-amber-50 text-amber-800 border-amber-200',
  CAMPAIGNS: 'bg-orange-50 text-orange-700 border-orange-200',
  PRODUCTS: 'bg-teal-50 text-teal-800 border-teal-200',
  WALLET: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  SYSTEM: 'bg-stone-100 text-stone-700 border-stone-200',
}

function renderToneIcon(tone: ShopNotificationTone) {
  switch (tone) {
    case 'campaign':
      return <Flame size={18} />
    case 'approved':
      return <CheckCircle2 size={18} />
    case 'rejected':
      return <XCircle size={18} />
    case 'dispute':
      return <AlertCircle size={18} />
    case 'wallet':
      return <Wallet size={18} />
    case 'order':
      return <ShoppingBag size={18} />
    default:
      return <Bell size={18} />
  }
}

function formatRelativeTime(dateStr?: string): string {
  if (!dateStr) return 'Vừa xong'
  try {
    const date = new Date(dateStr)
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    if (isNaN(diffMs)) return 'Vừa xong'

    const diffSec = Math.floor(diffMs / 1000)
    const diffMin = Math.floor(diffSec / 60)
    const diffHours = Math.floor(diffMin / 60)
    const diffDays = Math.floor(diffHours / 24)

    if (diffSec < 60) return 'Vừa xong'
    if (diffMin < 60) return `${diffMin} phút trước`
    if (diffHours < 24) return `${diffHours} giờ trước`
    if (diffDays < 7) return `${diffDays} ngày trước`

    return date.toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return 'Vừa xong'
  }
}

export default function Notifications({
  onOpenOrderPrep,
  onOpenOrderDetail,
  onOpenDispute,
  onNavigateTab,
  onNavigateToProducts,
  onNavigateToCampaigns,
}: NotificationsProps) {
  const {
    notifications,
    unreadCount,
    isLoading,
    fetchNotifications,
    markAsRead,
    markAllAsRead,
    deleteNotification,
  } = useNotificationStore()

  const [activeFilter, setActiveFilter] = useState<NotificationFilter>('ALL')

  // Phân loại toàn bộ thông báo 1 lần dùng chung giữa bộ lọc, bộ đếm tab và danh sách hiển thị
  const classifiedItems = useMemo(() => {
    return notifications
      .filter((nt) => nt && (nt.title || nt.message))
      .map((nt) => ({
        nt,
        classified: classifyShopNotification(nt),
      }))
  }, [notifications])

  const categoryCounts = useMemo(() => {
    let orders = 0
    let returns = 0
    let campaigns = 0
    let walletProducts = 0
    for (const { classified } of classifiedItems) {
      if (classified.category === 'ORDERS') orders++
      else if (classified.category === 'RETURNS') returns++
      else if (classified.category === 'CAMPAIGNS') campaigns++
      else if (classified.category === 'WALLET' || classified.category === 'PRODUCTS') walletProducts++
    }
    return { orders, returns, campaigns, walletProducts }
  }, [classifiedItems])

  const filteredNotifications = useMemo(() => {
    return classifiedItems.filter(({ nt, classified }) => {
      if (activeFilter === 'UNREAD') return !nt.isRead
      if (activeFilter === 'ORDERS') return classified.category === 'ORDERS'
      if (activeFilter === 'RETURNS') return classified.category === 'RETURNS'
      if (activeFilter === 'CAMPAIGNS') return classified.category === 'CAMPAIGNS'
      if (activeFilter === 'WALLET_PRODUCTS') {
        return classified.category === 'WALLET' || classified.category === 'PRODUCTS'
      }
      return true
    })
  }, [classifiedItems, activeFilter])

  const navigateAction = (action: ShopNotificationAction | null, ntId: number, isRead?: boolean) => {
    if (!isRead) markAsRead(ntId)
    if (!action) return

    if (action.type === 'CAMPAIGN' && onNavigateToCampaigns) {
      onNavigateToCampaigns(action.campaignView)
    } else if (action.type === 'DISPUTE' && onOpenDispute) {
      onOpenDispute({ returnId: action.returnId, orderId: action.orderId })
    } else if (action.type === 'ORDER' && action.orderId && action.openPrep && onOpenOrderPrep) {
      onOpenOrderPrep(action.orderId)
    } else if (action.type === 'ORDER' && action.orderId && action.openOrderDetail && onOpenOrderDetail) {
      onOpenOrderDetail(action.orderId)
    } else if (action.type === 'PRODUCT' && onNavigateToProducts) {
      onNavigateToProducts(action.productName)
    } else if (action.targetTab && onNavigateTab) {
      onNavigateTab(action.targetTab)
    }
  }

  const handleActionClick = (
    e: React.MouseEvent,
    action: ShopNotificationAction | null,
    ntId: number,
    isRead?: boolean,
  ) => {
    e.stopPropagation()
    navigateAction(action, ntId, isRead)
  }

  return (
    <div className="w-full space-y-6 animate-fadeIn pb-12">
      {/* Header */}
      <ShopPageHeader
        title="Thông Báo Hệ Thống"
        badge={
          unreadCount > 0 ? (
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black border border-emerald-200">
              {unreadCount} chưa đọc
            </span>
          ) : undefined
        }
        subtitle="Cập nhật tức thời về đơn hàng cần xử lý, quy trình vận chuyển và thông điệp vận hành"
        actions={
          <>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="text-xs font-bold text-[#2b5619] hover:text-[#1e3d12] flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2b5619]/10 hover:bg-[#2b5619]/15 transition-colors cursor-pointer border border-[#2b5619]/20"
              >
                <CheckCheck size={15} />
                <span>Đánh dấu đã đọc tất cả</span>
              </button>
            )}

            <button
              type="button"
              onClick={fetchNotifications}
              disabled={isLoading}
              className="p-2 rounded-lg border border-[#d6dcce] bg-white hover:bg-[#f4f7f1] text-[#424a3c] transition-colors cursor-pointer shadow-2xs"
              title="Làm mới thông báo"
              aria-label="Làm mới thông báo"
            >
              <RefreshCw size={15} className={isLoading ? 'animate-spin text-[#2b5619]' : ''} />
            </button>
          </>
        }
      />

      {/* Filter Sub-Tabs */}
      <div id="tour-notifications-filters" className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
        <button
          type="button"
          onClick={() => setActiveFilter('ALL')}
          className={`px-3.5 py-2 rounded-xl font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
            activeFilter === 'ALL'
              ? 'bg-[#2b5619] text-white shadow-xs'
              : 'bg-white text-[#555d4e] border border-[#e8ece3] hover:bg-[#f4f7f1]'
          }`}
        >
          Tất cả ({classifiedItems.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveFilter('UNREAD')}
          className={`px-3.5 py-2 rounded-xl font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
            activeFilter === 'UNREAD'
              ? 'bg-[#2b5619] text-white shadow-xs'
              : 'bg-white text-[#555d4e] border border-[#e8ece3] hover:bg-[#f4f7f1]'
          }`}
        >
          Chưa đọc ({unreadCount})
        </button>

        <button
          type="button"
          onClick={() => setActiveFilter('ORDERS')}
          className={`px-3.5 py-2 rounded-xl font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
            activeFilter === 'ORDERS'
              ? 'bg-[#2b5619] text-white shadow-xs'
              : 'bg-white text-[#555d4e] border border-[#e8ece3] hover:bg-[#f4f7f1]'
          }`}
        >
          Đơn &amp; Vận chuyển ({categoryCounts.orders})
        </button>

        <button
          type="button"
          onClick={() => setActiveFilter('RETURNS')}
          className={`px-3.5 py-2 rounded-xl font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
            activeFilter === 'RETURNS'
              ? 'bg-[#2b5619] text-white shadow-xs'
              : 'bg-white text-[#555d4e] border border-[#e8ece3] hover:bg-[#f4f7f1]'
          }`}
        >
          Hoàn trả &amp; Khiếu nại ({categoryCounts.returns})
        </button>

        <button
          type="button"
          onClick={() => setActiveFilter('CAMPAIGNS')}
          className={`px-3.5 py-2 rounded-xl font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
            activeFilter === 'CAMPAIGNS'
              ? 'bg-[#2b5619] text-white shadow-xs'
              : 'bg-white text-[#555d4e] border border-[#e8ece3] hover:bg-[#f4f7f1]'
          }`}
        >
          Chiến dịch ({categoryCounts.campaigns})
        </button>

        <button
          type="button"
          onClick={() => setActiveFilter('WALLET_PRODUCTS')}
          className={`px-3.5 py-2 rounded-xl font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
            activeFilter === 'WALLET_PRODUCTS'
              ? 'bg-[#2b5619] text-white shadow-xs'
              : 'bg-white text-[#555d4e] border border-[#e8ece3] hover:bg-[#f4f7f1]'
          }`}
        >
          Ví &amp; Sản phẩm ({categoryCounts.walletProducts})
        </button>
      </div>

      {/* Main Notification Card List */}
      <div id="tour-notifications-list" className="bg-white rounded-2xl border border-[#e8ece3] shadow-xs overflow-hidden">
        {isLoading && notifications.length === 0 ? (
          <div className="py-16 text-center text-xs text-[#555d4e] space-y-2">
            <div className="inline-block size-6 border-2 border-[#2b5619] border-t-transparent rounded-full animate-spin" />
            <p className="font-semibold">Đang cập nhật thông báo từ hệ thống...</p>
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className="py-16 text-center px-4 space-y-3">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#f4f7f1] text-[#2b5619] flex items-center justify-center border border-[#e2ebd9]">
              <Inbox size={26} />
            </div>
            <div>
              <h4 className="text-sm font-black text-[#1c2216]">
                {activeFilter === 'UNREAD' ? 'Tuyệt vời! Không còn thông báo chưa đọc' : 'Chưa có thông báo nào'}
              </h4>
              <p className="text-xs text-[#555d4e] mt-1 max-w-sm mx-auto">
                {activeFilter === 'UNREAD'
                  ? 'Bạn đã hoàn tất xử lý tất cả các thông báo vận hành mới nhất.'
                  : 'Các thông báo quan trọng về đơn hàng, shipper và doanh thu sẽ hiển thị tại đây.'}
              </p>
            </div>
            {activeFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setActiveFilter('ALL')}
                className="text-xs font-bold text-[#2b5619] bg-[#2b5619]/10 px-3 py-1.5 rounded-lg hover:bg-[#2b5619]/20 transition-colors cursor-pointer"
              >
                Xem tất cả thông báo
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[#f1f4ed]">
            {filteredNotifications.map(({ nt, classified }) => {
              const { action, category, categoryLabel, tone } = classified

              return (
                <div
                  key={nt.id}
                  onClick={() => navigateAction(action, nt.id, nt.isRead)}
                  className={`p-4 sm:p-5 flex items-start gap-3.5 transition-all cursor-pointer group ${
                    nt.isRead
                      ? 'bg-white hover:bg-[#fafcf9]'
                      : 'bg-[#f7faf4] hover:bg-[#edf5e7] border-l-4 border-l-[#2b5619]'
                  }`}
                >
                  {/* Category Icon Badge */}
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 border ${TONE_ICON_STYLES[tone]}`}
                  >
                    {renderToneIcon(tone)}
                  </div>

                  {/* Body Text */}
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <div className="flex items-center gap-2 min-w-0 flex-wrap">
                        {!nt.isRead && (
                          <span
                            className="size-2 rounded-full bg-[#2b5619] shrink-0"
                            title="Chưa đọc"
                          />
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 whitespace-nowrap ${CATEGORY_BADGE_STYLES[category]}`}
                        >
                          {categoryLabel}
                        </span>
                        <h5
                          className={`text-sm truncate ${
                            nt.isRead ? 'font-bold text-[#1c2216]' : 'font-black text-[#1c2216]'
                          }`}
                        >
                          {nt.title}
                        </h5>
                      </div>

                      <span className="text-[11px] text-[#555d4e] font-semibold shrink-0 flex items-center gap-1.5 self-start sm:self-auto">
                        <Clock size={12} className="text-[#848d7e]" />
                        <span>{formatRelativeTime(nt.createAt || nt.createdAt)}</span>
                      </span>
                    </div>

                    <p className="text-xs text-[#414b3d] mt-1.5 leading-relaxed font-normal">
                      {nt.message}
                    </p>

                    {/* Action Row & Deep Link */}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {action && (
                        <button
                          type="button"
                          onClick={(e) => handleActionClick(e, action, nt.id, nt.isRead)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2b5619] hover:bg-[#1e3d12] text-white text-[11px] font-bold shadow-xs hover:shadow-sm transition-all cursor-pointer active:scale-95"
                        >
                          <span>{action.label}</span>
                          <ArrowRight size={12} />
                        </button>
                      )}

                      {nt.evidence && (
                        <a
                          href={nt.evidence}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2b5619] hover:underline px-2.5 py-1.5 rounded-lg bg-[#2b5619]/10"
                        >
                          <span>Xem ảnh chứng từ</span>
                          <ArrowRight size={11} />
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Delete Button */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      deleteNotification(nt.id)
                    }}
                    className="opacity-0 group-hover:opacity-100 p-2 rounded-lg hover:bg-rose-50 text-gray-400 hover:text-rose-600 transition-all shrink-0 cursor-pointer self-start"
                    title="Xóa thông báo này"
                    aria-label="Xóa thông báo này"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
