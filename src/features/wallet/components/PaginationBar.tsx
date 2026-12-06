import { ChevronLeft, ChevronRight } from 'lucide-react'

interface PaginationBarProps {
  /** Trang hiện tại (0-based) */
  page: number
  /** Tổng số bản ghi */
  totalItems: number
  /** Số bản ghi mỗi trang */
  pageSize: number
  onPageChange: (page: number) => void
  onPageSizeChange?: (size: number) => void
  pageSizeOptions?: number[]
  itemLabel?: string
}

function getPageNumbers(current: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i)
  }
  const pages: Array<number | 'ellipsis'> = [0]
  const start = Math.max(1, current - 1)
  const end = Math.min(totalPages - 2, current + 1)

  if (start > 1) pages.push('ellipsis')
  for (let i = start; i <= end; i++) pages.push(i)
  if (end < totalPages - 2) pages.push('ellipsis')

  pages.push(totalPages - 1)
  return pages
}

/** Thanh phân trang dùng chung (0-based page) hỗ trợ đổi số dòng/trang và nhảy số trang */
export function PaginationBar({
  page,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [8, 15, 30],
  itemLabel = 'mục',
}: PaginationBarProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / Math.max(1, pageSize)))
  const safePage = Math.min(Math.max(0, page), totalPages - 1)
  const start = totalItems === 0 ? 0 : safePage * pageSize + 1
  const end = Math.min(totalItems, (safePage + 1) * pageSize)

  if (totalItems === 0 && !onPageSizeChange) return null

  const pageNumbers = getPageNumbers(safePage, totalPages)

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-gray-100 text-xs">
      <div className="flex flex-wrap items-center gap-3 text-gray-500">
        <span>
          Hiển thị{' '}
          <strong className="text-gray-800 tabular-nums">
            {start}–{end}
          </strong>{' '}
          / <strong className="text-gray-800 tabular-nums">{totalItems}</strong> {itemLabel}
        </span>

        {onPageSizeChange && totalItems > 0 && (
          <label className="inline-flex items-center gap-1.5">
            <span className="text-gray-400">Mỗi trang:</span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs font-semibold text-gray-700 outline-none focus:border-[#326318] cursor-pointer"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={safePage === 0}
            onClick={() => onPageChange(Math.max(0, safePage - 1))}
            className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-40 cursor-pointer transition-colors"
          >
            <ChevronLeft size={14} />
            <span className="hidden sm:inline">Trước</span>
          </button>

          {pageNumbers.map((num, idx) =>
            num === 'ellipsis' ? (
              <span key={`e-${idx}`} className="px-1.5 text-gray-400 select-none">
                …
              </span>
            ) : (
              <button
                key={num}
                type="button"
                onClick={() => onPageChange(num)}
                className={`min-w-[30px] rounded-xl px-2 py-1.5 font-bold tabular-nums transition-colors cursor-pointer ${
                  num === safePage
                    ? 'bg-[#326318] text-white shadow-2xs'
                    : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                }`}
              >
                {num + 1}
              </button>
            ),
          )}

          <button
            type="button"
            disabled={safePage + 1 >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages - 1, safePage + 1))}
            className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-40 cursor-pointer transition-colors"
          >
            <span className="hidden sm:inline">Sau</span>
            <ChevronRight size={14} />
          </button>
        </div>
      )}
    </div>
  )
}
