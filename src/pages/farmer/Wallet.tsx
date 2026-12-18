import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { campaignService } from '@/services'
import {
  Building2,
  TrendingUp,
  RefreshCw,
  ArrowUpRight,
  CheckCircle2,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Plus,
  Trash2,
  Star,
  X,
  Loader2,
} from 'lucide-react'
import {
  MyTopupList,
  MyWithdrawalList,
  TopupDialog,
  useAddBankAccount,
  useConfirmTopup,
  useDeleteBankAccount,
  useMyBankAccounts,
  useMyTopups,
  useMyWallet,
  useMyWalletTransactions,
  useMyWithdrawals,
  useSetDefaultBankAccount,
  WalletTransactionList,
} from '@/features/wallet'
import { ShopPageHeader, useShopProfile } from '@/features/shop'
import { CustomSelect } from '@/components/common/CustomSelect'
import { VN_BANKS, formatVnd } from '@/services/wallet.service'
import { getErrorMessage } from '@/utils/errors'

interface WalletProps {
  onOpenWithdraw: () => void
  onInfo?: (msg: string) => void
}

const PAGE_SIZE = 10

function maskBankNumber(raw?: string | null): string {
  const clean = (raw ?? '').replace(/\s+/g, '')
  if (!clean) return '—'
  if (clean.length <= 4) return clean
  return `•••• ${clean.slice(-4)}`
}

export default function Wallet({ onOpenWithdraw, onInfo }: WalletProps) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [page, setPage] = useState(0)
  const [historyTab, setHistoryTab] = useState<'tx' | 'topups'>(() =>
    searchParams.get('subtab') === 'topups' ? 'topups' : 'tx',
  )
  const [topupOpen, setTopupOpen] = useState(false)
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null)
  const handledOrderCode = useRef<string | null>(null)
  const [addingBank, setAddingBank] = useState(false)
  const [newBankName, setNewBankName] = useState('')
  const [newBankNumber, setNewBankNumber] = useState('')
  const [newBankHolder, setNewBankHolder] = useState('')
  const [newBankError, setNewBankError] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)

  const walletQuery = useMyWallet()
  const txQuery = useMyWalletTransactions(page, PAGE_SIZE)
  const topupsQuery = useMyTopups()
  const withdrawalsQuery = useMyWithdrawals()
  const bankAccountsQuery = useMyBankAccounts()
  const confirmTopup = useConfirmTopup()
  const addBankMutation = useAddBankAccount()
  const setDefaultBankMutation = useSetDefaultBankAccount()
  const deleteBankMutation = useDeleteBankAccount()
  const { data: profile } = useShopProfile()

  useEffect(() => {
    const orderCode = searchParams.get('orderCode')
    if (!orderCode || handledOrderCode.current === orderCode) return
    handledOrderCode.current = orderCode
    const clear = () => {
      const next = new URLSearchParams(searchParams)
      ;['orderCode', 'code', 'id', 'cancel', 'status'].forEach((k) => next.delete(k))
      setSearchParams(next, { replace: true })
    }
    confirmTopup.mutate(orderCode, {
      onSuccess: (t) => {
        if (t.status === 'PAID') {
          const msg = `Đã nạp thành công ${formatVnd(t.amount)} vào ví nhà vườn.`
          setNotice({ text: msg })
          onInfo?.(msg)
        } else if (t.status === 'CANCELLED') {
          setNotice({ text: 'Lệnh nạp tiền qua PayOS đã bị huỷ, số dư ví không thay đổi.', error: true })
        } else {
          setNotice({ text: 'Đang chờ PayOS xác nhận thanh toán. Bấm Tải lại sau ít phút.' })
        }
      },
      onError: (err) => {
        setNotice({
          text: getErrorMessage(err, 'Không kiểm tra được lệnh nạp tiền. Vui lòng thử lại.'),
          error: true,
        })
      },
      onSettled: clear,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  const wallet = walletQuery.data
  const availableBalance = Number(wallet?.availableBalance ?? wallet?.balance ?? 0)
  const isNegativeBalance = availableBalance < 0
  const pendingTopupCount = (topupsQuery.data ?? []).filter((t) => t.status === 'PENDING').length
  const pendingWithdrawTotal = (withdrawalsQuery.data ?? [])
    .filter((item) => item.status === 'PENDING')
    .reduce((sum, item) => sum + Number(item.amount || 0), 0)
  const txPage = txQuery.data

  const fallbackProfileBank =
    profile?.bankAccountNumber || profile?.bankAccount
      ? [
          {
            id: 0,
            bankName: profile?.bankName || 'Ngân hàng',
            bankAccountNumber: (profile?.bankAccountNumber || profile?.bankAccount || '').replace(/\s+/g, ''),
            bankAccountHolder: (profile?.bankAccountHolder || profile?.bankAccountName || '—').toUpperCase(),
            isDefault: true,
          },
        ]
      : []
  const bankAccounts =
    bankAccountsQuery.data && bankAccountsQuery.data.length > 0
      ? bankAccountsQuery.data
      : fallbackProfileBank

  const refresh = () => {
    void walletQuery.refetch()
    void txQuery.refetch()
    void topupsQuery.refetch()
    void withdrawalsQuery.refetch()
    void bankAccountsQuery.refetch()
  }

  const handleSaveInlineBank = async () => {
    const cleanBank = newBankName.trim()
    const cleanNum = newBankNumber.replace(/\D/g, '')
    const cleanHolder = newBankHolder.trim().toUpperCase()
    if (!cleanBank) {
      setNewBankError('Vui lòng chọn tên ngân hàng')
      return
    }
    if (!/^\d{6,20}$/.test(cleanNum)) {
      setNewBankError('Số tài khoản gồm 6–20 chữ số')
      return
    }
    if (cleanHolder.length < 2) {
      setNewBankError('Vui lòng nhập tên chủ tài khoản')
      return
    }
    setNewBankError(null)
    try {
      await addBankMutation.mutateAsync({
        bankName: cleanBank,
        bankAccountNumber: cleanNum,
        bankAccountHolder: cleanHolder,
        setAsDefault: bankAccounts.length === 0,
      })
      setAddingBank(false)
      setNewBankName('')
      setNewBankNumber('')
      setNewBankHolder('')
    } catch {
      setNewBankError('Không thể thêm tài khoản. Vui lòng thử lại.')
    }
  }

  const { data: myCampaignRegs = [] } = useQuery({
    queryKey: ['farmer-campaigns', 'mine'],
    queryFn: () => campaignService.getMyRegistrations(),
    retry: 1,
  })
  const pendingCampaignRegs = myCampaignRegs.filter(
    (r) =>
      r.status === 'APPROVED' &&
      r.qualityPassed !== false &&
      r.payoutAmount == null &&
      !r.paidOutAt &&
      Number(r.estimatedPayoutAmount ?? 0) > 0,
  )
  const pendingCampaignTotal = pendingCampaignRegs.reduce((sum, r) => sum + Number(r.estimatedPayoutAmount ?? 0), 0)

  return (
    <div className="w-full space-y-6 animate-fadeIn pb-12">
      {/* Header */}
      <ShopPageHeader
        title="Ví Tiền & Quyết Toán Nhà Vườn"
        subtitle="Doanh thu tự động về ví khi hoàn tất đơn · Hỗ trợ rút ngân hàng và nạp ví PayOS"
        actions={
          <>
            <button
              type="button"
              onClick={refresh}
              className="p-2 rounded-lg border border-[#d6dcce] bg-white hover:bg-[#f4f7f1] text-[#2b5619] cursor-pointer transition-colors shadow-2xs"
              title="Tải lại dữ liệu ví"
            >
              <RefreshCw size={15} className={walletQuery.isFetching ? 'animate-spin' : ''} />
            </button>
            <button
              id="tour-wallet-topup-btn"
              type="button"
              onClick={() => setTopupOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#2b5619] bg-white hover:bg-[#f4f7f1] text-[#2b5619] font-bold text-xs shadow-2xs cursor-pointer transition-all"
            >
              <Plus size={15} />
              <span>Nạp Tiền Vào Ví</span>
            </button>
            <button
              id="tour-wallet-withdraw-btn"
              type="button"
              onClick={onOpenWithdraw}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2b5619] hover:bg-[#1f3f12] text-white font-bold text-xs shadow-2xs cursor-pointer transition-all"
            >
              <ArrowUpRight size={15} />
              <span>Rút Tiền Về Ngân Hàng</span>
            </button>
          </>
        }
      />

      {notice && (
        <div
          className={`rounded-2xl p-4 text-xs font-bold flex items-center justify-between gap-3 ${
            notice.error ? 'bg-[#fdeeed] text-[#c5221f] border border-[#fac8c6]' : 'bg-[#eaf5e1] text-[#2b5619] border border-[#cbe5bd]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {notice.error ? <AlertCircle size={16} className="shrink-0" /> : <CheckCircle2 size={16} className="shrink-0" />}
            <span>{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Đóng thông báo"
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer shrink-0"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {isNegativeBalance && (
        <div className="rounded-2xl bg-[#fdeeed] border border-[#fac8c6] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-[#c5221f]">
            <AlertCircle size={18} className="shrink-0" />
            <div>
              <span className="font-black">Ví nhà vườn đang âm {formatVnd(Math.abs(availableBalance))}.</span>{' '}
              <span className="font-medium">
                (Thường do khấu trừ hoàn hàng sau quyết toán.) Bạn có thể nạp bù qua PayOS để thanh toán cước hoàn hàng.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTopupOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#c5221f] hover:bg-[#a31b18] text-white text-xs font-bold cursor-pointer shrink-0"
          >
            <Plus size={14} />
            <span>Nạp bù ngay</span>
          </button>
        </div>
      )}

      {walletQuery.error && (
        <div className="rounded-2xl bg-[#fdeeed] text-[#c5221f] text-xs font-bold p-4 flex items-center gap-2">
          <AlertCircle size={16} className="shrink-0" />
          <span>Không tải được dữ liệu ví: {(walletQuery.error as { message?: string }).message || 'Lỗi kết nối máy chủ'}</span>
        </div>
      )}

      {/* Wallet Summary 3 Cards */}
      <div id="tour-wallet-cards" className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Card 1: Số dư khả dụng */}
        <div
          className={`text-white rounded-3xl p-6 shadow-md border border-white/10 flex flex-col justify-between space-y-4 ${
            isNegativeBalance
              ? 'bg-gradient-to-br from-[#9e1c19] via-[#b7221f] to-[#731210]'
              : 'bg-gradient-to-br from-[#234b12] via-[#2d5f17] to-[#15310b]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold tracking-wider uppercase text-emerald-100/90">SỐ DƯ VÍ KHẢ DỤNG</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/15 backdrop-blur-md text-emerald-200 border border-white/10">
              <span className={`w-1.5 h-1.5 rounded-full ${isNegativeBalance ? 'bg-amber-300' : 'bg-emerald-400 animate-pulse'}`} />{' '}
              {isNegativeBalance ? 'Đang âm ví' : 'Sẵn sàng rút'}
            </span>
          </div>

          <div>
            <div className="text-3xl lg:text-4xl font-black tracking-tight text-white my-1">
              {walletQuery.isLoading ? '...' : formatVnd(availableBalance)}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 bg-black/20 backdrop-blur-sm rounded-2xl p-3 border border-white/10 text-xs">
            <div className="min-w-0">
              <div className="text-[10px] text-emerald-200/80 font-medium">Đang tạm giữ</div>
              <div className="font-bold text-white mt-0.5 whitespace-nowrap tabular-nums">{formatVnd(wallet?.frozenBalance)}</div>
              <div className="text-[9px] text-emerald-200/60 mt-0.5">Chờ đơn hoàn tất</div>
            </div>
            <div className="min-w-0 border-l border-white/10 pl-2">
              <div className="text-[10px] text-amber-200/90 font-medium">Đang chờ rút</div>
              <div className="font-bold text-amber-200 mt-0.5 whitespace-nowrap tabular-nums">{formatVnd(pendingWithdrawTotal)}</div>
              <div className="text-[9px] text-emerald-200/60 mt-0.5">Chờ kế toán duyệt</div>
            </div>
            <div className="min-w-0 border-l border-white/10 pl-2">
              <div className="text-[10px] text-emerald-200/80 font-medium">Đã rút ngân hàng</div>
              <div className="font-bold text-white mt-0.5 whitespace-nowrap tabular-nums">{formatVnd(wallet?.totalWithdrawn)}</div>
              <div className="text-[9px] text-emerald-200/60 mt-0.5">Đã chuyển khoản</div>
            </div>
          </div>
        </div>

        {/* Card 2: Tổng doanh thu về ví */}
        <div className="bg-white rounded-3xl p-6 border border-[#e8ece3] shadow-sm flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#626e5a]">TỔNG DOANH THU ĐÃ QUYẾT TOÁN</span>
            <div className="w-9 h-9 rounded-2xl bg-[#eaf5e1] text-[#2b5619] flex items-center justify-center shrink-0">
              <TrendingUp size={18} />
            </div>
          </div>

          <div>
            <div className="text-3xl font-black text-[#1c2216] my-1">
              {walletQuery.isLoading ? '...' : formatVnd(wallet?.totalRevenueAllTime)}
            </div>
            {pendingCampaignTotal > 0 && (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                Chiến dịch chờ tất toán: {formatVnd(pendingCampaignTotal)} ({pendingCampaignRegs.length} lô đã cân)
              </p>
            )}
          </div>

          <div className="text-[11px] text-[#6e7767] leading-relaxed pt-2 border-t border-[#f1f4ed] flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-[#2b5619] shrink-0" />
            <span>Doanh thu ròng thực nhận sau khấu trừ 10% phí vận hành sàn.</span>
          </div>
        </div>

        {/* Card 3: Tài khoản thụ hưởng (hỗ trợ nhiều tài khoản) */}
        <div className="bg-white rounded-3xl p-6 border border-[#e8ece3] shadow-sm flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-bold uppercase tracking-wider text-[#626e5a]">TÀI KHOẢN NHẬN TIỀN</span>
              {bankAccounts.length > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[#eaf5e1] text-[#2b5619]">
                  {bankAccounts.length}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setAddingBank((prev) => !prev)
                setNewBankError(null)
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-sky-50 text-sky-700 hover:bg-sky-100 cursor-pointer transition-colors shrink-0"
            >
              {addingBank ? <X size={13} /> : <Plus size={13} />}
              <span>{addingBank ? 'Đóng' : 'Thêm TK'}</span>
            </button>
          </div>

          {addingBank ? (
            <div className="space-y-2 bg-[#f8faf5] rounded-2xl p-3 border border-[#e3e8dd]">
              <CustomSelect
                ariaLabel="Chọn ngân hàng"
                size="sm"
                variant="outline"
                placeholder="-- Chọn ngân hàng --"
                value={newBankName}
                onChange={(val) => setNewBankName(String(val))}
                options={VN_BANKS.map((b) => ({
                  value: b.name,
                  label: `${b.name} (${b.code})`,
                }))}
              />
              <input
                inputMode="numeric"
                value={newBankNumber}
                onChange={(e) => setNewBankNumber(e.target.value.replace(/\D/g, '').slice(0, 20))}
                placeholder="Số tài khoản (6–20 chữ số)"
                className="w-full rounded-xl border border-[#d6dcce] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1c2216] outline-none focus:ring-2 focus:ring-[#2b5619]/30"
              />
              <input
                value={newBankHolder}
                onChange={(e) => setNewBankHolder(e.target.value.toUpperCase())}
                placeholder="Tên chủ tài khoản (VD: NHA VUON 1)"
                className="w-full rounded-xl border border-[#d6dcce] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1c2216] outline-none focus:ring-2 focus:ring-[#2b5619]/30"
              />
              {newBankError && <p className="text-[11px] font-bold text-[#c5221f]">{newBankError}</p>}
              <button
                type="button"
                disabled={addBankMutation.isPending}
                onClick={handleSaveInlineBank}
                className="w-full py-1.5 rounded-xl bg-[#2b5619] hover:bg-[#1f3f12] disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {addBankMutation.isPending && <Loader2 size={13} className="animate-spin" />}
                Lưu tài khoản mới
              </button>
            </div>
          ) : bankAccounts.length > 0 ? (
            <div className="max-h-36 overflow-y-auto space-y-2 pr-1">
              {bankAccounts.map((acc) => (
                <div
                  key={acc.id || `${acc.bankName}-${acc.bankAccountNumber}`}
                  className={`rounded-2xl border px-3 py-2 flex items-center justify-between gap-2 ${
                    acc.isDefault
                      ? 'border-[#cfe2bf] bg-[#f6faf2]'
                      : 'border-[#eaeee6] bg-[#fafbf9]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-black text-[#1c2216]">{acc.bankName}</span>
                      {acc.isDefault && (
                        <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-[#eaf5e1] text-[#2b5619]">
                          Mặc định
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-bold text-[#2b5619] tracking-wide">
                      {maskBankNumber(acc.bankAccountNumber)} · <span className="text-[#525e4c] font-medium">{acc.bankAccountHolder}</span>
                    </div>
                  </div>
                  {acc.id > 0 && (
                    <div className="flex items-center gap-1 shrink-0">
                      {!acc.isDefault && (
                        <button
                          type="button"
                          title="Đặt làm mặc định"
                          disabled={setDefaultBankMutation.isPending}
                          onClick={() => setDefaultBankMutation.mutate(acc.id)}
                          className="p-1.5 rounded-lg text-[#626e5a] hover:bg-[#eaf5e1] hover:text-[#2b5619] cursor-pointer transition-colors"
                        >
                          <Star size={13} />
                        </button>
                      )}
                      {confirmDeleteId === acc.id ? (
                        <button
                          type="button"
                          disabled={deleteBankMutation.isPending}
                          onClick={() => {
                            deleteBankMutation.mutate(acc.id, {
                              onSettled: () => setConfirmDeleteId(null),
                            })
                          }}
                          className="px-2 py-0.5 rounded-lg bg-[#fdeeed] text-[#c5221f] text-[10px] font-black cursor-pointer"
                        >
                          Xoá?
                        </button>
                      ) : (
                        <button
                          type="button"
                          title="Xoá tài khoản"
                          onClick={() => setConfirmDeleteId(acc.id)}
                          className="p-1.5 rounded-lg text-[#8c9684] hover:bg-[#fdeeed] hover:text-[#c5221f] cursor-pointer transition-colors"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div>
              <div className="text-sm font-bold text-[#7e8779]">Chưa cập nhật tài khoản</div>
              <div className="text-xs text-[#9aa495] mt-1">Bấm &ldquo;+ Thêm TK&rdquo; để liên kết tài khoản nhận tiền</div>
            </div>
          )}

          <div className="pt-2 border-t border-[#f1f4ed]">
            {bankAccounts.length > 0 ? (
              <div className="text-[11px] text-[#2b5619] font-bold flex items-center gap-1">
                <CheckCircle2 size={13} className="text-[#2b5619]" />
                <span>Đã liên kết {bankAccounts.length} tài khoản ngân hàng</span>
              </div>
            ) : (
              <div className="text-[11px] text-amber-700 font-bold flex items-center gap-1">
                <AlertCircle size={13} />
                <span>Cần thêm tài khoản để rút tiền</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Content Grid: Transactions (8 cols) & Withdrawals + Policy (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Transaction Ledger & Topup History Tabs */}
        <div
          id="tour-wallet-history"
          className="lg:col-span-7 xl:col-span-8 bg-white rounded-3xl p-6 border border-[#e8ece3] shadow-sm space-y-4"
        >
          <div className="inline-flex rounded-xl border border-[#e3e8dd] bg-[#f4f7f1] p-1">
            <button
              type="button"
              onClick={() => setHistoryTab('tx')}
              className={`rounded-lg px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                historyTab === 'tx' ? 'bg-white text-[#2b5619] shadow-2xs' : 'text-[#5e6957] hover:text-[#1c2216]'
              }`}
            >
              Biến động số dư
            </button>
            <button
              type="button"
              onClick={() => setHistoryTab('topups')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                historyTab === 'topups' ? 'bg-white text-[#2b5619] shadow-2xs' : 'text-[#5e6957] hover:text-[#1c2216]'
              }`}
            >
              <span>Lịch sử nạp tiền</span>
              {pendingTopupCount > 0 && (
                <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-black text-amber-800">
                  {pendingTopupCount}
                </span>
              )}
            </button>
          </div>

          {historyTab === 'tx' ? (
            <>
              <WalletTransactionList
                items={txPage?.content ?? []}
                withdrawals={withdrawalsQuery.data}
                isLoading={txQuery.isLoading}
                mainBalance={wallet?.balance ?? 0}
                frozenBalance={wallet?.frozenBalance ?? 0}
                showHoldTab={true}
              />

              {txPage && txPage.totalPages > 1 && (
                <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#f1f4ed]">
                  <button
                    type="button"
                    disabled={page === 0}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border border-[#e8ece3] text-[#2b5619] hover:bg-[#f3f6ef] disabled:opacity-40 cursor-pointer transition-colors"
                  >
                    <ChevronLeft size={14} /> Trước
                  </button>
                  <span className="text-xs text-[#6e7767] font-medium px-2">
                    Trang {page + 1} / {txPage.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page + 1 >= txPage.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border border-[#e8ece3] text-[#2b5619] hover:bg-[#f3f6ef] disabled:opacity-40 cursor-pointer transition-colors"
                  >
                    Sau <ChevronRight size={14} />
                  </button>
                </div>
              )}
            </>
          ) : (
            <MyTopupList onStatusMessage={(text, error) => setNotice({ text, error })} />
          )}
        </div>

        {/* Right Column: Recent Withdrawals */}
        <div className="lg:col-span-5 xl:col-span-4 space-y-6">
          {/* Card: Lệnh rút tiền gần đây */}
          <div className="bg-white rounded-3xl p-6 border border-[#e8ece3] shadow-sm space-y-3">
            <div className="flex items-center gap-2.5 pb-2.5 border-b border-[#f1f4ed]">
              <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                <Building2 size={17} />
              </div>
              <div>
                <h4 className="text-base font-black text-[#1c2216]">Lệnh Rút Tiền</h4>
                <p className="text-[11px] text-[#788472]">5 giao dịch rút tiền gần nhất</p>
              </div>
            </div>
            <MyWithdrawalList limit={5} />
          </div>
        </div>
      </div>

      <TopupDialog
        open={topupOpen}
        onClose={() => setTopupOpen(false)}
        returnPath="/shop?tab=wallet"
        suggestedAmount={isNegativeBalance ? Math.abs(availableBalance) : undefined}
        description="Thanh toán qua PayOS (QR / chuyển khoản). Tiền vào số dư khả dụng ngay và không tính vào doanh thu."
      />
    </div>
  )
}
