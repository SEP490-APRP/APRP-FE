import type { NotificationItem } from '@/services/notification.types'

export type ShopNotificationCategory =
  | 'ORDERS'
  | 'RETURNS'
  | 'CAMPAIGNS'
  | 'PRODUCTS'
  | 'WALLET'
  | 'SYSTEM'

export type ShopNotificationTone =
  | 'order'
  | 'dispute'
  | 'campaign'
  | 'approved'
  | 'rejected'
  | 'wallet'
  | 'system'

export interface ShopNotificationAction {
  type: 'CAMPAIGN' | 'DISPUTE' | 'ORDER' | 'PRODUCT' | 'WALLET' | 'REVIEWS' | 'MESSAGES' | 'VOUCHERS' | 'PROFILE'
  label: string
  targetTab: string
  orderId?: string | null
  returnId?: string | null
  openPrep?: boolean
  openOrderDetail?: boolean
  productName?: string
  campaignView?: 'calls' | 'mine' | 'propose'
}

export interface ClassifiedShopNotification {
  category: ShopNotificationCategory
  categoryLabel: string
  tone: ShopNotificationTone
  action: ShopNotificationAction | null
  shopUrl: string | null
}

function extractOrderIdFromText(text: string): string | null {
  // Ưu tiên "đơn hàng #11" hoặc "đơn #11" (tránh nhầm "đơn hoàn #1" hoặc "lệnh rút #5")
  const explicitOrderMatch = text.match(/đơn(?:\s+hàng)?\s*#?(\d+)/i)
  if (explicitOrderMatch?.[1]) return explicitOrderMatch[1]

  const hashMatch = text.match(/#(\d+)/)
  return hashMatch?.[1] ?? null
}

function extractReturnIdFromText(text: string): string | null {
  const returnMatch = text.match(/(?:đơn\s*hoàn(?:\s*trả)?|hoàn\s*trả|khiếu\s*nại)\s*#?(\d+)/i)
  return returnMatch?.[1] ?? null
}

/** Phân loại thông báo cho Kênh Nhà Vườn và tạo đích điều hướng chính xác */
export function classifyShopNotification(
  nt: Pick<NotificationItem, 'type' | 'referenceId' | 'title' | 'message'>,
): ClassifiedShopNotification {
  const typeUpper = (nt.type || '').trim().toUpperCase()
  const titleLower = (nt.title || '').toLowerCase()
  const text = `${nt.title || ''} ${nt.message || ''}`.toLowerCase()
  const refId = nt.referenceId != null ? String(nt.referenceId) : null
  const textOrderId = extractOrderIdFromText(text)
  const textReturnId = extractReturnIdFromText(text)

  // 1. Chiến dịch giải cứu (ưu tiên trước để không rơi vào Đơn hàng / Sản phẩm)
  if (
    typeUpper.includes('CAMPAIGN') ||
    typeUpper === 'HUB_TRIP' ||
    text.includes('chiến dịch') ||
    text.includes('đề xuất') ||
    text.includes('giải cứu') ||
    text.includes('điểm tập kết') ||
    text.includes('lô hàng')
  ) {
    const isProposalOrInvite =
      typeUpper.includes('PROPOSAL') ||
      text.includes('đề xuất') ||
      text.includes('cùng đề xuất') ||
      (text.includes('lời mời') && !text.includes('capnong mời'))
    const isMyLot =
      text.includes('lô hàng') ||
      text.includes('tập kết') ||
      text.includes('cân thực tế') ||
      text.includes('được phân bổ') ||
      text.includes('duyệt lô') ||
      text.includes('từ chối lô')
    const campaignView: 'calls' | 'mine' | 'propose' = isProposalOrInvite
      ? 'propose'
      : isMyLot
        ? 'mine'
        : 'calls'
    const label = isProposalOrInvite
      ? 'Mở Đề xuất chiến dịch'
      : isMyLot
        ? 'Xem lô đã đăng ký'
        : 'Mở Chiến dịch giải cứu'

    return {
      category: 'CAMPAIGNS',
      categoryLabel: 'Chiến dịch',
      tone: 'campaign',
      action: {
        type: 'CAMPAIGN',
        label,
        targetTab: 'campaigns',
        campaignView,
      },
      shopUrl: '/shop?tab=campaigns',
    }
  }

  // Phân biệt hoàn hàng do giao thất bại (luồng Shipper -> Shop xác nhận hoàn kho trên tab Đơn hàng)
  const isDeliveryReturnToShop =
    text.includes('đã trả hàng hoàn về vườn') ||
    text.includes('bàn giao hàng hoàn đơn') ||
    text.includes('xác nhận đã nhận lại hàng') ||
    text.includes('đang mang hàng hoàn về vườn') ||
    text.includes('đang hoàn về')

  // 2. Yêu cầu hoàn trả / Khiếu nại từ khách hàng (ưu tiên trước luồng Đơn hàng chung vì message có "trong đơn hàng #X")
  if (
    !isDeliveryReturnToShop &&
    (typeUpper.includes('RETURN') ||
      typeUpper.includes('DISPUTE') ||
      typeUpper.includes('DAMAGE_CLAIM') ||
      text.includes('hoàn trả') ||
      text.includes('đổi trả') ||
      text.includes('khiếu nại') ||
      text.includes('hoàn tiền') ||
      text.includes('thu hồi hàng') ||
      text.includes('yêu cầu trả hàng'))
  ) {
    const returnId =
      typeUpper.includes('RETURN') || typeUpper.includes('DISPUTE')
        ? (refId ?? textReturnId)
        : (textReturnId ?? (refId && refId !== textOrderId ? refId : null))
    const orderId = textOrderId
    const idLabel = returnId
      ? orderId && orderId !== returnId
        ? `#${returnId} (Đơn #${orderId})`
        : `#${returnId}`
      : orderId
        ? `đơn #${orderId}`
        : ''

    const params = new URLSearchParams({ tab: 'disputes' })
    if (returnId) params.set('returnId', returnId)
    if (orderId) params.set('orderId', orderId)

    return {
      category: 'RETURNS',
      categoryLabel: 'Hoàn trả & Khiếu nại',
      tone: 'dispute',
      action: {
        type: 'DISPUTE',
        label: idLabel ? `Xem hoàn trả ${idLabel}` : 'Kiểm tra khiếu nại',
        targetTab: 'disputes',
        returnId,
        orderId,
      },
      shopUrl: `/shop?${params.toString()}`,
    }
  }

  // 3. Cờ rủi ro / KYC / Hồ sơ shop (kiểm tra trước 'đánh giá' để không nhầm 'Khôi phục điểm đánh giá Shop')
  if (
    text.includes('kyc') ||
    text.includes('xác minh') ||
    text.includes('hồ sơ') ||
    text.includes('cờ rủi ro') ||
    text.includes('cảnh báo chất lượng') ||
    text.includes('vi phạm giao hàng')
  ) {
    return {
      category: 'SYSTEM',
      categoryLabel: 'Tài khoản & Uy tín',
      tone: 'system',
      action: {
        type: 'PROFILE',
        label: 'Xem hồ sơ shop',
        targetTab: 'profile',
      },
      shopUrl: '/shop?tab=profile',
    }
  }

  // 4. Ví tiền thuần túy (rút tiền, nạp tiền, quyết toán ví; KHÔNG nuốt "Đơn hàng #X đã hoàn tất")
  const isCompletedOrderWithWalletText = titleLower.includes('đơn hàng hoàn tất') && Boolean(refId || textOrderId)
  if (
    !isCompletedOrderWithWalletText &&
    (typeUpper.includes('WALLET') ||
      typeUpper.includes('WITHDRAW') ||
      typeUpper.includes('DEPOSIT') ||
      text.includes('quyết toán') ||
      text.includes('lệnh rút') ||
      text.includes('rút tiền') ||
      text.includes('nạp tiền') ||
      text.includes('ký quỹ') ||
      text.includes('ví tiền') ||
      text.includes('doanh thu'))
  ) {
    return {
      category: 'WALLET',
      categoryLabel: 'Ví tiền',
      tone: 'wallet',
      action: {
        type: 'WALLET',
        label: 'Xem ví tiền',
        targetTab: 'wallet',
      },
      shopUrl: '/shop?tab=wallet',
    }
  }

  // 5. Đánh giá & Tin nhắn
  if (text.includes('đánh giá')) {
    return {
      category: 'SYSTEM',
      categoryLabel: 'Đánh giá',
      tone: 'system',
      action: {
        type: 'REVIEWS',
        label: 'Xem đánh giá',
        targetTab: 'reviews',
      },
      shopUrl: '/shop?tab=reviews',
    }
  }

  if (text.includes('tin nhắn')) {
    return {
      category: 'SYSTEM',
      categoryLabel: 'Tin nhắn',
      tone: 'system',
      action: {
        type: 'MESSAGES',
        label: 'Mở tin nhắn',
        targetTab: 'messages',
      },
      shopUrl: '/shop?tab=messages',
    }
  }

  // 6. Voucher / Mã giảm giá
  if (text.includes('voucher') || text.includes('mã giảm giá')) {
    return {
      category: 'PRODUCTS',
      categoryLabel: 'Khuyến mãi',
      tone: 'order',
      action: {
        type: 'VOUCHERS',
        label: 'Xem mã giảm giá',
        targetTab: 'vouchers',
      },
      shopUrl: '/shop?tab=vouchers',
    }
  }

  // 7. Đơn hàng & Vận chuyển
  if (
    typeUpper.includes('ORDER') ||
    typeUpper.includes('DISPATCH') ||
    isDeliveryReturnToShop ||
    text.includes('đơn hàng') ||
    text.includes('đơn #') ||
    text.includes('chờ xử lý') ||
    text.includes('giao hàng') ||
    text.includes('tài xế') ||
    text.includes('shipper') ||
    text.includes('hoàn về')
  ) {
    const orderId = refId ?? textOrderId
    const isDispatchOrShipping =
      typeUpper.includes('DISPATCH') ||
      text.includes('tài xế') ||
      text.includes('shipper') ||
      text.includes('vận chuyển') ||
      text.includes('lấy hàng') ||
      text.includes('giao hàng')

    if (orderId) {
      const isReturnDone =
        text.includes('đã trả hàng hoàn về vườn') ||
        text.includes('bàn giao hàng hoàn đơn') ||
        text.includes('xác nhận đã nhận lại')

      const isTrackOrStatusUpdate =
        typeUpper.includes('DISPATCH') ||
        text.includes('chưa có tài xế') ||
        text.includes('tìm tài xế') ||
        text.includes('đã sẵn sàng') ||
        text.includes('đã hủy') ||
        text.includes('bị hủy') ||
        text.includes('hủy đơn') ||
        text.includes('đang hoàn về') ||
        text.includes('hoàn về') ||
        text.includes('đã lấy hàng') ||
        text.includes('đang giao') ||
        text.includes('giao thất bại') ||
        text.includes('giao không thành công') ||
        text.includes('đã nhận đơn') ||
        text.includes('đã giao') ||
        text.includes('giao thành công') ||
        text.includes('hoàn tất')

      const isExplicitPackStep =
        !isReturnDone &&
        !isTrackOrStatusUpdate &&
        (typeUpper === 'NEW_ORDER_OFFER' ||
          text.includes('đơn hàng mới') ||
          text.includes('chờ xác nhận') ||
          text.includes('đang chuẩn bị') ||
          text.includes('chờ xử lý') ||
          text.includes('chờ đóng gói'))

      const label = isReturnDone
        ? `Xem & Xác nhận hoàn #${orderId}`
        : isExplicitPackStep
          ? `Đóng gói đơn #${orderId}`
          : `Xem chi tiết đơn #${orderId}`

      const shopUrl = isExplicitPackStep
        ? `/shop?tab=orders&action=prep&orderId=${orderId}`
        : `/shop?tab=orders&orderId=${orderId}`

      return {
        category: 'ORDERS',
        categoryLabel: isDispatchOrShipping ? 'Vận chuyển' : isExplicitPackStep ? 'Đơn mới' : 'Đơn hàng',
        tone: 'order',
        action: {
          type: 'ORDER',
          label,
          targetTab: 'orders',
          orderId,
          openPrep: isExplicitPackStep,
          openOrderDetail: !isExplicitPackStep,
        },
        shopUrl,
      }
    }

    return {
      category: 'ORDERS',
      categoryLabel: isDispatchOrShipping ? 'Vận chuyển' : 'Đơn hàng',
      tone: 'order',
      action: {
        type: 'ORDER',
        label: 'Quản lý đơn hàng',
        targetTab: 'orders',
        orderId: null,
      },
      shopUrl: '/shop?tab=orders',
    }
  }

  // 8. Sản phẩm & Phê duyệt sản phẩm
  if (
    typeUpper.includes('PRODUCT') ||
    text.includes('sản phẩm') ||
    text.includes('nông sản') ||
    text.includes('phê duyệt') ||
    text.includes('từ chối')
  ) {
    const isApproved = typeUpper === 'PRODUCT_APPROVED' || text.includes('phê duyệt') || text.includes('đã duyệt')
    const isRejected = typeUpper === 'PRODUCT_REJECTED' || text.includes('từ chối')
    const nameMatch = (nt.message || nt.title || '').match(/["'“]([^"'“”]+)["'”]/)
    const prodName = nameMatch?.[1]

    return {
      category: 'PRODUCTS',
      categoryLabel: isRejected ? 'Bị từ chối' : isApproved ? 'Đã duyệt' : 'Sản phẩm',
      tone: isRejected ? 'rejected' : isApproved ? 'approved' : 'system',
      action: {
        type: 'PRODUCT',
        label: prodName ? `Xem nông sản "${prodName}"` : 'Xem kho nông sản',
        targetTab: 'products',
        productName: prodName,
      },
      shopUrl: prodName ? `/shop?tab=products&search=${encodeURIComponent(prodName)}` : '/shop?tab=products',
    }
  }

  return {
    category: 'SYSTEM',
    categoryLabel: 'Hệ thống',
    tone: 'system',
    action: null,
    shopUrl: null,
  }
}
