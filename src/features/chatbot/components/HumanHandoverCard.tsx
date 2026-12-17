import React from 'react'
import { Headphones, Phone, MessageSquare, ExternalLink, Mail } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { HumanHandoverDto } from '@/services/chatbot.service'
import { useAuth } from '@/stores'
import { useChatbotStore } from '../stores/useChatbotStore'
import { resolveWebMessageRoute, resolveWebPersona } from '../config/roleChatbotConfig'

interface HumanHandoverCardProps {
  handover: HumanHandoverDto
}

export const HumanHandoverCard: React.FC<HumanHandoverCardProps> = ({ handover }) => {
  const navigate = useNavigate()
  const { user } = useAuth()
  const setOpen = useChatbotStore((s) => s.setOpen)
  const persona = resolveWebPersona(user)
  const messageRoute = resolveWebMessageRoute(persona)

  const handleOpenP2pChat = () => {
    if (!messageRoute) return
    setOpen(false)
    navigate(messageRoute)
  }

  return (
    <div className="mt-3 p-3.5 rounded-xl bg-leaf-50/80 border border-leaf-200 shadow-sm space-y-3">
      <div className="flex items-center gap-2 text-leaf-900 text-xs font-bold border-b border-leaf-200/70 pb-2">
        <Headphones className="w-4 h-4 text-leaf-700 flex-shrink-0" />
        <span>Kênh Hỗ Trợ Trực Tuyến CapNong</span>
      </div>

      <p className="text-xs text-soil-700 leading-relaxed">
        {handover.note || 'Bạn có thể gửi tin nhắn trực tiếp cho CSKH hoặc nhà vườn tại hộp thư hệ thống:'}
      </p>

      {(handover.hotline || handover.zaloUrl || handover.email) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          {handover.hotline && (
            <a
              href={`tel:${handover.hotline}`}
              className="flex items-center gap-2 p-2 rounded-lg bg-white border border-line hover:border-leaf-600 text-xs font-semibold text-ink transition-colors shadow-2xs"
            >
              <div className="p-1.5 rounded-md bg-leaf-100 text-leaf-700">
                <Phone className="w-3.5 h-3.5" />
              </div>
              <div>
                <div className="text-[10px] text-ink-muted">Tổng đài hỗ trợ</div>
                <span className="text-leaf-800">{handover.hotline}</span>
              </div>
            </a>
          )}

          {handover.zaloUrl && (
            <a
              href={handover.zaloUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 p-2 rounded-lg bg-white border border-line hover:border-leaf-600 text-xs font-semibold text-ink transition-colors shadow-2xs"
            >
              <div className="p-1.5 rounded-md bg-sun-100 text-soil-700">
                <ExternalLink className="w-3.5 h-3.5" />
              </div>
              <div>
                <div className="text-[10px] text-ink-muted">Zalo hỗ trợ</div>
                <span className="text-leaf-800">Zalo CapNong</span>
              </div>
            </a>
          )}

          {handover.email && (
            <a
              href={`mailto:${handover.email}`}
              className="flex items-center gap-2 p-2 rounded-lg bg-white border border-line hover:border-leaf-600 text-xs font-semibold text-ink transition-colors shadow-2xs sm:col-span-2"
            >
              <div className="p-1.5 rounded-md bg-paper text-leaf-700">
                <Mail className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] text-ink-muted">Email hỗ trợ</div>
                <span className="text-leaf-800 truncate block">{handover.email}</span>
              </div>
            </a>
          )}
        </div>
      )}

      {handover.triggerP2pChat && messageRoute && (
        <button
          type="button"
          onClick={handleOpenP2pChat}
          className="w-full py-2.5 px-3 rounded-lg bg-leaf-700 hover:bg-leaf-800 active:scale-[0.98] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
        >
          <MessageSquare className="w-4 h-4" />
          <span>{persona === 'SHOP' || persona === 'SYSTEM_ADMIN' ? 'Mở Hộp Thư Tin Nhắn' : 'Mở Chat Trực Tiếp (CSKH / Nhà Vườn)'}</span>
        </button>
      )}
    </div>
  )
}
