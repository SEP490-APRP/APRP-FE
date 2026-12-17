export interface RoleResponse {
  id?: number
  name: string
  description?: string
}

export interface UserResponse {
  id: number
  username?: string
  fullName: string
  email: string
  phone?: string
  phoneNumber?: string
  avatar?: string
  logoUrl?: string
  status: 'ACTIVE' | 'PENDING' | 'INACTIVE' | 'REJECTED'
  kycStatus?: 'APPROVED' | 'PENDING' | 'REJECTED' | 'ACTIVE'
  roleName?: string
  role: RoleResponse
  managedHubId?: number | null
  managedHubName?: string | null
  managedCampaignId?: number | null
  managedCampaignCode?: string | null
  managedCampaignTitle?: string | null
  shopName?: string
  shopActive?: boolean
  address?: string
  createdAt?: string
  createAt?: string
  lockedAt?: string
  identityCardNumber?: string
  identityCardFrontUrl?: string
  identityCardBackUrl?: string
  businessLicenseUrl?: string
  bankName?: string
  bankAccountNumber?: string
  bankAccountName?: string
  bankAccountHolder?: string
  bankAccount?: string
  vehicleType?: string
  licensePlate?: string
  license?: string
  vehicleNumber?: string
  licenseClass?: string
  licenseImageUrl?: string
  vehicleDocImageUrl?: string
  rating?: number
  ratingAverage?: number
  totalOrders?: number
  completedOrders?: number
  reportCount?: number
  description?: string
  achievement?: string
  dietPreference?: 'VEGETARIAN' | 'NON_VEGETARIAN' | 'VEGAN'
  loyaltyPoints?: number
  totalRescuedWeight?: number
  // Penalty & Risk fields
  failedDeliveryCount?: number
  codBlocked?: boolean
  suspendedUntil?: string
  activeRiskFlags?: number
}

export interface PublicShopResponse {
  id: number
  shopName?: string
  fullName?: string
  phoneNumber?: string
  phone?: string
  address?: string
  status: 'ACTIVE' | 'PENDING' | 'INACTIVE' | 'REJECTED'
  shopActive?: boolean
  ratingAverage?: number
  description?: string
  logoUrl?: string
  avatar?: string
  achievement?: string
  createAt?: string
  createdAt?: string
}

export interface ShopRiskFlagResponse {
  id: number
  shopId: number
  shopName: string
  returnId?: number
  orderId?: number
  reason: string
  isActive: boolean
  createdAt: string
  resolvedAt?: string
}

export type AdminUserReportType = 'week' | 'month' | 'year' | 'all'

export interface AdminUserReportItem {
  period?: string
  date?: string
  buyers?: number
  shops?: number
  shippers?: number
  total?: number
  activeUsers?: number
  newUsers?: number
  locked?: number
  [key: string]: unknown
}

export interface AdminUserReport {
  totalUsers: number
  totalBuyers: number
  totalShops: number
  totalShipper: number
  totalActiveUsers: number
  totalInactiveUsers: number
  totalShopPending: number
  totalShopSelling: number
  totalShopNotSelling: number
  totalUserLock: number
  userReports: AdminUserReportItem[]
  summary?: {
    totalUsers: number
    activeUsers: number
    pendingKyc: number
    blockedUsers: number
    totalBuyers: number
    totalShops: number
    totalShippers: number
  }
  chartData?: AdminUserReportItem[]
}
