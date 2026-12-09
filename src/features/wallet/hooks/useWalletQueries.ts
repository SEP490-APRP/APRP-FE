import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { walletApi, walletService } from '@/services'
import type { BankAccountCreateRequest, OverviewPeriod, WithdrawCreateRequest } from '@/services/wallet.types'

export const walletKeys = {
  all: ['wallet'] as const,
  adminOverview: () => [...walletKeys.all, 'admin-overview'] as const,
  me: () => [...walletKeys.all, 'me'] as const,
  myTransactions: (page: number, size: number) => [...walletKeys.all, 'me', 'tx', page, size] as const,
  platformTransactions: (page: number, size: number) => [...walletKeys.all, 'platform', 'tx', page, size] as const,
  settlement: (orderId: number) => [...walletKeys.all, 'settlement', orderId] as const,
  refunds: () => [...walletKeys.all, 'refunds'] as const,
  overview: (period: string) => [...walletKeys.all, 'platform', 'overview', period] as const,
  myWithdrawals: () => [...walletKeys.all, 'me', 'withdrawals'] as const,
  myTopups: () => [...walletKeys.all, 'me', 'topups'] as const,
  bankAccounts: () => [...walletKeys.all, 'bank-accounts'] as const,
}

/** Lịch sử nạp ví của tôi */
export function useMyTopups(enabled = true) {
  return useQuery({ queryKey: walletKeys.myTopups(), queryFn: walletApi.getMyTopups, enabled })
}

/** Tạo link PayOS nạp ví */
export function useCreateTopup() {
  return useMutation({ mutationFn: walletApi.createTopup })
}

/** Xác nhận lệnh nạp sau khi quay lại từ PayOS, tải lại ví nếu đã cộng tiền */
export function useConfirmTopup() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: walletApi.confirmTopup,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: walletKeys.all }),
  })
}

/** Ví của người đang đăng nhập (Shop / Shipper; Admin nhận ví sàn) */
export function useMyWallet(enabled = true) {
  return useQuery({ queryKey: walletKeys.me(), queryFn: walletApi.getMyWallet, enabled })
}

export function useMyWalletTransactions(page = 0, size = 10, enabled = true) {
  return useQuery({
    queryKey: walletKeys.myTransactions(page, size),
    queryFn: () => walletApi.getMyTransactions(page, size),
    enabled,
  })
}

export function usePlatformWalletTransactions(page = 0, size = 10) {
  return useQuery({
    queryKey: walletKeys.platformTransactions(page, size),
    queryFn: () => walletApi.getPlatformTransactions(page, size),
  })
}

/** Bảng chia tiền của 1 đơn (Shop / Shipper của đơn hoặc Admin) */
export function useOrderSettlement(orderId: number | null | undefined) {
  return useQuery({
    queryKey: walletKeys.settlement(orderId ?? 0),
    queryFn: () => walletApi.getOrderSettlement(orderId as number),
    enabled: !!orderId,
    retry: false,
  })
}

export function useRefundsDue() {
  return useQuery({ queryKey: walletKeys.refunds(), queryFn: walletApi.getRefundsDue })
}

/** Yêu cầu rút tiền đang chờ, toàn bộ lịch sử và ví sàn (tải cùng lúc như trước). */
export function useAdminWalletOverview() {
  return useQuery({
    queryKey: walletKeys.adminOverview(),
    queryFn: async () => {
      const [pending, history, platform] = await Promise.all([
        walletService.getAllPendingWithdrawRequests(),
        walletService.getAllWithdrawRequests(),
        walletService.getPlatformWallet(),
      ])
      return {
        pending: pending.result ?? [],
        history: history.result ?? [],
        platformWallet: platform.result ?? null,
      }
    },
  })
}

/** Tạo QR chuyển khoản; chưa đổi trạng thái yêu cầu nên không cần tải lại. */
export function useCreateWithdrawQr() {
  return useMutation({
    mutationFn: (requestId: number) => walletService.createWithdrawQr(requestId),
  })
}

export function useConfirmWithdraw() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      requestId,
      note,
      files,
      proofImageUrls,
    }: {
      requestId: number
      note?: string
      files?: File[]
      proofImageUrls?: string[]
    }) => walletService.confirmWithdrawSuccess(requestId, note, files, proofImageUrls),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: walletKeys.all }),
  })
}

export function useRejectWithdraw() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ requestId, note, files }: { requestId: number; note: string; files?: File[] }) =>
      walletService.rejectWithdraw(requestId, note, files),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: walletKeys.all }),
  })
}

/** Số liệu tổng hợp màn Ví Sàn (Admin) */
export function usePlatformOverview(period: OverviewPeriod) {
  return useQuery({ queryKey: walletKeys.overview(period), queryFn: () => walletApi.getPlatformOverview(period) })
}

/** Lệnh rút tiền của người đang đăng nhập */
export function useMyWithdrawals(enabled = true) {
  return useQuery({ queryKey: walletKeys.myWithdrawals(), queryFn: walletApi.getMyWithdrawals, enabled })
}

/** Danh sách tài khoản ngân hàng đã lưu của người đang đăng nhập */
export function useMyBankAccounts(enabled = true) {
  return useQuery({ queryKey: walletKeys.bankAccounts(), queryFn: walletApi.getMyBankAccounts, enabled })
}

/** Thêm tài khoản ngân hàng mới (giữ nguyên các tài khoản cũ) */
export function useAddBankAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: BankAccountCreateRequest) => walletApi.addBankAccount(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: walletKeys.bankAccounts() })
      void queryClient.invalidateQueries({ queryKey: ['shop', 'profile'] })
      void queryClient.invalidateQueries({ queryKey: ['users', 'me'] })
    },
  })
}

/** Đặt tài khoản ngân hàng mặc định */
export function useSetDefaultBankAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => walletApi.setDefaultBankAccount(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: walletKeys.bankAccounts() })
      void queryClient.invalidateQueries({ queryKey: ['shop', 'profile'] })
      void queryClient.invalidateQueries({ queryKey: ['users', 'me'] })
    },
  })
}

/** Xoá tài khoản ngân hàng đã lưu */
export function useDeleteBankAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => walletApi.deleteBankAccount(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: walletKeys.bankAccounts() })
      void queryClient.invalidateQueries({ queryKey: ['shop', 'profile'] })
      void queryClient.invalidateQueries({ queryKey: ['users', 'me'] })
    },
  })
}

/** Gửi lệnh rút tiền; xong thì tải lại ví, lịch sử và danh sách lệnh rút */
export function useRequestWithdraw() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: WithdrawCreateRequest) => walletApi.requestWithdraw(body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: walletKeys.all }),
  })
}

/** [ADMIN] Chủ động quyết toán / giải ngân ngay cho đơn COMPLETED hoặc REFUNDED chưa chia tiền */
export function useSettleOrder() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (orderId: number) => walletApi.settleOrder(orderId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: walletKeys.all }),
  })
}
