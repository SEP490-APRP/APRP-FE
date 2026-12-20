import React, { useEffect, useState } from 'react'
import { Bell, Calendar, User, ExternalLink, Trash2, X, CheckCheck, Truck, Wallet, Tag, AlertTriangle, Package } from 'lucide-react'
import { router } from '@/app/router'
import { ReviewOrderDetailModal } from '@/features/review/components/ReviewOrderDetailModal'
import { classifyShopNotification } from '@/features/shop/utils/shopNotifications'
import { useNotificationStore, useAuth } from '@/stores'

export function formatNotificationDate(dateValue?: any): string {
  if (!dateValue) return 'Vừa xong'
  try {
    if (Array.isArray(dateValue)) {
      const [year, month, day, hour = 0, minute = 0] = dateValue
      const d = new Date(year, month - 1, day, hour, minute)
      return d.toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    }

    const str = String(dateValue).trim()

    // Match 12+ digit strings like 2026102810578109109000
    if (/^\d{12,}/.test(str)) {
      const y = parseInt(str.substring(0, 4), 10)
      const m = parseInt(str.substring(4, 6), 10) - 1
      const d = parseInt(str.substring(6, 8), 10)
      const h = parseInt(str.substring(8, 10), 10)
      const min = parseInt(str.substring(10, 12), 10)
      const dt = new Date(y, m, d, h, min)
      if (!isNaN(dt.getTime())) {
        return dt.toLocaleString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        })
      }
    }

    const d = new Date(str)
    if (!isNaN(d.getTime())) {
      return d.toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    }

    return str
  } catch {
    return String(dateValue)
  }
}

export function getSafeLink(rawUrl?: string): { isSafe: boolean; href: string } {
  if (!rawUrl) return { isSafe: false, href: '' }
  const trimmed = rawUrl.trim()
  if (!trimmed) return { isSafe: false, href: '' }
  const lower = trimmed.toLowerCase()
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) {
    return { isSafe: false, href: '' }
  }
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('/')) {
    return { isSafe: true, href: trimmed }
  }
  return { isSafe: true, href: `https://${trimmed}` }
}

export const NotificationDetailModal: React.FC = () => {
  const { user } = useAuth()
  const userRole = (user?.role || '').toLowerCase()
  const [adminOrderId, setAdminOrderId] = useState<number | null>(null)

  const navigate = (path: string) => {
    try {
      void router.navigate(path)
    } catch {
      window.location.href = path
    }
  }
  const {
    selectedNotification,
    isDetailOpen,
    isReadOnly,
    closeDetail,
    deleteNotification,
    markAsRead,
  } = useNotificationStore()

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isDetailOpen) {
        closeDetail()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isDetailOpen, closeDetail])

  if (!isDetailOpen || !selectedNotification) {
    return (
      <ReviewOrderDetailModal
        orderId={adminOrderId}
        isOpen={adminOrderId !== null}
        onClose={() => setAdminOrderId(null)}
      />
    )
  }

  const noti = selectedNotification

  const textContent = `${noti.title ?? ''} ${noti.message ?? ''} ${noti.evidence ?? ''}`.toLowerCase()
  const rawTitleAndMsg = `${noti.title ?? ''} ${noti.message ?? ''}`
  const type = (noti.type ?? '').toUpperCase()
  const isHubAdmin = userRole === 'admin' && user?.managedHubId != null
  const isCampaignAdmin = userRole === 'admin' && user?.managedCampaignId != null
  const isSystemAdmin = userRole === 'admin' && !isHubAdmin && !isCampaignAdmin

  const isHubTripTrackingNoti =
    type === 'HUB_TRIP_IN_TRANSIT' || type === 'HUB_TRIP_NEXT_LEG' || type === 'HUB_TRIP_ARRIVED_SITE'
  const isHubTripArrivedHubNoti = type === 'HUB_TRIP_ARRIVED_HUB'
  const isCampaignNoti =
    isHubTripTrackingNoti ||
    isHubTripArrivedHubNoti ||
    type === 'HUB_TRIP_ARRIVED_SITE' ||
    type === 'HUB_TRIP' ||
    type.startsWith('CAMPAIGN_') ||
    type === 'SHIPPER_HUB_READY' ||
    textContent.includes('điểm tập kết') ||
    textContent.includes('chuyến xe') ||
    textContent.includes('chiến dịch') ||
    textContent.includes('đơn đặt trước') ||
    textContent.includes('tại hub') ||
    textContent.includes('hàng không hợp lệ')

  const isProductRelated =
    !isCampaignNoti &&
    (type.includes('PRODUCT') ||
      (!type.includes('ORDER') &&
        !type.includes('RETURN') &&
        !type.includes('DISPUTE') &&
        !type.includes('DISPATCH') &&
        !textContent.includes('đơn hàng') &&
        !textContent.includes('đơn hoàn') &&
        (textContent.includes('nông sản') ||
          textContent.includes('sản phẩm') ||
          textContent.includes('phê duyệt') ||
          textContent.includes('từ chối duyệt'))))

  const productNameMatch = isProductRelated ? rawTitleAndMsg.match(/["'“]([^"'“”]+)["'”]/) : null
  const targetProductName = productNameMatch?.[1]?.trim() || null
  const productIdMatch = isProductRelated ? rawTitleAndMsg.match(/#(\d+)/) : null
  const targetProductId: number | null = isProductRelated
    ? (noti.referenceId ?? (productIdMatch?.[1] ? parseInt(productIdMatch[1], 10) : null))
    : null

  const isDisputeRelated =
    !isCampaignNoti &&
    !isProductRelated &&
    (type.includes('RETURN') ||
      type.includes('DISPUTE') ||
      type.includes('ADMIN_APPROVED') ||
      textContent.includes('khiếu nại') ||
      textContent.includes('hoàn trả') ||
      textContent.includes('trả hàng') ||
      textContent.includes('hoàn tiền'))

  const isOrderTypeOrText =
    !isCampaignNoti &&
    !isProductRelated &&
    (type.includes('ORDER') ||
      type.includes('DISPATCH') ||
      textContent.includes('đơn hàng') ||
      textContent.includes('đơn #'))

  let targetOrderId: number | null = null
  if (!isCampaignNoti && (isDisputeRelated || isOrderTypeOrText)) {
    if (isDisputeRelated || type.includes('RETURN')) {
      const explicitOrderMatch = textContent.match(/đơn(?:\s*hàng)?\s*#?(\d+)/i)
      targetOrderId = explicitOrderMatch?.[1]
        ? parseInt(explicitOrderMatch[1], 10)
        : (noti.referenceId ?? null)
    } else {
      targetOrderId = noti.referenceId ?? null
    }
    if (!targetOrderId) {
      const match = textContent.match(/đơn(?:\s*hàng|\s*hoàn(?:\s*trả)?)?.*?#?(\d+)/i)
      if (match && match[1]) {
        targetOrderId = parseInt(match[1], 10)
      }
    }
  }

  const isOrderRelated = !isCampaignNoti && (isOrderTypeOrText || (Boolean(targetOrderId) && !isDisputeRelated))
  const isWalletRelated =
    !isCampaignNoti &&
    (textContent.includes('ví tiền') ||
      textContent.includes('rút tiền') ||
      textContent.includes('nạp tiền') ||
      textContent.includes('ký quỹ'))
  const isVoucherRelated = !isCampaignNoti && (textContent.includes('voucher') || textContent.includes('khuyến mãi'))

  const shopClassified = userRole === 'shop' ? classifyShopNotification(noti) : null

  const hasSmartAction =
    userRole === 'shop'
      ? Boolean(shopClassified?.action)
      : isCampaignNoti || isDisputeRelated || isProductRelated || isOrderRelated || isWalletRelated || isVoucherRelated

  let smartActionTitle = 'Xem chi tiết'
  let SmartActionIcon = Bell

  if (userRole === 'shop' && shopClassified?.action) {
    smartActionTitle = shopClassified.action.label
    if (shopClassified.category === 'RETURNS') {
      SmartActionIcon = AlertTriangle
    } else if (shopClassified.category === 'PRODUCTS') {
      SmartActionIcon = shopClassified.action.type === 'VOUCHERS' ? Tag : Package
    } else if (shopClassified.category === 'WALLET') {
      SmartActionIcon = Wallet
    } else if (shopClassified.category === 'ORDERS' || shopClassified.category === 'CAMPAIGNS') {
      SmartActionIcon = Truck
    } else {
      SmartActionIcon = Bell
    }
  } else if (isCampaignNoti) {
    SmartActionIcon = Truck
    if (isHubTripTrackingNoti && noti.referenceId != null) {
      if (isHubAdmin || isCampaignAdmin) {
        smartActionTitle = 'Theo dõi xe trên bản đồ'
      } else if (isSystemAdmin) {
        smartActionTitle = 'Xem tiến độ chiến dịch'
      } else {
        smartActionTitle = 'Xem đơn chiến dịch'
      }
    } else if (isHubTripArrivedHubNoti) {
      smartActionTitle = isHubAdmin ? 'Kiểm nhận hàng tại Hub' : 'Xem tiến độ chiến dịch'
    } else if ((type === 'CAMPAIGN_PROPOSAL' || textContent.includes('đề xuất chiến dịch')) && isSystemAdmin) {
      smartActionTitle = 'Xem đề xuất chiến dịch'
    } else if (userRole === 'shipper') {
      smartActionTitle = 'Mở mục Đơn chiến dịch'
    } else if (userRole === 'shop') {
      smartActionTitle = 'Mở chiến dịch của tôi'
    } else if (userRole === 'admin') {
      smartActionTitle = isHubAdmin ? 'Mở Điểm trung chuyển' : 'Xem chiến dịch phụ trách'
    } else {
      smartActionTitle = 'Xem đơn đặt trước của tôi'
    }
  } else if (isDisputeRelated) {
    SmartActionIcon = AlertTriangle
    if (userRole === 'shop') {
      smartActionTitle = 'Đến mục Khiếu nại & Trợ giúp'
    } else if (userRole === 'admin') {
      smartActionTitle = 'Đến Trung tâm khiếu nại Admin'
    } else {
      smartActionTitle = targetOrderId ? `Xem đơn hàng #${targetOrderId}` : 'Xem đơn hàng của tôi'
    }
  } else if (isProductRelated) {
    SmartActionIcon = Package
    if (userRole === 'shop') {
      smartActionTitle = targetProductName
        ? `Xem nông sản "${targetProductName}" trong kho`
        : targetProductId
        ? `Xem nông sản #${targetProductId} trong kho`
        : 'Đến kho nông sản'
    } else if (userRole === 'admin') {
      smartActionTitle = 'Đến trang kiểm duyệt nông sản'
    } else {
      smartActionTitle = targetProductId ? `Xem nông sản #${targetProductId}` : 'Xem nông sản tươi'
    }
  } else if (targetOrderId) {
    smartActionTitle = `Xem chi tiết đơn hàng #${targetOrderId}`
    SmartActionIcon = Truck
  } else if (isOrderRelated) {
    smartActionTitle =
      userRole === 'shop'
        ? 'Đến quản lý đơn hàng'
        : userRole === 'admin'
          ? 'Đến Quản lý Giao hàng'
          : 'Đến danh sách đơn hàng'
    SmartActionIcon = Truck
  } else if (isWalletRelated) {
    smartActionTitle =
      userRole === 'shop'
        ? 'Đến ví nhà vườn'
        : userRole === 'admin'
          ? 'Đến Ví sàn Admin'
          : 'Đến ví của tôi'
    SmartActionIcon = Wallet
  } else if (isVoucherRelated) {
    smartActionTitle =
      userRole === 'shop'
        ? 'Quản lý voucher'
        : userRole === 'admin'
          ? 'Quản lý mã giảm giá'
          : 'Xem kho mã giảm giá của tôi'
    SmartActionIcon = Tag
  }

  const handlePrimaryAction = () => {
    closeDetail()
    if (userRole === 'shop' && shopClassified?.shopUrl) {
      navigate(shopClassified.shopUrl)
      return
    }
    if (isCampaignNoti) {
      if (userRole === 'shipper') {
        navigate('/shipper?tab=campaign')
      } else if (userRole === 'shop') {
        navigate('/shop?tab=campaigns')
      } else if (userRole === 'admin') {
        if (isHubAdmin) {
          if (isHubTripTrackingNoti && noti.referenceId != null) {
            navigate(`/admin/hubs?trackTripId=${noti.referenceId}`)
          } else if (isHubTripArrivedHubNoti) {
            navigate('/admin/hubs?state=unconfirmed')
          } else if (textContent.includes('không hợp lệ') || textContent.includes('thiếu / hư')) {
            navigate('/admin/hubs?state=issue')
          } else {
            navigate('/admin/hubs')
          }
        } else if (isCampaignAdmin) {
          if (isHubTripTrackingNoti && noti.referenceId != null) {
            navigate(`/admin/campaigns?trackTripId=${noti.referenceId}`)
          } else {
            navigate('/admin/campaigns')
          }
        } else if (type === 'CAMPAIGN_PROPOSAL' || textContent.includes('đề xuất chiến dịch')) {
          navigate('/admin/campaigns?view=proposals')
        } else if ((type === 'HUB_TRIP' || type === 'CAMPAIGN_ISSUE') && noti.referenceId != null) {
          navigate(`/admin/campaigns?id=${noti.referenceId}`)
        } else {
          navigate('/admin/campaigns')
        }
      } else {
        navigate('/orders?tab=CAMPAIGN')
      }
    } else if (isDisputeRelated) {
      if (userRole === 'shop') {
        navigate(targetOrderId ? `/shop?tab=disputes&search=${targetOrderId}` : '/shop?tab=disputes')
      } else if (userRole === 'admin') {
        navigate(isHubAdmin ? '/admin/hubs' : isCampaignAdmin ? '/admin/campaigns' : targetOrderId ? `/admin/disputes?search=${targetOrderId}` : '/admin/disputes')
      } else {
        navigate(targetOrderId ? `/orders?orderId=${targetOrderId}` : '/orders')
      }
    } else if (isProductRelated) {
      if (userRole === 'shop') {
        const searchVal = targetProductName || (targetProductId ? String(targetProductId) : '')
        navigate(searchVal ? `/shop?tab=products&search=${encodeURIComponent(searchVal)}` : '/shop?tab=products')
      } else if (userRole === 'admin') {
        navigate(isHubAdmin ? '/admin/hubs' : isCampaignAdmin ? '/admin/campaigns' : '/admin/products')
      } else {
        navigate(targetProductId ? `/san-pham/${targetProductId}` : '/nong-san-tuoi')
      }
    } else if (targetOrderId) {
      if (userRole === 'shop') {
        navigate(`/shop?tab=orders&search=${targetOrderId}`)
      } else if (userRole === 'admin') {
        if (!isHubAdmin && !isCampaignAdmin) {
          setAdminOrderId(targetOrderId)
        } else {
          navigate(isHubAdmin ? '/admin/hubs' : '/admin/campaigns')
        }
      } else if (userRole === 'shipper') {
        navigate('/shipper')
      } else {
        navigate(`/orders?orderId=${targetOrderId}`)
      }
    } else if (isOrderRelated) {
      if (userRole === 'shop') {
        navigate('/shop?tab=orders')
      } else if (userRole === 'admin') {
        navigate(isHubAdmin ? '/admin/hubs' : isCampaignAdmin ? '/admin/campaigns' : '/admin/shippers')
      } else if (userRole === 'shipper') {
        navigate('/shipper')
      } else {
        navigate('/orders')
      }
    } else if (isWalletRelated) {
      if (userRole === 'shop') {
        navigate('/shop?tab=wallet')
      } else if (userRole === 'admin') {
        navigate(isHubAdmin ? '/admin/hubs' : isCampaignAdmin ? '/admin/campaigns' : '/admin/wallet')
      } else {
        navigate('/my-wallet')
      }
    } else if (isVoucherRelated) {
      if (userRole === 'shop') {
        navigate('/shop?tab=vouchers')
      } else if (userRole === 'admin') {
        navigate(isHubAdmin ? '/admin/hubs' : isCampaignAdmin ? '/admin/campaigns' : '/admin/vouchers')
      } else {
        navigate('/my-vouchers')
      }
    }
  }

  const handleDelete = () => {
    deleteNotification(noti.id)
    closeDetail()
  }

  const handleMarkAsRead = () => {
    if (!noti.isRead) {
      markAsRead(noti.id)
    }
  }

  return (
    <>
      <div
        className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs animate-fadeIn"
      onClick={closeDetail}
      role="dialog"
      aria-modal="true"
      aria-labelledby="noti-modal-title"
    >
      <div
        className="relative w-full max-w-lg bg-white rounded-2xl shadow-xl border border-[#ece7dc] overflow-hidden flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header Bar */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#f0ebd9] bg-[#faf7ef]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#326318]/10 text-[#326318] flex items-center justify-center shrink-0">
              <Bell size={15} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[#828c7b] flex items-center gap-1">
                  <Calendar size={11} />
                  <span>{formatNotificationDate(noti.createAt || noti.createdAt)}</span>
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={closeDetail}
            className="p-1 rounded-lg hover:bg-[#eae3d2] text-[#717b6a] hover:text-[#1c2216] transition-colors cursor-pointer"
            title="Đóng"
          >
            <X size={16} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-3.5">
          <div>
            <h3 id="noti-modal-title" className="text-base font-bold text-[#1c2216] leading-snug">
              {noti.title}
            </h3>
            {noti.adminName ? (
              <div className="flex items-center gap-1.5 text-xs text-[#6a7563] mt-1 font-medium">
                <User size={12} className="text-[#326318]" />
                <span>Người gửi: <strong>{noti.adminName}</strong> (Ban Quản Trị)</span>
              </div>
            ) : isReadOnly ? (
              <div className="flex items-center gap-1.5 text-xs text-[#6a7563] mt-1 font-medium">
                <User size={12} className="text-[#326318]" />
                <span>Người gửi: <strong>Ban Quản Trị</strong> (Hệ thống)</span>
              </div>
            ) : null}
          </div>

          <div className="p-3.5 rounded-xl bg-[#faf8f4] border border-[#f0ece1] text-xs text-[#3b4435] leading-relaxed whitespace-pre-wrap select-text max-h-[45vh] overflow-y-auto">
            {noti.message}
          </div>

          {/* Evidence / Attach Link / Image */}
          {noti.evidence && (() => {
            const isImage =
              /\.(jpeg|jpg|png|webp|gif)($|\?)/i.test(noti.evidence) ||
              noti.evidence.includes('cloudinary.com')
            const safe = getSafeLink(noti.evidence)
            return (
              <div className="p-3.5 rounded-xl bg-[#f2f8ed] border border-[#dcebd3] space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold text-[#2a5015] uppercase tracking-wide">
                      {isImage ? 'Hình ảnh đính kèm' : 'Liên kết đính kèm'}
                    </p>
                    <p className="text-xs text-[#4c5c44] truncate mt-0.5">{noti.evidence}</p>
                  </div>
                  {safe.isSafe && (
                    <a
                      href={safe.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#326318] text-white text-xs font-bold hover:bg-[#254a11] transition-colors shadow-xs"
                    >
                      <span>{isImage ? 'Xem ảnh gốc' : 'Mở link'}</span>
                      <ExternalLink size={12} />
                    </a>
                  )}
                </div>
                {isImage && (
                  <div className="rounded-xl overflow-hidden border border-[#dcebd3] max-h-60 bg-white flex items-center justify-center p-1">
                    <img
                      src={noti.evidence}
                      alt="evidence"
                      className="max-h-56 w-auto object-contain rounded-lg"
                    />
                  </div>
                )}
              </div>
            )
          })()}

          {/* Smart CTA Action */}
          {hasSmartAction && (
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="w-full py-2.5 px-4 rounded-xl bg-[#326318] hover:bg-[#254b12] text-white text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer mt-2"
            >
              <SmartActionIcon size={14} />
              <span>{smartActionTitle}</span>
            </button>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3 border-t border-[#f0ebd9] bg-[#faf7ef] flex items-center justify-between gap-3">
          {!isReadOnly ? (
            <>
              <button
                type="button"
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold text-red-600 hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
              >
                <Trash2 size={13} />
                <span>Xoá thông báo</span>
              </button>

              <div className="flex items-center gap-2">
                {!noti.isRead && (
                  <button
                    type="button"
                    onClick={handleMarkAsRead}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-[#326318] bg-white border border-[#326318]/30 hover:bg-[#f2f8ed] transition-colors cursor-pointer"
                  >
                    <CheckCheck size={13} />
                    <span>Đánh dấu đã đọc</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={closeDetail}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-[#47523f] bg-white border border-[#e5dfd2] hover:bg-[#f2ede1] transition-colors cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-end w-full">
              <button
                type="button"
                onClick={closeDetail}
                className="px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-primary hover:bg-primary-dark transition-colors cursor-pointer shadow-xs"
              >
                Đóng
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
    <ReviewOrderDetailModal
      orderId={adminOrderId}
      isOpen={adminOrderId !== null}
      onClose={() => setAdminOrderId(null)}
    />
    </>
  )
}

export default NotificationDetailModal
