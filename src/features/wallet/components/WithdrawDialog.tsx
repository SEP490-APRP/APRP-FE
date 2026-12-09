import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Building2, X, Loader2, CheckCircle2, ChevronDown, Check, Plus, ArrowLeft } from 'lucide-react'
import {
  MIN_WITHDRAW_AMOUNT,
  VN_BANKS,
  formatVnd,
  withdrawErrorMessage,
} from '@/services/wallet.service'
import { useShopProfile } from '@/features/shop'
import {
  useAddBankAccount,
  useMyBankAccounts,
  useMyWallet,
  useMyWithdrawals,
  useRequestWithdraw,
} from '../hooks/useWalletQueries'

export interface WithdrawBankDefaults {
  bankName?: string | null
  bankAccountNumber?: string | null
  bankAccountHolder?: string | null
}

interface SavedBankAccount {
  id?: number
  bankName: string
  accountNumber: string
  holder: string
  isDefault?: boolean
}

interface WithdrawDialogProps {
  open: boolean
  onClose: () => void
  /** Thông tin ngân hàng điền sẵn (vd. hồ sơ shop). Không có thì lấy từ danh sách tài khoản đã lưu */
  defaults?: WithdrawBankDefaults
  onSuccess?: (message: string) => void
}

const QUICK_AMOUNTS = [50_000, 100_000, 200_000, 500_000]

function bankAccountKey(bank: string, num: string): string {
  return `${bank.trim().toLowerCase()}|${num.replace(/\s+/g, '')}`
}

function maskAccountNumber(accountNumber: string): string {
  const clean = accountNumber.replace(/\s+/g, '')
  if (clean.length <= 4) return clean
  return `•••• ${clean.slice(-4)}`
}

/** Popup rút tiền dùng chung cho Shop, Shipper và Buyer */
export function WithdrawDialog(props: WithdrawDialogProps) {
  if (!props.open) return null
  return <WithdrawDialogContent {...props} />
}

function WithdrawDialogContent({ onClose, defaults, onSuccess }: WithdrawDialogProps) {
  const walletQuery = useMyWallet(true)
  const historyQuery = useMyWithdrawals(true)
  const bankAccountsQuery = useMyBankAccounts(true)
  const profileQuery = useShopProfile()
  const addBankMutation = useAddBankAccount()
  const mutation = useRequestWithdraw()

  const [mode, setMode] = useState<'select' | 'add'>('select')
  const [selectedKey, setSelectedKey] = useState<string | null>(null)

  const [draftBankName, setDraftBankName] = useState('')
  const [draftAccountNumber, setDraftAccountNumber] = useState('')
  const [draftHolder, setDraftHolder] = useState('')
  const [setAsDefault, setSetAsDefault] = useState(false)

  const [amountText, setAmountText] = useState('')
  const [note, setNote] = useState('')
  const [touched, setTouched] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const [bankSavedNotice, setBankSavedNotice] = useState<string | null>(null)
  const [done, setDone] = useState<{ amount: number; bankName: string; accountNumber: string } | null>(null)

  const [bankDropdownOpen, setBankDropdownOpen] = useState(false)
  const [bankFiltering, setBankFiltering] = useState(false)
  const bankDropdownRef = useRef<HTMLDivElement>(null)

  const available = Math.max(0, Number(walletQuery.data?.availableBalance ?? walletQuery.data?.balance ?? 0))
  const profile = profileQuery.data

  const profileBankName = defaults?.bankName || profile?.bankName || ''
  const profileBankNumber = (
    defaults?.bankAccountNumber ||
    profile?.bankAccountNumber ||
    profile?.bankAccount ||
    ''
  ).replace(/\s+/g, '')
  const profileBankHolder = (
    defaults?.bankAccountHolder ||
    profile?.bankAccountHolder ||
    profile?.bankAccountName ||
    ''
  ).toUpperCase()

  // Gộp danh sách tài khoản từ API /wallets/bank-accounts, kèm fallback hồ sơ / lịch sử nếu API chưa trả về
  const knownAccounts = useMemo<SavedBankAccount[]>(() => {
    const map = new Map<string, SavedBankAccount>()
    const pushIfValid = (
      b?: string | null,
      n?: string | null,
      h?: string | null,
      id?: number,
      isDefault?: boolean,
    ) => {
      const cleanBank = (b ?? '').trim()
      const cleanNum = (n ?? '').replace(/\s+/g, '')
      const cleanHolder = (h ?? '').trim().toUpperCase()
      if (!cleanBank || !cleanNum || !cleanHolder) return
      const key = bankAccountKey(cleanBank, cleanNum)
      if (!map.has(key)) {
        map.set(key, { id, bankName: cleanBank, accountNumber: cleanNum, holder: cleanHolder, isDefault })
      }
    }

    for (const acc of bankAccountsQuery.data ?? []) {
      pushIfValid(acc.bankName, acc.bankAccountNumber, acc.bankAccountHolder, acc.id, acc.isDefault)
    }
    pushIfValid(profileBankName, profileBankNumber, profileBankHolder, undefined, map.size === 0)
    for (const item of historyQuery.data ?? []) {
      pushIfValid(item.bankName, item.bankAccountNumber, item.bankAccountHolder)
    }
    return Array.from(map.values())
  }, [bankAccountsQuery.data, profileBankName, profileBankNumber, profileBankHolder, historyQuery.data])

  const isAddMode = mode === 'add' || knownAccounts.length === 0

  const selectedAccount = useMemo(() => {
    if (knownAccounts.length === 0) return null
    if (selectedKey) {
      const hit = knownAccounts.find((a) => bankAccountKey(a.bankName, a.accountNumber) === selectedKey)
      if (hit) return hit
    }
    return knownAccounts.find((a) => a.isDefault) ?? knownAccounts[0]
  }, [knownAccounts, selectedKey])

  const activeBankName = isAddMode ? draftBankName : (selectedAccount?.bankName ?? '')
  const activeAccountNumber = isAddMode ? draftAccountNumber : (selectedAccount?.accountNumber ?? '')
  const activeHolder = isAddMode ? draftHolder : (selectedAccount?.holder ?? '')

  // Đóng dropdown ngân hàng khi click ra ngoài
  useEffect(() => {
    if (!bankDropdownOpen) return
    const handlePointerDown = (ev: MouseEvent) => {
      if (bankDropdownRef.current && !bankDropdownRef.current.contains(ev.target as Node)) {
        setBankDropdownOpen(false)
        setBankFiltering(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [bankDropdownOpen])

  const filteredBanks = useMemo(() => {
    if (!bankFiltering || !draftBankName.trim()) return VN_BANKS
    const q = draftBankName.trim().toLowerCase()
    return VN_BANKS.filter(
      (b) => b.name.toLowerCase().includes(q) || b.code.toLowerCase().includes(q),
    )
  }, [bankFiltering, draftBankName])

  const validDraftFields =
    draftBankName.trim().length > 0 &&
    /^\d{6,20}$/.test(draftAccountNumber) &&
    draftHolder.trim().length >= 2

  const amount = Number(amountText.replace(/\D/g, '') || 0)

  const errors = useMemo(() => {
    const e: Record<string, string> = {}
    if (!activeBankName.trim()) e.bankName = 'Chọn hoặc nhập tên ngân hàng'
    if (!/^\d{6,20}$/.test(activeAccountNumber)) e.accountNumber = 'Số tài khoản gồm 6–20 chữ số'
    if (activeHolder.trim().length < 2) e.holder = 'Nhập tên chủ tài khoản'
    if (amount < MIN_WITHDRAW_AMOUNT) e.amount = `Tối thiểu ${formatVnd(MIN_WITHDRAW_AMOUNT)}`
    else if (amount > available) e.amount = `Vượt số dư khả dụng (${formatVnd(available)})`
    return e
  }, [activeBankName, activeAccountNumber, activeHolder, amount, available])

  const canWithdraw = available >= MIN_WITHDRAW_AMOUNT

  const handlePrepareNewAccount = () => {
    setMode('add')
    setDraftBankName('')
    setDraftAccountNumber('')
    setDraftHolder(profileBankHolder || selectedAccount?.holder || '')
    setSetAsDefault(knownAccounts.length === 0)
    setServerError(null)
    setBankSavedNotice(null)
    setBankFiltering(false)
    setBankDropdownOpen(true)
  }

  const handleSaveNewBankAccount = async () => {
    if (!validDraftFields || addBankMutation.isPending) {
      setTouched(true)
      return
    }
    setServerError(null)
    setBankSavedNotice(null)
    const cleanBank = draftBankName.trim()
    const cleanNum = draftAccountNumber.replace(/\s+/g, '')
    const cleanHolder = draftHolder.trim().toUpperCase()
    try {
      await addBankMutation.mutateAsync({
        bankName: cleanBank,
        bankAccountNumber: cleanNum,
        bankAccountHolder: cleanHolder,
        setAsDefault: setAsDefault || knownAccounts.length === 0,
      })
      setSelectedKey(bankAccountKey(cleanBank, cleanNum))
      setMode('select')
      setBankSavedNotice('Đã lưu tài khoản ngân hàng mới (giữ nguyên các tài khoản cũ).')
    } catch {
      setServerError('Không thể lưu tài khoản ngân hàng mới. Vui lòng kiểm tra lại.')
    }
  }

  const submit = async (ev: FormEvent) => {
    ev.preventDefault()
    setTouched(true)
    setServerError(null)
    if (Object.keys(errors).length > 0) return
    const submitBank = activeBankName.trim()
    const submitNum = activeAccountNumber
    const submitHolder = activeHolder.trim().toUpperCase()
    try {
      await mutation.mutateAsync({
        bankName: submitBank,
        bankAccountNumber: submitNum,
        bankAccountHolder: submitHolder,
        amount,
        note: note.trim() || undefined,
      })
      setDone({ amount, bankName: submitBank, accountNumber: submitNum })
      onSuccess?.(`Đã gửi yêu cầu rút ${formatVnd(amount)}. Admin sẽ chuyển khoản trong 1–2 ngày làm việc.`)
    } catch (err) {
      setServerError(withdrawErrorMessage(err))
    }
  }

  const fieldClass = (bad?: string) =>
    `w-full rounded-2xl border px-4 py-3 text-sm font-semibold text-[#1c2216] outline-none focus:ring-2 focus:ring-[#326318]/30 ${
      touched && bad ? 'border-[#e2554f] bg-[#fff7f6]' : 'border-[#e3e8dd] bg-white'
    }`
  const errText = (k: string) =>
    touched && errors[k] ? <p className="mt-1 text-[11px] font-bold text-[#c5221f]">{errors[k]}</p> : null

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="withdraw-title"
      onClick={(e) => e.target === e.currentTarget && !mutation.isPending && onClose()}
    >
      <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-white shadow-2xl">
        <div className="flex items-center justify-between px-6 pt-5 pb-3 border-b border-[#f1f4ed]">
          <div className="flex items-center gap-2">
            <div className="size-9 rounded-xl bg-[#eef5e8] text-[#326318] flex items-center justify-center">
              <Building2 size={18} />
            </div>
            <h2 id="withdraw-title" className="text-lg font-black text-[#1c2216]">
              Rút tiền về ngân hàng
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="size-9 rounded-full hover:bg-[#f3f6ef] flex items-center justify-center text-[#6e7767] cursor-pointer"
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        {done != null ? (
          <div className="px-6 py-8 text-center space-y-3">
            <CheckCircle2 size={48} className="mx-auto text-[#326318]" />
            <p className="text-base font-black text-[#1c2216]">Đã gửi yêu cầu rút {formatVnd(done.amount)}</p>
            <p className="text-xs text-[#6e7767]">
              Số tiền đã được trừ khỏi số dư khả dụng. Admin sẽ chuyển khoản về {done.bankName} ·{' '}
              {maskAccountNumber(done.accountNumber)} trong 1–2 ngày làm việc. Nếu yêu cầu bị từ chối, tiền được hoàn lại vào ví.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-2 px-6 py-2.5 rounded-full bg-[#326318] text-white text-xs font-black uppercase cursor-pointer"
            >
              Xong
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="px-6 py-5 space-y-4" noValidate>
            <div className="rounded-2xl bg-gradient-to-br from-[#326318] to-[#1f420e] text-white p-4">
              <div className="text-[11px] opacity-80 font-bold">SỐ DƯ KHẢ DỤNG</div>
              <div className="text-2xl font-black">{walletQuery.isLoading ? '...' : formatVnd(available)}</div>
              <div className="text-[11px] opacity-80">Rút tối thiểu {formatVnd(MIN_WITHDRAW_AMOUNT)} mỗi lần, miễn phí</div>
            </div>

            {!walletQuery.isLoading && !canWithdraw && (
              <div className="rounded-2xl bg-[#fff6e5] text-[#9a6400] text-xs font-bold p-3">
                Số dư chưa đủ {formatVnd(MIN_WITHDRAW_AMOUNT)} để rút. Tiền đang tạm giữ sẽ vào số dư khi đơn hoàn tất.
              </div>
            )}

            {bankSavedNotice && (
              <div className="rounded-2xl bg-[#eef6e8] text-[#254b12] text-xs font-bold px-3.5 py-2.5 flex items-center gap-1.5">
                <CheckCircle2 size={14} className="text-[#326318] shrink-0" />
                <span>{bankSavedNotice}</span>
              </div>
            )}

            {!isAddMode ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-[#4a5443]">
                    Chọn tài khoản nhận tiền ({knownAccounts.length})
                  </span>
                  <button
                    type="button"
                    onClick={handlePrepareNewAccount}
                    className="inline-flex items-center gap-1 text-xs font-extrabold text-[#326318] hover:underline cursor-pointer"
                  >
                    <Plus size={13} /> Thêm tài khoản mới
                  </button>
                </div>

                <div className="max-h-44 overflow-y-auto space-y-2 pr-0.5">
                  {knownAccounts.map((acc) => {
                    const key = bankAccountKey(acc.bankName, acc.accountNumber)
                    const selected =
                      selectedAccount != null &&
                      bankAccountKey(selectedAccount.bankName, selectedAccount.accountNumber) === key
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setSelectedKey(key)
                          setServerError(null)
                        }}
                        className={`w-full text-left rounded-2xl border px-3.5 py-2.5 flex items-center gap-3 transition cursor-pointer ${
                          selected
                            ? 'border-[#326318] bg-[#f4f9f0] ring-1 ring-[#326318]/30'
                            : 'border-[#e3e8dd] bg-white hover:bg-[#f8faf5]'
                        }`}
                      >
                        <span
                          className={`size-4 rounded-full border flex items-center justify-center shrink-0 ${
                            selected ? 'border-[#326318] bg-[#326318]' : 'border-[#c5cec0]'
                          }`}
                        >
                          {selected && <span className="size-1.5 rounded-full bg-white" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-sm font-black text-[#1c2216]">{acc.bankName}</span>
                            {acc.isDefault && (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-[#eaf5e1] text-[#2b5619]">
                                Mặc định
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-semibold text-[#525e4c] truncate">
                            {maskAccountNumber(acc.accountNumber)} · {acc.holder}
                          </div>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-3 rounded-2xl border border-[#dce6d3] bg-[#f9fbf7] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-[#254b12]">Thêm tài khoản ngân hàng mới</span>
                  {knownAccounts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('select')
                        setBankDropdownOpen(false)
                        setServerError(null)
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#525e4c] hover:text-[#1c2216] cursor-pointer"
                    >
                      <ArrowLeft size={12} /> Chọn tài khoản đã lưu
                    </button>
                  )}
                </div>

                <div ref={bankDropdownRef} className="relative">
                  <label className="block text-xs font-black text-[#4a5443] mb-1" htmlFor="wd-bank">
                    Ngân hàng
                  </label>
                  <div className="relative">
                    <input
                      id="wd-bank"
                      value={draftBankName}
                      onFocus={() => {
                        setBankFiltering(false)
                        setBankDropdownOpen(true)
                      }}
                      onClick={() => {
                        setBankFiltering(false)
                        setBankDropdownOpen(true)
                      }}
                      onChange={(e) => {
                        setDraftBankName(e.target.value)
                        setBankFiltering(true)
                        setBankDropdownOpen(true)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setBankDropdownOpen(false)
                          setBankFiltering(false)
                        }
                      }}
                      placeholder="Chọn hoặc nhập tên ngân hàng"
                      className={`${fieldClass(errors.bankName)} pr-10`}
                      autoComplete="off"
                      role="combobox"
                      aria-expanded={bankDropdownOpen}
                      aria-controls="wd-bank-dropdown"
                    />
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-label="Mở danh sách ngân hàng"
                      onClick={() => {
                        setBankFiltering(false)
                        setBankDropdownOpen((prev) => !prev)
                      }}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[#5d6856] hover:bg-[#f3f6ef] cursor-pointer"
                    >
                      <ChevronDown
                        size={16}
                        className={`transition-transform ${bankDropdownOpen ? 'rotate-180' : ''}`}
                      />
                    </button>
                  </div>

                  {bankDropdownOpen && (
                    <div
                      id="wd-bank-dropdown"
                      role="listbox"
                      className="absolute left-0 right-0 z-30 mt-1.5 max-h-52 overflow-y-auto rounded-2xl border border-[#d6e0ce] bg-white py-1.5 shadow-xl"
                    >
                      {filteredBanks.length > 0 ? (
                        filteredBanks.map((b) => {
                          const selected = draftBankName.trim().toLowerCase() === b.name.toLowerCase()
                          return (
                            <button
                              key={b.code}
                              type="button"
                              role="option"
                              aria-selected={selected}
                              onClick={() => {
                                setDraftBankName(b.name)
                                setBankDropdownOpen(false)
                                setBankFiltering(false)
                              }}
                              className={`w-full px-4 py-2.5 text-left text-sm flex items-center justify-between transition cursor-pointer ${
                                selected
                                  ? 'bg-[#eef5e8] font-black text-[#254b12]'
                                  : 'font-semibold text-[#1c2216] hover:bg-[#f6f9f3]'
                              }`}
                            >
                              <span className="flex items-center gap-2">
                                <span>{b.name}</span>
                                <span className="text-[11px] font-bold text-[#788472] bg-[#f1f4ed] px-1.5 py-0.5 rounded-md">
                                  {b.code}
                                </span>
                              </span>
                              {selected && <Check size={15} className="text-[#326318] shrink-0" />}
                            </button>
                          )
                        })
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setBankDropdownOpen(false)
                            setBankFiltering(false)
                          }}
                          className="w-full px-4 py-2.5 text-left text-xs font-bold text-[#326318] hover:bg-[#f6f9f3] cursor-pointer"
                        >
                          Sử dụng ngân hàng &ldquo;{draftBankName.trim()}&rdquo;
                        </button>
                      )}
                    </div>
                  )}
                  {errText('bankName')}
                </div>

                <div>
                  <label className="block text-xs font-black text-[#4a5443] mb-1" htmlFor="wd-number">
                    Số tài khoản
                  </label>
                  <input
                    id="wd-number"
                    inputMode="numeric"
                    value={draftAccountNumber}
                    onChange={(e) => setDraftAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 20))}
                    placeholder="Nhập số tài khoản"
                    className={fieldClass(errors.accountNumber)}
                  />
                  {errText('accountNumber')}
                </div>

                <div>
                  <label className="block text-xs font-black text-[#4a5443] mb-1" htmlFor="wd-holder">
                    Tên chủ tài khoản
                  </label>
                  <input
                    id="wd-holder"
                    value={draftHolder}
                    onChange={(e) => setDraftHolder(e.target.value.toUpperCase())}
                    placeholder="NGUYEN VAN A"
                    className={fieldClass(errors.holder)}
                  />
                  {errText('holder')}
                </div>

                {knownAccounts.length > 0 && (
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#4a5443] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={setAsDefault}
                      onChange={(e) => setSetAsDefault(e.target.checked)}
                      className="rounded border-[#c5cec0] text-[#326318] focus:ring-[#326318]"
                    />
                    <span>Đặt làm tài khoản mặc định</span>
                  </label>
                )}

                <button
                  type="button"
                  disabled={addBankMutation.isPending}
                  onClick={handleSaveNewBankAccount}
                  className="w-full py-2.5 px-4 rounded-2xl border border-dashed border-[#326318] bg-[#eef6e8] hover:bg-[#e1eed7] disabled:opacity-60 text-[#254b12] text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  {addBankMutation.isPending ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Plus size={15} />
                  )}
                  Lưu tài khoản ngân hàng mới
                </button>
              </div>
            )}

            <div>
              <label className="block text-xs font-black text-[#4a5443] mb-1" htmlFor="wd-amount">
                Số tiền rút
              </label>
              <div className="relative">
                <input
                  id="wd-amount"
                  inputMode="numeric"
                  value={amount ? amount.toLocaleString('vi-VN') : ''}
                  onChange={(e) => setAmountText(e.target.value)}
                  placeholder={`Tối thiểu ${MIN_WITHDRAW_AMOUNT.toLocaleString('vi-VN')}`}
                  className={`${fieldClass(errors.amount)} pr-10`}
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-[#7e8779]">đ</span>
              </div>
              <div className="flex flex-wrap gap-2 mt-2">
                {QUICK_AMOUNTS.filter((v) => v <= available).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setAmountText(String(v))}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-bold border cursor-pointer ${
                      amount === v ? 'bg-[#326318] text-white border-[#326318]' : 'border-[#e3e8dd] text-[#326318] hover:bg-[#f3f6ef]'
                    }`}
                  >
                    {v.toLocaleString('vi-VN')}
                  </button>
                ))}
                {available >= MIN_WITHDRAW_AMOUNT && (
                  <button
                    type="button"
                    onClick={() => setAmountText(String(Math.floor(available)))}
                    className="px-3 py-1.5 rounded-full text-[11px] font-bold border border-[#e3e8dd] text-[#326318] hover:bg-[#f3f6ef] cursor-pointer"
                  >
                    Rút hết
                  </button>
                )}
              </div>
              {errText('amount')}
            </div>

            <div>
              <label className="block text-xs font-black text-[#4a5443] mb-1" htmlFor="wd-note">
                Ghi chú (không bắt buộc)
              </label>
              <input
                id="wd-note"
                value={note}
                maxLength={255}
                onChange={(e) => setNote(e.target.value)}
                className={fieldClass()}
              />
            </div>

            {serverError && (
              <div className="rounded-2xl bg-[#fdeeed] text-[#c5221f] text-xs font-bold p-3">{serverError}</div>
            )}

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-3 rounded-full border border-[#e3e8dd] text-xs font-black text-[#4a5443] uppercase cursor-pointer"
              >
                Huỷ
              </button>
              <button
                type="submit"
                disabled={mutation.isPending || !canWithdraw}
                className="flex-[2] py-3 rounded-full bg-[#326318] hover:bg-[#254b12] disabled:opacity-50 text-white text-xs font-black uppercase flex items-center justify-center gap-2 cursor-pointer"
              >
                {mutation.isPending && <Loader2 size={14} className="animate-spin" />}
                Gửi yêu cầu rút tiền
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
