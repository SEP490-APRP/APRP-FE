import React from 'react'
import { Sparkles, Utensils, ArrowRight, HeartPulse, ShoppingCart, Eye, CheckCircle2, AlertTriangle, Lightbulb } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import type { MealPlanBridgeDto, AiItemOption } from '@/services/chatbot.service'
import { useChatbotStore } from '../stores/useChatbotStore'

interface MealPlanBridgeCardProps {
  bridge: MealPlanBridgeDto
  isHistory?: boolean
}

export const MealPlanBridgeCard: React.FC<MealPlanBridgeCardProps> = ({ bridge, isHistory = false }) => {
  const navigate = useNavigate()
  const selectOption = useChatbotStore((s) => s.selectOption)
  const setOpen = useChatbotStore((s) => s.setOpen)
  const isLoading = useChatbotStore((s) => s.isLoading)

  const formatPrice = (val?: number) => {
    if (!val) return '0\u00A0đ'
    return new Intl.NumberFormat('vi-VN').format(val) + '\u00A0đ'
  }

  const title = bridge.conditionName || bridge.topic || 'Tư Vấn Dinh Dưỡng Theo Thể Trạng'
  const advice = bridge.healthAdvice || bridge.suggestionSummary
  const sampleMeals = bridge.sampleMeals || bridge.sampleDishes || []
  const goodProduce = bridge.goodProduce || []
  const avoidProduce = bridge.avoidProduce || []
  const products = bridge.recommendedProducts || bridge.recommendedProduce || []
  const ctaMessage = bridge.ctaMessage || '💡 Gợi ý từ CapNong: Để tự động lập thực đơn chi tiết cho cả tuần, phân tích bệnh lý chuyên sâu và cập nhật hồ sơ cá nhân của bạn, bạn có thể truy cập trang Kế Hoạch Bữa Ăn & Hồ Sơ Sức Khỏe AI nhé!'
  const targetUrl = bridge.planUrl || bridge.ctaUrl || '/ke-hoach-an-uong'
  const actionLabel = bridge.actionLabel || bridge.ctaLabel || 'Lên Kế Hoạch Bữa Ăn & Cập Nhật Hồ Sơ Sức Khỏe'

  const handleViewDetail = (e: React.MouseEvent, item: AiItemOption) => {
    e.stopPropagation()
    setOpen(false)
    if (item.itemType === 'MYSTERY_BOX') {
      navigate(item.itemId ? `/mystery-box/${item.itemId}` : '/combo-tui-mu')
    } else if (item.itemType === 'BUILD_COMBO' || item.itemType === 'COMBO') {
      navigate(item.itemId ? `/combo/${item.itemId}` : '/combo-tui-mu')
    } else {
      navigate(`/san-pham/${item.itemId}`)
    }
  }

  return (
    <div className="mt-3 space-y-3.5 rounded-2xl border border-leaf-200 bg-leaf-50/70 p-3 shadow-xs sm:p-4">
      {/* 1. Header Card */}
      <div className="flex items-start justify-between border-b border-leaf-200 pb-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex-shrink-0 rounded-xl bg-leaf-600 p-2 text-white shadow-2xs">
            <HeartPulse className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold leading-snug text-ink sm:text-sm">{title}</h4>
            <span className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-leaf-700">
              <Sparkles className="h-3 w-3 text-sun-500" />
              Trợ lý dinh dưỡng AI CapNong
            </span>
          </div>
        </div>
      </div>

      {/* 2. Lời khuyên dinh dưỡng & Giải thích y khoa */}
      {advice && (
        <div className="space-y-1.5 rounded-xl border border-line bg-white p-3 shadow-2xs">
          <div className="flex items-center gap-1.5 text-xs font-bold text-leaf-700">
            <Lightbulb className="h-3.5 w-3.5 text-soil-600" />
            <span>Lời Khuyên Dinh Dưỡng & Cơ Chế Sức Khỏe:</span>
          </div>
          <p className="whitespace-pre-line text-xs leading-relaxed text-ink">{advice}</p>
        </div>
      )}

      <p className="text-xs leading-relaxed text-ink-muted">
        Nội dung chỉ mang tính tham khảo, không thay thế tư vấn y khoa. Nếu bạn đang điều trị bệnh, hãy hỏi ý kiến bác sĩ trước khi thay đổi chế độ ăn.
      </p>

      {/* 3. Gợi ý thực đơn mẫu trong ngày */}
      {sampleMeals.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
            <Utensils className="h-3.5 w-3.5 text-leaf-700" />
            <span>Gợi Ý Thực Đơn Mẫu Trong Ngày:</span>
          </div>
          <div className="space-y-1.5">
            {sampleMeals.map((meal, idx) => (
              <div
                key={idx}
                className="rounded-lg border border-line bg-white p-2 text-xs font-medium leading-snug text-ink shadow-2xs"
              >
                {meal}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Nhóm nông sản nên dùng & cần hạn chế */}
      {(goodProduce.length > 0 || avoidProduce.length > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          {goodProduce.length > 0 && (
            <div className="p-2.5 rounded-xl bg-leaf-50 border border-leaf-200 space-y-1.5">
              <div className="flex items-center gap-1 text-xs font-bold text-leaf-800">
                <CheckCircle2 className="w-3.5 h-3.5 text-leaf-600" />
                <span>Nông sản khuyên dùng:</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {goodProduce.map((g, idx) => (
                  <span
                    key={idx}
                    className="px-2 py-0.5 rounded-md bg-white text-leaf-800 text-xs font-semibold border border-leaf-200 shadow-2xs"
                  >
                    {g}
                  </span>
                ))}
              </div>
            </div>
          )}

          {avoidProduce.length > 0 && (
            <div className="p-2.5 rounded-xl bg-sale-soft border border-sale/30 space-y-1.5">
              <div className="flex items-center gap-1 text-xs font-bold text-sale">
                <AlertTriangle className="w-3.5 h-3.5 text-sale" />
                <span>Nông sản nên hạn chế:</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {avoidProduce.map((a, idx) => (
                  <span
                    key={idx}
                    className="px-2 py-0.5 rounded-md bg-white text-sale text-xs font-semibold border border-sale/25 shadow-2xs"
                  >
                    {a}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. Gợi ý nông sản sạch có sẵn tại CapNong */}
      {products.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
            <span>Nông sản sạch phù hợp đang có tại nhà vườn:</span>
          </div>
          <div className="space-y-1.5">
            {products.map((item) => (
              <div
                key={`${item.itemType}-${item.itemId}`}
                onClick={(e) => handleViewDetail(e, item)}
                className="group flex cursor-pointer items-center justify-between rounded-xl border border-line bg-white p-2 text-xs shadow-2xs transition-all hover:border-leaf-600"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="h-9 w-9 flex-shrink-0 rounded-lg border border-line object-cover transition-transform group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-leaf-50 text-leaf-700">
                      <Utensils className="h-4 w-4" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-ink transition-colors group-hover:text-leaf-700">
                      {item.name}
                    </p>
                    <div className="flex items-center gap-1 text-xs">
                      <span className="font-bold text-sale">
                        {formatPrice(item.salePrice || item.price)}
                      </span>
                      {item.unit && <span className="text-ink-muted">/ {item.unit}</span>}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => handleViewDetail(e, item)}
                    className="flex cursor-pointer items-center gap-0.5 whitespace-nowrap rounded-md border border-leaf-600/30 px-2 py-1 text-xs font-semibold text-leaf-700 hover:border-leaf-600 hover:bg-leaf-50"
                    title="Xem chi tiết nông sản"
                  >
                    <Eye className="h-3 w-3" />
                    <span>Chi tiết</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      selectOption(item, 1)
                    }}
                    disabled={isLoading || isHistory}
                    className="flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md bg-leaf-600 px-2 py-1 text-xs font-semibold text-white shadow-2xs transition-all hover:bg-leaf-700 disabled:opacity-50"
                    title={isHistory ? 'Hỏi lại để cập nhật giá & tồn kho mới nhất' : 'Chọn mua vào giỏ'}
                  >
                    <ShoppingCart className="h-3 w-3" />
                    <span>Chọn</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6. Hộp gợi ý chuyển tiếp & Kêu gọi hành động (CTA Box) */}
      <div className="p-3 rounded-xl bg-leaf-100/80 border border-leaf-200 space-y-2">
        <p className="text-xs text-leaf-900 font-medium leading-relaxed">
          {ctaMessage}
        </p>
        <Link
          to={targetUrl}
          onClick={() => setOpen(false)}
          className="w-full py-2.5 px-3 text-xs font-bold text-white bg-leaf-600 hover:bg-leaf-700 active:scale-[0.99] rounded-xl shadow-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
        >
          <span>{actionLabel}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  )
}

export default MealPlanBridgeCard
