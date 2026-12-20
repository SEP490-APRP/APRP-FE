import React, { useState, useEffect, useMemo, useRef } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Package,
  CreditCard,
  Store,
  Search,
  RefreshCw,
  XCircle,
  ChevronRight,
  Navigation,
  Star,
  RotateCcw,
  PackageCheck,
  MessageSquare,
  Flame,
  Truck,
  ChevronDown,
  Loader2,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Skeleton'
import Modal from '@/components/ui/Modal'
import { OrderStatusBadge } from './OrderStatusBadge'
import { PaymentQrModal } from './PaymentQrModal'
import { ResumePaymentModal } from './ResumePaymentModal'
import { BatchCheckoutGroupCard } from './BatchCheckoutGroupCard'
import { CancelOrderModal } from './CancelOrderModal'
import { ReturnRequestModal } from './ReturnRequestModal'
import { BuyerOrderDetailModal } from './BuyerOrderDetailModal'
import { GoogleMapTrackingModal } from '@/components/map/GoogleMapTrackingModal'
import { globalShowAlert, globalShowConfirm } from '@/components/common/Popup'
import { ReviewModal } from '@/features/review'
import { orderService, paymentService, campaignService, productService, reviewService } from '@/services'
import type { PreOrderResponse, ReviewResponse } from '@/services'
import { PreOrderCard } from './PreOrderCard'
import { matchesPreOrderTab } from '@/features/campaign/preOrderStatus'
import type { OrderResponse, OrderStatus, OrderItem } from '@/types/order.types'
import type { PaymentResponse, ResumePaymentOptionsResponse } from '@/types/payment.types'
import { useAuth } from '@/stores'

type TabKey = 'ALL' | 'CAMPAIGN' | 'AWAITING_PAYMENT' | 'PENDING' | 'SHIPPING' | 'COMPLETED' | 'REFUND' | 'CANCELLED'

const TABS: { key: TabKey; label: string }[] = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'CAMPAIGN', label: 'Đơn chiến dịch' },
  { key: 'AWAITING_PAYMENT', label: 'Chờ thanh toán' },
  { key: 'PENDING', label: 'Chờ xác nhận' },
  { key: 'SHIPPING', label: 'Đang vận chuyển' },
  { key: 'COMPLETED', label: 'Đã hoàn thành' },
  { key: 'REFUND', label: 'Trả hàng / Hoàn tiền' },
  { key: 'CANCELLED', label: 'Đã hủy' },
]

const PAGE_SIZE = 15

function getStatusesForTab(tab: TabKey): OrderStatus[] | undefined {
  switch (tab) {
    case 'AWAITING_PAYMENT':
      return ['AWAITING_PAYMENT']
    case 'PENDING':
      return ['PENDING', 'PAID']
    case 'SHIPPING':
      return ['CONFIRMED', 'READY', 'SHIPPING', 'PICKED_UP']
    case 'COMPLETED':
      return ['DELIVERED', 'COMPLETED']
    case 'REFUND':
      return ['REFUND_REQUESTED', 'REFUNDED']
    case 'CANCELLED':
      return ['CANCELLED', 'FAILED', 'RETURNING_TO_SHOP', 'RETURNED_TO_SHOP']
    default:
      return undefined
  }
}

type OrderDisplayItem =
  | { kind: 'batch'; batchId: number; orders: OrderResponse[] }
  | { kind: 'single'; order: OrderResponse }
  | { kind: 'pre'; preOrder: PreOrderResponse }

const itemTime = (it: OrderDisplayItem): number => {
  const raw = it.kind === 'pre' ? it.preOrder.createdAt : it.kind === 'batch' ? it.orders[0]?.createdAt : it.order.createdAt
  const t = raw ? new Date(raw).getTime() : 0
  return Number.isNaN(t) ? 0 : t
}

export const BuyerOrdersView: React.FC = () => {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const currentTab = (searchParams.get('tab') as TabKey) || 'ALL'
  const urlSearchParam = searchParams.get('search') || ''
  const [searchKeyword, setSearchKeyword] = useState(urlSearchParam)
  const [orders, setOrders] = useState<OrderResponse[]>([])
  // Đơn đặt trước của chiến dịch giải cứu: hiển thị chung danh sách, gắn mác "Chiến dịch"
  const [preOrders, setPreOrders] = useState<PreOrderResponse[]>([])
  const [normalPage, setNormalPage] = useState(0)
  const [normalHasMore, setNormalHasMore] = useState(false)
  const [normalTotal, setNormalTotal] = useState(0)
  const [prePage, setPrePage] = useState(0)
  const [preHasMore, setPreHasMore] = useState(false)
  const [preTotal, setPreTotal] = useState(0)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [cancellingPreOrderId, setCancellingPreOrderId] = useState<number | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [cancellingOrderId, setCancellingOrderId] = useState<number | null>(null)
  const [completingOrderId, setCompletingOrderId] = useState<number | null>(null)
  const [completeError, setCompleteError] = useState<string | null>(null)
  const [isCancellingBatch, setIsCancellingBatch] = useState(false)

  // Cancel Order Modal State
  const [cancelModalState, setCancelModalState] = useState<{
    isOpen: boolean
    order: OrderResponse | null
    batchOrders: OrderResponse[] | null
    errorMessage: string | null
  }>({
    isOpen: false,
    order: null,
    batchOrders: null,
    errorMessage: null,
  })

  // QR Modal State
  const [qrModalData, setQrModalData] = useState<PaymentResponse | null>(null)
  const [isQrModalOpen, setIsQrModalOpen] = useState(false)
  const [payingOrderId, setPayingOrderId] = useState<number | null>(null)

  // Resume Options Modal State
  const [resumeOptions, setResumeOptions] = useState<ResumePaymentOptionsResponse | null>(null)
  const [isResumeModalOpen, setIsResumeModalOpen] = useState(false)
  const [isLoadingResumeOptions, setIsLoadingResumeOptions] = useState(false)
  const [trackingModalOrder, setTrackingModalOrder] = useState<OrderResponse | null>(null)
  const [orderTypeFilter, setOrderTypeFilter] = useState<'ALL' | 'NORMAL' | 'CAMPAIGN'>('ALL')

  // Review Modal State
  const [reviewModalItem, setReviewModalItem] = useState<OrderItem | null>(null)
  const [reviewModalOrderId, setReviewModalOrderId] = useState<number | null>(null)
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false)
  const [myReviewsMap, setMyReviewsMap] = useState<Record<number, ReviewResponse>>({})
  const [viewingReview, setViewingReview] = useState<{ item: OrderItem; review: ReviewResponse } | null>(null)

  // Return & Refund Modal State
  const [returnModalItem, setReturnModalItem] = useState<OrderItem | null>(null)
  const [returnModalOrderId, setReturnModalOrderId] = useState<number | null>(null)
  const [selectedDetailOrderId, setSelectedDetailOrderId] = useState<number | null>(null)
  const [isReturnModalOpen, setIsReturnModalOpen] = useState(false)

  const handleProductClick = async (it: OrderItem, shopId?: number) => {
    if (it.productId) {
      navigate(`/san-pham/${it.productId}`)
      return
    }

    if (it.itemType === 'MYSTERY_BOX' || it.mysteryBoxId) {
      navigate('/combo-tui-mu')
      return
    }

    if (it.itemType === 'BUILD_COMBO' || it.buildComboId) {
      navigate('/combo-tui-mu')
      return
    }

    const name = it.itemName || it.productName
    if (name) {
      try {
        const res = await productService.getAll({ keyword: name })
        const products = res.result || []
        const matched =
          products.find(
            (p) =>
              (p.productName || p.name || '').trim().toLowerCase() === name.trim().toLowerCase() ||
              (p.productName || p.name || '').toLowerCase().includes(name.toLowerCase()) ||
              name.toLowerCase().includes((p.productName || p.name || '').toLowerCase())
          ) || products[0]

        if (matched?.id || matched?.productId) {
          navigate(`/san-pham/${matched.id || matched.productId}`)
          return
        }
      } catch (err) {
        console.warn('Fallback tìm kiếm sản phẩm thất bại:', err)
      }
    }

    if (shopId) {
      navigate(`/cua-hang/${shopId}`)
    } else {
      navigate(`/nong-san-tuoi${name ? `?search=${encodeURIComponent(name)}` : ''}`)
    }
  }

  const fetchOrders = async () => {
    setIsLoading(true)
    try {
      if (currentTab === 'CAMPAIGN') {
        const [pre, myReviewsRes] = await Promise.all([
          campaignService.getMyPreOrders(0, PAGE_SIZE).catch((err) => {
            console.error('Lỗi khi tải đơn đặt trước:', err)
            return null
          }),
          reviewService.getMyReviews().catch(() => ({ code: 500, result: [] as ReviewResponse[] })),
        ])
        setOrders([])
        setNormalPage(0)
        setNormalHasMore(false)
        setNormalTotal(0)
        setPreOrders(pre?.content ?? [])
        setPrePage(0)
        setPreHasMore(pre ? !pre.last : false)
        setPreTotal(pre?.totalElements ?? pre?.content?.length ?? 0)
        const map: Record<number, ReviewResponse> = {}
        for (const rv of myReviewsRes?.result || []) {
          if (rv.orderDetailId) {
            map[rv.orderDetailId] = rv
          }
        }
        setMyReviewsMap(map)
        return
      }

      const statuses = getStatusesForTab(currentTab)

      const [res, pre, myReviewsRes] = await Promise.all([
        orderService.fetchMyOrders({
          page: 0,
          size: PAGE_SIZE,
          statuses,
        }),
        campaignService.getMyPreOrders(0, PAGE_SIZE).catch((err) => {
          console.error('Lỗi khi tải đơn đặt trước:', err)
          return null
        }),
        reviewService.getMyReviews().catch(() => ({ code: 500, result: [] as ReviewResponse[] })),
      ])
      const loadedOrders = res.content || []
      setOrders(loadedOrders)
      setNormalPage(0)
      setNormalHasMore(typeof res.last === 'boolean' ? !res.last : loadedOrders.length >= PAGE_SIZE)
      setNormalTotal(res.totalElements ?? loadedOrders.length)

      const preContent = pre?.content ?? []
      setPreOrders(preContent.filter((p) => matchesPreOrderTab(p, currentTab)))
      setPrePage(0)
      setPreHasMore(pre ? !pre.last : false)
      setPreTotal(pre?.totalElements ?? preContent.length)

      const map: Record<number, ReviewResponse> = {}
      for (const rv of myReviewsRes?.result || []) {
        if (rv.orderDetailId) {
          map[rv.orderDetailId] = rv
        }
      }
      setMyReviewsMap(map)
    } catch (err) {
      console.error('Lỗi khi tải danh sách đơn hàng:', err)
      setOrders([])
      setPreOrders([])
      setNormalHasMore(false)
      setPreHasMore(false)
    } finally {
      setIsLoading(false)
    }
  }

  const handleLoadMore = async () => {
    if (isLoadingMore || isLoading) return
    const needNormal = currentTab !== 'CAMPAIGN' && orderTypeFilter !== 'CAMPAIGN' && normalHasMore
    const needPre = orderTypeFilter !== 'NORMAL' && preHasMore
    if (!needNormal && !needPre) return

    setIsLoadingMore(true)
    try {
      const statuses = getStatusesForTab(currentTab)
      const [nextNormalRes, nextPreRes] = await Promise.all([
        needNormal
          ? orderService.fetchMyOrders({
              page: normalPage + 1,
              size: PAGE_SIZE,
              statuses,
            })
          : Promise.resolve(null),
        needPre
          ? campaignService.getMyPreOrders(prePage + 1, PAGE_SIZE).catch((err) => {
              console.error('Lỗi khi tải thêm đơn đặt trước:', err)
              return null
            })
          : Promise.resolve(null),
      ])

      if (nextNormalRes) {
        const incoming = nextNormalRes.content || []
        setOrders((prev) => {
          const seen = new Set(prev.map((o) => o.orderId ?? o.id))
          return [...prev, ...incoming.filter((o) => !seen.has(o.orderId ?? o.id))]
        })
        setNormalPage((p) => p + 1)
        setNormalHasMore(
          typeof nextNormalRes.last === 'boolean' ? !nextNormalRes.last : incoming.length >= PAGE_SIZE,
        )
        setNormalTotal(nextNormalRes.totalElements ?? normalTotal)
      }

      if (nextPreRes) {
        const incomingPre = nextPreRes.content ?? []
        const filteredIncoming =
          currentTab === 'CAMPAIGN'
            ? incomingPre
            : incomingPre.filter((p) => matchesPreOrderTab(p, currentTab))
        setPreOrders((prev) => {
          const seen = new Set(prev.map((p) => p.preOrderId))
          return [...prev, ...filteredIncoming.filter((p) => !seen.has(p.preOrderId))]
        })
        setPrePage((p) => p + 1)
        setPreHasMore(!nextPreRes.last)
        setPreTotal(nextPreRes.totalElements ?? preTotal)
      }
    } catch (err) {
      console.error('Lỗi khi tải thêm đơn hàng:', err)
    } finally {
      setIsLoadingMore(false)
    }
  }

  const activeHasMore =
    currentTab === 'CAMPAIGN' || orderTypeFilter === 'CAMPAIGN'
      ? preHasMore
      : orderTypeFilter === 'NORMAL'
        ? normalHasMore
        : normalHasMore || preHasMore

  useEffect(() => {
    if (user) {
      fetchOrders()
    }
  }, [user, currentTab])

  const prevUrlKeywordRef = useRef<string | null>(null)
  useEffect(() => {
    const searchVal = searchParams.get('search')
    if (searchVal) {
      prevUrlKeywordRef.current = searchVal
      setSearchKeyword(searchVal)
    } else if (prevUrlKeywordRef.current != null) {
      const last = prevUrlKeywordRef.current
      prevUrlKeywordRef.current = null
      setSearchKeyword((prev) => (prev === last ? '' : prev))
    }
  }, [searchParams])

  // Mở thẳng modal chi tiết đơn hàng khi điều hướng từ thông báo (?orderId=15)
  useEffect(() => {
    const rawOrderId = searchParams.get('orderId')
    const action = searchParams.get('action')
    if (!rawOrderId || action === 'cancel') return
    const parsed = Number(rawOrderId)
    if (Number.isFinite(parsed) && parsed > 0) {
      setSelectedDetailOrderId(parsed)
    }
  }, [searchParams])

  useEffect(() => {
    if (currentTab !== 'ALL') {
      setOrderTypeFilter('ALL')
    }
  }, [currentTab])

  useEffect(() => {
    const cancelTargetId = searchParams.get('orderId')
    const shouldAutoCancel = searchParams.get('action') === 'cancel'
    if (shouldAutoCancel && cancelTargetId && orders.length > 0 && !cancelModalState.isOpen) {
      const found = orders.find((o) => String(o.orderId || o.id) === cancelTargetId)
      if (found && (found.status === 'PENDING' || found.status === 'AWAITING_PAYMENT')) {
        handleOpenCancelModal(found)
      }
    }
  }, [orders, searchParams])

  // Lọc theo từ khóa tìm kiếm
  const filteredOrders = useMemo(() => {
    if (!searchKeyword.trim()) return orders
    const kw = searchKeyword.trim().toLowerCase()
    return orders.filter(
      (o) =>
        String(o.orderId || o.id).includes(kw) ||
        (o.shopName && o.shopName.toLowerCase().includes(kw)) ||
        (o.items &&
          o.items.some((it) => {
            const name = it.itemName || it.productName
            return name && name.toLowerCase().includes(kw)
          })),
    )
  }, [orders, searchKeyword])

  const filteredPreOrders = useMemo(() => {
    if (!searchKeyword.trim()) return preOrders
    const kw = searchKeyword.trim().toLowerCase()
    return preOrders.filter(
      (p) =>
        String(p.preOrderId).includes(kw) ||
        p.code.toLowerCase().includes(kw) ||
        (p.campaignTitle || '').toLowerCase().includes(kw) ||
        'chiến dịch'.includes(kw),
    )
  }, [preOrders, searchKeyword])

  const handleCancelPreOrder = async (p: PreOrderResponse) => {
    const agreed = await globalShowConfirm(`Hủy đơn đặt trước ${p.code}?`, 'Đơn chưa cọc nên bạn không mất tiền.', { danger: true, confirmText: 'Hủy đơn', cancelText: 'Giữ đơn' })
    if (!agreed) return
    setCancellingPreOrderId(p.preOrderId)
    try {
      await campaignService.cancelPreOrder(p.preOrderId)
      await fetchOrders()
    } catch (err) {
      console.error('Lỗi khi hủy đơn đặt trước:', err)
      globalShowAlert('Không hủy được đơn đặt trước. Vui lòng thử lại.', 'Lỗi', 'error')
    } finally {
      setCancellingPreOrderId(null)
    }
  }

  // Gom các đơn thuộc cùng 1 checkout batch đang chờ thanh toán (nhiều shop)
  const displayItems = useMemo<OrderDisplayItem[]>(() => {
    const isCampaignTab = currentTab === 'CAMPAIGN'
    const isCampaignOnly = isCampaignTab || orderTypeFilter === 'CAMPAIGN'
    const isNormalOnly = !isCampaignTab && orderTypeFilter === 'NORMAL'

    const result: OrderDisplayItem[] = []
    const batchMap = new Map<number, OrderResponse[]>()
    const handledBatchIds = new Set<number>()

      if (!isCampaignOnly) {
        for (const order of filteredOrders) {
          const isUnpaid =
            order.status === 'AWAITING_PAYMENT' ||
            (order.status === 'PENDING' &&
              (order.paymentMethod?.toUpperCase() === 'PAYOS' || order.paymentMethod?.toUpperCase() === 'TRANSFER'))

              if (order.batchId && isUnpaid) {
                if (!batchMap.has(order.batchId)) {
                  batchMap.set(order.batchId, [])
                }
                batchMap.get(order.batchId)!.push(order)
              }
            }

            for (const order of filteredOrders) {
              const isUnpaid =
                order.status === 'AWAITING_PAYMENT' ||
                (order.status === 'PENDING' &&
                  (order.paymentMethod?.toUpperCase() === 'PAYOS' || order.paymentMethod?.toUpperCase() === 'TRANSFER'))
              const batchId = order.batchId

                    if (batchId && isUnpaid) {
                      const batchOrders = batchMap.get(batchId) || []
                      if (batchOrders.length > 1) {
                        if (!handledBatchIds.has(batchId)) {
                          handledBatchIds.add(batchId)
                          result.push({ kind: 'batch', batchId, orders: batchOrders })
                        }
                        continue
                      }
                    }

                    result.push({ kind: 'single', order })
                  }
                }

                if (!isNormalOnly && filteredPreOrders.length > 0) {
                  for (const preOrder of filteredPreOrders) {
                    result.push({ kind: 'pre', preOrder })
                  }
                }

                // Xen đơn đặt trước với đơn thường theo thời gian tạo, mới nhất lên đầu
                return result
                  .map((it, i) => ({ it, i, t: itemTime(it) }))
                  .sort((a, b) => b.t - a.t || a.i - b.i)
                  .map((x) => x.it)
}, [filteredOrders, filteredPreOrders, currentTab, orderTypeFilter])

// Xử lý mở modal lựa chọn thanh toán checkout (Thanh toán tất cả hoặc từng đơn)
const handleResumeBatchPayment = async (batchId: number, triggerOrderId: number) => {
  setIsLoadingResumeOptions(true)
  try {
    const res = await paymentService.getResumePaymentOptions(triggerOrderId)
    if (res && res.isBatch && (res.unpaidOrders?.length || 0) > 1) {
      setResumeOptions(res)
      setIsResumeModalOpen(true)
    } else {
      // Fallback tạo thanh toán trực tiếp cho batch
      const payRes = await paymentService.createPayosPayment({
        batchId,
        returnUrl: `${window.location.origin}/payment/result`,
        cancelUrl: `${window.location.origin}/payment/result`,
      })
      if (payRes && (payRes.checkoutUrl || payRes.qrCodeUrl)) {
        setQrModalData(payRes)
        setIsQrModalOpen(true)
      }
    }
  } catch (err: any) {
    console.error('Lỗi khi mở tùy chọn thanh toán:', err)
    globalShowAlert(err?.message || 'Có lỗi khi mở thanh toán checkout.', 'Lỗi thanh toán', 'error')
  } finally {
    setIsLoadingResumeOptions(false)
  }
}

// Xử lý thanh toán cho 1 đơn lẻ
const handlePayNow = async (order: OrderResponse) => {
  const orderId = order.orderId || order.id || 0
  setPayingOrderId(orderId)
  try {
    if (order.batchId) {
      try {
        const optRes = await paymentService.getResumePaymentOptions(orderId)
        if (optRes && optRes.isBatch && (optRes.unpaidOrders?.length || 0) > 1) {
          setResumeOptions(optRes)
          setIsResumeModalOpen(true)
          return
        }
      } catch {
        // Bỏ qua nếu không lấy được options batch
      }
    }

    const res = await paymentService.createPayosPayment({
      orderId,
      returnUrl: `${window.location.origin}/payment/result`,
      cancelUrl: `${window.location.origin}/payment/result`,
    })

    if (res && (res.checkoutUrl || res.qrCodeUrl)) {
      setQrModalData(res)
      setIsQrModalOpen(true)
    } else {
      globalShowAlert('Không thể tạo mã QR thanh toán. Vui lòng thử lại sau.', 'Lỗi thanh toán', 'error')
    }
  } catch (err: any) {
    console.error('Lỗi thanh toán:', err)
    globalShowAlert(err?.message || 'Có lỗi khi kết nối cổng thanh toán PayOS.', 'Lỗi thanh toán', 'error')
  } finally {
    setPayingOrderId(null)
  }
}

// Mở modal xác nhận hủy đơn đơn lẻ
const handleOpenCancelModal = (orderOrId: number | OrderResponse) => {
  const target =
    typeof orderOrId === 'number'
      ? orders.find((o) => (o.orderId || o.id) === orderOrId) ||
      ({ id: orderOrId, orderId: orderOrId } as OrderResponse)
      : orderOrId
  setCancelModalState({
    isOpen: true,
    order: target,
    batchOrders: null,
    errorMessage: null,
  })
}

// Mở modal xác nhận hủy toàn bộ batch checkout
const handleOpenCancelBatchModal = (batchOrders: OrderResponse[]) => {
  setCancelModalState({
    isOpen: true,
    order: null,
    batchOrders,
    errorMessage: null,
  })
}

// Thực hiện hủy đơn khi người dùng bấm xác nhận trong modal
const handleConfirmCancelOrder = async (_reason: string) => {
  const { order, batchOrders } = cancelModalState
  if (batchOrders && batchOrders.length > 0) {
    setIsCancellingBatch(true)
    try {
      for (const o of batchOrders) {
        const id = o.orderId || o.id
        if (id) {
          await orderService.cancelOrder(id)
        }
      }
      setCancelModalState({ isOpen: false, order: null, batchOrders: null, errorMessage: null })
      await fetchOrders()
    } catch (err: any) {
      console.error('Lỗi hủy batch:', err)
      setCancelModalState((prev) => ({
        ...prev,
        errorMessage: err?.message || 'Có lỗi khi hủy các đơn trong checkout.',
      }))
    } finally {
      setIsCancellingBatch(false)
    }
  } else if (order) {
    const id = order.orderId || order.id
    if (!id) return
    setCancellingOrderId(id)
    try {
      await orderService.cancelOrder(id)
      setCancelModalState({ isOpen: false, order: null, batchOrders: null, errorMessage: null })
      await fetchOrders()
    } catch (err: any) {
      console.error('Lỗi khi hủy đơn hàng:', err)
      setCancelModalState((prev) => ({
        ...prev,
        errorMessage: err?.message || 'Không thể hủy đơn hàng này.',
      }))
    } finally {
      setCancellingOrderId(null)
    }
  }
}

// Buyer xác nhận đã nhận hàng: DELIVERED -> COMPLETED, backend chia tiền vào ví Shop / Shipper / Sàn
const handleCompleteOrder = async (order: OrderResponse) => {
  const id = order.orderId || order.id
  if (!id) return
  const received = await globalShowConfirm(`Bạn đã nhận đủ hàng của đơn #${id}?`, 'Sau bước này tiền sẽ được chuyển cho nhà vườn và shipper.', { warning: true, confirmText: 'Đã nhận đủ hàng', cancelText: 'Chưa' })
  if (!received) {
    return
  }
  setCompleteError(null)
  setCompletingOrderId(id)
  try {
    await orderService.completeOrder(id)
    await fetchOrders()
  } catch (err: any) {
    console.error('Lỗi xác nhận nhận hàng:', err)
    setCompleteError(err?.message || 'Không thể xác nhận đã nhận hàng.')
  } finally {
    setCompletingOrderId(null)
  }
}

const handleQrConfirmed = async () => {
  setIsQrModalOpen(false)
  setQrModalData(null)
  await fetchOrders()
}

return (
  <div className="w-full min-w-0 max-w-5xl mx-auto px-4 py-8">
    {/* Tiêu đề & Làm mới */}
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
      <div>
        <h1 className="text-2xl font-black text-ink">Đơn Hàng Của Tôi</h1>
        <p className="text-sm text-ink-muted mt-0.5">
          Theo dõi, thanh toán và quản lý lịch sử mua nông sản của bạn
        </p>
      </div>
      <Button
        variant="secondary"
        onClick={fetchOrders}
        disabled={isLoading}
        className="gap-2 self-start sm:self-auto rounded-xl"
      >
        <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
        Làm mới
      </Button>
    </div>

    {/* Tabs thanh trạng thái */}
            < div className="bg-white rounded-2xl border border-line p-1.5 mb-4 flex overflow-x-auto gap-1 shadow-sm scrollbar-none">
          {TABS.map((tab) => {
            const isActive = currentTab === tab.key
            const isCampaign = tab.key === 'CAMPAIGN'
            return (
              <button
                key={tab.key}
                onClick={() => {
                  setSearchParams(tab.key === 'ALL' ? {} : { tab: tab.key })
                }}
                className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${isActive
                    ? isCampaign
                      ? 'bg-orange-500 text-white shadow-sm'
                      : 'bg-emerald-600 text-white shadow-sm'
                    : isCampaign
                      ? 'text-orange-600 hover:text-orange-700 hover:bg-orange-50 font-black'
                      : 'text-ink-muted hover:text-ink hover:bg-neutral-50'
                  }`}
            >
          {isCampaign && <Flame size={13} className={isActive ? 'fill-white' : 'text-orange-500'} />}
          <span>{tab.label}</span>
        </button>
      )
        })}
    </div>

    {/* Bộ lọc loại đơn: Tất cả / Nông sản thường / Chiến dịch giải cứu */}
    {currentTab !== 'CAMPAIGN' && (
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-1.5 p-1 bg-white rounded-2xl border border-line shadow-2xs text-xs font-bold">
          <button
            type="button"
            onClick={() => setOrderTypeFilter('ALL')}
            className={`px-3 py-1.5 rounded-xl transition-all ${orderTypeFilter === 'ALL'
                ? 'bg-neutral-900 text-white shadow-xs'
                : 'text-ink-muted hover:text-ink'
              }`}
          >
            Tất cả loại đơn
          </button>
          <button
            type="button"
            onClick={() => setOrderTypeFilter('NORMAL')}
            className={`px-3 py-1.5 rounded-xl transition-all ${orderTypeFilter === 'NORMAL'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-ink-muted hover:text-emerald-700'
              }`}
          >
            🌾 Nông sản thường
          </button>
          <button
            type="button"
            onClick={() => setOrderTypeFilter('CAMPAIGN')}
            className={`px-3 py-1.5 rounded-xl transition-all flex items-center gap-1 ${orderTypeFilter === 'CAMPAIGN'
                ? 'bg-orange-500 text-white shadow-xs'
                : 'text-orange-700 hover:text-orange-800'
              }`}
          >
            <Flame size={13} className={orderTypeFilter === 'CAMPAIGN' ? 'fill-white' : 'text-orange-500'} />
            <span>Chỉ đơn chiến dịch</span>
            {filteredPreOrders.length > 0 && (
              <span
                className={`ml-1 text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${orderTypeFilter === 'CAMPAIGN' ? 'bg-white text-orange-600' : 'bg-orange-100 text-orange-800'
                  }`}
              >
                {filteredPreOrders.length}
              </span>
            )}
          </button>
        </div>

        {currentTab === 'SHIPPING' && (
          <div className="text-xs font-semibold text-blue-700 bg-blue-50/70 border border-blue-200 px-3.5 py-1.5 rounded-xl flex items-center gap-1.5">
            <Truck size={14} className="text-blue-600" />
            <span>Đơn thường hỗ trợ theo dõi lộ trình trực tiếp · Đơn chiến dịch hiển thị trạng thái chi tiết từng chặng</span>
          </div>
        )}
      </div>
    )}

    {/* Thanh tìm kiếm */}
    <div className="relative mb-6">
      <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted" />
      <input
        type="text"
        value={searchKeyword}
        onChange={(e) => setSearchKeyword(e.target.value)}
        placeholder="Tìm kiếm theo mã đơn, tên shop, tên sản phẩm, chiến dịch..."
        className="w-full pl-11 pr-4 py-3 bg-white rounded-2xl border border-line text-sm text-ink outline-none focus:border-emerald-500 shadow-sm transition-colors"
      />
    </div>

    {completeError && (
      <div className="rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold px-4 py-3">
        {completeError}
      </div>
    )}

    {/* Danh sách đơn hàng */}
    {isLoading ? (
      <div className="space-y-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="bg-white rounded-3xl p-6 border border-line space-y-4">
            <Skeleton className="h-6 w-1/3" />
            <Skeleton className="h-16 w-full rounded-2xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </div>
        ))}
      </div>
    ) : displayItems.length === 0 ? (
      <div className="bg-white rounded-3xl border border-line p-12 text-center shadow-sm">
        <div className="w-16 h-16 bg-neutral-100 rounded-2xl flex items-center justify-center mx-auto mb-4 text-ink-muted">
          <Package size={32} />
        </div>
        <h3 className="text-lg font-bold text-ink mb-1">Chưa có đơn hàng nào</h3>
        <p className="text-sm text-ink-muted mb-6">
          {searchKeyword
            ? activeHasMore
              ? 'Chưa thấy đơn khớp từ khóa trong các đơn vừa tải. Hãy tải thêm đơn cũ hơn bên dưới.'
              : 'Không tìm thấy đơn hàng nào phù hợp với từ khóa.'
            : 'Bạn chưa có đơn hàng nào trong mục này.'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {searchKeyword && activeHasMore && (
            <Button
              variant="secondary"
              onClick={handleLoadMore}
              disabled={isLoadingMore}
              className="rounded-xl px-5 py-2.5 gap-1.5"
            >
              {isLoadingMore ? <Loader2 size={15} className="animate-spin" /> : <ChevronDown size={15} />}
              <span>{isLoadingMore ? 'Đang tải...' : 'Tải thêm đơn cũ hơn'}</span>
            </Button>
          )}
          <Button
            variant="primary"
            onClick={() => navigate('/nong-san-tuoi')}
            className="rounded-xl px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            Khám phá nông sản ngay
          </Button>
        </div>
      </div>
    ) : (
      <div className="space-y-4">
        {displayItems.map((item) => {
          // Render Batch Card nếu là đợt checkout nhiều shop chưa thanh toán
          if (item.kind === 'batch') {
            return (
              <BatchCheckoutGroupCard
                key={`batch-${item.batchId}`}
                batchId={item.batchId}
                orders={item.orders}
                onResumePayment={handleResumeBatchPayment}
                onCancelBatch={handleOpenCancelBatchModal}
                onCancelSingleOrder={handleOpenCancelModal}
                isResuming={isLoadingResumeOptions}
                isCancelling={isCancellingBatch}
              />
            )
          }

          if (item.kind === 'pre') {
            return (
              <PreOrderCard
                key={`pre-${item.preOrder.preOrderId}`}
                p={item.preOrder}
                onCancel={handleCancelPreOrder}
                cancelling={cancellingPreOrderId === item.preOrder.preOrderId}
                onChanged={(msg) => {
                  globalShowAlert(msg, 'Thông báo', 'success')
                  fetchOrders()
                }}
              />
            )
          }

          // Render Card đơn hàng đơn lẻ
          const order = item.order
          const orderId = order.orderId || order.id || 0
          const isUnpaid =
            order.status === 'AWAITING_PAYMENT' ||
            (order.status === 'PENDING' && order.paymentMethod?.toUpperCase() === 'PAYOS')

          return (
            <div
              key={`single-${orderId}`}
              className={`bg-white rounded-3xl border transition-all overflow-hidden ${isUnpaid
                ? 'border-amber-300 shadow-md ring-1 ring-amber-200'
                : 'border-line hover:border-neutral-300 shadow-sm'
                }`}
            >
              {/* Header đơn: Shop & Trạng thái */}
              <div className="px-6 py-4 bg-neutral-50/70 border-b border-line flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-white border border-line flex items-center justify-center text-emerald-700">
                    <Store size={16} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <Link
                        to={order.shopId ? `/cua-hang/${order.shopId}` : '#'}
                        className="font-bold text-ink text-sm hover:text-emerald-700 hover:underline flex items-center gap-1"
                      >
                        {order.shopName || 'Nhà vườn'}
                        <ChevronRight size={14} className="text-ink-muted" />
                      </Link>
                      {order.batchId && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-violet-100 text-violet-700 border border-violet-200">
                          Đợt mua #{order.batchId}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-ink-muted">
                      Mã đơn: <span className="font-mono font-semibold text-ink">#{orderId}</span>
                      {order.createdAt && ` · ${new Date(order.createdAt).toLocaleString('vi-VN')}`}
                    </span>
                  </div>
                </div>

                {/* Status Badge */}
                <div className="flex items-center gap-2">
                  <OrderStatusBadge status={order.status} paymentMethod={order.paymentMethod} />
                </div>
              </div>

              {/* Danh sách items */}
              <div className="p-6 divide-line/60 divide-y">
                {order.items && order.items.length > 0 ? (
                  order.items.map((it, idx) => {
                    const name = it.productName || it.itemName || it.mysteryBoxType || 'Sản phẩm nông sản'
                    return (
                      <div key={idx} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => handleProductClick(it, order.shopId)}
                          className="flex items-center gap-4 flex-1 min-w-0 group cursor-pointer select-none"
                          title="Nhấn để xem chi tiết sản phẩm"
                        >
                          <img
                            src={it.imageUrl || '/images/default-produce.png'}
                            alt={name}
                            className="w-16 h-16 rounded-xl object-cover border border-line shrink-0 bg-neutral-50 transition-all duration-200 group-hover:scale-105 group-hover:border-emerald-400 group-hover:shadow-xs"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h4 className="font-semibold text-sm text-ink truncate group-hover:text-emerald-700 transition-colors">
                                {name}
                              </h4>
                              <span className="text-[10px] text-emerald-600 opacity-0 group-hover:opacity-100 transition-opacity font-semibold shrink-0">
                                Xem chi tiết &rarr;
                              </span>
                            </div>
                            <p className="text-xs text-ink-muted mt-0.5">
                              Số lượng: <span className="font-bold text-ink">{it.quantity}</span>
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0 flex flex-col items-end gap-1.5">
                          <p className="text-sm font-bold text-emerald-700 whitespace-nowrap shrink-0">
                            {Number(it.unitPrice || 0).toLocaleString('vi-VN')}&nbsp;đ
                          </p>
                          {(order.status === 'DELIVERED' ||
                            order.status === 'COMPLETED' ||
                            order.status === 'REFUND_REQUESTED' ||
                            (order.status === 'REFUNDED' && Boolean(order.deliveredAt))) && (
                              <div className="flex items-center gap-1.5 flex-wrap justify-end">
                                {it.isRequestedReturn ? (
                                  <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                                    ↺ Đang yêu cầu trả hàng
                                  </span>
                                ) : (
                                  order.status !== 'REFUNDED' && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setReturnModalItem(it)
                                        setReturnModalOrderId(orderId)
                                        setIsReturnModalOpen(true)
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-stone-600 hover:text-stone-900 bg-stone-100 hover:bg-stone-200 rounded-xl transition-colors cursor-pointer"
                                    >
                                      <RotateCcw size={11} />
                                      <span>Trả hàng</span>
                                    </button>
                                  )
                                )}

                                {it.isReviewed ? (
                                  (() => {
                                    const myReview = it.orderDetailId ? myReviewsMap[it.orderDetailId] : undefined
                                    if (!myReview) {
                                      return (
                                        <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                                          ✓ Đã đánh giá
                                        </span>
                                      )
                                    }
                                    return (
                                      <button
                                        type="button"
                                        onClick={() => setViewingReview({ item: it, review: myReview })}
                                        className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 rounded-full border border-emerald-200 transition-colors cursor-pointer"
                                        title="Xem đánh giá và phản hồi từ nhà vườn"
                                      >
                                        <span>✓ Đã đánh giá</span>
                                        {myReview.replyFromShop && (
                                          <span className="inline-flex items-center gap-0.5 text-emerald-800 font-extrabold">
                                            · <MessageSquare size={11} /> Có phản hồi
                                          </span>
                                        )}
                                      </button>
                                    )
                                  })()
                                ) : (
                                  !it.isRequestedReturn && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setReviewModalItem(it)
                                        setReviewModalOrderId(orderId)
                                        setIsReviewModalOpen(true)
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white rounded-xl shadow-xs transition-colors cursor-pointer"
                                    >
                                      <Star size={12} className="fill-white" />
                                      <span>Đánh giá</span>
                                    </button>
                                  )
                                )}
                              </div>
                            )}
                        </div>
                      </div>
                    )
                  })) : (
                  <div className="py-2 text-xs text-ink-muted italic">
                    Chi tiết sản phẩm đang được cập nhật
                  </div>
                )}
              </div>

              {/* Footer đơn: Tổng tiền & Nút hành động */}
              <div className="px-6 py-4 bg-neutral-50/40 border-t border-line flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-4 text-xs text-ink-muted">
                  <div>
                    Phương thức: <span className="font-bold text-ink">
                      {order.paymentMethod === 'WALLET'
                        ? 'Ví CapNong'
                        : order.paymentMethod === 'PAYOS'
                          ? 'Chuyển khoản PayOS'
                          : 'Thanh toán khi nhận hàng (COD)'}
                    </span>
                  </div>
                  {order.shippingFee !== undefined && (
                    <div className="whitespace-nowrap">
                      Phí ship: <span className="font-bold text-ink whitespace-nowrap shrink-0">{Number(order.shippingFee).toLocaleString('vi-VN')}&nbsp;đ</span>
                    </div>
                  )}
                  <div className="text-sm whitespace-nowrap flex items-center gap-1">
                    <span>Tổng thanh toán:</span>{' '}
                    <span className="font-black text-emerald-700 text-base whitespace-nowrap shrink-0">
                      {Number(order.totalAmount || 0).toLocaleString('vi-VN')}&nbsp;đ
                    </span>
                  </div>
                </div>

                {/* Nút hành động theo trạng thái */}
                <div className="flex items-center gap-2 justify-end flex-wrap">
                  {/* Chờ thanh toán PayOS -> Nút THANH TOÁN NGAY */}
                  {isUnpaid && (
                    <Button
                      variant="primary"
                      onClick={() => handlePayNow(order)}
                      disabled={payingOrderId === orderId}
                      className="gap-1.5 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-xl shadow-md shadow-amber-500/20"
                    >
                      <CreditCard size={14} />
                      {payingOrderId === orderId ? 'Đang mở QR...' : 'Thanh toán ngay'}
                    </Button>
                  )}

                  {/* Cho phép hủy đơn nếu chưa thanh toán hoặc đang PENDING */}
                  {(order.status === 'AWAITING_PAYMENT' || order.status === 'PENDING') && (
                    <Button
                      variant="secondary"
                      onClick={() => handleOpenCancelModal(order)}
                      disabled={cancellingOrderId === orderId}
                      className="gap-1 px-3 py-2 text-xs rounded-xl text-rose-600 hover:bg-rose-50 border-rose-200 cursor-pointer"
                    >
                      <XCircle size={14} />
                      {cancellingOrderId === orderId ? 'Đang hủy...' : 'Hủy đơn'}
                    </Button>
                  )}

                  {/* Đã giao -> Buyer xác nhận ĐÃ NHẬN HÀNG (chia tiền vào ví) */}
                  {order.status === 'DELIVERED' && (
                    <Button
                      variant="primary"
                      onClick={() => handleCompleteOrder(order)}
                      disabled={completingOrderId === orderId}
                      className="gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-600/20"
                    >
                      <PackageCheck size={14} />
                      {completingOrderId === orderId ? 'Đang xác nhận...' : 'Đã nhận hàng'}
                    </Button>
                  )}

                  {/* Đang vận chuyển -> Nút THEO DÕI LỘ TRÌNH (GOOGLE MAPS) */}
                  {(order.status === 'SHIPPING' || order.status === 'PICKED_UP' || order.status === 'READY') && (
                    <Button
                      variant="primary"
                      onClick={() => setTrackingModalOrder(order)}
                      className="gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-md shadow-blue-600/20"
                    >
                      <Navigation size={14} />
                      Theo dõi lộ trình (Map)
                    </Button>
                  )}

                  {/* Xem chi tiết kết quả */}
                  <button
                    type="button"
                    onClick={() => setSelectedDetailOrderId(orderId)}
                    className="px-3 py-2 text-xs font-semibold rounded-xl text-ink-muted hover:text-ink hover:bg-neutral-100 transition-colors cursor-pointer"
                  >
                    Chi tiết
                  </button>
                </div>
              </div>
            </div>
          )
        })}

        {/* Phân trang tải thêm lũy tiến */}
        <div className="pt-2 flex flex-col items-center gap-2">
          <p className="text-xs text-ink-muted font-medium">
            {currentTab === 'CAMPAIGN' || orderTypeFilter === 'CAMPAIGN'
              ? `Đang hiển thị ${filteredPreOrders.length}${!searchKeyword && preTotal > filteredPreOrders.length ? ` / ${preTotal}` : ''} đơn chiến dịch`
              : orderTypeFilter === 'NORMAL'
                ? `Đang hiển thị ${filteredOrders.length}${!searchKeyword && normalTotal > filteredOrders.length ? ` / ${normalTotal}` : ''} đơn hàng`
                : `Đang hiển thị ${orders.length + preOrders.length}${!searchKeyword && currentTab === 'ALL' && normalTotal + preTotal > orders.length + preOrders.length ? ` / ${normalTotal + preTotal}` : ''} đơn đã tải`}
          </p>

          {activeHasMore && (
            <button
              type="button"
              onClick={handleLoadMore}
              disabled={isLoadingMore}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-white border border-line hover:border-emerald-500 hover:bg-emerald-50/50 text-xs font-bold text-ink shadow-2xs transition-all cursor-pointer disabled:opacity-50"
            >
              {isLoadingMore ? <Loader2 size={15} className="animate-spin text-emerald-700" /> : <ChevronDown size={15} className="text-emerald-700" />}
              <span>{isLoadingMore ? 'Đang tải thêm đơn...' : 'Xem thêm đơn hàng cũ hơn'}</span>
            </button>
          )}
        </div>
      </div>
    )}

    {/* Modal Lựa chọn thanh toán Checkout (Ảnh 2) */}
    <ResumePaymentModal
      isOpen={isResumeModalOpen}
      options={resumeOptions}
      onClose={() => setIsResumeModalOpen(false)}
      onSelectPayment={(paymentRes) => {
        setIsResumeModalOpen(false)
        setQrModalData(paymentRes)
        setIsQrModalOpen(true)
      }}
    />

    {/* Modal QR VietQR (Sau khi chọn thanh toán đơn lẻ hoặc toàn bộ) */}
    {qrModalData && (
      <PaymentQrModal
        isOpen={isQrModalOpen}
        onClose={() => setIsQrModalOpen(false)}
        onConfirmed={handleQrConfirmed}
        qrCodeUrl={qrModalData.qrCodeUrl}
        checkoutUrl={qrModalData.checkoutUrl}
        amount={qrModalData.amount}
        orderCode={qrModalData.payosOrderCode}
      />
    )}

    {/* Modal Theo Dõi Vị Trí Shipper Trên Google Maps (Đơn thường) */}
    {trackingModalOrder && (
      <GoogleMapTrackingModal
        orderId={trackingModalOrder.orderId ?? trackingModalOrder.id ?? 0}
        orderCode={`#${trackingModalOrder.orderId ?? trackingModalOrder.id ?? ''}`}
        role="BUYER"
        initialShopLat={trackingModalOrder.shopLatitude ?? undefined}
        initialShopLng={trackingModalOrder.shopLongitude ?? undefined}
        initialDestLat={trackingModalOrder.shippingLatitude ?? undefined}
        initialDestLng={trackingModalOrder.shippingLongitude ?? undefined}
        onClose={() => setTrackingModalOrder(null)}
      />
    )}

    {/* Modal Chi Tiết Đơn Hàng Chuẩn TMĐT (100% Real API, Không Mock Data) */}
    <BuyerOrderDetailModal
      isOpen={selectedDetailOrderId !== null}
      orderId={selectedDetailOrderId}
      onClose={() => {
        setSelectedDetailOrderId(null)
        if (searchParams.has('orderId')) {
          setSearchParams(
            (prev) => {
              const next = new URLSearchParams(prev)
              next.delete('orderId')
              return next
            },
            { replace: true },
          )
        }
      }}
      onPayNow={(ord) => handlePayNow(ord)}
      onCancelOrder={(ord) => handleOpenCancelModal(ord)}
      onCompleteOrder={(ord) => handleCompleteOrder(ord)}
      onReviewItem={(it, ordId) => {
        setReviewModalItem(it)
        setReviewModalOrderId(ordId)
        setIsReviewModalOpen(true)
      }}
      onReturnItem={(it, ordId) => {
        setReturnModalItem(it)
        setReturnModalOrderId(ordId)
        setIsReturnModalOpen(true)
      }}
    />

    {/* Modal Xác Nhận Hủy Đơn Hàng (Đơn lẻ & Toàn bộ Checkout) */}
    <CancelOrderModal
      isOpen={cancelModalState.isOpen}
      order={cancelModalState.order}
      batchOrders={cancelModalState.batchOrders}
      isCancelling={cancellingOrderId !== null || isCancellingBatch}
      errorMessage={cancelModalState.errorMessage}
      onClose={() => {
        if (cancellingOrderId === null && !isCancellingBatch) {
          setCancelModalState({
            isOpen: false,
            order: null,
            batchOrders: null,
            errorMessage: null,
          })
        }
      }}
      onConfirm={handleConfirmCancelOrder}
    />

    {/* Modal Đánh giá sản phẩm */}
    <ReviewModal
      isOpen={isReviewModalOpen}
      item={reviewModalItem}
      orderId={reviewModalOrderId ?? undefined}
      onClose={() => {
        setIsReviewModalOpen(false)
        setReviewModalItem(null)
        setReviewModalOrderId(null)
      }}
      onSuccess={() => {
        fetchOrders()
      }}
    />

    {/* Modal Xem lại đánh giá & Phản hồi từ Nhà vườn */}
    {viewingReview && (
      <Modal
        title="Đánh giá của bạn"
        onClose={() => setViewingReview(null)}
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-neutral-50 border border-line">
            {viewingReview.item.imageUrl && (
              <img
                src={viewingReview.item.imageUrl}
                alt={viewingReview.item.itemName || viewingReview.item.productName || 'Sản phẩm'}
                className="w-12 h-12 rounded-xl object-cover shrink-0 border border-line"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-ink truncate">
                {viewingReview.item.itemName || viewingReview.item.productName || viewingReview.item.mysteryBoxType || 'Sản phẩm'}
              </p>
              <div className="flex items-center gap-1 mt-1">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star
                    key={s}
                    size={14}
                    className={
                      s <= Number(viewingReview.review.ratingStar || 0)
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-stone-300'
                    }
                  />
                ))}
                <span className="text-xs font-bold text-stone-600 ml-1">
                  {viewingReview.review.ratingStar}/5
                </span>
              </div>
            </div>
          </div>

          {viewingReview.review.comment && (
            <div className="text-sm text-ink whitespace-pre-line bg-white p-3.5 rounded-2xl border border-line">
              {viewingReview.review.comment}
            </div>
          )}

          {((viewingReview.review.imageUrls && viewingReview.review.imageUrls.length > 0) ||
            viewingReview.review.evidence) && (
              <div className="flex flex-wrap gap-2">
                {(viewingReview.review.imageUrls?.length
                  ? viewingReview.review.imageUrls
                  : viewingReview.review.evidence
                    ? [viewingReview.review.evidence]
                    : []
                ).map((url, idx) => (
                  <img
                    key={idx}
                    src={url}
                    alt={`Ảnh đánh giá ${idx + 1}`}
                    className="w-20 h-20 rounded-xl object-cover border border-line"
                  />
                ))}
              </div>
            )}

          {viewingReview.review.replyFromShop ? (
            <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-800">
                <Store size={14} />
                <span>Phản hồi từ Nhà vườn</span>
              </div>
              <p className="text-sm text-emerald-950 whitespace-pre-line">
                {viewingReview.review.replyFromShop}
              </p>
            </div>
          ) : (
            <p className="text-xs text-stone-500 italic px-1">
              Nhà vườn chưa phản hồi đánh giá này.
            </p>
          )}
        </div>
      </Modal>
    )}

    {/* Modal Yêu cầu Trả hàng / Hoàn tiền */}
    <ReturnRequestModal
      isOpen={isReturnModalOpen}
      item={returnModalItem}
      orderId={returnModalOrderId ?? 0}
      onClose={() => {
        setIsReturnModalOpen(false)
        setReturnModalItem(null)
        setReturnModalOrderId(null)
      }}
      onSuccess={() => {
        fetchOrders()
      }}
    />
  </div>
)
}
