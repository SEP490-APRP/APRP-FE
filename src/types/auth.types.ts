export type UserRole = 'buyer' | 'shop' | 'shipper' | 'admin'

export interface AuthUser {
  name: string
  fullName?: string
  email: string
  phone?: string
  phoneNumber?: string
  address?: string
  role: UserRole
  avatar?: string
  detail?: string
  shopName?: string
  kycStatus?: 'APPROVED' | 'PENDING' | 'REJECTED'
  /** Khác null = Admin khu vực / trực Hub; null/undefined = Admin tổng hoặc role khác */
  managedHubId?: number | null
  managedHubName?: string | null
  /** Khác null = Admin phụ trách vận hành 1 chiến dịch giải cứu */
  managedCampaignId?: number | null
  managedCampaignCode?: string | null
  managedCampaignTitle?: string | null
}

/** User đang đăng nhập: luôn có id (bản cũ lưu user không có id). */
export type SessionUser = AuthUser & { id: string }
