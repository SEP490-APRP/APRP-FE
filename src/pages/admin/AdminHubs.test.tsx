import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { adminHubService, type DeliveryHub } from '@/services'
import { useAuthStore } from '@/stores/useAuthStore'
import AdminHubs from './AdminHubs'

const hubs = Array.from({ length: 23 }, (_, i) => ({
  hubId: i + 1,
  name: `Hub số ${i + 1}`,
  address: `${i + 1} Quang Trung`,
  latitude: 10.8,
  longitude: 106.6,
  active: true,
  waitingOrders: 0,
  unconfirmedOrders: i === 20 ? 2 : i === 21 ? 1 : 0,
  issueOrders: i === 21 ? 1 : 0,
})) as DeliveryHub[]

describe('AdminHubs', () => {
  afterEach(() => {
    useAuthStore.setState({ user: null, token: null })
    vi.restoreAllMocks()
  })

  it('chia 10 hub mỗi trang, ưu tiên hub có sự cố đối chất rồi tới hub chờ xác nhận lên đầu trang 1', async () => {
    useAuthStore.setState({
      user: { id: '1', name: 'Admin Tổng', email: 'admin@capnong.vn', role: 'admin', managedHubId: null },
      token: 't',
    })
    vi.spyOn(adminHubService, 'list').mockResolvedValue(hubs)
    vi.spyOn(adminHubService, 'listManagers').mockResolvedValue([])
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <AdminHubs />
        </QueryClientProvider>
      </MemoryRouter>,
    )
    const rows = () => within(screen.getAllByRole('rowgroup')[1]).getAllByRole('row')
    await screen.findAllByText('Hub số 1')
    expect(screen.getByRole('button', { name: /Nhân sự vận hành/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Thêm hub/i })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /Đối chất \(1\)/i }).length).toBeGreaterThan(0)
    expect(rows()).toHaveLength(10)
    expect(rows()[0].textContent).toContain('Hub số 22')
    expect(rows()[1].textContent).toContain('Hub số 21')

    fireEvent.click(screen.getByRole('button', { name: 'Trang 3' }))
    expect(rows()).toHaveLength(3)

    // Lọc chỉ các hub cần đối chất / chờ nhận
    fireEvent.click(screen.getByRole('tab', { name: /Cần đối chất \/ chờ nhận/ }))
    expect(rows()).toHaveLength(2)

    // Đổi bộ lọc thì về trang đầu
    fireEvent.click(screen.getByRole('tab', { name: /Đang hoạt động/ }))
    expect(rows()).toHaveLength(10)
  })

  it('Admin Hub chỉ thấy hub phụ trách và bị ẩn nút quản trị hub', async () => {
    useAuthStore.setState({
      user: {
        id: '2',
        name: 'Trực Hub Q7',
        email: 'hubq7@capnong.vn',
        role: 'admin',
        managedHubId: 5,
        managedHubName: 'Hub số 5',
      },
      token: 't',
    })
    vi.spyOn(adminHubService, 'list').mockResolvedValue([hubs[4]])
    vi.spyOn(adminHubService, 'orders').mockResolvedValue([])
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <AdminHubs />
        </QueryClientProvider>
      </MemoryRouter>,
    )
    await screen.findByText('Hub số 5')
    expect(screen.queryByRole('button', { name: /Thêm hub/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /Nhân sự vận hành/i })).toBeNull()
    expect(screen.getByRole('region', { name: /Thông tin điểm trung chuyển phụ trách/i })).toBeTruthy()
  })

  it('mở hộp thoại phân công nhanh ngay trên dòng Hub khi bấm nút Phân công', async () => {
    useAuthStore.setState({
      user: { id: '1', name: 'Admin Tổng', email: 'admin@capnong.vn', role: 'admin', managedHubId: null },
      token: 't',
    })
    vi.spyOn(adminHubService, 'list').mockResolvedValue([hubs[0]])
    vi.spyOn(adminHubService, 'listManagers').mockResolvedValue([
      {
        userId: 50,
        email: 'idle@capnong.vn',
        fullName: 'Nhân sự Sẵn sàng',
        status: 'LOCKED',
        scopeType: 'HUB',
        hubId: 99,
        hubName: 'Hub Cũ',
      },
    ])
    const updateSpy = vi.spyOn(adminHubService, 'updateManager').mockResolvedValue({
      userId: 50,
      email: 'idle@capnong.vn',
      fullName: 'Nhân sự Sẵn sàng',
      status: 'ACTIVE',
      scopeType: 'HUB',
      hubId: 1,
      hubName: 'Hub số 1',
    })

    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <AdminHubs />
        </QueryClientProvider>
      </MemoryRouter>,
    )

    await screen.findAllByText('Hub số 1')
    const assignButtons = screen.getAllByRole('button', { name: /Phân công/i })
    fireEvent.click(assignButtons[0])

    expect(await screen.findByRole('dialog', { name: /Phân công nhân sự cho Hub Hub số 1/i })).toBeTruthy()
    await screen.findByText('Nhân sự Sẵn sàng')
    fireEvent.click(screen.getByRole('button', { name: /Phân công ngay/i }))

    await screen.findByText(/Đã phân công Nhân sự Sẵn sàng/i)
    expect(updateSpy).toHaveBeenCalledWith(50, {
      scopeType: 'HUB',
      hubId: 1,
      status: 'ACTIVE',
    })
  })
})
