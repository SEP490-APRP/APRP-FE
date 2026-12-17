import { describe, expect, it } from 'vitest'
import type { AuthUser } from '@/types/auth.types'
import {
  getRoleChatbotUiConfig,
  resolveWebMessageRoute,
  resolveWebPersona,
} from './roleChatbotConfig'

const makeUser = (overrides: Partial<AuthUser>): AuthUser => ({
  name: 'Test',
  email: 'test@capnong.vn',
  role: 'buyer',
  ...overrides,
})

describe('roleChatbotConfig', () => {
  it('phân biệt chính xác 6 persona trên Web (Guest, Buyer, Shop, System Admin, Hub Admin, Campaign Admin)', () => {
    expect(resolveWebPersona(null)).toBe('GUEST')
    expect(resolveWebPersona(makeUser({ role: 'buyer' }))).toBe('BUYER')
    expect(resolveWebPersona(makeUser({ role: 'shop' }))).toBe('SHOP')
    expect(resolveWebPersona(makeUser({ role: 'admin' }))).toBe('SYSTEM_ADMIN')
    expect(
      resolveWebPersona(makeUser({ role: 'admin', managedHubId: 5, managedHubName: 'Hub Thủ Đức' })),
    ).toBe('HUB_ADMIN')
    expect(
      resolveWebPersona(makeUser({ role: 'admin', managedCampaignId: 9, managedCampaignTitle: 'Cam sành' })),
    ).toBe('CAMPAIGN_ADMIN')
  })

  it('tạo gợi ý và lời chào tách biệt theo role, không lẫn gợi ý mua hàng cho Shop/Admin', () => {
    const shopCfg = getRoleChatbotUiConfig(makeUser({ role: 'shop', shopName: 'Vườn Xanh' }))
    expect(shopCfg.roleBadge).toBe('Nhà vườn')
    expect(shopCfg.suggestions.some((s) => s.id === 's_camp')).toBe(true)
    expect(shopCfg.suggestions.some((s) => s.prompt.includes('thực đơn'))).toBe(false)

    const hubCfg = getRoleChatbotUiConfig(
      makeUser({ role: 'admin', managedHubId: 5, managedHubName: 'Hub Thủ Đức' }),
    )
    expect(hubCfg.roleBadge).toBe('Quản lý Hub')
    expect(hubCfg.assistantSubtitle).toContain('Hub Thủ Đức')
    expect(hubCfg.suggestions.some((s) => s.id === 'h_qr')).toBe(true)

    const campCfg = getRoleChatbotUiConfig(
      makeUser({ role: 'admin', managedCampaignId: 9, managedCampaignTitle: 'Giải cứu vải' }),
    )
    expect(campCfg.roleBadge).toBe('Điều phối chiến dịch')
    expect(campCfg.assistantSubtitle).toContain('Giải cứu vải')
    expect(campCfg.suggestions.some((s) => s.id === 'c_intake')).toBe(true)
  })

  it('trả đúng route P2P chat theo role và chặn Sub-Admin', () => {
    expect(resolveWebMessageRoute('BUYER')).toBe('/tin-nhan')
    expect(resolveWebMessageRoute('SHOP')).toBe('/shop?tab=messages')
    expect(resolveWebMessageRoute('SYSTEM_ADMIN')).toBe('/admin/messages')
    expect(resolveWebMessageRoute('HUB_ADMIN')).toBeNull()
    expect(resolveWebMessageRoute('CAMPAIGN_ADMIN')).toBeNull()
  })
})
