import { ENV } from './env'

/** Ghép className có điều kiện, bỏ qua giá trị falsy. Không cần thêm thư viện. */
export type ClassValue = string | false | null | undefined

export function cn(...classes: ClassValue[]): string {
  return classes.filter(Boolean).join(' ')
}

export function getPublicWebOrigin(): string {
  if (ENV.PUBLIC_WEB_URL) {
    return ENV.PUBLIC_WEB_URL
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin
  }
  return 'https://capnong.com'
}

/**
 * URL tuyệt đối tới một route của app (dùng để chia sẻ/sao chép link).
 * Ưu tiên VITE_PUBLIC_WEB_URL khi đã cấu hình, fallback sang window.location.origin.
 */
export function absoluteUrl(route: string): string {
  const cleanRoute = route.startsWith('/') ? route : `/${route}`
  return `${getPublicWebOrigin()}${cleanRoute}`
}

/** Chuẩn hóa link tiếp thị liên kết theo domain deploy của Web FE */
export function buildReferralShareUrl(
  referralCode?: string | null,
  backendShareUrl?: string | null,
): string {
  const origin = getPublicWebOrigin()
  if (referralCode) {
    return `${origin}/ref/${encodeURIComponent(referralCode)}`
  }
  if (backendShareUrl) {
    try {
      const parsed = new URL(backendShareUrl, origin)
      return `${origin}${parsed.pathname}${parsed.search}`
    } catch {
      return backendShareUrl.startsWith('/') ? `${origin}${backendShareUrl}` : backendShareUrl
    }
  }
  return origin
}

/** Sao chép văn bản vào clipboard có fallback cho môi trường không hỗ trợ Clipboard API */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fallback below
  }
  try {
    if (typeof document !== 'undefined') {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(textarea)
      return ok
    }
  } catch {
    // Ignore
  }
  return false
}

/** Định dạng số tiền sang chuẩn tiền tệ Việt Nam (VD: 35.000đ) */
export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('vi-VN').format(value) + 'đ'
}
