import { useCallback, useEffect, useMemo } from 'react'
import { useNotificationStore } from '@/stores'
import type { NotificationItem } from '@/services/notification.types'

export type CampaignAlertSection = 'truck' | 'hub' | 'farms' | 'orders' | 'claims'

export interface CampaignAlertSummary {
  total: number
  truck: number
  hub: number
  farms: number
  orders: number
  claims: number
  /** Nhãn ngắn gọn để hiện ở danh sách chiến dịch (vd. "1 báo thiếu", "1 sự cố hub") */
  tags: string[]
}

const CAMPAIGN_TYPES = new Set(['HUB_TRIP', 'CAMPAIGN_ISSUE'])
const TRIP_SCOPED_TYPES = new Set([
  'HUB_TRIP_ARRIVED_SITE',
  'HUB_TRIP_IN_TRANSIT',
  'HUB_TRIP_NEXT_LEG',
  'HUB_TRIP_ARRIVED_HUB',
])

function isCampaignAlert(n: NotificationItem): boolean {
  if (n.isRead || n.referenceId == null) return false
  const upperType = (n.type ?? '').toUpperCase()
  // Các thông báo gắn referenceId = tripId không gom theo campaignId
  if (TRIP_SCOPED_TYPES.has(upperType)) return false
  const t = (n.title ?? '').toLowerCase()
  // "Hàng tới hub, chờ xác nhận" đã có badge riêng ở mục Điểm trung chuyển (Hub), không đếm trùng vào Chiến dịch
  if (t.includes('hàng tới hub')) return false
  if (upperType && CAMPAIGN_TYPES.has(upperType)) return true
  return (
    t.includes('chiến dịch') ||
    t.includes('điểm tập kết') ||
    t.includes('chuyến xe') ||
    t.includes('tại hub') ||
    t.includes('ra hub')
  )
}

export function classifyCampaignAlert(n: NotificationItem): CampaignAlertSection {
  const type = (n.type ?? '').toUpperCase()
  const t = (n.title ?? '').toLowerCase()

  if (type === 'CAMPAIGN_ISSUE' || t.includes('hàng tới hub') || t.includes('tại hub') || t.includes('giao thất bại')) {
    return 'hub'
  }
  if (type === 'HUB_TRIP' || t.includes('điểm tập kết') || t.includes('chuyến') || t.includes('xe chở hàng') || t.includes('tài xế')) {
    return 'truck'
  }
  if (t.includes('báo hư') || t.includes('dập nát')) {
    return 'claims'
  }
  if (t.includes('nhà vườn') || t.includes('đăng ký') || t.includes('bổ sung') || t.includes('cân hàng')) {
    return 'farms'
  }
  return 'orders'
}

/**
 * Đếm thông báo chưa đọc liên quan tới từng chiến dịch và từng mục bên trong chiến dịch
 * (Kêu gọi xe / Thiếu hàng, Giao tại hub, Nhà vườn, Đơn hàng, Báo hư).
 * Khi Admin bấm mở mục tương ứng để đọc/xử lý, hệ thống tự đánh dấu đã đọc để badge biến mất.
 */
export function useCampaignAlertBadges() {
  const notifications = useNotificationStore((s) => s.notifications)
  const hasFetched = useNotificationStore((s) => s.hasFetched)
  const fetchNotifications = useNotificationStore((s) => s.fetchNotifications)
  const markAsRead = useNotificationStore((s) => s.markAsRead)

  useEffect(() => {
    if (!hasFetched) {
      void fetchNotifications()
    }
  }, [hasFetched, fetchNotifications])

  const unreadAlerts = useMemo(() => notifications.filter(isCampaignAlert), [notifications])

  const byCampaign = useMemo(() => {
    const map: Record<number, CampaignAlertSummary> = {}
    const shortageByCamp: Record<number, number> = {}
    const hubIssueByCamp: Record<number, number> = {}

    for (const n of unreadAlerts) {
      const cid = n.referenceId as number
      if (!map[cid]) {
        map[cid] = { total: 0, truck: 0, hub: 0, farms: 0, orders: 0, claims: 0, tags: [] }
      }
      const sec = classifyCampaignAlert(n)
      map[cid].total += 1
      map[cid][sec] += 1
      const t = (n.title ?? '').toLowerCase()
      if (t.includes('thiếu hàng')) shortageByCamp[cid] = (shortageByCamp[cid] ?? 0) + 1
      if (t.includes('không hợp lệ') || t.includes('hư')) hubIssueByCamp[cid] = (hubIssueByCamp[cid] ?? 0) + 1
    }

    for (const cidStr of Object.keys(map)) {
      const cid = Number(cidStr)
      const entry = map[cid]
      const tags: string[] = []
      if (shortageByCamp[cid]) tags.push(`${shortageByCamp[cid]} báo thiếu`)
      else if (entry.truck > 0) tags.push(`${entry.truck} tin xe`)
      if (hubIssueByCamp[cid]) tags.push(`${hubIssueByCamp[cid]} lỗi tại hub`)
      else if (entry.hub > 0) tags.push(`${entry.hub} tin hub`)
      if (entry.farms > 0) tags.push(`${entry.farms} nhà vườn`)
      if (entry.orders > 0) tags.push(`${entry.orders} đơn mới`)
      entry.tags = tags
    }

    return map
  }, [unreadAlerts])

  const markSectionRead = useCallback(
    (campaignId: number, section: CampaignAlertSection) => {
      const targets = unreadAlerts.filter(
        (n) => n.referenceId === campaignId && classifyCampaignAlert(n) === section,
      )
      for (const n of targets) {
        void markAsRead(n.id)
      }
    },
    [unreadAlerts, markAsRead],
  )

  return {
    totalUnread: unreadAlerts.length,
    byCampaign,
    markSectionRead,
  }
}
