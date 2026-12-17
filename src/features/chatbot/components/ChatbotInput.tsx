import React, { useState, useRef, useEffect } from 'react'
import { Send, Loader2 } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '@/stores'
import { useChatbotStore } from '../stores/useChatbotStore'
import { getRoleChatbotUiConfig } from '../config/roleChatbotConfig'

export const ChatbotInput: React.FC = () => {
  const [text, setText] = useState('')
  const sendMessage = useChatbotStore((s) => s.sendMessage)
  const isLoading = useChatbotStore((s) => s.isLoading)
  const isOpen = useChatbotStore((s) => s.isOpen)
  const serverConfig = useChatbotStore((s) => s.serverConfig)
  const { user } = useAuth()
  const { pathname, search } = useLocation()
  const ui = getRoleChatbotUiConfig(user, serverConfig)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        inputRef.current?.focus()
      }, 100)
    }
  }, [isOpen])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!text.trim() || isLoading) return
    void sendMessage(text, `${pathname}${search}`)
    setText('')
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit(e)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="p-3 bg-white border-t border-line flex items-center gap-2"
    >
      <input
        ref={inputRef}
        type="text"
        maxLength={2000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={ui.inputPlaceholder}
        className="flex-1 px-3.5 py-2.5 rounded-xl border border-line focus:outline-none focus:border-leaf-700 focus:ring-2 focus:ring-leaf-700/15 text-xs sm:text-sm text-ink placeholder:text-ink-muted bg-paper focus:bg-white transition-all disabled:opacity-50"
      />
      <button
        type="submit"
        disabled={!text.trim() || isLoading}
        className="size-10 rounded-xl bg-leaf-700 hover:bg-leaf-800 active:scale-95 text-white shadow-xs transition-all disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center shrink-0 cursor-pointer"
        title="Gửi tin nhắn"
      >
        {isLoading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <Send className="w-4 h-4 translate-x-[-0.5px]" />
        )}
      </button>
    </form>
  )
}

export default ChatbotInput
