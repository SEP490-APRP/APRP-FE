import React, { useState, useEffect, useMemo } from 'react'
import {
  Star,
  Search,
  Store,
  FileText,
  MessageSquare,
  AlertTriangle,
  Loader2,
  Clock,
  RotateCcw,
  Sparkles,
  Package,
  Layers,
  Image as ImageIcon,
} from 'lucide-react'
import { reviewService } from '@/services/review.service'
import type { ReviewResponse } from '@/services/review.types'
import { Button } from '@/components/ui/Button'
import { CustomSelect } from '@/components/common/CustomSelect'
import { ReviewOrderDetailModal, ReviewImageLightbox } from '@/features/review'
import { cn } from '@/utils'

type QuickFilter = 'ALL' | 'NEGATIVE' | 'UNREPLIED' | 'WITH_IMAGES'
type SortOrder = 'NEWEST' | 'OLDEST' | 'LOWEST_RATING' | 'HIGHEST_RATING'

export default function ReviewMonitoring() {
  const [reviews, setReviews] = useState<ReviewResponse[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [totalElements, setTotalElements] = useState(0)

  // Bộ lọc
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedStar, setSelectedStar] = useState<number | 'ALL'>('ALL')
  const [selectedShop, setSelectedShop] = useState<string>('ALL')
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('ALL')
  const [sortOrder, setSortOrder] = useState<SortOrder>('NEWEST')

  // Modals state
  const [viewingOrderId, setViewingOrderId] = useState<number | null>(null)
  const [lightboxImage, setLightboxImage] = useState<string | null>(null)

  const fetchReviews = async () => {
    try {
      setIsLoading(true)
      const res = await reviewService.getAllReviewsAdmin(page, 20)
      if (res.result) {
        setReviews(res.result.content || [])
        setTotalPages(res.result.totalPages || 1)
        setTotalElements(res.result.totalElements || 0)
      }
    } catch (err) {
      console.error('Lỗi khi tải danh sách đánh giá:', err)
      setReviews([])
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchReviews()
  }, [page])

  // Danh sách các shop duy nhất từ reviews hiện có
  const availableShops = useMemo(() => {
    const shops = new Set<string>()
    reviews.forEach((r) => {
      if (r.shopName) shops.add(r.shopName)
    })
    return Array.from(shops)
  }, [reviews])

  // Đếm số lượng review theo từng shop
  const shopCounts = useMemo(() => {
    const map: Record<string, number> = {}
    reviews.forEach((r) => {
      if (r.shopName) {
        map[r.shopName] = (map[r.shopName] || 0) + 1
      }
    })
    return map
  }, [reviews])

  // Thống kê KPI toàn sàn
  const stats = useMemo(() => {
    const total = reviews.length
    if (total === 0) {
      return {
        avgRating: 5.0,
        positivePercent: 100,
        negativeCount: 0,
        unrepliedCount: 0,
        hasImagesCount: 0,
      }
    }

    let starSum = 0
    let negative = 0
    let unreplied = 0
    let withImages = 0
    let positive = 0

    reviews.forEach((r) => {
      const star = Math.round(Number(r.ratingStar) || 5)
      starSum += star
      if (star <= 2) negative++
      if (star >= 4) positive++
      if (!r.replyFromShop) unreplied++
      if ((r.imageUrls && r.imageUrls.length > 0) || r.evidence) withImages++
    })

    return {
      avgRating: Math.round((starSum / total) * 10) / 10,
      positivePercent: Math.round((positive / total) * 100),
      negativeCount: negative,
      unrepliedCount: unreplied,
      hasImagesCount: withImages,
    }
  }, [reviews])

  // Lọc và sắp xếp danh sách đánh giá
  const filteredAndSortedList = useMemo(() => {
    return reviews
      .filter((rev) => {
        // Lọc theo số sao
        if (typeof selectedStar === 'number') {
          if (Math.round(Number(rev.ratingStar)) !== selectedStar) return false
        }

        // Lọc theo shop
        if (selectedShop !== 'ALL') {
          if (rev.shopName !== selectedShop) return false
        }

        // Lọc nhanh trạng thái
        if (quickFilter === 'NEGATIVE') {
          if (Math.round(Number(rev.ratingStar)) > 2) return false
        } else if (quickFilter === 'UNREPLIED') {
          if (Boolean(rev.replyFromShop)) return false
        } else if (quickFilter === 'WITH_IMAGES') {
          const hasImg = (rev.imageUrls && rev.imageUrls.length > 0) || Boolean(rev.evidence)
          if (!hasImg) return false
        }

        // Tìm kiếm đa năng
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase()
          const bName = (rev.fullName || rev.buyerName || '').toLowerCase()
          const sName = (rev.shopName || '').toLowerCase()
          const pName = (rev.productName || rev.boxType || rev.comboName || '').toLowerCase()
          const cmt = (rev.comment || '').toLowerCase()
          const ord = rev.orderId ? String(rev.orderId) : ''
          return (
            bName.includes(q) ||
            sName.includes(q) ||
            pName.includes(q) ||
            cmt.includes(q) ||
            ord.includes(q)
          )
        }

        return true
      })
      .sort((a, b) => {
        if (sortOrder === 'LOWEST_RATING') {
          return Number(a.ratingStar || 0) - Number(b.ratingStar || 0)
        }
        if (sortOrder === 'HIGHEST_RATING') {
          return Number(b.ratingStar || 0) - Number(a.ratingStar || 0)
        }
        if (sortOrder === 'OLDEST') {
          const dateA = new Date(a.createAt || a.createdAt || 0).getTime()
          const dateB = new Date(b.createAt || b.createdAt || 0).getTime()
          return dateA - dateB
        }
        // Default: NEWEST
        const dateA = new Date(a.createAt || a.createdAt || 0).getTime()
        const dateB = new Date(b.createAt || b.createdAt || 0).getTime()
        return dateB - dateA
      })
  }, [reviews, selectedStar, selectedShop, quickFilter, searchQuery, sortOrder])

  return (
    <div className="p-5 sm:p-6 pb-14 max-w-7xl mx-auto space-y-4 animate-in fade-in duration-200">
      {/* 1. Header & Tiêu đề trang (gọn gàng, đồng bộ chuẩn Admin) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-200/80">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg sm:text-xl font-extrabold text-gray-900 font-display tracking-tight">
              Giám Sát Đánh Giá &amp; Phản Hồi Toàn Sàn
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
              Chế độ chỉ xem
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Theo dõi mức độ hài lòng của khách hàng và chất lượng phục vụ của các nhà vườn mà không can thiệp nội dung.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => fetchReviews()}
          disabled={isLoading}
          leftIcon={<RotateCcw size={13} className={isLoading ? 'animate-spin' : ''} />}
          className="self-start sm:self-auto text-xs font-semibold rounded-lg h-8 px-3 shrink-0"
        >
          Làm mới
        </Button>
      </div>

      {/* 2. KPI Metrics Cards (Gọn, cân đối, không thừa khoảng trống) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Card 1: Tổng đánh giá */}
        <div className="bg-white rounded-xl p-3.5 border border-gray-200/80 shadow-2xs flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-gray-500">Tổng đánh giá</p>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <h4 className="text-xl font-extrabold text-gray-900 font-display">
                {totalElements || reviews.length}
              </h4>
              <span className="text-[11px] font-semibold text-[#326318]">
                ({stats.positivePercent}% tốt)
              </span>
            </div>
          </div>
          <div className="size-9 rounded-lg bg-emerald-50 text-[#326318] flex items-center justify-center shrink-0">
            <Star size={17} className="fill-[#326318]/15" />
          </div>
        </div>

        {/* Card 2: Điểm trung bình */}
        <div className="bg-white rounded-xl p-3.5 border border-gray-200/80 shadow-2xs flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-gray-500">Điểm trung bình</p>
            <div className="flex items-baseline gap-1 mt-0.5">
              <h4 className="text-xl font-extrabold text-gray-900 font-display">
                {stats.avgRating > 0 ? stats.avgRating.toFixed(1) : '5.0'}
              </h4>
              <span className="text-[11px] text-gray-400 font-semibold">/ 5.0</span>
            </div>
          </div>
          <div className="size-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Sparkles size={17} />
          </div>
        </div>

        {/* Card 3: Cảnh báo 1-2 sao */}
        <div
          className={cn(
            'bg-white rounded-xl p-3.5 border shadow-2xs flex items-center justify-between gap-3',
            stats.negativeCount > 0 ? 'border-rose-200 bg-rose-50/25' : 'border-gray-200/80',
          )}
        >
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-gray-500 flex items-center gap-1">
              <span>Tiêu cực (1–2</span>
              <Star size={10} className="fill-amber-400 text-amber-400 inline-block" />
              <span>)</span>
            </p>
            <h4
              className={cn(
                'text-xl font-extrabold font-display mt-0.5',
                stats.negativeCount > 0 ? 'text-rose-600' : 'text-gray-900',
              )}
            >
              {stats.negativeCount}
            </h4>
          </div>
          <div
            className={cn(
              'size-9 rounded-lg flex items-center justify-center shrink-0',
              stats.negativeCount > 0
                ? 'bg-rose-100 text-rose-600'
                : 'bg-gray-100 text-gray-400',
            )}
          >
            <AlertTriangle size={17} />
          </div>
        </div>

        {/* Card 4: Chưa phản hồi */}
        <div className="bg-white rounded-xl p-3.5 border border-gray-200/80 shadow-2xs flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-gray-500">Chưa Shop phản hồi</p>
            <h4 className="text-xl font-extrabold text-gray-900 font-display mt-0.5">
              {stats.unrepliedCount}
            </h4>
          </div>
          <div className="size-9 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
            <Store size={17} />
          </div>
        </div>
      </div>

      {/* 3. Toolbar: Tìm kiếm, CustomSelect size="sm" & Lọc nhanh */}
      <div className="bg-white rounded-xl p-3.5 border border-gray-200/80 shadow-2xs space-y-2.5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          {/* Ô tìm kiếm */}
          <div className="relative flex-1">
            <input
              type="text"
              placeholder="Tìm theo khách hàng, nhà vườn, sản phẩm, mã #ORD..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-8 pl-8 pr-3 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium text-gray-800 placeholder:text-gray-400 focus:outline-none focus:border-[#326318] focus:ring-2 focus:ring-[#326318]/15 focus:bg-white transition-all"
            />
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* CustomSelect: Chọn Nhà Vườn */}
            {availableShops.length > 0 && (
              <div className="w-[195px] shrink-0">
                <CustomSelect
                  ariaLabel="Lọc theo nhà vườn"
                  size="sm"
                  variant="outline"
                  menuMinWidth={240}
                  value={selectedShop}
                  onChange={(val) => setSelectedShop(String(val))}
                  options={[
                    { value: 'ALL', label: `Tất cả nhà vườn (${reviews.length})` },
                    ...availableShops.map((shop) => ({
                      value: shop,
                      label: `${shop} (${shopCounts[shop] || 0})`,
                    })),
                  ]}
                />
              </div>
            )}

            {/* CustomSelect: Sắp Xếp */}
            <div className="w-[175px] shrink-0">
              <CustomSelect<SortOrder>
                ariaLabel="Sắp xếp đánh giá"
                size="sm"
                variant="outline"
                menuMinWidth={210}
                value={sortOrder}
                onChange={setSortOrder}
                options={[
                  { value: 'NEWEST', label: 'Mới nhất trước' },
                  { value: 'OLDEST', label: 'Cũ nhất trước' },
                  { value: 'LOWEST_RATING', label: 'Sao thấp trước (Cần xử lý)' },
                  { value: 'HIGHEST_RATING', label: 'Sao cao trước' },
                ]}
              />
            </div>
          </div>
        </div>

        {/* Filter Pills (Mức sao & Trạng thái) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-gray-100 text-xs">
          {/* Mức sao */}
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[11px] font-semibold text-gray-500 mr-1">Mức sao:</span>
            <button
              type="button"
              onClick={() => setSelectedStar('ALL')}
              className={cn(
                'px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition-all cursor-pointer',
                selectedStar === 'ALL'
                  ? 'bg-gray-900 text-white'
                  : 'bg-gray-50 text-gray-600 hover:bg-gray-100 border border-gray-200',
              )}
            >
              Tất cả
            </button>
            {([5, 4, 3, 2, 1] as const).map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setSelectedStar(star)}
                className={cn(
                  'px-2 py-0.5 rounded-full text-[11px] font-semibold transition-all cursor-pointer inline-flex items-center gap-1',
                  selectedStar === star
                    ? 'bg-gray-900 text-white'
                    : 'bg-gray-50 text-gray-600 hover:bg-gray-100 border border-gray-200',
                )}
              >
                <span>{star}</span>
                <Star size={10} className="fill-amber-400 text-amber-400 shrink-0" />
              </button>
            ))}
          </div>

          {/* Trạng thái nhanh */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setQuickFilter('ALL')}
              className={cn(
                'px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition-all cursor-pointer',
                quickFilter === 'ALL'
                  ? 'bg-[#326318] text-white'
                  : 'bg-gray-50 text-gray-600 hover:bg-gray-100 border border-gray-200',
              )}
            >
              Tất cả ({reviews.length})
            </button>
            <button
              type="button"
              onClick={() => setQuickFilter('NEGATIVE')}
              className={cn(
                'px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1',
                quickFilter === 'NEGATIVE'
                  ? 'bg-rose-600 text-white'
                  : 'bg-rose-50/70 text-rose-700 hover:bg-rose-100 border border-rose-200',
              )}
            >
              <AlertTriangle size={11} />
              <span>Tiêu cực 1-2</span>
              <Star size={10} className="fill-amber-400 text-amber-400 shrink-0" />
              <span>({stats.negativeCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setQuickFilter('UNREPLIED')}
              className={cn(
                'px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1',
                quickFilter === 'UNREPLIED'
                  ? 'bg-amber-600 text-white'
                  : 'bg-amber-50/70 text-amber-800 hover:bg-amber-100 border border-amber-200',
              )}
            >
              <Clock size={11} />
              <span>Chưa phản hồi ({stats.unrepliedCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setQuickFilter('WITH_IMAGES')}
              className={cn(
                'px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1',
                quickFilter === 'WITH_IMAGES'
                  ? 'bg-sky-600 text-white'
                  : 'bg-sky-50/70 text-sky-700 hover:bg-sky-100 border border-sky-200',
              )}
            >
              <ImageIcon size={11} />
              <span>Có ảnh ({stats.hasImagesCount})</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4. Danh Sách Đánh Giá (Tỷ lệ gọn, sắc nét, cân đối chiều rộng) */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-14 gap-2.5 bg-white rounded-xl border border-gray-200/80 shadow-2xs">
          <Loader2 className="size-6 text-[#326318] animate-spin" />
          <p className="text-xs text-gray-500 font-semibold uppercase tracking-wider">
            Đang tải dữ liệu giám sát đánh giá...
          </p>
        </div>
      ) : filteredAndSortedList.length > 0 ? (
        <div className="space-y-2.5">
          {filteredAndSortedList.map((rev) => {
            const starCount = Math.round(Number(rev.ratingStar) || 5)
            const dateObj = rev.createAt || rev.createdAt ? new Date(rev.createAt || rev.createdAt!) : null
            const dateStr = dateObj
              ? dateObj.toLocaleDateString('vi-VN', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : 'Gần đây'

            const itemTypeLabel = rev.comboName
              ? 'Combo'
              : rev.boxType
                ? 'Túi Mù'
                : 'Sản Phẩm'

            const ItemIcon = rev.comboName ? Layers : rev.boxType ? Package : LeafIcon

            return (
              <div
                key={rev.id || rev.reviewId}
                className="bg-white rounded-xl p-3.5 sm:p-4 border border-gray-200/80 shadow-2xs hover:border-[#326318]/35 transition-colors space-y-2.5"
              >
                {/* Header Dòng 1: Khách hàng + Điểm sao + Thời gian + Phân loại | Đơn hàng + Shop + Mặt hàng */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-100 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="size-7 rounded-full bg-emerald-50 text-[#326318] border border-emerald-200/60 font-bold text-[11px] flex items-center justify-center shrink-0">
                      {(rev.fullName || rev.buyerName || 'U').charAt(0).toUpperCase()}
                    </div>
                    <span className="font-bold text-gray-900">
                      {rev.fullName || rev.buyerName || `Người dùng #${rev.buyerId}`}
                    </span>

                    <div className="flex text-amber-400 items-center">
                      {[...Array(5)].map((_, i) => (
                        <Star
                          key={i}
                          size={12}
                          className={
                            i < starCount
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-gray-200 fill-gray-100'
                          }
                        />
                      ))}
                    </div>

                    <span className="text-[11px] text-gray-400">{dateStr}</span>

                    <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 text-[10px] font-semibold uppercase tracking-wide">
                      {itemTypeLabel}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    {rev.orderId && (
                      <button
                        type="button"
                        onClick={() => setViewingOrderId(rev.orderId!)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gray-50 hover:bg-emerald-50 hover:text-[#326318] text-gray-700 font-semibold border border-gray-200/80 transition-colors cursor-pointer"
                        title="Xem chi tiết đơn hàng"
                      >
                        <FileText size={11} className="text-[#326318]" />
                        <span>#ORD-{rev.orderId}</span>
                      </button>
                    )}

                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gray-50 text-gray-600 border border-gray-200/80">
                      <Store size={11} className="text-[#326318]" />
                      <strong className="font-semibold text-gray-800">{rev.shopName || `Shop #${rev.shopId}`}</strong>
                    </span>

                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-[#326318] font-semibold border border-emerald-200/70 max-w-[200px] truncate">
                      <ItemIcon size={11} className="text-[#326318] shrink-0" />
                      <span className="truncate">
                        {rev.productName || rev.boxType || rev.comboName || 'Nông sản'}
                      </span>
                    </span>
                  </div>
                </div>

                {/* Nội dung bình luận + ảnh đính kèm + phản hồi từ Nhà Vườn */}
                <div className="space-y-2">
                  <p className="text-[13px] text-gray-800 leading-snug">
                    "{rev.comment}"
                  </p>

                  {(rev.imageUrls?.length || rev.evidence) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {rev.imageUrls && rev.imageUrls.length > 0 ? (
                        rev.imageUrls.map((img, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => setLightboxImage(img)}
                            className="size-11 rounded-lg overflow-hidden border border-gray-200 hover:border-[#326318] shrink-0 transition-transform hover:scale-105 cursor-pointer"
                            title="Nhấp để phóng to"
                          >
                            <img
                              src={img}
                              alt={`Ảnh ${i + 1}`}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ))
                      ) : rev.evidence ? (
                        <button
                          type="button"
                          onClick={() => setLightboxImage(rev.evidence ?? null)}
                          className="size-11 rounded-lg overflow-hidden border border-gray-200 hover:border-[#326318] shrink-0 transition-transform hover:scale-105 cursor-pointer"
                          title="Nhấp để phóng to"
                        >
                          <img
                            src={rev.evidence}
                            alt="Ảnh đính kèm"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ) : null}
                    </div>
                  )}

                  {rev.replyFromShop ? (
                    <div className="max-w-3xl bg-[#f5f9f2] px-3 py-2 rounded-lg border border-[#dcead1] border-l-[3px] border-l-[#326318] text-xs space-y-0.5">
                      <div className="flex items-center gap-1.5 text-[#2b5619] font-bold text-[11px]">
                        <MessageSquare size={12} className="text-[#326318] shrink-0" />
                        <span>Phản hồi từ Nhà Vườn</span>
                      </div>
                      <p className="text-xs text-gray-700 leading-snug">
                        {rev.replyFromShop}
                      </p>
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1.5 bg-amber-50/80 px-2.5 py-1 rounded-md border border-amber-200/70 text-[11px] font-medium text-amber-800">
                      <Clock size={12} className="text-amber-600 shrink-0" />
                      <span>Chưa có phản hồi từ nhà vườn</span>
                    </div>
                  )}
                </div>
              </div>
            )
          })}

          {/* Phân trang */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-3 border-t border-gray-200 text-xs">
              <span className="text-gray-500 font-medium">
                Trang {page + 1} / {totalPages} (Tổng {totalElements} đánh giá)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="px-3 py-1 text-xs font-semibold rounded-lg h-8"
                >
                  Trang trước
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= totalPages - 1}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1 text-xs font-semibold rounded-lg h-8"
                >
                  Trang tiếp
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="text-center py-12 bg-white rounded-xl border border-dashed border-gray-200 space-y-2">
          <Star className="size-8 text-gray-300 mx-auto" />
          <p className="text-sm font-bold text-gray-800">
            Không tìm thấy đánh giá nào
          </p>
          <p className="text-xs text-gray-500">
            Thử thay đổi từ khóa tìm kiếm hoặc điều chỉnh lại bộ lọc mức sao.
          </p>
        </div>
      )}

      {/* 5. Modal Chi Tiết Đơn Hàng */}
      <ReviewOrderDetailModal
        orderId={viewingOrderId}
        isOpen={Boolean(viewingOrderId)}
        onClose={() => setViewingOrderId(null)}
      />

      {/* 6. Modal Xem Ảnh Phóng To (Lightbox) */}
      <ReviewImageLightbox
        imageUrl={lightboxImage}
        onClose={() => setLightboxImage(null)}
      />
    </div>
  )
}

function LeafIcon({ size = 12, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
      <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
    </svg>
  )
}
