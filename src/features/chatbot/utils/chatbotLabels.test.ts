import { describe, expect, it } from 'vitest'
import {
  formatOrderStatusLabel,
  formatPaymentMethodLabel,
  formatWalletStatusLabel,
} from './chatbotLabels'

describe('chatbotLabels', () => {
  it('chuyển toàn bộ mã trạng thái đơn hàng BE sang tiếng Việt', () => {
    expect(formatOrderStatusLabel('READY')).toBe('Sẵn sàng giao')
    expect(formatOrderStatusLabel('CONFIRMED')).toBe('Đã xác nhận')
    expect(formatOrderStatusLabel('SHIPPING')).toBe('Đang giao hàng')
    expect(formatOrderStatusLabel('COMPLETED')).toBe('Hoàn tất')
    expect(formatOrderStatusLabel('CANCELLED')).toBe('Đã hủy')
  })

  it('chuyển trạng thái ví và phương thức thanh toán sang tiếng Việt', () => {
    expect(formatWalletStatusLabel('ACTIVE')).toBe('Đang hoạt động')
    expect(formatWalletStatusLabel('FROZEN')).toBe('Tạm khóa')
    expect(formatPaymentMethodLabel('PAYOS')).toContain('PayOS')
    expect(formatPaymentMethodLabel('COD')).toContain('Thanh toán khi nhận hàng')
  })
})
