import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import { WithdrawDialog } from './WithdrawDialog'
import { WalletTransactionList } from './WalletTransactionList'
import { MyWithdrawalList } from './MyWithdrawalList'
import type { BankAccountResponse, WithdrawResponse } from '@/services/wallet.types'

const {
  bankAccountsStore,
  mockGetMyBankAccounts,
  mockAddBankAccount,
  completedWithdraw,
} = vi.hoisted(() => {
  const initialAccounts: BankAccountResponse[] = [
    {
      id: 1,
      bankName: 'Vietcombank',
      bankAccountNumber: '0071000000001',
      bankAccountHolder: 'NHA VUON 1',
      isDefault: true,
    },
  ]

  const mockGet = vi.fn().mockImplementation(async () => [...initialAccounts])
  const mockAdd = vi.fn().mockImplementation(
    async (req: {
      bankName: string
      bankAccountNumber: string
      bankAccountHolder: string
      setAsDefault?: boolean
    }) => {
      const created: BankAccountResponse = {
        id: initialAccounts.length + 1,
        bankName: req.bankName,
        bankAccountNumber: req.bankAccountNumber,
        bankAccountHolder: req.bankAccountHolder,
        isDefault: Boolean(req.setAsDefault),
      }
      initialAccounts.push(created)
      return created
    },
  )

  const withdraw: WithdrawResponse = {
    id: 1,
    walletId: 10,
    walletType: 'SHOP',
    userId: 5,
    ownerName: 'Vườn Rau Xuân Thới Sơn',
    amount: 100_000,
    fee: 0,
    receiveAmount: 100_000,
    status: 'COMPLETED',
    bankName: 'Vietcombank',
    bankAccountNumber: '0071000000001',
    bankAccountHolder: 'NHA VUON 1',
    adminNote: 'Đã chuyển khoản đủ 100.000đ qua Vietcombank',
    proofImageUrl: 'https://res.cloudinary.com/demo/image/upload/bill1.jpg',
    proofImageUrls: ['https://res.cloudinary.com/demo/image/upload/bill1.jpg'],
    createdAt: '2026-12-10T00:43:00',
    processedAt: '2026-12-10T00:45:00',
  }

  return {
    bankAccountsStore: initialAccounts,
    mockGetMyBankAccounts: mockGet,
    mockAddBankAccount: mockAdd,
    completedWithdraw: withdraw,
  }
})

vi.mock('@/services', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services')>()
  return {
    ...actual,
    authService: {
      ...actual.authService,
      getMyInfo: vi.fn().mockResolvedValue({
        code: 1000,
        result: {
          id: 5,
          bankName: 'Vietcombank',
          bankAccount: '0071000000001',
          bankAccountHolder: 'NHA VUON 1',
        },
      }),
    },
    walletApi: {
      ...actual.walletApi,
      getMyWallet: vi.fn().mockResolvedValue({
        walletId: 10,
        type: 'SHOP',
        userId: 5,
        balance: 50_000_000,
        availableBalance: 50_000_000,
      }),
      getMyWithdrawals: vi.fn().mockResolvedValue([completedWithdraw]),
      getMyBankAccounts: mockGetMyBankAccounts,
      addBankAccount: mockAddBankAccount,
    },
  }
})

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

describe('WithdrawDialog & Completed Withdrawal Display', () => {
  it('hiển thị nhiều tài khoản nhận tiền, mở dropdown ngân hàng và thêm tài khoản mới không ghi đè tài khoản cũ', async () => {
    renderWithQuery(
      <WithdrawDialog
        open={true}
        onClose={vi.fn()}
        defaults={{
          bankName: 'Vietcombank',
          bankAccountNumber: '0071000000001',
          bankAccountHolder: 'NHA VUON 1',
        }}
      />,
    )

    // Thấy tài khoản cũ Vietcombank trong danh sách chọn
    expect(await screen.findByText('Vietcombank')).toBeTruthy()
    expect(screen.getByText(/•••• 0001 · NHA VUON 1/)).toBeTruthy()

    // Bấm "+ Thêm tài khoản mới"
    fireEvent.click(screen.getByText('Thêm tài khoản mới'))

    const bankInput = screen.getByLabelText('Ngân hàng') as HTMLInputElement
    fireEvent.click(bankInput)
    expect(screen.getAllByText('Techcombank').length).toBeGreaterThan(0)
    expect(screen.getAllByText('BIDV').length).toBeGreaterThan(0)

    // Chọn BIDV và nhập STK mới
    fireEvent.click(screen.getAllByText('BIDV')[0])
    expect(bankInput.value).toBe('BIDV')

    fireEvent.change(screen.getByLabelText('Số tài khoản'), { target: { value: '0071000000012' } })
    fireEvent.click(screen.getByText('Lưu tài khoản ngân hàng mới'))

    await waitFor(() => {
      expect(mockAddBankAccount).toHaveBeenCalledWith({
        bankName: 'BIDV',
        bankAccountNumber: '0071000000012',
        bankAccountHolder: 'NHA VUON 1',
        setAsDefault: false,
      })
    })

    expect(
      await screen.findByText('Đã lưu tài khoản ngân hàng mới (giữ nguyên các tài khoản cũ).'),
    ).toBeTruthy()

    // Cả 2 tài khoản (Vietcombank và BIDV) đều tồn tại trong danh sách
    expect(bankAccountsStore).toHaveLength(2)
    expect(await screen.findByText('Vietcombank')).toBeTruthy()
    expect(await screen.findByText('BIDV')).toBeTruthy()
  })

  it('hiển thị dấu + và dòng Cộng vào ngân hàng kèm ảnh bill cho lệnh rút đã duyệt chuyển khoản', async () => {
    renderWithQuery(
      <>
        <WalletTransactionList
          items={[
            {
              id: 101,
              type: 'WITHDRAW_REQUESTED',
              amount: -100_000,
              balanceAfter: 49_900_000,
              description: 'Lệnh rút #1',
              createdAt: '2026-12-10T00:43:00',
            },
          ]}
          withdrawals={[completedWithdraw]}
        />
        <MyWithdrawalList />
      </>,
    )

    // Trong sổ biến động: +100.000 đ và Cộng vào Vietcombank •••• 0001
    expect(await screen.findAllByText(/\+100\.000\s*đ/)).not.toHaveLength(0)
    expect(screen.getByText(/Cộng vào Vietcombank •••• 0001$/)).toBeTruthy()

    // Bấm mở chi tiết "Đã duyệt chuyển khoản" thấy ảnh bill chuyển khoản
    fireEvent.click(screen.getByText('Đã duyệt chuyển khoản'))
    expect(await screen.findByText('Bill đã chuyển khoản (1)')).toBeTruthy()
  })
})
