import { useState, useEffect, useRef } from 'react'
import {
  Sparkles,
  X,
  Send,
  Bot,
  User,
  CheckCircle2,
  Clock,
  RefreshCw,
  Lightbulb,
} from 'lucide-react'
import type {
  BuildPlanResponse,
  PlanCopilotActionDto,
  CopilotChatMessage,
} from '@/services'
import { formatMealType } from '@/services'
import { useCopilotChat, useCopilotApply } from '../hooks/useMealPlanQueries'
import { useUiStore } from '@/stores/useUiStore'

interface PlanAiCopilotDrawerProps {
  isOpen: boolean
  onClose: () => void
  plan: BuildPlanResponse | null
}

interface MessageItem {
  id: string
  role: 'user' | 'assistant'
  content: string
  suggestedAction?: PlanCopilotActionDto | null
  canExecute?: boolean
  applied?: boolean
  timestamp: string
}

function FormattedMessage({ content, isUser }: { content: string; isUser: boolean }) {
  if (isUser) {
    return <div className="whitespace-pre-line text-sm">{content}</div>
  }

  const lines = content.split('\n')

  const parseInline = (text: string) => {
    const parts = text.split(/(\*\*[^*]+\*\*)/g)
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
        const inner = part.slice(2, -2)
        return (
          <strong
            key={i}
            className="rounded-md border border-leaf-200 bg-leaf-50 px-1.5 py-0.5 font-bold text-leaf-900"
          >
            {inner}
          </strong>
        )
      }
      return <span key={i}>{part}</span>
    })
  }

  return (
    <div className="space-y-1.5 text-sm leading-relaxed">
      {lines.map((line, idx) => {
        const trimmed = line.trim()
        if (!trimmed) {
          return <div key={idx} className="h-1" />
        }

        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          const bulletText = trimmed.slice(2)
          return (
            <div key={idx} className="flex items-start gap-1.5 pl-1 text-ink">
              <span className="mt-0.5 font-bold text-leaf-700">•</span>
              <div className="flex-1">{parseInline(bulletText)}</div>
            </div>
          )
        }

        return (
          <div key={idx} className="text-ink">
            {parseInline(line)}
          </div>
        )
      })}
    </div>
  )
}

export default function PlanAiCopilotDrawer({
  isOpen,
  onClose,
  plan,
}: PlanAiCopilotDrawerProps) {
  const [inputMessage, setInputMessage] = useState('')
  const [messages, setMessages] = useState<MessageItem[]>([])
  const [quickChips, setQuickChips] = useState<string[]>([])
  const lastPlanIdRef = useRef<number | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const copilotChatMutation = useCopilotChat(plan?.planId || 0)
  const copilotApplyMutation = useCopilotApply(plan?.planId || 0)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    if (isOpen) {
      scrollToBottom()
    }
  }, [messages, isOpen])

  // Reset hội thoại mỗi khi người dùng chuyển sang xem thực đơn khác
  useEffect(() => {
    if (plan?.planId && lastPlanIdRef.current !== plan.planId) {
      lastPlanIdRef.current = plan.planId
      setMessages([])
      setInputMessage('')
    }
  }, [plan?.planId])

  // Khởi tạo tin nhắn chào mừng khi mở drawer
  useEffect(() => {
    if (isOpen && plan && messages.length === 0) {
      const isDraft = plan.status === 'AI_DRAFT' || plan.status === 'DRAFT'
      const isConfirmed = plan.status === 'CONFIRMED'

      let welcomeText = `Xin chào! Tôi là **AI Đồng Hành Thực Đơn** của CapNong.\n\n`
      if (isDraft) {
        welcomeText += `Thực đơn **${plan.planName}** (${plan.numberOfDays} ngày · ${plan.numberOfPeople} người) đang ở chế độ **Bản nháp AI**.\n\n`
        welcomeText += `Bạn có thể hỏi tôi lý do chọn món, cân đối chi phí, hoặc yêu cầu đổi combo trực tiếp ngay tại đây!`
      } else if (isConfirmed) {
        welcomeText += `Thực đơn **${plan.planName}** đã được **Xác nhận**. Tôi sẵn sàng giải đáp dinh dưỡng, mẹo sơ chế và cách bảo quản nông sản tươi lâu trong tuần!`
      } else {
        welcomeText += `Thực đơn này đã được **Lưu trữ**. Tôi sẵn sàng hỗ trợ tổng kết và giải đáp thông tin dinh dưỡng cho bạn.`
      }

      setMessages([
        {
          id: `welcome-${plan.planId}`,
          role: 'assistant',
          content: welcomeText,
          timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        },
      ])

      setQuickChips(
        plan.status === 'ARCHIVED'
          ? [
              'Tổng kết dinh dưỡng thực đơn này',
              'Thực đơn này đã cung cấp bao nhiêu calo?',
              'Mẹo sơ chế và bảo quản nông sản tươi lâu',
            ]
          : isConfirmed
            ? [
                'Tại sao AI lại chọn các món này?',
                'Cách bảo quản nông sản trong tủ lạnh?',
                'Thực đơn này cung cấp bao nhiêu calo?',
              ]
            : [
                'Tại sao AI lại chọn các món này?',
                'Đổi bữa tối Ngày 1 sang món canh/súp',
                'Tối mai nhà tôi có thêm 2 khách, tăng khẩu phần',
                'Cách bảo quản nông sản trong tủ lạnh',
              ],
      )
    }
  }, [isOpen, plan, messages.length])

  if (!isOpen || !plan) return null

  const isDraft = plan.status === 'AI_DRAFT' || plan.status === 'DRAFT'
  const isConfirmed = plan.status === 'CONFIRMED'

  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend || inputMessage).trim()
    if (!text || copilotChatMutation.isPending) return

    const userMsg: MessageItem = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
    }

    setMessages((prev) => [...prev, userMsg])
    setInputMessage('')

    const history: CopilotChatMessage[] = messages.slice(-6).map((m) => ({
      role: m.role,
      content: m.content,
    }))

    try {
      const res = await copilotChatMutation.mutateAsync({
        message: text,
        history,
      })

      const botMsg: MessageItem = {
        id: `bot-${Date.now()}`,
        role: 'assistant',
        content: res.replyMessage,
        suggestedAction: res.suggestedAction,
        canExecute: res.canExecute,
        applied: false,
        timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      }

      setMessages((prev) => [...prev, botMsg])

      if (res.quickSuggestions && res.quickSuggestions.length > 0) {
        setQuickChips(res.quickSuggestions)
      }
    } catch (err: any) {
      const errorMsg: MessageItem = {
        id: `err-${Date.now()}`,
        role: 'assistant',
        content:
          err?.response?.data?.message ||
          'Xin lỗi, kết nối tới AI Đồng Hành đang gặp sự cố. Vui lòng thử lại sau ít phút!',
        timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      }
      setMessages((prev) => [...prev, errorMsg])
    }
  }

  const handleApplyAction = async (msgId: string, action: PlanCopilotActionDto) => {
    if (!action || copilotApplyMutation.isPending) return

    if (!isDraft) {
      useUiStore
        .getState()
        .showToast('Thực đơn đã xác nhận hoặc lưu trữ, không thể chỉnh sửa trực tiếp qua AI.')
      return
    }

    try {
      await copilotApplyMutation.mutateAsync({
        actionType: action.actionType,
        targetMealId: action.targetMealId || 0,
        targetItemId: action.targetItemId || 0,
        newComboId: action.newComboId,
        quantity: action.quantity || 1,
      })

      setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, applied: true } : m)))

      const successText =
        action.actionType === 'UPDATE_QUANTITY'
          ? `Đã cập nhật ${action.newComboName || 'món ăn'} thành ${action.quantity || 1} suất!`
          : `Đã áp dụng: Đổi sang ${action.newComboName || 'combo mới'}${action.quantity && action.quantity > 1 ? ` (×${action.quantity} suất)` : ''}!`
      useUiStore.getState().showToast(successText)
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Có lỗi khi áp dụng thay đổi'
      useUiStore.getState().showToast(msg)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex justify-end">
      <div className="fixed inset-0 bg-ink/45 backdrop-blur-xs" onClick={onClose} />

      <div className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-line bg-white shadow-2xl">
        {/* Header đồng nhất với CapNong Copilot & FloatingChatWidget (leaf-700 ấm áp) */}
        <div className="flex items-center justify-between border-b border-leaf-800/30 bg-leaf-700 px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-card border border-white/25 bg-white/15 text-sun-300">
              <Sparkles size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white">AI Đồng Hành Thực Đơn</h3>
                <span className="flex h-2 w-2 rounded-full bg-leaf-300 animate-pulse" />
              </div>
              <p className="text-xs text-leaf-100">Phân tích & tối ưu thực đơn CapNong</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-full p-2 text-white/80 transition hover:bg-white/15 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        {/* Trạng thái kế hoạch */}
        <div
          className={`flex items-center gap-2 border-b px-4 py-2.5 text-xs ${
            isDraft
              ? 'border-sun-500/35 bg-sun-100/70 text-soil-900'
              : isConfirmed
                ? 'border-leaf-200 bg-leaf-50 text-leaf-900'
                : 'border-line bg-paper-warm text-ink-muted'
          }`}
        >
          {isDraft ? (
            <>
              <Sparkles size={14} className="shrink-0 text-soil-700" />
              <span>
                <strong>Bản nháp AI:</strong> AI có thể đổi món trực tiếp theo yêu cầu của bạn.
              </span>
            </>
          ) : isConfirmed ? (
            <>
              <CheckCircle2 size={14} className="shrink-0 text-leaf-700" />
              <span>
                <strong>Đã xác nhận:</strong> AI hỗ trợ giải đáp dinh dưỡng, mẹo nấu và bảo quản.
              </span>
            </>
          ) : (
            <>
              <Clock size={14} className="shrink-0 text-ink-muted" />
              <span>
                <strong>Đã lưu trữ:</strong> Chế độ chỉ đọc, AI hỗ trợ tổng kết dinh dưỡng.
              </span>
            </>
          )}
        </div>

        {/* Messages Body */}
        <div className="scrollbar-modal flex-1 space-y-4 overflow-y-auto bg-paper p-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-2.5 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role === 'assistant' && (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-leaf-600 text-sun-300 shadow-xs">
                  <Bot size={16} />
                </div>
              )}

              <div
                className={`max-w-[85%] space-y-2 rounded-2xl px-4 py-3 shadow-xs ${
                  msg.role === 'user'
                    ? 'rounded-tr-xs bg-leaf-600 font-medium text-white'
                    : 'rounded-tl-xs border border-line bg-white text-ink'
                }`}
              >
                <FormattedMessage content={msg.content} isUser={msg.role === 'user'} />

                {msg.suggestedAction && (
                  <div className="mt-3 space-y-2.5 rounded-xl border border-leaf-200 bg-leaf-50/70 p-3">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-leaf-800">
                      <Sparkles size={13} className="text-soil-600" />
                      <span>
                        {msg.suggestedAction.actionType === 'UPDATE_QUANTITY'
                          ? 'Đề xuất điều chỉnh khẩu phần từ AI'
                          : 'Đề xuất đổi món từ AI'}
                      </span>
                    </div>

                    <div className="rounded-lg border border-line bg-white p-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-ink">
                          {msg.suggestedAction.newComboName}
                        </span>
                        <span className="rounded-md bg-leaf-100 px-2 py-0.5 text-xs font-bold text-leaf-800">
                          Ngày {msg.suggestedAction.dayIndex} ·{' '}
                          {formatMealType(msg.suggestedAction.mealType)}
                        </span>
                        {msg.suggestedAction.actionType === 'UPDATE_QUANTITY' ? (
                          <span className="rounded-md bg-sun-100 px-2 py-0.5 text-xs font-bold text-soil-800">
                            Cập nhật: ×{msg.suggestedAction.quantity || 1} suất
                          </span>
                        ) : msg.suggestedAction.quantity && msg.suggestedAction.quantity > 1 ? (
                          <span className="rounded-md bg-paper-warm px-2 py-0.5 text-xs font-bold text-ink">
                            ×{msg.suggestedAction.quantity} suất
                          </span>
                        ) : null}
                      </div>
                      {msg.suggestedAction.reason && (
                        <p className="mt-1 text-xs text-ink-muted">{msg.suggestedAction.reason}</p>
                      )}
                      {msg.suggestedAction.newPrice ? (
                        <span className="mt-1 inline-block text-xs font-bold text-leaf-700">
                          {(
                            msg.suggestedAction.newPrice * (msg.suggestedAction.quantity || 1)
                          ).toLocaleString('vi-VN')}
                          đ
                          {msg.suggestedAction.quantity && msg.suggestedAction.quantity > 1
                            ? ` (${msg.suggestedAction.newPrice.toLocaleString('vi-VN')}đ/suất)`
                            : ''}
                        </span>
                      ) : null}
                    </div>

                    {isDraft ? (
                      <button
                        type="button"
                        disabled={msg.applied || copilotApplyMutation.isPending}
                        onClick={() => handleApplyAction(msg.id, msg.suggestedAction!)}
                        className={`flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                          msg.applied
                            ? 'border border-leaf-200 bg-leaf-100 text-leaf-800'
                            : 'bg-leaf-600 text-white shadow-xs hover:bg-leaf-700'
                        }`}
                      >
                        {msg.applied ? (
                          <>
                            <CheckCircle2 size={14} className="text-leaf-700" />
                            <span>Đã áp dụng vào thực đơn</span>
                          </>
                        ) : copilotApplyMutation.isPending ? (
                          <>
                            <RefreshCw size={14} className="animate-spin" />
                            <span>Đang áp dụng...</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 size={14} />
                            <span>Áp dụng vào thực đơn</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <p className="text-center text-xs italic text-ink-muted">
                        Thực đơn đã xác nhận, bạn có thể đổi món trực tiếp trên thẻ nếu cần.
                      </p>
                    )}
                  </div>
                )}

                <div
                  className={`mt-1 text-right text-xs ${
                    msg.role === 'user' ? 'text-white/75' : 'text-ink-subtle'
                  }`}
                >
                  {msg.timestamp}
                </div>
              </div>

              {msg.role === 'user' && (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-line bg-paper-warm text-ink-muted">
                  <User size={16} />
                </div>
              )}
            </div>
          ))}

          {copilotChatMutation.isPending && (
            <div className="flex justify-start gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-leaf-600 text-sun-300">
                <Bot size={16} />
              </div>
              <div className="flex items-center gap-2 rounded-2xl rounded-tl-xs border border-line bg-white px-4 py-3 text-xs text-ink-muted shadow-xs">
                <RefreshCw size={14} className="animate-spin text-leaf-600" />
                <span>AI đang phân tích thực đơn...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Quick Suggestion Chips */}
        {quickChips.length > 0 && (
          <div className="border-t border-line bg-white px-3 py-2.5">
            <div className="scrollbar-none flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <Lightbulb size={14} className="ml-1 shrink-0 text-soil-600" />
              {quickChips.map((chip, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={copilotChatMutation.isPending}
                  onClick={() => handleSendMessage(chip)}
                  className="whitespace-nowrap rounded-lg border border-line bg-paper px-3 py-1.5 text-xs font-semibold text-ink-muted transition hover:border-leaf-500 hover:bg-leaf-50 hover:text-leaf-700"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Input Bar */}
        <div className="border-t border-line bg-white p-3.5">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              handleSendMessage()
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              placeholder={
                isDraft
                  ? 'Nhập câu hỏi hoặc yêu cầu đổi combo...'
                  : 'Hỏi AI về dinh dưỡng, mẹo nấu, bảo quản...'
              }
              disabled={copilotChatMutation.isPending}
              className="flex-1 rounded-xl border border-line-strong bg-paper px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle transition focus:border-leaf-600 focus:bg-white focus:outline-hidden"
            />
            <button
              type="submit"
              disabled={!inputMessage.trim() || copilotChatMutation.isPending}
              aria-label="Gửi tin nhắn"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-leaf-600 text-white shadow-xs transition hover:bg-leaf-700 disabled:opacity-40"
            >
              <Send size={16} />
            </button>
          </form>

          <p className="mt-2 text-center text-xs text-ink-subtle">
            Gợi ý AI dựa trên định mức dinh dưỡng tham khảo, không thay thế tư vấn y khoa.
          </p>
        </div>
      </div>
    </div>
  )
}
