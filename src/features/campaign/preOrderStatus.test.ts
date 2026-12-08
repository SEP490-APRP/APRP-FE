import { describe, expect, it } from 'vitest'
import type { PreOrderResponse } from '@/services'
import { buildPreOrderTimeline, formatHubName, matchesPreOrderTab, resolvePreOrderDisplay } from './preOrderStatus'

function baseOrder(overrides: Partial<PreOrderResponse> = {}): PreOrderResponse {
  return {
    preOrderId: 1,
    code: 'TEST-01',
    campaignId: 10,
    campaignTitle: 'Giải cứu xoài',
    campaignStatus: 'FULFILLING',
    crateSize: 'KG_50',
    crateKg: 50,
    crateQuantity: 3,
    totalKg: 150,
    unitPrice: 22000,
    totalAmount: 3300000,
    depositAmount: 990000,
    remainingAmount: 2310000,
    fulfillmentMethod: 'DELIVERY',
    collectionSiteName: 'Điểm tập kết Thủ Đức',
    hubName: 'Hub Thủ Đức',
    status: 'READY',
    ...overrides,
  }
}

describe('formatHubName', () => {
  it('không lặp chữ Hub khi tên đã có tiền tố Hub', () => {
    expect(formatHubName('Hub Thủ Đức')).toBe('Hub Thủ Đức')
    expect(formatHubName('Thủ Đức')).toBe('Hub Thủ Đức')
    expect(formatHubName(null)).toBe('Hub khu vực')
  })
})

describe('resolvePreOrderDisplay - DELIVERY (13 trạng thái)', () => {
  it('1. PENDING -> Chờ thanh toán cọc, ẩn stepper', () => {
    const res = resolvePreOrderDisplay(baseOrder({ status: 'PENDING' }))
    expect(res.code).toBe('AWAITING_DEPOSIT')
    expect(res.stepIndex).toBe(-1)
  })

  it('2-3. DEPOSIT_PAID theo campaignStatus ACTIVE vs FULFILLING', () => {
    expect(resolvePreOrderDisplay(baseOrder({ status: 'DEPOSIT_PAID', campaignStatus: 'ACTIVE' })).code).toBe('DEPOSIT_COLLECTING')
    expect(resolvePreOrderDisplay(baseOrder({ status: 'DEPOSIT_PAID', campaignStatus: 'FULFILLING' })).code).toBe('HARVESTING')
  })

  it('4. PROCESSING -> Đã đóng gói', () => {
    const res = resolvePreOrderDisplay(baseOrder({ status: 'PROCESSING' }))
    expect(res.code).toBe('PACKED')
    expect(res.stepIndex).toBe(1)
  })

  it('5. READY + AT_SITE -> Chờ xe tại điểm tập kết, KHÔNG nói hàng tại Hub', () => {
    const res = resolvePreOrderDisplay(baseOrder({ status: 'READY', hubStage: 'AT_SITE' }))
    expect(res.code).toBe('WAITING_TRUCK')
    expect(res.badgeLabel).toBe('Chờ xe tại điểm tập kết')
    expect(res.calloutTitle).not.toContain('Hàng đã tới')
    expect(res.calloutTitle).not.toContain('Hub Hub')
    expect(res.stepIndex).toBe(1)
  })

  it('6. READY + ON_THE_WAY -> Đang giao tới Hub', () => {
    const res = resolvePreOrderDisplay(baseOrder({ status: 'READY', hubStage: 'ON_THE_WAY' }))
    expect(res.code).toBe('IN_TRANSIT_TO_HUB')
    expect(res.stepIndex).toBe(2)
  })

  it('7-8. READY + AT_HUB chưa kiểm nhận (bình thường vs có sự cố)', () => {
    expect(resolvePreOrderDisplay(baseOrder({ status: 'READY', hubStage: 'AT_HUB', hubReceivedAt: null })).code).toBe('AT_HUB_CHECKING')
    expect(resolvePreOrderDisplay(baseOrder({ status: 'READY', hubStage: 'AT_HUB', hubReceivedAt: null, hubIssueCrates: 1 })).code).toBe('AT_HUB_ISSUE')
    expect(resolvePreOrderDisplay(baseOrder({ status: 'READY', hubStage: 'AT_HUB', hubReceivedAt: null, hubIssueCrates: null, hubIssueNote: 'Shipper báo thiếu' })).code).toBe('AT_HUB_ISSUE')
    expect(resolvePreOrderDisplay(baseOrder({ fulfillmentMethod: 'PICKUP', status: 'READY' })).code).toBe('PICKUP_READY')
  })

  it('9-10. READY + đã kiểm nhận tại Hub (chờ shipper vs đã có shipper)', () => {
    expect(resolvePreOrderDisplay(baseOrder({ status: 'READY', hubStage: 'AT_HUB', hubReceivedAt: '2026-12-08T10:00:00' })).code).toBe('WAITING_SHIPPER')
    expect(resolvePreOrderDisplay(baseOrder({
      status: 'READY',
      hubStage: 'AT_HUB',
      hubReceivedAt: '2026-12-08T10:00:00',
      shipperId: 9,
      shipperName: 'Anh Tuấn',
    })).code).toBe('SHIPPER_ASSIGNED')
  })

  it('11. SHIPPING & legacy READY + pickedUpAt -> Đang giao tới bạn (step 4)', () => {
    expect(resolvePreOrderDisplay(baseOrder({ status: 'SHIPPING', shipperName: 'Anh Tuấn' })).stepIndex).toBe(4)
    expect(resolvePreOrderDisplay(baseOrder({ status: 'READY', pickedUpAt: '2026-12-08T11:00:00' })).stepIndex).toBe(4)
  })

  it('12-13. DELIVERED / FAILED / CANCELLED', () => {
    expect(resolvePreOrderDisplay(baseOrder({ status: 'DELIVERED' })).stepIndex).toBe(5)
    expect(resolvePreOrderDisplay(baseOrder({ status: 'FAILED' })).code).toBe('FAILED')
    expect(resolvePreOrderDisplay(baseOrder({ status: 'CANCELLED' })).code).toBe('CANCELLED')
  })
})

describe('resolvePreOrderDisplay - PICKUP & helpers', () => {
  it('PICKUP dùng stepper 3 bước và trạng thái Sẵn sàng lấy', () => {
    const res = resolvePreOrderDisplay(baseOrder({ fulfillmentMethod: 'PICKUP', status: 'PROCESSING' }))
    expect(res.code).toBe('PICKUP_READY')
    expect(res.steps).toHaveLength(3)
    expect(res.stepIndex).toBe(1)
  })

  it('buildPreOrderTimeline sắp xếp đầy đủ mốc thời gian không có bản đồ', () => {
    const tl = buildPreOrderTimeline(baseOrder({
      depositPaidAt: '2026-12-06T09:00:00',
      packedAt: '2026-12-07T08:00:00',
      tripStartedAt: '2026-12-08T07:00:00',
      hubArrivedAt: '2026-12-08T08:00:00',
    }))
    expect(tl.map((x) => x.key)).toEqual(['hub-arrived', 'trip-started', 'packed', 'deposit'])
  })

  it('matchesPreOrderTab lọc đúng tab REFUND khi có hoàn cọc/báo hư hoặc huỷ chiến dịch', () => {
    expect(matchesPreOrderTab(baseOrder({ status: 'DELIVERED', damageClaimStatus: 'APPROVED' }), 'REFUND')).toBe(true)
    expect(matchesPreOrderTab(baseOrder({ status: 'READY', shortfallRefundAmount: 50000 }), 'REFUND')).toBe(true)
    expect(matchesPreOrderTab(baseOrder({ status: 'CANCELLED', depositStatus: 'REFUNDED' }), 'REFUND')).toBe(true)
    expect(matchesPreOrderTab(baseOrder({ status: 'READY' }), 'REFUND')).toBe(false)
  })

  it('buildPreOrderTimeline ghi nhận mốc giao thất bại khi status = FAILED', () => {
    const tl = buildPreOrderTimeline(baseOrder({ status: 'FAILED', failReason: 'Khách hẹn lại' }))
    expect(tl[0].key).toBe('failed')
    expect(tl[0].desc).toContain('Khách hẹn lại')
  })
})
