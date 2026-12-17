import React from 'react'
import { Flame, ArrowRight, MapPin } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { CampaignListDto } from '@/services/chatbot.service'
import { useChatbotStore } from '../stores/useChatbotStore'

interface CampaignListCardProps {
  data: CampaignListDto
}

export const CampaignListCard: React.FC<CampaignListCardProps> = ({ data }) => {
  const navigate = useNavigate()
  const setOpen = useChatbotStore((s) => s.setOpen)

  const go = (url?: string) => {
    if (!url) return
    setOpen(false)
    navigate(url)
  }

  const formatMoney = (v?: number) =>
    v !== undefined && v !== null ? new Intl.NumberFormat('vi-VN').format(v) + '\u00A0đ' : '0\u00A0đ'

  return (
    <div className="mt-3 w-full min-w-0 overflow-hidden p-3 rounded-xl bg-paper border border-leaf-200 shadow-xs space-y-2.5">
      <div className="flex items-center justify-between border-b border-line pb-2">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-leaf-700 text-sun-300">
            <Flame className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-ink leading-tight">{data.title}</h4>
            {data.subtitle && <p className="text-[10px] text-ink-muted">{data.subtitle}</p>}
          </div>
        </div>
      </div>

      {data.campaigns && data.campaigns.length > 0 ? (
        <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
          {data.campaigns.map((c) => {
            const pct = Math.min(100, Math.max(0, c.progressPercent ?? 0))
            return (
              <button
                key={c.campaignId}
                type="button"
                onClick={() => go(c.url || `/chien-dich/${c.campaignId}`)}
                className="w-full text-left p-2.5 rounded-xl bg-white border border-line hover:border-leaf-600 transition-all shadow-2xs cursor-pointer space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-bold text-ink line-clamp-2 leading-snug">
                    {c.title}
                  </span>
                  <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-leaf-100 text-leaf-800">
                    {c.statusLabel}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-sale">{formatMoney(c.pricePerKg)}/kg</span>
                  <span className="text-ink-muted">
                    {c.bookedKg ?? 0}/{c.targetKg ?? 0} kg ({pct}%)
                  </span>
                </div>

                <div className="w-full h-1.5 rounded-full bg-leaf-100 overflow-hidden">
                  <div
                    className="h-full bg-leaf-600 rounded-full transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                {c.collectionAddress && (
                  <div className="flex items-center gap-1 text-[10px] text-ink-muted truncate">
                    <MapPin className="w-3 h-3 text-leaf-700 shrink-0" />
                    <span className="truncate">{c.collectionAddress}</span>
                  </div>
                )}
              </button>
            )
          })}
        </div>
      ) : (
        <p className="text-xs text-ink-muted">Hiện chưa có chiến dịch mở đặt trước.</p>
      )}

      {data.navigationUrl && (
        <button
          type="button"
          onClick={() => go(data.navigationUrl)}
          className="w-full py-2 px-3 rounded-lg bg-leaf-700 hover:bg-leaf-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          <span>{data.navigationLabel || 'Xem tất cả Chiến dịch'}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  )
}

export default CampaignListCard
