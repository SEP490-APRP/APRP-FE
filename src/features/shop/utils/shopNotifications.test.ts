import { describe, expect, it } from 'vitest'
import { classifyShopNotification } from './shopNotifications'

describe('classifyShopNotification', () => {
  it('classifies RETURN_REQUEST as DISPUTE using returnId without falling back to "Đóng gói đơn #1"', () => {
    const res = classifyShopNotification({
      type: 'RETURN_REQUEST',
      referenceId: 1,
      title: 'Yêu cầu hoàn trả sản phẩm mới',
      message:
        'Khách hàng Ngô Gia Sang đã yêu cầu hoàn trả cho sản phẩm "Combo Cà Rốt Ép & Rau Dền Bữa Phụ" trong đơn hàng #11.',
    })

    expect(res.category).toBe('RETURNS')
    expect(res.action?.type).toBe('DISPUTE')
    expect(res.action?.returnId).toBe('1')
    expect(res.action?.orderId).toBe('11')
    expect(res.action?.label).toBe('Xem hoàn trả #1 (Đơn #11)')
    expect(res.action?.openPrep).toBeUndefined()
    expect(res.shopUrl).toBe('/shop?tab=disputes&returnId=1&orderId=11')
  })

  it('classifies DISPATCH_TIMEOUT ("Chưa có tài xế nhận đơn") to open Order detail modal, not pack order', () => {
    const res = classifyShopNotification({
      type: 'DISPATCH_TIMEOUT',
      referenceId: 15,
      title: 'Chưa có tài xế nhận đơn',
      message: 'Đơn #15 đã sẵn sàng hơn 15 phút nhưng chưa có tài xế nhận. Hệ thống vẫn tiếp tục tìm tài xế.',
    })

    expect(res.category).toBe('ORDERS')
    expect(res.action?.type).toBe('ORDER')
    expect(res.action?.orderId).toBe('15')
    expect(res.action?.openPrep).toBe(false)
    expect(res.action?.openOrderDetail).toBe(true)
    expect(res.action?.label).toBe('Xem chi tiết đơn #15')
    expect(res.shopUrl).toBe('/shop?tab=orders&orderId=15')
  })

  it('classifies delivered order update to open Order detail modal directly', () => {
    const res = classifyShopNotification({
      type: 'ORDER_STATUS',
      referenceId: 11,
      title: 'Cập nhật đơn hàng',
      message: 'Đơn #11 đã giao thành công cho khách.',
    })

    expect(res.category).toBe('ORDERS')
    expect(res.action?.type).toBe('ORDER')
    expect(res.action?.openPrep).toBe(false)
    expect(res.action?.openOrderDetail).toBe(true)
    expect(res.action?.label).toBe('Xem chi tiết đơn #11')
    expect(res.shopUrl).toBe('/shop?tab=orders&orderId=11')
  })

  it('classifies new pending order notification as packing step', () => {
    const res = classifyShopNotification({
      type: 'NEW_ORDER_OFFER',
      referenceId: 25,
      title: 'Bạn có đơn hàng mới!',
      message: 'Đơn hàng #25 đã được đặt và đang chờ xác nhận.',
    })

    expect(res.category).toBe('ORDERS')
    expect(res.action?.type).toBe('ORDER')
    expect(res.action?.openPrep).toBe(true)
    expect(res.action?.orderId).toBe('25')
    expect(res.action?.label).toBe('Đóng gói đơn #25')
    expect(res.shopUrl).toBe('/shop?tab=orders&action=prep&orderId=25')
  })

  it('classifies failed-delivery return-to-shop on Orders tab (confirm return inventory)', () => {
    const res = classifyShopNotification({
      type: null,
      referenceId: 19,
      title: 'Tài xế đã trả hàng hoàn về vườn',
      message: 'Tài xế đã bàn giao hàng hoàn đơn #19. Vui lòng kiểm tra và xác nhận đã nhận lại hàng.',
    })

    expect(res.category).toBe('ORDERS')
    expect(res.action?.type).toBe('ORDER')
    expect(res.action?.orderId).toBe('19')
    expect(res.action?.openPrep).toBe(false)
    expect(res.action?.openOrderDetail).toBe(true)
    expect(res.action?.label).toBe('Xem & Xác nhận hoàn #19')
  })

  it('classifies completed order settlement notification to open Order detail modal', () => {
    const res = classifyShopNotification({
      type: null,
      referenceId: 11,
      title: 'Đơn hàng hoàn tất',
      message: 'Đơn hàng #11 đã hoàn tất. Tiền bán hàng đã được cộng vào ví của bạn.',
    })

    expect(res.category).toBe('ORDERS')
    expect(res.action?.type).toBe('ORDER')
    expect(res.action?.orderId).toBe('11')
    expect(res.action?.openOrderDetail).toBe(true)
    expect(res.shopUrl).toBe('/shop?tab=orders&orderId=11')
  })

  it('classifies withdrawal payout notification as WALLET', () => {
    const res = classifyShopNotification({
      type: null,
      referenceId: 5,
      title: 'Đã chuyển khoản lệnh rút #5',
      message: 'Kế toán đã chuyển khoản 500.000đ vào tài khoản Vietcombank.',
    })

    expect(res.category).toBe('WALLET')
    expect(res.action?.type).toBe('WALLET')
    expect(res.shopUrl).toBe('/shop?tab=wallet')
  })

  it('classifies product rejection with quoted product name', () => {
    const res = classifyShopNotification({
      type: 'PRODUCT_REJECTED',
      referenceId: 9,
      title: 'Sản phẩm bị từ chối',
      message: 'Sản phẩm "Cà chua bi hữu cơ" chưa đạt tiêu chuẩn ảnh.',
    })

    expect(res.category).toBe('PRODUCTS')
    expect(res.tone).toBe('rejected')
    expect(res.action?.productName).toBe('Cà chua bi hữu cơ')
    expect(res.shopUrl).toBe('/shop?tab=products&search=C%C3%A0%20chua%20bi%20h%E1%BB%AFu%20c%C6%A1')
  })
})
