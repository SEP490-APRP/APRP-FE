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
  unconfirmedOrders: i === 20 ? 2 : 0,
})) as DeliveryHub[]

describe('AdminHubs', () => {
  afterEach(() => {
    useAuthStore.setState({ user: null, token: null })
    vi.restoreAllMocks()
  })

  it('chia 10 hub mỗi trang, hub có hàng chờ xác nhận nằm đầu trang 1', async () => {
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
    await screen.findByText('Hub số 1')
    expect(screen.getByRole('button', { name: /Nhân sự Admin Hub/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Thêm hub/i })).toBeTruthy()
    expect(rows()).toHaveLength(10)
    expect(rows()[0].textContent).toContain('Hub số 21')

    fireEvent.click(screen.getByRole('button', { name: 'Trang 3' }))
    expect(rows()).toHaveLength(3)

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
    render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <AdminHubs />
        </QueryClientProvider>
      </MemoryRouter>,
    )
    await screen.findByText('Hub số 5')
    expect(screen.queryByRole('button', { name: /Thêm hub/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /Nhân sự Admin Hub/i })).toBeNull()
    expect(screen.getByRole('button', { name: /Nhận hàng \/ Quét QR/i })).toBeTruthy()
  })
})
