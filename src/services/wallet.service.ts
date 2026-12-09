import type { ApiResponse } from '@/types'
import axiosInstance from '@/services/api/axiosInstance'
import { uploadService } from './upload.service'
import type {
  BackendDateTime,
  BankAccountCreateRequest,
  BankAccountResponse,
  MyWalletResponse,
  OrderSettlementResponse,
  OverviewPeriod,
  PlatformOverviewResponse,
  RefundDueResponse,
  SpringPage,
  WalletResponse,
  WalletTopupCreateRequest,
  WalletTopupResponse,
  WalletTransactionResponse,
  WalletTransactionType,
  WithdrawCreateRequest,
  WithdrawRequestResponse,
  WithdrawResponse,
  WithdrawStatus,
} from './wallet.types'

export type * from './wallet.types'

async function getResult<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  const res = await axiosInstance.get<ApiResponse<T>>(url, { params })
  return (res as unknown as { data: ApiResponse<T> }).data.result as T
}

async function postResult<T>(url: string, body?: unknown): Promise<T> {
  const res = await axiosInstance.post<ApiResponse<T>>(url, body)
  return (res as unknown as { data: ApiResponse<T> }).data.result as T
}

async function putResult<T>(url: string, body?: unknown): Promise<T> {
  const res = await axiosInstance.put<ApiResponse<T>>(url, body)
  return (res as unknown as { data: ApiResponse<T> }).data.result as T
}

async function deleteResult<T>(url: string): Promise<T> {
  const res = await axiosInstance.delete<ApiResponse<T>>(url)
  return (res as unknown as { data: ApiResponse<T> }).data.result as T
}

/** Ví và bảng chia tiền thật từ backend (WalletController) */
export const walletApi = {
  /** Ví của người đang đăng nhập: Shop, Shipper, hoặc ví sàn nếu là Admin */
  getMyWallet: () => getResult<MyWalletResponse>('/wallets/me'),
  getMyTransactions: (page = 0, size = 20) =>
    getResult<SpringPage<WalletTransactionResponse>>('/wallets/me/transactions', { page, size }),
  /** Shop / Shipper của đơn hoặc Admin. Đơn chưa COMPLETED trả số dự kiến (settled = false) */
  getOrderSettlement: (orderId: number) =>
    getResult<OrderSettlementResponse>(`/wallets/orders/${orderId}/settlement`),
  getPlatformWallet: () => getResult<MyWalletResponse>('/wallets/platform'),
  getPlatformOverview: (period: OverviewPeriod = '30D') =>
    getResult<PlatformOverviewResponse>('/wallets/platform/overview', { period }),
  getPlatformTransactions: (page = 0, size = 20) =>
    getResult<SpringPage<WalletTransactionResponse>>('/wallets/platform/transactions', { page, size }),
  settleOrder: (orderId: number) => postResult<OrderSettlementResponse>(`/wallets/orders/${orderId}/settle`),
  getPendingCod: () => getResult<OrderSettlementResponse[]>('/wallets/cod/pending'),
  settleCod: (orderId: number) => postResult<OrderSettlementResponse>(`/wallets/cod/${orderId}/settle`),
  getRefundsDue: () => getResult<RefundDueResponse[]>('/wallets/refunds'),
  /** Shop / Shipper / Buyer gửi lệnh rút tiền; số dư bị trừ ngay, chờ Admin chuyển khoản */
  requestWithdraw: (body: WithdrawCreateRequest) => postResult<WithdrawResponse>('/wallets/withdrawals', body),
  getMyWithdrawals: () => getResult<WithdrawResponse[]>('/wallets/withdrawals/me'),
  /** Danh sách tài khoản ngân hàng đã lưu của người dùng */
  getMyBankAccounts: () => getResult<BankAccountResponse[]>('/wallets/bank-accounts'),
  addBankAccount: (body: BankAccountCreateRequest) =>
    postResult<BankAccountResponse>('/wallets/bank-accounts', body),
  setDefaultBankAccount: (id: number) =>
    putResult<BankAccountResponse>(`/wallets/bank-accounts/${id}/default`),
  deleteBankAccount: (id: number) => deleteResult<void>(`/wallets/bank-accounts/${id}`),
  /** Admin: danh sách lệnh rút (lọc theo trạng thái nếu có) */
  getWithdrawals: (status?: WithdrawStatus) =>
    getResult<WithdrawResponse[]>('/wallets/withdrawals', status ? { status } : undefined),
  approveWithdraw: (id: number, note?: string, proofImageUrls?: string[]) =>
    postResult<WithdrawResponse>(`/wallets/withdrawals/${id}/approve`, { note, proofImageUrls }),
  rejectWithdraw: (id: number, note?: string) =>
    postResult<WithdrawResponse>(`/wallets/withdrawals/${id}/reject`, { note }),
  /** Shipper / Shop tạo link PayOS nạp tiền vào ví */
  createTopup: (body: WalletTopupCreateRequest) => postResult<WalletTopupResponse>('/wallets/topups', body),
  getMyTopups: () => getResult<WalletTopupResponse[]>('/wallets/topups/me'),
  /** Quay lại từ PayOS: BE hỏi PayOS và cộng ví nếu đã trả (gọi nhiều lần an toàn) */
  confirmTopup: (orderCode: string) => postResult<WalletTopupResponse>(`/wallets/topups/${orderCode}/confirm`),
}

/** Giới hạn nạp ví (khớp capnong.wallet.min-topup / max-topup ở backend) */
export const MIN_TOPUP_AMOUNT = 10_000
export const MAX_TOPUP_AMOUNT = 20_000_000

/** Số tiền rút tối thiểu mỗi lần (khớp capnong.wallet.min-withdraw ở backend) */
export const MIN_WITHDRAW_AMOUNT = 50_000

/** Ngân hàng phổ biến; code dùng cho ảnh VietQR */
export const VN_BANKS: { code: string; name: string }[] = [
  { code: 'VCB', name: 'Vietcombank' },
  { code: 'BIDV', name: 'BIDV' },
  { code: 'ICB', name: 'VietinBank' },
  { code: 'VBA', name: 'Agribank' },
  { code: 'TCB', name: 'Techcombank' },
  { code: 'MB', name: 'MB Bank' },
  { code: 'ACB', name: 'ACB' },
  { code: 'VPB', name: 'VPBank' },
  { code: 'TPB', name: 'TPBank' },
  { code: 'STB', name: 'Sacombank' },
  { code: 'HDB', name: 'HDBank' },
  { code: 'VIB', name: 'VIB' },
  { code: 'SHB', name: 'SHB' },
  { code: 'MSB', name: 'MSB' },
  { code: 'OCB', name: 'OCB' },
  { code: 'SEAB', name: 'SeABank' },
  { code: 'LPB', name: 'LPBank' },
  { code: 'EIB', name: 'Eximbank' },
  { code: 'NAB', name: 'Nam A Bank' },
  { code: 'PVCB', name: 'PVcomBank' },
]

function bankCodeOf(bankName: string): string {
  const key = bankName.trim().toLowerCase()
  const hit = VN_BANKS.find((b) => b.name.toLowerCase() === key || b.code.toLowerCase() === key)
  return hit?.code ?? bankName.replace(/\s+/g, '')
}

export const WITHDRAW_STATUS_LABEL: Record<WithdrawStatus, string> = {
  PENDING: 'Chờ duyệt',
  COMPLETED: 'Đã chuyển khoản',
  REJECTED: 'Bị từ chối',
}

/** Thông báo lỗi tiếng Việt theo mã lỗi backend */
export function withdrawErrorMessage(err: unknown): string {
  const e = err as { data?: { code?: number }; response?: { data?: { code?: number } }; code?: number }
  const code = e?.data?.code ?? e?.response?.data?.code ?? e?.code
  switch (code) {
    case 16007: return `Số tiền rút tối thiểu là ${MIN_WITHDRAW_AMOUNT.toLocaleString('vi-VN')}\u00A0đ`
    case 16008: return 'Số dư khả dụng không đủ để rút số tiền này'
    case 16009: return 'Thông tin ngân hàng chưa hợp lệ (STK 6–20 chữ số)'
    case 16010: return 'Không tìm thấy lệnh rút tiền'
    case 16011: return 'Lệnh rút tiền này đã được xử lý'
    default: return (err as { message?: string })?.message || 'Không gửi được yêu cầu rút tiền'
  }
}

/** Đổi lệnh rút backend sang dạng màn Admin đang dùng */
function toLegacyWithdraw(w: WithdrawResponse): WithdrawRequestResponse {
  const isBuyer = w.walletType === 'REFERRAL' || (w.walletType as string) === 'BUYER'
  return {
    id: w.id,
    amount: Number(w.amount),
    receiveAmount: Number(w.receiveAmount),
    status: w.status === 'COMPLETED' ? 'SUCCESS' : w.status,
    walletType: isBuyer ? 'BUYER' : (w.walletType as 'SHOP' | 'SHIPPER'),
    walletId: w.walletId,
    buyerId: isBuyer ? w.userId : undefined,
    shopOwnerId: w.walletType === 'SHOP' ? w.userId : undefined,
    shipperId: w.walletType === 'SHIPPER' ? w.userId : undefined,
    ownerName: w.ownerName,
    ownerEmail: w.ownerEmail,
    bankName: w.bankName,
    bankAccountNumber: w.bankAccountNumber,
    bankAccountName: w.bankAccountHolder,
    createdAt: parseBackendDate(w.createdAt)?.toISOString() ?? '',
    processedAt: parseBackendDate(w.processedAt)?.toISOString(),
    note: w.note ?? undefined,
    adminNote: w.adminNote ?? undefined,
    proofImageUrl: w.proofImageUrl ?? w.proofImageUrls?.[0] ?? null,
    proofImageUrls: w.proofImageUrls ?? (w.proofImageUrl ? [w.proofImageUrl] : []),
  }
}

/** Đổi ngày giờ backend (chuỗi ISO hoặc mảng Jackson) sang Date */
export function parseBackendDate(value: BackendDateTime): Date | null {
  if (!value) return null
  if (Array.isArray(value)) {
    const [y, m = 1, d = 1, h = 0, mi = 0, s = 0, ns = 0] = value
    return new Date(y, m - 1, d, h, mi, s, Math.floor(ns / 1_000_000))
  }
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatBackendDate(value: BackendDateTime): string {
  const date = parseBackendDate(value)
  return date ? date.toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : ''
}

export function formatVnd(amount: number | null | undefined, withSign = false): string {
  const n = Number(amount ?? 0)
  const text = `${Math.abs(n).toLocaleString('vi-VN')}\u00A0đ`
  if (n < 0) return `-${text}`
  return withSign && n > 0 ? `+${text}` : text
}

export const WALLET_TX_LABEL: Record<WalletTransactionType, string> = {
  SHOP_INCOME: 'Tiền hàng về ví',
  SHIPPER_INCOME: 'Cước giao hàng về ví',
  PLATFORM_FARMER_FEE: 'Phí dịch vụ nông dân',
  PLATFORM_SHIPPER_FEE: 'Phí dịch vụ giao hàng',
  PLATFORM_VOUCHER_SUBSIDY: 'Sàn bù voucher',
  PLATFORM_FREESHIP_SUBSIDY: 'Sàn bù freeship',
  COD_CASH_COLLECTED: 'Thu tiền mặt COD',
  COD_CASH_REMITTED: 'Đã nộp tiền COD',
  SHOP_INCOME_HOLD: 'Tạm giữ tiền hàng',
  SHIPPER_INCOME_HOLD: 'Tạm giữ cước giao',
  PLATFORM_INCOME_HOLD: 'Tạm giữ phần sàn',
  HOLD_RELEASED: 'Mở tạm giữ (đơn hoàn tất)',
  HOLD_CANCELLED: 'Huỷ tạm giữ (đơn huỷ / thất bại)',
  WITHDRAW_REQUESTED: 'Rút tiền về ngân hàng',
  WITHDRAW_REFUNDED: 'Hoàn tiền (lệnh rút bị từ chối)',
  COD_RESERVED: 'Ký quỹ đơn COD',
  COD_RESERVE_RELEASED: 'Gỡ ký quỹ đơn COD',
  TOP_UP: 'Nạp ví qua PayOS',
  BUYER_REFUND: 'Hoàn tiền cho người mua',
  SHOP_REFUND_DEDUCT: 'Trừ tiền do hoàn hàng',
  PLATFORM_REFUND_DEDUCT: 'Sàn điều chỉnh do hoàn tiền',
  SHOP_RETURN_SHIPPING_DEDUCT: 'Cước hoàn hàng',
  SHOP_RETURN_SHIPPING_REFUND: 'Hoàn cước hoàn hàng',
  ORDER_WALLET_PAYMENT: 'Trả đơn hàng bằng ví',
  ORDER_WALLET_REFUND: 'Hoàn tiền ví (đơn huỷ / thất bại)',
  CAMPAIGN_DEPOSIT_HOLD: 'Tạm giữ tiền cọc chiến dịch',
  CAMPAIGN_DEPOSIT_RELEASED: 'Giải ngân cọc chiến dịch',
  CAMPAIGN_DEPOSIT_REFUNDED: 'Hoàn cọc chiến dịch',
  CAMPAIGN_REMAINING_COLLECTED: 'Thu phần còn lại đơn đặt trước',
  CAMPAIGN_FARM_INCOME: 'Tiền hàng chiến dịch về ví',
  CAMPAIGN_FARM_PAYOUT: 'Chi trả nhà vườn chiến dịch',
  CAMPAIGN_SHIPPER_PAYOUT: 'Trả cước giao đơn chiến dịch',
  CAMPAIGN_DEPOSIT_WALLET_PAID: 'Trả cọc chiến dịch bằng ví',
  CAMPAIGN_DEPOSIT_WALLET_REFUND: 'Hoàn phần cọc đã trả bằng ví',
  CAMPAIGN_DAMAGE_COMPENSATION: 'Bồi thường hàng hư chiến dịch',
  CAMPAIGN_DAMAGE_REFUND: 'Nhận tiền hàng hư chiến dịch',
  REFERRAL_COMMISSION: 'Hoa hồng tiếp thị liên kết',
}

export const walletService = {
  async getAllPendingWithdrawRequests(): Promise<ApiResponse<WithdrawRequestResponse[]>> {
    const list = await walletApi.getWithdrawals('PENDING')
    return { code: 1000, result: (list ?? []).map(toLegacyWithdraw) }
  },

  async getAllWithdrawRequests(): Promise<ApiResponse<WithdrawRequestResponse[]>> {
    const list = await walletApi.getWithdrawals()
    return { code: 1000, result: (list ?? []).map(toLegacyWithdraw) }
  },

  async getPlatformWallet(): Promise<ApiResponse<WalletResponse>> {
    const w = await walletApi.getPlatformWallet()
    return {
      code: 1000,
      result: {
        id: w.walletId,
        balance: w.balance,
        totalBalance: w.balance + (w.frozenBalance ?? 0),
        frozenBalance: w.frozenBalance ?? 0,
        totalWithdrawn: w.totalWithdrawn ?? 0,
        totalDeposited: w.totalRevenueAllTime ?? 0,
        commissionEarned: w.commissionEarned ?? 0,
      },
    }
  },

  /** Admin đã chuyển khoản xong: tải ảnh bill (nếu có File) rồi chốt lệnh rút (COMPLETED) */
  async confirmTransfer(
    requestId: number,
    noteOrFiles?: string | File[],
    files?: File[],
    proofImageUrls?: string[],
  ): Promise<ApiResponse<boolean>> {
    const note = typeof noteOrFiles === 'string' ? noteOrFiles : undefined
    const fileList = Array.isArray(noteOrFiles) ? noteOrFiles : (files ?? [])
    const uploadedUrls: string[] = [...(proofImageUrls ?? [])]
    for (const file of fileList) {
      const res = await uploadService.uploadImage(file, 'withdrawals')
      if (res.result?.url) {
        uploadedUrls.push(res.result.url)
      }
    }
    await walletApi.approveWithdraw(requestId, note, uploadedUrls)
    return { code: 1000, result: true, message: 'Đã xác nhận chuyển khoản thành công' }
  },

  async confirmWithdrawSuccess(
    requestId: number,
    noteOrFiles?: string | File[],
    files?: File[],
    proofImageUrls?: string[],
  ): Promise<ApiResponse<boolean>> {
    return this.confirmTransfer(requestId, noteOrFiles, files, proofImageUrls)
  },

  /** Ảnh VietQR tới tài khoản ngân hàng người rút, để Admin quét chuyển khoản */
  async createWithdrawQr(
    requestId: number,
  ): Promise<ApiResponse<{ qrCodeUrl: string; checkoutUrl?: string }>> {
    const list = await walletApi.getWithdrawals('PENDING')
    const target = (list ?? []).find((r) => r.id === requestId)
    if (!target) throw new Error('Không tìm thấy lệnh rút tiền đang chờ')
    const params = new URLSearchParams({
      amount: String(Math.round(Number(target.receiveAmount))),
      addInfo: `CapNong RutTien ${requestId}`,
      accountName: target.bankAccountHolder,
    })
    const qrUrl = `https://img.vietqr.io/image/${encodeURIComponent(bankCodeOf(target.bankName))}-${encodeURIComponent(target.bankAccountNumber)}-compact2.png?${params}`
    return { code: 1000, result: { qrCodeUrl: qrUrl, checkoutUrl: qrUrl } }
  },

  /** Từ chối: backend hoàn tiền về ví người rút */
  async rejectWithdraw(
    requestId: number,
    note: string,
    _files?: File[],
  ): Promise<ApiResponse<boolean>> {
    await walletApi.rejectWithdraw(requestId, note)
    return { code: 1000, result: true, message: 'Đã từ chối lệnh rút tiền và hoàn tiền về ví' }
  },
}
