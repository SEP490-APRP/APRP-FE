import React from 'react'
import { LayoutDashboard, AlertCircle, ArrowRight } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { RoleDashboardDto } from '@/services/chatbot.service'
import { useChatbotStore } from '../stores/useChatbotStore'

interface RoleDashboardCardProps {
  data: RoleDashboardDto
}

const TONE_CLASS: Record<string, string> = {
  warn: 'border-sun-500/60 bg-sun-100/70 text-soil-800',
  danger: 'border-sale/40 bg-sale-soft text-sale',
  success: 'border-leaf-300 bg-leaf-50 text-leaf-800',
  normal: 'border-line bg-white text-ink',
}

export const RoleDashboardCard: React.FC<RoleDashboardCardProps> = ({ data }) => {
  const navigate = useNavigate()
  const setOpen = useChatbotStore((s) => s.setOpen)

  const go = (url?: string) => {
    if (!url) return
    setOpen(false)
    navigate(url)
  }

  return (
    <div className="mt-3 w-full min-w-0 overflow-hidden p-3 rounded-xl bg-paper border border-leaf-200 shadow-xs space-y-2.5">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="p-1.5 rounded-lg bg-leaf-700 text-sun-300 shrink-0">
            <LayoutDashboard className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="text-xs font-bold text-ink break-words leading-snug">{data.title}</h4>
            {data.subtitle && <p className="text-[10px] text-ink-muted break-words leading-snug mt-0.5">{data.subtitle}</p>}
          </div>
        </div>
        {data.badge && (
          <span className="shrink-0 max-w-full text-[10px] font-bold px-2 py-0.5 rounded-full bg-leaf-100 text-leaf-800 whitespace-nowrap">
            {data.badge}
          </span>
        )}
      </div>

      {data.highlights && data.highlights.length > 0 && (
        <div className="grid grid-cols-2 gap-1.5 min-w-0">
          {data.highlights.map((m, idx) => {
            const cls = TONE_CLASS[m.tone || 'normal'] || TONE_CLASS.normal
            const inner = (
              <>
                <div className="text-[10px] opacity-80 leading-tight break-words">{m.label}</div>
                <div className="text-xs font-extrabold mt-0.5 leading-snug break-words">{m.value}</div>
              </>
            )
            if (!m.url) {
              return (
                <div key={idx} className={`min-w-0 overflow-hidden text-left p-2 rounded-lg border ${cls}`}>
                  {inner}
                </div>
              )
            }
            return (
              <button
                key={idx}
                type="button"
                onClick={() => go(m.url)}
                className={`min-w-0 overflow-hidden text-left p-2 rounded-lg border transition-all hover:border-leaf-700 cursor-pointer active:scale-[0.98] ${cls}`}
              >
                {inner}
              </button>
            )
          })}
        </div>
      )}

      {data.alerts && data.alerts.length > 0 && (
        <div className="space-y-1.5 pt-0.5 min-w-0">
          {data.alerts.map((alert, idx) => (
            <div
              key={idx}
              className="flex items-start gap-1.5 min-w-0 p-2 rounded-lg bg-white border border-line text-[11px] text-ink leading-relaxed break-words"
            >
              <AlertCircle className="w-3.5 h-3.5 text-leaf-700 shrink-0 mt-0.5" />
              <span className="min-w-0 flex-1 break-words">{alert}</span>
            </div>
          ))}
        </div>
      )}

      {data.actions && data.actions.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {data.actions.map((act, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => go(act.url)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-leaf-700 hover:bg-leaf-800 text-white text-[11px] font-semibold cursor-pointer transition-colors"
            >
              <span>{act.label}</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default RoleDashboardCard
