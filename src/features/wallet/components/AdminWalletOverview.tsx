import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Banknote,
  Briefcase,
  Clock,
  Lock,
  Percent,
  RotateCcw,
  Search,
  TrendingUp,
  Users,
} from 'lucide-react'
import { formatVnd, parseBackendDate } from '@/services/wallet.service'
import type { OverviewPeriod, PlatformOverviewPartner, PlatformOverviewResponse } from '@/services/wallet.types'
import { CustomSelect } from '@/components/common/CustomSelect'
import { PaginationBar } from './PaginationBar'

export const OVERVIEW_PERIODS: { key: OverviewPeriod; label: string }[] = [
  { key: 'TODAY', label: 'Hôm nay' },
  { key: '7D', label: '7 ngày' },
  { key: '30D', label: '30 ngày' },
  { key: 'ALL', label: 'Tất cả' },
]

const PERIOD_TEXT: Record<OverviewPeriod, string> = {
  TODAY: 'hôm nay',
  '7D': '7 ngày',
  '30D': '30 ngày',
  ALL: 'từ trước tới nay',
}

type RoleFilter = 'ALL' | 'SHOP' | 'SHIPPER'
type PartnerSort = 'HELD_DESC' | 'BALANCE_DESC' | 'COD_DESC' | 'ORDERS_DESC'

const ROLE_TABS: { key: RoleFilter; label: string }[] = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'SHOP', label: 'Nhà vườn' },
  { key: 'SHIPPER', label: 'Tài xế' },
]

const daysSince = (value: unknown) => {
  const d = parseBackendDate(value as never)
  return d ? Math.max(0, Math.floor((Date.now() - d.getTime()) / 86_400_000)) : null
}

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-gray-100 bg-white p-5 shadow-sm ${className}`}>{children}</div>
}

function Label({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-gray-500">
      <span>{children}</span>
      {right}
    </div>
  )
}

function Row({ label, value, tone = 'text-gray-900' }: { label: string; value: string; tone?: string }) {
  return (
    <div className="mt-1 flex justify-between gap-2 text-xs text-gray-500">
      <span>{label}</span>
      <b className={`whitespace-nowrap tabular-nums ${tone}`}>{value}</b>
    </div>
  )
}

interface AdminWalletKpiStripProps {
  data?: PlatformOverviewResponse
  period: OverviewPeriod
  isLoading: boolean
  isError: boolean
  onRetry: () => void
  pendingWithdrawCount: number
  pendingWithdrawAmount: number
  onJumpToSection: (section: 'overview' | 'withdraw' | 'ledger') => void
}

/** Dải 4 KPI cốt lõi ở đầu trang Ví Sàn — bấm vào từng thẻ để chuyển nhanh tới tab tương ứng */
export function AdminWalletKpiStrip({
  data: o,
  period,
  isLoading,
  isError,
  onRetry,
  pendingWithdrawCount,
  pendingWithdrawAmount,
  onJumpToSection,
}: AdminWalletKpiStripProps) {
  const v = (n?: number | null) => (isLoading ? '...' : formatVnd(n ?? 0))
  const totalHeld = (o?.shopHeld ?? 0) + (o?.shipperHeld ?? 0)
  const commission = o?.commissionTotal ?? 0
  const codDays = daysSince(o?.codOldestCollectedAt)

  if (isError) {
    return (
      <div className="mb-6 flex items-center justify-between rounded-2xl border border-red-100 bg-red-50 p-4 text-sm font-semibold text-red-600">
        Không tải được số liệu ví sàn.
        <button
          type="button"
          onClick={onRetry}
          className="rounded-xl bg-white px-3 py-1.5 text-xs font-bold shadow-2xs cursor-pointer"
        >
          Thử lại
        </button>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4 mb-6">
      {/* 1. Số dư Ví Sàn */}
      <button
        type="button"
        onClick={() => onJumpToSection('ledger')}
        className="text-left rounded-2xl bg-gradient-to-br from-[#234b12] via-[#2d5f17] to-[#15310b] p-5 text-white shadow-md border border-white/10 hover:brightness-105 transition-all cursor-pointer flex flex-col justify-between"
      >
        <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-emerald-100/90">
          <span>Số dư Ví Sàn</span>
          <Briefcase size={15} className="text-emerald-200" />
        </div>
        <div className="mt-2 text-2xl lg:text-3xl font-black tabular-nums">
          {v(o?.platformBalance)}
        </div>
        <div className="mt-3 pt-2.5 border-t border-white/15 flex flex-wrap items-center justify-between text-[11px] text-emerald-100/85 gap-x-3 gap-y-1">
          <span className="whitespace-nowrap">Tạm giữ sàn: <strong className="text-white tabular-nums">{v(o?.platformHeld)}</strong></span>
          <span className="whitespace-nowrap font-bold text-emerald-200 tabular-nums">Hoa hồng: +{v(commission)}</span>
        </div>
      </button>

      {/* 2. Tiền đang giữ hộ đối tác */}
      <button
        type="button"
        onClick={() => onJumpToSection('overview')}
        className="text-left rounded-2xl border border-gray-100 bg-white p-5 shadow-sm hover:border-[#326318]/40 transition-all cursor-pointer flex flex-col justify-between"
      >
        <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-gray-500">
          <span>Tiền giữ hộ đối tác</span>
          <Lock size={15} className="text-[#326318]" />
        </div>
        <div className="mt-2 text-2xl lg:text-3xl font-black text-gray-900 tabular-nums">
          {v(totalHeld)}
        </div>
        <div className="mt-3 pt-2.5 border-t border-gray-100 flex flex-wrap items-center justify-between text-[11px] text-gray-500 gap-x-3 gap-y-1">
          <span className="whitespace-nowrap">Nhà vườn: <strong className="text-gray-800 tabular-nums">{v(o?.shopHeld)}</strong></span>
          <span className="whitespace-nowrap">Tài xế: <strong className="text-gray-800 tabular-nums">{v(o?.shipperHeld)}</strong></span>
        </div>
      </button>

      {/* 3. Rút tiền chờ duyệt */}
      <button
        type="button"
        onClick={() => onJumpToSection('withdraw')}
        className={`text-left rounded-2xl border p-5 shadow-sm transition-all cursor-pointer flex flex-col justify-between ${
          pendingWithdrawCount > 0
            ? 'border-amber-200 bg-amber-50/40 hover:border-amber-400'
            : 'border-gray-100 bg-white hover:border-gray-300'
        }`}
      >
        <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-amber-800">
          <span>Rút tiền chờ duyệt</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-800">
            <Clock size={11} />
            {pendingWithdrawCount} lệnh
          </span>
        </div>
        <div className="mt-2 text-2xl lg:text-3xl font-black text-amber-700 tabular-nums">
          {formatVnd(pendingWithdrawAmount)}
        </div>
        <div className="mt-3 pt-2.5 border-t border-amber-200/50 flex items-center justify-between text-[11px] text-amber-800/80">
          <span>{pendingWithdrawCount > 0 ? 'Bấm để mở QR & duyệt ngay' : 'Đã xử lý hết lệnh chờ'}</span>
          <span className="font-bold">Xem →</span>
        </div>
      </button>

      {/* 4. COD tài xế chưa nộp (chỉ phát sinh ở đơn luồng cũ không ký quỹ) */}
      <Card className="flex flex-col justify-between">
        <Label right={<Banknote size={15} className={(o?.codPendingAmount ?? 0) > 0 ? 'text-amber-600' : 'text-gray-400'} />}>
          COD tài xế chưa nộp
        </Label>
        <div
          className={`mt-2 text-2xl lg:text-3xl font-black tabular-nums ${
            (o?.codPendingAmount ?? 0) > 0 ? 'text-amber-600' : 'text-gray-900'
          }`}
        >
          {v(o?.codPendingAmount)}
        </div>
        <div className="mt-3 pt-2.5 border-t border-gray-100 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px] text-gray-500">
          {(o?.codPendingAmount ?? 0) > 0 || (o?.codPendingOrders ?? 0) > 0 ? (
            <>
              <span>
                {o?.codPendingOrders ?? 0} đơn · {o?.codPendingShippers ?? 0} tài xế
                {codDays !== null ? ` · ${codDays} ngày` : ''}
              </span>
              <Link
                to="/admin/cod"
                className="shrink-0 font-bold text-[#326318] hover:underline whitespace-nowrap"
              >
                Đối soát →
              </Link>
            </>
          ) : (
            <>
              <span className="text-emerald-700 font-medium">Đã đối soát ký quỹ tự động</span>
              <Link
                to="/admin/cod"
                className="shrink-0 font-semibold text-gray-400 hover:text-gray-600 whitespace-nowrap"
                title="Mở trang kiểm tra COD cũ cần đối soát"
              >
                Kiểm tra →
              </Link>
            </>
          )}
        </div>
      </Card>
    </div>
  )
}

interface AdminWalletOverviewProps {
  data?: PlatformOverviewResponse
  period: OverviewPeriod
  isLoading: boolean
}

/** Tab 1: Phân tích hoa hồng/GMV/hoàn tiền và Bảng số dư đối tác có tìm kiếm, sắp xếp & phân trang */
export function AdminWalletOverview({ data: o, period, isLoading }: AdminWalletOverviewProps) {
  const [tableRole, setTableRole] = useState<RoleFilter>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<PartnerSort>('HELD_DESC')
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(8)

  const commission = o?.commissionTotal ?? 0
  const farmerPct = commission > 0 ? ((o?.farmerFee ?? 0) / commission) * 100 : 0
  const v = (n?: number | null) => (isLoading ? '...' : formatVnd(n ?? 0))

  // Reset về trang 1 khi thay đổi bộ lọc, từ khóa hoặc sắp xếp
  useEffect(() => {
    setPage(0)
  }, [tableRole, searchQuery, sortBy, pageSize])

  const roleCounts = useMemo(() => {
    const raw = o?.partners ?? []
    let shop = 0
    let shipper = 0
    for (const p of raw) {
      if (p.role === 'SHOP') shop++
      else shipper++
    }
    return { ALL: raw.length, SHOP: shop, SHIPPER: shipper }
  }, [o?.partners])

  const filteredPartners = useMemo<PlatformOverviewPartner[]>(() => {
    const q = searchQuery.trim().toLowerCase()
    const base = (o?.partners ?? []).filter((p) => {
      if (tableRole !== 'ALL' && p.role !== tableRole) return false
      if (!q) return true
      return p.name.toLowerCase().includes(q) || String(p.walletId).includes(q)
    })

    return [...base].sort((a, b) => {
      if (sortBy === 'BALANCE_DESC') return b.balance - a.balance
      if (sortBy === 'COD_DESC') return (b.codHolding ?? 0) - (a.codHolding ?? 0)
      if (sortBy === 'ORDERS_DESC') return b.pendingOrders - a.pendingOrders
      return b.held - a.held
    })
  }, [o?.partners, tableRole, searchQuery, sortBy])

  const pagedPartners = useMemo(
    () => filteredPartners.slice(page * pageSize, (page + 1) * pageSize),
    [filteredPartners, page, pageSize],
  )

  return (
    <div className="space-y-6">
      {/* 4 Thẻ phân tích chi tiết theo kỳ */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card>
          <Label right={<Percent size={14} className="text-[#326318]" />}>Hoa hồng đã nhận</Label>
          <div className="mt-2 text-2xl font-black text-[#326318] tabular-nums">{v(commission)}</div>
          <p className="text-[11px] text-gray-400">Trong {PERIOD_TEXT[period]}</p>
          <div className="my-2.5 flex h-2 overflow-hidden rounded-full bg-gray-100">
            <i className="block h-full bg-[#326318]" style={{ width: `${farmerPct}%` }} />
            <i className="block h-full bg-[#8fbf6a]" style={{ width: `${commission > 0 ? 100 - farmerPct : 0}%` }} />
          </div>
          <Row label="Phí nông dân 10%" value={v(o?.farmerFee)} />
          <Row label="Phí giao hàng 3%" value={v(o?.shipperFee)} />
        </Card>

        <Card>
          <Label right={<TrendingUp size={14} className="text-[#326318]" />}>Tổng giá trị đơn quyết toán</Label>
          <div className="mt-2 text-2xl font-black text-gray-900 tabular-nums">{v(o?.settledGmv)}</div>
          <p className="text-xs text-gray-500 mt-1">
            {o?.settledOrders ?? 0} đơn hoàn tất ({PERIOD_TEXT[period]})
          </p>
          <div className="mt-3 pt-2 border-t border-gray-100">
            <Row
              label="Sàn bù mã giảm giá / phí ship"
              value={`-${v((o?.voucherSubsidy ?? 0) + (o?.freeshipSubsidy ?? 0))}`}
              tone="text-red-600"
            />
          </div>
        </Card>

        <Card>
          <Label right={<Users size={14} className="text-gray-400" />}>Khả dụng đối tác</Label>
          <div className="mt-2 text-2xl font-black text-gray-900 tabular-nums">
            {v((o?.shopAvailable ?? 0) + (o?.shipperAvailable ?? 0))}
          </div>
          <p className="text-[11px] text-gray-400 mb-2">Số dư đối tác có thể yêu cầu rút</p>
          <Row label="Ví Nhà vườn" value={v(o?.shopAvailable)} />
          <Row
            label="Ví Tài xế"
            value={v(o?.shipperAvailable)}
            tone={(o?.shipperAvailable ?? 0) < 0 ? 'text-red-600' : 'text-gray-900'}
          />
        </Card>

        <Card>
          <Label right={<RotateCcw size={14} className="text-amber-600" />}>Hoàn tiền khách hàng</Label>
          <div className="mt-2 text-2xl font-black text-gray-900 tabular-nums">{v(o?.refundAmount)}</div>
          <p className="text-xs text-gray-500 mt-1">
            {o?.refundOrders ?? 0} đơn đã hoàn tiền vào ví người mua
          </p>
          <div className="mt-3 pt-2 border-t border-gray-100">
            <Row label="Đơn đang chờ hoàn tất" value={`${o?.heldOrders ?? 0} đơn`} />
          </div>
        </Card>
      </div>

      {/* Bảng đối tác có tìm kiếm, lọc, sắp xếp và phân trang */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-black text-gray-900">Chi tiết số dư & tiền đang giữ theo đối tác</h3>
            <p className="text-xs text-gray-500">
              Theo dõi khoản đang tạm giữ theo đơn, số dư có thể rút và COD chưa nộp của từng Nhà vườn / Tài xế
            </p>
          </div>
        </div>

        {/* Thanh tìm kiếm + lọc + sắp xếp */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-gray-100">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="size-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tên đối tác, mã ví..."
                className="pl-8 pr-3 py-1.5 text-xs bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-[#326318] focus:bg-white w-56"
              />
            </div>

            <div className="flex flex-nowrap items-center gap-1 overflow-x-auto scrollbar-none">
              {ROLE_TABS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTableRole(t.key)}
                  className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                    tableRole === t.key
                      ? 'border-[#326318] bg-[#326318] text-white'
                      : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {t.label} ({roleCounts[t.key]})
                </button>
              ))}
            </div>
          </div>

          <div className="inline-flex items-center gap-2 text-xs text-gray-500">
            <span>Sắp xếp:</span>
            <div className="w-[210px]">
              <CustomSelect<PartnerSort>
                ariaLabel="Sắp xếp đối tác"
                size="sm"
                variant="outline"
                value={sortBy}
                onChange={setSortBy}
                options={[
                  { value: 'HELD_DESC', label: 'Đang tạm giữ cao nhất' },
                  { value: 'BALANCE_DESC', label: 'Số dư rút được cao nhất' },
                  { value: 'ORDERS_DESC', label: 'Nhiều đơn chờ hoàn tất' },
                  { value: 'COD_DESC', label: 'COD chưa nộp cao nhất' },
                ]}
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50/60 text-left text-[11px] uppercase text-gray-500">
                <th className="px-3 py-2.5">Đối tác</th>
                <th className="px-3 py-2.5">Vai trò</th>
                <th className="px-3 py-2.5 text-right">Đang tạm giữ</th>
                <th className="px-3 py-2.5 text-right">Số dư rút được</th>
                <th className="px-3 py-2.5 text-right">Đơn chờ hoàn tất</th>
                <th className="px-3 py-2.5 text-right">COD chưa nộp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {pagedPartners.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-xs text-gray-400">
                    {isLoading
                      ? 'Đang tải danh sách đối tác...'
                      : (o?.partners?.length ?? 0) === 0
                        ? 'Chưa có ví đối tác nào.'
                        : 'Không tìm thấy đối tác phù hợp với bộ lọc.'}
                  </td>
                </tr>
              ) : (
                pagedPartners.map((p) => (
                  <tr key={p.walletId} className="hover:bg-gray-50/70 transition-colors">
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-gray-900">{p.name}</p>
                      <p className="text-[11px] text-gray-400">Ví #{p.walletId}</p>
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          p.role === 'SHOP' ? 'bg-purple-50 text-purple-700' : 'bg-blue-50 text-blue-700'
                        }`}
                      >
                        {p.role === 'SHOP' ? 'Nhà vườn' : 'Tài xế'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-amber-600 tabular-nums">
                      {formatVnd(p.held)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-bold tabular-nums ${
                        p.balance < 0 ? 'text-red-600' : 'text-gray-900'
                      }`}
                    >
                      {formatVnd(p.balance)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-gray-800 tabular-nums">
                      {p.pendingOrders}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-amber-600 tabular-nums">
                      {p.role === 'SHIPPER' ? formatVnd(p.codHolding ?? 0) : '–'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          page={page}
          totalItems={filteredPartners.length}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          itemLabel="đối tác"
        />
      </Card>
    </div>
  )
}
