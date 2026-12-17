import React, { useState } from 'react'
import { Share2, ArrowRight, Copy, Check } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { ReferralSummaryDto } from '@/services/chatbot.service'
import { useUiStore } from '@/stores/useUiStore'
import { buildReferralShareUrl, copyToClipboard } from '@/utils'
import { useChatbotStore } from '../stores/useChatbotStore'

interface ReferralSummaryCardProps {
  data: ReferralSummaryDto
}

export const ReferralSummaryCard: React.FC<ReferralSummaryCardProps> = ({ data }) => {
  const navigate = useNavigate()
  const setOpen = useChatbotStore((s) => s.setOpen)
  const showToast = useUiStore((s) => s.showToast)
  const [copiedCode, setCopiedCode] = useState<string | null>(null)

  const formatMoney = (v?: number) =>
    v !== undefined && v !== null ? new Intl.NumberFormat('vi-VN').format(v) + '\u00A0đ' : '0\u00A0đ'

  const copyCode = async (code: string) => {
    const link = buildReferralShareUrl(code)
    const ok = await copyToClipboard(link)
    if (ok) {
      setCopiedCode(code)
      showToast(`Đã sao chép link giới thiệu ${code}`, 'success')
      setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 2000)
    } else {
      showToast('Không thể sao chép liên kết. Vui lòng thử lại.', 'error')
    }
  }

  return (
    <div className="mt-3 w-full min-w-0 overflow-hidden p-3 rounded-xl bg-paper border border-leaf-200 shadow-xs space-y-2.5">
      <div className="flex items-center justify-between border-b border-line pb-2">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-leaf-700 text-sun-300">
            <Share2 className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-ink">Tiếp thị liên kết (Affiliate)</h4>
            <p className="text-[10px] text-ink-muted">
              Hoa hồng {data.commissionRatePercent ?? 2}% · Ghi nhận {data.attributionDays ?? 7} ngày
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <div className="p-2 rounded-lg bg-leaf-50 border border-leaf-200">
          <div className="text-[10px] text-ink-muted">Đã nhận</div>
          <div className="text-xs font-extrabold text-leaf-800">{formatMoney(data.earnedAmount)}</div>
        </div>
        <div className="p-2 rounded-lg bg-sun-100/70 border border-sun-500/40">
          <div className="text-[10px] text-ink-muted">Đang chờ quyết toán</div>
          <div className="text-xs font-extrabold text-soil-800">{formatMoney(data.pendingAmount)}</div>
        </div>
        <div className="p-2 rounded-lg bg-white border border-line">
          <div className="text-[10px] text-ink-muted">Link đã tạo</div>
          <div className="text-xs font-bold text-ink">{data.totalLinks ?? 0} link</div>
        </div>
        <div className="p-2 rounded-lg bg-white border border-line">
          <div className="text-[10px] text-ink-muted">Đơn thành công</div>
          <div className="text-xs font-bold text-ink">{data.successfulOrders ?? 0} đơn</div>
        </div>
      </div>

      {data.topLinks && data.topLinks.length > 0 && (
        <div className="space-y-1">
          {data.topLinks.slice(0, 3).map((link) => (
            <div
              key={link.code}
              className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white border border-line text-[11px]"
            >
              <div className="min-w-0 truncate">
                <span className="font-bold text-leaf-800">{link.code}</span>
                <span className="text-ink-muted ml-1.5">{link.clicks ?? 0} lượt bấm</span>
              </div>
              <button
                type="button"
                onClick={() => void copyCode(link.code)}
                className="text-leaf-700 hover:text-leaf-900 p-1 cursor-pointer"
                title="Sao chép link giới thiệu"
              >
                {copiedCode === link.code ? <Check className="w-3.5 h-3.5 text-leaf-700" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          ))}
        </div>
      )}

      {data.navigationUrl && (
        <button
          type="button"
          onClick={() => {
            setOpen(false)
            navigate(data.navigationUrl!)
          }}
          className="w-full py-2 px-3 rounded-lg bg-leaf-700 hover:bg-leaf-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <span>{data.navigationLabel || 'Mở Ví & Affiliate'}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  )
}

export default ReferralSummaryCard
