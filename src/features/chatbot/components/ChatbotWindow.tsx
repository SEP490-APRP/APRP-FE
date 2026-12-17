import React, { useEffect } from 'react'
import { Sparkles, Trash2, X } from 'lucide-react'
import { useAuth, useAuthStore } from '@/stores'
import { authService } from '@/services'
import { globalShowAlert, globalShowConfirm } from '@/components/common/Popup'
import { getErrorMessage } from '@/utils'
import { useChatbotStore } from '../stores/useChatbotStore'
import { getRoleChatbotUiConfig } from '../config/roleChatbotConfig'
import { ChatbotMessageList } from './ChatbotMessageList'
import { ChatbotSuggestionPills } from './ChatbotSuggestionPills'
import { ChatbotInput } from './ChatbotInput'

export const ChatbotWindow: React.FC = () => {
  const isOpen = useChatbotStore((s) => s.isOpen)
  const toggleOpen = useChatbotStore((s) => s.toggleOpen)
  const clearHistory = useChatbotStore((s) => s.clearHistory)
  const syncScope = useChatbotStore((s) => s.syncScope)
  const isLoading = useChatbotStore((s) => s.isLoading)
  const serverConfig = useChatbotStore((s) => s.serverConfig)
  const { user, setUser } = useAuth()
  const userId = user?.id
  const scopeKey = `${userId || 'guest'}:${user?.role || 'guest'}:${user?.managedHubId ?? ''}:${user?.managedCampaignId ?? ''}`
  const ui = getRoleChatbotUiConfig(user, serverConfig)

  useEffect(() => {
    void syncScope(scopeKey, userId)
  }, [scopeKey, userId, syncScope])

  useEffect(() => {
    if (!isOpen || !user?.id) return
    let cancelled = false
    authService
      .getMyInfo()
      .then((res) => {
        if (cancelled) return
        const latestUser = useAuthStore.getState().user
        if (!latestUser || latestUser.id !== user.id) return
        const fetchedAvatar = (res.result?.logoUrl || res.result?.avatar || '').trim() || undefined
        const fetchedName = res.result?.fullName || res.result?.shopName || latestUser.name
        if (fetchedAvatar !== latestUser.avatar || fetchedName !== latestUser.name) {
          setUser({ ...latestUser, avatar: fetchedAvatar, name: fetchedName })
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [isOpen, user?.id, setUser])

  const handleClear = async () => {
    if (isLoading) return
    const confirmed = await globalShowConfirm(
      'Xóa đoạn hội thoại?',
      'Toàn bộ cuộc trò chuyện sẽ bị xóa và không thể khôi phục.',
      { confirmText: 'Xóa', cancelText: 'Hủy', isDestructive: true },
    )
    if (!confirmed) return
    try {
      await clearHistory()
    } catch (err) {
      void globalShowAlert(getErrorMessage(err, 'Không thể xóa đoạn hội thoại. Vui lòng thử lại.'), 'Lỗi', 'error')
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed bottom-4 right-3 sm:bottom-5 sm:right-6 z-40 w-[94vw] sm:w-[430px] h-[610px] max-h-[86dvh] flex flex-col rounded-2xl bg-paper shadow-2xl border border-line overflow-hidden transition-all duration-200">
      {/* Header theo vai trò */}
      <div className={`p-3.5 bg-gradient-to-r ${ui.headerGradientClass} text-white flex items-center justify-between shadow-xs flex-shrink-0 border-b border-leaf-900/30`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="relative shrink-0">
            <div className="w-10 h-10 rounded-full bg-white p-1 shadow-sm border border-white/50 flex items-center justify-center">
              <img
                src="/logo-icon.png"
                alt="CapNong Logo"
                className="w-full h-full object-contain rounded-full"
              />
            </div>
            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-leaf-300 border-2 border-leaf-700 animate-pulse" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h3 className="font-bold text-sm leading-tight text-white tracking-wide truncate">
                {ui.assistantTitle}
              </h3>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-sun-500/20 border border-sun-500/40 text-sun-300 font-bold whitespace-nowrap">
                {ui.roleBadge}
              </span>
            </div>
            <p className="text-[11px] text-leaf-100 flex items-center gap-1 mt-0.5 font-medium truncate">
              <Sparkles className="w-3 h-3 text-sun-300 shrink-0" />
              <span className="truncate">{ui.assistantSubtitle}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={isLoading}
            onClick={handleClear}
            className="p-1.5 rounded-lg text-leaf-100 hover:text-white hover:bg-white/20 active:scale-95 transition-all cursor-pointer disabled:opacity-40"
            title="Xóa đoạn hội thoại"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={toggleOpen}
            className="p-1.5 rounded-lg text-leaf-100 hover:text-white hover:bg-white/20 active:scale-95 transition-all cursor-pointer"
            title="Thu nhỏ cửa sổ"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <ChatbotMessageList />
      <ChatbotSuggestionPills />
      <ChatbotInput />
    </div>
  )
}

export default ChatbotWindow
