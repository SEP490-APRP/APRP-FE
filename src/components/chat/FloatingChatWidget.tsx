import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import {
  MessageSquare,
  X,
  Send,
  ArrowLeft,
  Search,
  CheckCheck,
  Check,
  Store,
  Truck,
  ShieldAlert,
  Loader2,
  Sparkles,
  Image as ImageIcon,
  Film,
  Trash2,
} from 'lucide-react'
import { useAuth, useChatStore } from '@/stores'
import { uploadService } from '@/services/upload.service'
import { globalShowConfirm, globalShowAlert } from '@/components/common/Popup'
import type { Conversation } from '@/types/chat'

const isVideoMedia = (url?: string, type?: string) => {
  if (type?.toUpperCase() === 'VIDEO') return true
  if (!url) return false
  return /\.(mp4|mov|webm|avi|mkv)(\?.*)?$/i.test(url)
}

export const FloatingChatWidget: React.FC = () => {
  const { user, token } = useAuth()
  const {
    isOpen,
    setOpen,
    conversations,
    activeConversation,
    messages,
    unreadTotal,
    typingUsers,
    isWsConnected,
    isLoadingConversations,
    isLoadingMessages,
    initRealtime,
    selectConversation,
    startChatWithUser,
    sendMessage,
    sendTyping,
    markAsRead,
    deleteMessage,
  } = useChatStore()

  const [searchQuery, setSearchQuery] = useState('')
  const [inputText, setInputText] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [pendingMedia, setPendingMedia] = useState<{ url: string; type: 'IMAGE' | 'VIDEO'; name?: string } | null>(null)
  const [uploadingMedia, setUploadingMedia] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const messagesContainerRef = useRef<HTMLDivElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const handleDeleteMessage = async (messageId: number) => {
    const confirmed = await globalShowConfirm('Xác nhận xóa', 'Bạn có chắc chắn muốn xóa tin nhắn này không?')
    if (confirmed) {
      try {
        await deleteMessage(messageId)
      } catch (error) {
        console.error('Lỗi khi xóa tin nhắn:', error)
      }
    }
  }

  // Khởi tạo kết nối WebSocket khi đã đăng nhập
  useEffect(() => {
    if (user && token) {
      initRealtime(token)
    }
  }, [user, token, initRealtime])

  // Lắng nghe sự kiện "open-chat-with-user" từ các trang sản phẩm / gian hàng / shipper
  useEffect(() => {
    const handleOpenChat = async (e: Event) => {
      const customEvent = e as CustomEvent<{ userId: number; userName?: string }>
      if (!customEvent.detail || !customEvent.detail.userId) return

      const targetUserId = customEvent.detail.userId

      // Nếu chưa đăng nhập, mở modal thông báo hoặc điều hướng
      if (!user) {
        window.location.hash = '/dang-nhap'
        return
      }

      try {
        setOpen(true)
        await startChatWithUser(targetUserId)
      } catch (err) {
        console.error('[FloatingChatWidget] Failed to start chat with user:', err)
      }
    }

    window.addEventListener('open-chat-with-user', handleOpenChat)
    return () => window.removeEventListener('open-chat-with-user', handleOpenChat)
  }, [user, setOpen, startChatWithUser])


  const handleMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const isVideo = file.type.startsWith('video/') || /\.(mp4|mov|webm|avi|mkv)$/i.test(file.name)
    const maxSize = isVideo ? 50 * 1024 * 1024 : 10 * 1024 * 1024
    if (file.size > maxSize) {
      globalShowAlert(
        isVideo
          ? 'Video đính kèm không được vượt quá 50MB'
          : 'Hình ảnh đính kèm không được vượt quá 10MB',
        'Tệp quá lớn',
        'warning',
      )
      if (fileInputRef.current) fileInputRef.current.value = ''
      return
    }

    try {
      setUploadingMedia(true)
      const res = await uploadService.uploadMedia(file, 'chat')
      if (res.result?.url) {
        setPendingMedia({
          url: res.result.url,
          type: isVideo ? 'VIDEO' : 'IMAGE',
          name: file.name,
        })
      }
    } catch (err) {
      console.error('[FloatingChatWidget] Upload media error:', err)
      globalShowAlert('Tải tệp tin thất bại. Vui lòng thử lại.', 'Lỗi tải tệp', 'error')
    } finally {
      setUploadingMedia(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  // Xử lý gửi tin nhắn
  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if ((!inputText.trim() && !pendingMedia) || isSending || !activeConversation) return

    const content = inputText.trim()
    const media = pendingMedia
    const attachmentUrl = media?.url || undefined
    const type = media ? media.type : 'TEXT'
    setInputText('')
    setPendingMedia(null)
    setIsSending(true)

    // Tắt typing indicator
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
    sendTyping(false)

    try {
      await sendMessage(content, type, attachmentUrl)
    } catch (err) {
      console.error('[FloatingChatWidget] Send message error:', err)
      setInputText(content)
      setPendingMedia(media)
    } finally {
      setIsSending(false)
    }
  }

  // Xử lý gõ phím & typing indicator
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputText(e.target.value)

    if (!activeConversation) return

    sendTyping(true)
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
    typingTimeoutRef.current = setTimeout(() => {
      sendTyping(false)
    }, 2000)
  }

  // Lọc hội thoại theo từ khóa tìm kiếm và loại bỏ triệt để trùng lặp otherUserId
  const filteredConversations = useMemo(() => {
    const seenOtherUserIds = new Set<number>()
    return conversations.filter((c) => {
      const otherId = Number(c.otherUserId)
      if (seenOtherUserIds.has(otherId)) return false
      seenOtherUserIds.add(otherId)

      return (c.otherUserName || '').toLowerCase().includes(searchQuery.toLowerCase())
    })
  }, [conversations, searchQuery])

  const activeMessages = activeConversation ? messages[Number(activeConversation.id)] || [] : []
  const isOtherUserTyping = activeConversation && typingUsers[activeConversation.otherUserId]

  // Hàm cuộn xuống tin nhắn cuối cùng
  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    if (messagesContainerRef.current) {
      const el = messagesContainerRef.current
      if (behavior === 'smooth') {
        el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
      } else {
        el.scrollTop = el.scrollHeight
      }
    }
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior, block: 'end' })
    }
  }, [])

  // Tự động cuộn xuống khi mở widget, khi đổi hội thoại, tải xong tin nhắn hoặc có tin nhắn mới
  useEffect(() => {
    if (!activeConversation || !isOpen || isLoadingMessages) return

    scrollToBottom('auto')
    const t1 = setTimeout(() => scrollToBottom('auto'), 50)
    const t2 = setTimeout(() => scrollToBottom('smooth'), 150)
    const t3 = setTimeout(() => scrollToBottom('smooth'), 350)

    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
      clearTimeout(t3)
    }
  }, [activeConversation?.id, activeMessages.length, isLoadingMessages, isOpen, isOtherUserTyping, scrollToBottom])

  // Định dạng thời gian hiển thị thân thiện (xử lý cả ISO string lẫn mảng LocalDateTime của Java)
  const formatTime = (timeStr?: any) => {
    if (!timeStr) return ''
    try {
      // Trường hợp Java LocalDateTime tuần tự hóa thành mảng [YYYY, MM, DD, HH, mm, ss, nnn]
      if (Array.isArray(timeStr) && timeStr.length >= 5) {
        const [year, month, day, hour, minute] = timeStr
        const d = new Date(year, month - 1, day, hour, minute)
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
      const d = new Date(timeStr)
      if (isNaN(d.getTime())) return ''
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    } catch {
      return ''
    }
  }

  return (
    <aside
      aria-label="Khung chat trực tuyến"
      className="fixed bottom-6 right-6 z-50 flex flex-col items-end select-none pointer-events-auto transition-all duration-300 ease-in-out"
    >
      {/* 1. KHUNG CHAT WINDOW (KHI MỞ) */}
      {isOpen && (
        <div className="mb-4 w-[360px] sm:w-[390px] h-[520px] max-h-[calc(100vh-7rem)] bg-white rounded-3xl shadow-2xl border border-[#e8ece3] flex flex-col overflow-hidden animate-fadeIn transition-all">
          {/* HEADER */}
          <div className="bg-gradient-to-r from-[#244c11] to-[#326318] text-white p-4 flex items-center justify-between shrink-0 shadow-xs">
            <div className="flex items-center gap-3 min-w-0">
              {activeConversation ? (
                <>
                  <button
                    type="button"
                    onClick={() => selectConversation(null)}
                    className="p-1.5 rounded-full hover:bg-white/20 transition-all text-white cursor-pointer active:scale-95"
                    title="Quay lại danh sách hội thoại"
                  >
                    <ArrowLeft size={18} />
                  </button>
                  <div className="relative shrink-0">
                    {activeConversation.otherUserAvatar ? (
                      <img
                        src={activeConversation.otherUserAvatar}
                        alt={activeConversation.otherUserName}
                        className="size-9 rounded-full object-cover border border-white/30"
                      />
                    ) : (
                      <div className="size-9 rounded-full bg-white/20 flex items-center justify-center font-bold text-sm">
                        {activeConversation.otherUserName.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <span className="absolute bottom-0 right-0 size-2.5 rounded-full bg-emerald-400 border-2 border-[#244c11]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-sm font-bold text-white truncate leading-tight">
                      {activeConversation.otherUserName}
                    </h2>
                    <p className="text-[10px] text-white/80 font-medium">
                      {isOtherUserTyping ? (
                        <span className="text-emerald-200 animate-pulse font-semibold">
                          Đang soạn tin nhắn...
                        </span>
                      ) : activeConversation.otherUserRole === 'SHOP' ? (
                        'Nhà vườn / Nông trại'
                      ) : activeConversation.otherUserRole === 'SHIPPER' ? (
                        'Tài xế giao hàng'
                      ) : activeConversation.otherUserRole === 'ADMIN' ? (
                        'Hỗ trợ CapNong'
                      ) : (
                        'Đang trực tuyến'
                      )}
                    </p>
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-2.5">
                  <div className="size-8 rounded-full bg-white/20 flex items-center justify-center text-white">
                    <MessageSquare size={17} />
                  </div>
                  <div>
                    <h2 className="text-sm font-black text-white leading-tight">Tin nhắn CapNong</h2>
                    <p className="text-[10px] text-white/80 flex items-center gap-1 font-semibold">
                      <span className="size-1.5 rounded-full bg-emerald-400" />
                      {isWsConnected ? 'Thời gian thực sẵn sàng' : 'Đang kết nối lại...'}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-full hover:bg-white/20 text-white/90 hover:text-white transition-colors"
              title="Đóng chat"
            >
              <X size={18} />
            </button>
          </div>

          {/* BODY: DANH SÁCH HỘI THOẠI HOẶC KHUNG CHAT ACTIVE */}
          {!activeConversation ? (
            /* VIEW 1: DANH SÁCH HỘI THOẠI */
            <div className="flex-1 flex flex-col min-h-0 bg-[#fafcf9]">
              {/* Thanh tìm kiếm */}
              <div className="p-3 border-b border-[#edf1e8] bg-white">
                <div className="relative">
                  <Search
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#85907f]"
                  />
                  <input
                    type="text"
                    placeholder="Tìm kiếm cuộc trò chuyện..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-[#f4f7f1] border border-transparent focus:border-[#326318] focus:bg-white outline-none transition-all"
                  />
                </div>
              </div>

              {/* Danh sách */}
              <div className="flex-1 overflow-y-auto p-2 space-y-1">
                {isLoadingConversations ? (
                  <div className="flex flex-col items-center justify-center h-48 text-[#85907f] gap-2">
                    <Loader2 size={24} className="animate-spin text-[#326318]" />
                    <span className="text-xs font-semibold">Đang tải cuộc trò chuyện...</span>
                  </div>
                ) : !user ? (
                  <div className="flex flex-col items-center justify-center h-56 text-[#85907f] px-4 text-center">
                    <div className="size-12 rounded-full bg-[#edf2e8] flex items-center justify-center mb-2.5 text-[#326318]">
                      <MessageSquare size={22} />
                    </div>
                    <p className="text-xs font-bold text-[#1c2216]">Đăng nhập để trò chuyện</p>
                    <p className="text-[11px] text-[#717c6b] mt-1 max-w-[220px]">
                      Đăng nhập tài khoản để xem lịch sử tin nhắn và liên hệ với các nhà vườn.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false)
                        window.location.hash = '/dang-nhap'
                      }}
                      className="mt-3 px-4 py-2 rounded-xl bg-[#326318] hover:bg-[#254b12] text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
                    >
                      Đăng nhập ngay
                    </button>
                  </div>
                ) : filteredConversations.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-56 text-[#85907f] px-4 text-center">
                    <div className="size-12 rounded-full bg-[#edf2e8] flex items-center justify-center mb-2.5 text-[#326318]">
                      <MessageSquare size={22} />
                    </div>
                    <p className="text-xs font-bold text-[#1c2216]">Chưa có cuộc trò chuyện nào</p>
                    <p className="text-[11px] text-[#717c6b] mt-1 max-w-[220px]">
                      Bấm vào nút &quot;Chat shop&quot; trên trang nông sản để trò chuyện với nhà vườn.
                    </p>
                  </div>
                ) : (
                  filteredConversations.map((conv) => (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => selectConversation(conv)}
                      className="w-full p-2.5 rounded-2xl hover:bg-white border border-transparent hover:border-[#edf1e8] flex items-center gap-3 transition-all text-left group cursor-pointer"
                    >
                      <div className="relative shrink-0">
                        {conv.otherUserAvatar ? (
                          <img
                            src={conv.otherUserAvatar}
                            alt={conv.otherUserName}
                            className="size-11 rounded-full object-cover border border-[#e5e9e0]"
                          />
                        ) : (
                          <div className="size-11 rounded-full bg-[#edf2e8] text-[#326318] flex items-center justify-center font-bold text-sm">
                            {conv.otherUserName.charAt(0).toUpperCase()}
                          </div>
                        )}
                        {conv.otherUserRole === 'SHOP' && (
                          <span
                            className="absolute -bottom-1 -right-1 size-4 rounded-full bg-[#326318] text-white flex items-center justify-center text-[9px]"
                            title="Nhà vườn"
                          >
                            <Store size={9} />
                          </span>
                        )}
                        {conv.otherUserRole === 'SHIPPER' && (
                          <span
                            className="absolute -bottom-1 -right-1 size-4 rounded-full bg-amber-600 text-white flex items-center justify-center text-[9px]"
                            title="Tài xế giao hàng"
                          >
                            <Truck size={9} />
                          </span>
                        )}
                        {(conv.otherUserRole === 'ADMIN' || Number(conv.otherUserId) === 1) && (
                          <span
                            className="absolute -bottom-1 -right-1 size-4 rounded-full bg-purple-700 text-white flex items-center justify-center text-[9px]"
                            title="Ban Quản Trị CapNong"
                          >
                            <ShieldAlert size={9} />
                          </span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-0.5">
                          <div className="flex items-center gap-1.5 truncate">
                            <h3 className="text-xs font-bold text-[#1c2216] truncate group-hover:text-[#326318] transition-colors">
                              {conv.otherUserName}
                            </h3>
                            {conv.otherUserRole === 'SHIPPER' && (
                              <span className="px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 font-bold text-[9px] shrink-0 border border-amber-200">
                                Tài xế
                              </span>
                            )}
                            {(conv.otherUserRole === 'ADMIN' || Number(conv.otherUserId) === 1) && (
                              <span className="px-1.5 py-0.5 rounded-md bg-purple-100 text-purple-700 font-extrabold text-[9px] shrink-0 border border-purple-200">
                                Admin
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-[#8e9888] shrink-0 font-medium">
                            {formatTime(conv.lastMessageTime || conv.lastMessageAt)}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#616b5a] truncate font-normal">
                          {conv.lastMessage || 'Bắt đầu cuộc trò chuyện...'}
                        </p>
                      </div>

                      {(conv.unreadCount ?? 0) > 0 && (
                        <span className="size-5 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center shrink-0 shadow-xs">
                          {conv.unreadCount}
                        </span>
                      )}
                    </button>
                  ))
                )}
              </div>
            </div>
          ) : (
            /* VIEW 2: KHUNG CHAT ACTIVE */
            <div className="flex-1 flex flex-col min-h-0 bg-[#fafcf9]">
              {/* VÙNG HIỂN THỊ TIN NHẮN */}
              <div
                ref={messagesContainerRef}
                className="flex-1 overflow-y-auto p-3.5 space-y-2.5"
              >
                {isLoadingMessages ? (
                  <div className="flex items-center justify-center h-32">
                    <Loader2 size={20} className="animate-spin text-[#326318]" />
                  </div>
                ) : activeMessages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-44 text-center text-[#717c6b] px-4">
                    <p className="text-xs font-semibold text-[#2c3327]">
                      {activeConversation.otherUserRole?.toUpperCase() === 'ADMIN' || Number(activeConversation.otherUserId) === 1
                        ? 'Hỗ trợ trực tuyến CapNong'
                        : 'Bắt đầu cuộc trò chuyện'}
                    </p>
                    <p className="text-[11px] text-[#717c6b] mt-1 max-w-[240px] leading-relaxed">
                      {activeConversation.otherUserRole?.toUpperCase() === 'ADMIN' || Number(activeConversation.otherUserId) === 1
                        ? 'Nhập nội dung cần hỗ trợ để trao đổi với ban quản trị.'
                        : 'Gửi tin nhắn để trao đổi trực tiếp với nhà vườn.'}
                    </p>
                  </div>
                ) : (
                  activeMessages.map((msg, idx) => {
                    const isMe = user && msg.senderId === Number(user.id)
                    return (
                      <div
                        key={msg.id || idx}
                        className={`flex flex-col group ${isMe ? 'items-end' : 'items-start'}`}
                      >
                        <div className={`flex items-center gap-1.5 max-w-[80%] ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
                          <div
                            className={`w-fit max-w-full px-3.5 py-2 rounded-2xl text-xs leading-relaxed break-words whitespace-pre-wrap shadow-2xs ${
                              isMe
                                ? 'bg-[#326318] text-white rounded-br-xs'
                                : 'bg-white text-[#1c2216] border border-[#e8ece3] rounded-bl-xs'
                            }`}
                          >
                            {msg.content}
                            {msg.attachmentUrl && (
                              <div className="mt-1.5 rounded-lg overflow-hidden border border-black/10">
                                {isVideoMedia(msg.attachmentUrl, msg.type) ? (
                                  <video
                                    controls
                                    playsInline
                                    preload="metadata"
                                    src={msg.attachmentUrl}
                                    className="max-h-56 w-full rounded-lg bg-black"
                                    onLoadedData={() => scrollToBottom('auto')}
                                  />
                                ) : (
                                  <img
                                    src={msg.attachmentUrl}
                                    alt="Tệp đính kèm"
                                    className="max-h-40 w-auto object-cover cursor-pointer hover:opacity-90 transition-opacity"
                                    onClick={() => window.open(msg.attachmentUrl, '_blank')}
                                    onLoad={() => scrollToBottom('auto')}
                                  />
                                )}
                              </div>
                            )}
                          </div>

                          {/* Nút xóa tin nhắn CHỈ DÀNH CHO NGƯỜI GỬI (isMe) khi hover hoặc trên mobile */}
                          {isMe && msg.id && Number(msg.id) < 10000000000 && (
                            <button
                              type="button"
                              onClick={() => handleDeleteMessage(Number(msg.id))}
                              className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 p-1 rounded-full hover:bg-rose-50 text-gray-400 hover:text-rose-600 transition-all cursor-pointer shrink-0"
                              title="Xóa tin nhắn này"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1 mt-0.5 px-1 text-[9px] text-[#8e9888] font-medium">
                          <span>{formatTime(msg.sentAt || msg.createdAt)}</span>
                          {isMe && (
                            <span>
                              {msg.isRead ? (
                                <CheckCheck size={11} className="text-emerald-600" />
                              ) : (
                                <Check size={11} className="text-gray-400" />
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                    )
                  })
                )}

                {/* TYPING INDICATOR */}
                {isOtherUserTyping && (
                  <div className="flex items-center gap-1.5 bg-white border border-[#e8ece3] px-3 py-1.5 rounded-full w-fit shadow-2xs animate-fadeIn">
                    <span className="text-[10px] text-[#616b5a] font-semibold">Đang soạn tin</span>
                    <span className="size-1 rounded-full bg-[#326318] animate-bounce" />
                    <span className="size-1 rounded-full bg-[#326318] animate-bounce [animation-delay:0.2s]" />
                    <span className="size-1 rounded-full bg-[#326318] animate-bounce [animation-delay:0.4s]" />
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Xem trước tệp đính kèm (Ảnh hoặc Video) trước khi gửi */}
              {pendingMedia && (
                <div className="px-3 py-1.5 bg-[#f0f5ec] border-t border-[#edf1e8] flex items-center gap-2.5 shrink-0">
                  <div className="relative size-10 rounded-md overflow-hidden border border-[#cfe6c4] bg-black/5 flex items-center justify-center shrink-0">
                    {pendingMedia.type === 'VIDEO' ? (
                      <video src={pendingMedia.url} className="size-full object-cover" muted playsInline />
                    ) : (
                      <img
                        src={pendingMedia.url}
                        alt="Đính kèm"
                        className="size-full object-cover"
                      />
                    )}
                    {pendingMedia.type === 'VIDEO' && (
                      <div className="absolute inset-0 bg-black/30 flex items-center justify-center pointer-events-none">
                        <Film size={14} className="text-white drop-shadow" />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setPendingMedia(null)}
                      className="absolute top-0.5 right-0.5 size-3.5 bg-black/60 text-white rounded-full flex items-center justify-center hover:bg-black cursor-pointer"
                      title="Gỡ bỏ"
                    >
                      <X size={9} />
                    </button>
                  </div>
                  <span className="text-[11px] text-[#5f6b57] truncate max-w-[200px]">
                    {pendingMedia.type === 'VIDEO' ? 'Video đã sẵn sàng gửi' : 'Ảnh đã sẵn sàng gửi'}
                  </span>
                </div>
              )}

              {/* Ô NHẬP TIN NHẮN */}
              <form
                onSubmit={handleSend}
                className="p-2.5 bg-white border-t border-[#edf1e8] flex items-center gap-2 shrink-0"
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*,video/*"
                  onChange={handleMediaUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingMedia}
                  className="size-8 rounded-xl border border-[#dce3d5] text-[#616b5a] hover:bg-[#f6f9f3] hover:text-[#326318] flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                  title="Đính kèm hình ảnh hoặc video (tối đa 100MB)"
                >
                  {uploadingMedia ? (
                    <Loader2 size={14} className="animate-spin text-[#326318]" />
                  ) : (
                    <ImageIcon size={14} />
                  )}
                </button>

                <input
                  type="text"
                  aria-label="Nhập tin nhắn"
                  placeholder={
                    activeConversation.otherUserRole?.toUpperCase() === 'ADMIN' || Number(activeConversation.otherUserId) === 1
                      ? 'Nhập nội dung cần hỗ trợ gửi Ban Quản Trị...'
                      : 'Nhập tin nhắn...'
                  }
                  value={inputText}
                  onChange={handleInputChange}
                  className="flex-1 px-3 py-2 text-xs rounded-xl bg-[#f4f7f1] border border-transparent focus:border-[#326318] focus:bg-white outline-none transition-all placeholder:text-[#8e9888]"
                />
                <button
                  type="submit"
                  disabled={(!inputText.trim() && !pendingMedia) || isSending}
                  className="size-8 rounded-xl bg-[#326318] hover:bg-[#254d12] text-white flex items-center justify-center transition-all disabled:opacity-40 cursor-pointer shrink-0 shadow-xs"
                  title="Gửi tin nhắn"
                >
                  {isSending ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Send size={14} className="translate-x-[-0.5px]" />
                  )}
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {/* 2. NÚT BONG BÓNG CHAT NỔI (TRIGGER BUTTON) */}
      <button
        type="button"
        onClick={() => setOpen(!isOpen)}
        className="group relative size-14 rounded-full bg-gradient-to-br from-[#326318] to-[#1c3a0e] text-white shadow-xl hover:shadow-2xl hover:scale-105 active:scale-95 transition-all flex items-center justify-center cursor-pointer border-2 border-white/80"
        title="Trò chuyện với nhà vườn và hỗ trợ CapNong"
      >
        {isOpen ? (
          <X size={26} className="transition-transform group-hover:rotate-90 duration-200" />
        ) : (
          <MessageSquare size={24} className="transition-transform group-hover:scale-110" />
        )}

        {/* Badge số tin nhắn chưa đọc */}
        {!isOpen && unreadTotal > 0 && (
          <span className="absolute -top-1 -right-1 size-5 rounded-full bg-rose-500 text-white text-[11px] font-black flex items-center justify-center border-2 border-white shadow-md animate-bounce">
            {unreadTotal > 9 ? '9+' : unreadTotal}
          </span>
        )}
      </button>
    </aside>
  )
}
export default FloatingChatWidget
