import React from 'react'
import { Sparkles } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '@/stores'
import { useChatbotStore } from '../stores/useChatbotStore'
import { getRoleChatbotUiConfig, resolveWebPersona } from '../config/roleChatbotConfig'
import { ChatbotWindow } from './ChatbotWindow'

export const ChatbotFloatingWidget: React.FC = () => {
  const isOpen = useChatbotStore((s) => s.isOpen)
  const toggleOpen = useChatbotStore((s) => s.toggleOpen)
  const unreadCount = useChatbotStore((s) => s.unreadCount)
  const serverConfig = useChatbotStore((s) => s.serverConfig)
  const { user } = useAuth()
  const { pathname } = useLocation()
  const ui = getRoleChatbotUiConfig(user, serverConfig)
  const isHubWorkspace = resolveWebPersona(user) === 'HUB_ADMIN' && pathname.startsWith('/admin/hubs')
  const fabOffsetClass = isHubWorkspace ? 'right-5 bottom-20 sm:bottom-24' : 'right-5 bottom-4 sm:bottom-6'

  return (
    <>
      <ChatbotWindow />

      {!isOpen && (
        <aside
          aria-label={ui.assistantTitle}
          className={`fixed ${fabOffsetClass} z-40 flex flex-col items-end select-none pointer-events-auto transition-all duration-300 ease-in-out`}
        >
          <button
            type="button"
            onClick={toggleOpen}
            className="group relative size-12 sm:size-14 rounded-full bg-white border-2 border-leaf-700 text-ink shadow-lg hover:shadow-2xl hover:scale-105 active:scale-95 transition-all flex items-center justify-center cursor-pointer p-1.5"
            title={ui.fabTitle}
          >
            <img
              src="/logo-icon.png"
              alt={ui.assistantTitle}
              className="w-full h-full object-contain rounded-full transition-transform group-hover:scale-110 duration-200"
            />

            <div className="absolute -top-1 -right-1 size-5 rounded-full bg-gradient-to-tr from-leaf-700 to-leaf-600 border-2 border-white flex items-center justify-center shadow-xs">
              <Sparkles size={11} className="text-sun-300 animate-pulse" />
            </div>

            {unreadCount > 0 && (
              <span className="absolute -top-1.5 -left-1.5 size-5 rounded-full bg-sale text-white text-[10px] font-black flex items-center justify-center border-2 border-white shadow-md animate-bounce">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}

            <span className="absolute right-16 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-lg bg-ink/90 text-paper text-xs font-medium whitespace-nowrap shadow-md opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none hidden sm:inline-flex items-center gap-1.5 border border-white/10">
              <span className="w-2 h-2 rounded-full bg-leaf-300 animate-ping" />
              <span>{ui.assistantTitle}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/15 text-sun-300 font-bold">
                {ui.roleBadge}
              </span>
            </span>
          </button>
        </aside>
      )}
    </>
  )
}

export default ChatbotFloatingWidget
