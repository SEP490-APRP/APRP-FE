import { afterEach, describe, expect, it, vi } from 'vitest'
import { absoluteUrl, buildReferralShareUrl } from './helpers'

describe('absoluteUrl', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('tạo link tuyệt đối với clean URLs', () => {
    vi.stubGlobal('window', { location: { origin: 'https://capnong.vn', pathname: '/' } })
    expect(absoluteUrl('/cua-hang/101')).toBe('https://capnong.vn/cua-hang/101')
  })

  it('xử lý route không có dấu gạch chéo đầu', () => {
    vi.stubGlobal('window', { location: { origin: 'https://x.io', pathname: '/' } })
    expect(absoluteUrl('san-pham/702')).toBe('https://x.io/san-pham/702')
  })
})

describe('buildReferralShareUrl', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('ưu tiên dùng code với origin web hiện tại kể cả khi BE trả về localhost:5173', () => {
    vi.stubGlobal('window', { location: { origin: 'https://capnong.com', pathname: '/' } })
    expect(buildReferralShareUrl('Ab12Cd34', 'http://localhost:5173/ref/Ab12Cd34')).toBe(
      'https://capnong.com/ref/Ab12Cd34',
    )
  })

  it('chuẩn hóa đường dẫn khi chỉ có backendShareUrl', () => {
    vi.stubGlobal('window', { location: { origin: 'https://capnong.com', pathname: '/' } })
    expect(buildReferralShareUrl(null, 'http://localhost:3000/ref/XYZ999')).toBe(
      'https://capnong.com/ref/XYZ999',
    )
  })
})
