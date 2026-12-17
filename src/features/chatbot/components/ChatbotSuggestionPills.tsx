import React, { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '@/stores'
import { useChatbotStore } from '../stores/useChatbotStore'
import { getRoleChatbotUiConfig } from '../config/roleChatbotConfig'

export const ChatbotSuggestionPills: React.FC = () => {
  const sendMessage = useChatbotStore((s) => s.sendMessage)
  const isLoading = useChatbotStore((s) => s.isLoading)
  const serverConfig = useChatbotStore((s) => s.serverConfig)
  const { user } = useAuth()
  const { pathname, search } = useLocation()
  const ui = getRoleChatbotUiConfig(user, serverConfig)

  const scrollRef = useRef<HTMLDivElement>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    setCanScrollLeft(el.scrollLeft > 4)
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
  }, [])

  useEffect(() => {
    updateScrollState()
    const onResize = () => updateScrollState()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [updateScrollState, ui.suggestions])

  const scrollBy = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' })
  }

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = scrollRef.current
    if (!el || el.scrollWidth <= el.clientWidth) return
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      el.scrollLeft += e.deltaY
    }
  }

  return (
    <div className="py-2.5 px-3 border-t border-line bg-leaf-50/70 min-w-0">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-leaf-700 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-sun-500 shrink-0" />
          <span className="truncate">Gợi ý cho {ui.roleBadge}:</span>
        </div>
        {(canScrollLeft || canScrollRight) && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => scrollBy(-180)}
              disabled={!canScrollLeft}
              aria-label="Cuộn gợi ý sang trái"
              className="p-0.5 rounded border border-leaf-200 bg-white text-leaf-800 hover:bg-leaf-100 disabled:opacity-35 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => scrollBy(180)}
              disabled={!canScrollRight}
              aria-label="Cuộn gợi ý sang phải"
              className="p-0.5 rounded border border-leaf-200 bg-white text-leaf-800 hover:bg-leaf-100 disabled:opacity-35 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      <div
        ref={scrollRef}
        onScroll={updateScrollState}
        onWheel={handleWheel}
        className="flex items-center gap-1.5 overflow-x-auto pb-1.5 scrollbar-chatbot-x"
      >
        {ui.suggestions.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={isLoading}
            onClick={() => sendMessage(item.prompt, `${pathname}${search}`)}
            className="flex-shrink-0 px-2.5 py-1 rounded-full bg-white border border-leaf-200 hover:border-leaf-700 hover:bg-leaf-100 text-leaf-800 text-xs font-medium transition-all shadow-2xs active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export default ChatbotSuggestionPills
