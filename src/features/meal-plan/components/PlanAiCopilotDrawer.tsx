import { useState, useEffect, useRef, useCallback } from 'react'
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
  RotateCcw,
} from 'lucide-react'
import type {
  BuildPlanResponse,
  PlanCopilotActionDto,
  CopilotChatMessage,
} from '@/services'
import { formatMealType } from '@/services'
import { useCopilotChat, useCopilotApply } from '../hooks/useMealPlanQueries'
import { useUiStore } from '@/stores/useUiStore'
import { getErrorMessage } from '@/utils'

interface PlanAiCopilotDrawerProps {
  isOpen: boolean
  onClose: () => void
  plan: BuildPlanResponse | null
  allergenConflictCount?: number
  initialPrompt?: string | null
  onInitialPromptConsumed?: () => void
}

interface MessageItem {
  id: string
  role: 'user' | 'assistant'
  content: string
  suggestedAction?: PlanCopilotActionDto | null
  canExecute?: boolean
  applied?: boolean
  isError?: boolean
  timestamp: string
}

function FormattedMessage({ content, isUser }: { content: string; isUser: boolean }) {
  if (isUser) {
    return <div className="whitespace-pre-line text-sm">{content}</div>
  }

  const lines = content.split('\n')

  const parseInline = (text: string) => {
    const parts = text.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g)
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
      if (part.startsWith('*') && part.endsWith('*') && part.length >= 2) {
        return (
          <em key={i} className="italic text-leaf-900/90">
            {part.slice(1, -1)}
          </em>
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

function computePlanContext(plan: BuildPlanResponse) {
  let stockIssueCount = 0
  let calcCost = 0
  const totalNeededByCombo = new Map<number, number>()
  for (const day of plan.planDays || []) {
    for (const meal of day.planMeals || []) {
      for (const item of meal.planMealItems || []) {
        const qty = item.quantity || 1
        totalNeededByCombo.set(item.comboId, (totalNeededByCombo.get(item.comboId) ?? 0) + qty)
      }
    }
  }
  for (const day of plan.planDays || []) {
    for (const meal of day.planMeals || []) {
      for (const item of meal.planMealItems || []) {
        const qty = item.quantity || 1
        calcCost += (item.unitPriceSnapshot || item.combo?.price || 0) * qty
        const rem = item.remainingStock ?? item.combo?.remainingStock
        const totalNeeded = totalNeededByCombo.get(item.comboId) ?? qty
        if (item.inStock === false || (rem !== undefined && (rem < qty || rem < totalNeeded))) {
          stockIssueCount++
        }
      }
    }
  }
  const totalCost = (plan.totalCost ?? plan.totalEstimatedPrice) || calcCost
  const isOverBudget = Boolean(
    plan.targetBudget && plan.targetBudget > 0 && totalCost > plan.targetBudget,
  )
  return { stockIssueCount, totalCost, isOverBudget }
}

function buildContextQuickChips(
  plan: BuildPlanResponse,
  allergenConflictCount = 0,
): string[] {
  if (plan.status === 'ARCHIVED') {
    return [
      'Tổng kết dinh dưỡng thực đơn này',
      'Thực đơn này cung cấp bao nhiêu calo mỗi ngày?',
      'Mẹo sơ chế và bảo quản nông sản tươi lâu',
    ]
  }
  if (plan.status === 'CONFIRMED') {
    return [
      'Tổng kết dinh dưỡng & tiến độ thực đơn',
      'Hướng dẫn đi chợ & đánh dấu bữa đã ăn',
      'Thực đơn này có phù hợp hồ sơ sức khỏe của tôi không?',
      'Cách bảo quản các combo nông sản trong tủ lạnh?',
    ]
  }
  const { stockIssueCount, isOverBudget } = computePlanContext(plan)
  const chips: string[] = []
  if (allergenConflictCount > 0) {
    chips.push('Đổi giúp tôi các món đang trùng dị ứng')
  }
  if (stockIssueCount > 0) {
    chips.push('Đổi giúp tôi các món đang hết hoặc thiếu hàng')
  }
  if (isOverBudget) {
    chips.push('Giúp tôi cân đối lại chi phí cho vừa ngân sách')
  }
  chips.push('Tại sao AI lại chọn các món này?')
  chips.push('Hướng dẫn sử dụng tính năng Thực đơn AI')
  if (chips.length < 4) {
    chips.push(
      (plan.numberOfDays || 1) <= 1
        ? 'Tối nay nhà tôi có thêm 2 khách, tăng khẩu phần'
        : 'Tối mai nhà tôi có thêm 2 khách, tăng khẩu phần',
    )
  }
  if (chips.length < 4) {
    chips.push('Cách bảo quản nông sản trong tủ lạnh')
  }
  return chips.slice(0, 4)
}

function isActionTargetValid(action: PlanCopilotActionDto, plan: BuildPlanResponse): boolean {
  if (!action.targetMealId || !action.targetItemId) return false
  for (const day of plan.planDays || []) {
    for (const meal of day.planMeals || []) {
      if (meal.id === action.targetMealId) {
        const item = (meal.planMealItems || []).find((i) => i.id === action.targetItemId)
        if (!item) return false
        if (action.actionType === 'UPDATE_QUANTITY') {
          return item.comboId === action.newComboId && item.quantity !== action.quantity
        }
        if (action.actionType === 'REPLACE_COMBO') {
          return item.comboId !== action.newComboId
        }
        return true
      }
    }
  }
  return false
}

function buildWelcomeMessage(
  plan: BuildPlanResponse,
  allergenConflictCount = 0,
): MessageItem {
  const isDraft = plan.status === 'AI_DRAFT' || plan.status === 'DRAFT'
  const isConfirmed = plan.status === 'CONFIRMED'
  const { stockIssueCount, isOverBudget } = computePlanContext(plan)

  let welcomeText = `Xin chào! Tôi là **AI Đồng Hành Thực Đơn** của CapNong.\n\n`
  if (isDraft) {
    welcomeText += `Thực đơn **${plan.planName}** (${plan.numberOfDays} ngày · ${plan.numberOfPeople} người) đang ở chế độ **Bản nháp AI**.\n\n`
    if (allergenConflictCount > 0) {
      welcomeText += `- Lưu ý: Có **${allergenConflictCount} món** đang có dấu hiệu trùng thành phần dị ứng trong Hồ Sơ Sức Khỏe — bạn có thể nhờ tôi đổi ngay.\n`
    }
    if (stockIssueCount > 0) {
      welcomeText += `- Lưu ý: Có **${stockIssueCount} món** đang thiếu hoặc hết tồn kho — bạn có thể nhờ tôi tìm combo thay thế ngay.\n`
    }
    if (isOverBudget) {
      welcomeText += `- Lưu ý: Tổng chi phí hiện đang cao hơn ngân sách mục tiêu — tôi có thể giúp bạn cân đối lại.\n`
    }
    welcomeText += `Bạn có thể hỏi tôi **dinh dưỡng/calo**, **cách sử dụng tính năng Thực đơn AI**, hoặc yêu cầu **đổi món / tăng giảm khẩu phần** ngay tại đây!`
  } else if (isConfirmed) {
    welcomeText += `Thực đơn **${plan.planName}** đã được **Xác nhận**. Tôi sẵn sàng tổng kết dinh dưỡng/tiến độ, giải đáp hồ sơ sức khỏe, hướng dẫn đi chợ và chia sẻ mẹo bảo quản nông sản tươi lâu!`
  } else {
    welcomeText += `Thực đơn **${plan.planName}** đã được **Lưu trữ**. Tôi sẵn sàng hỗ trợ tổng kết dinh dưỡng và giải đáp mọi câu hỏi của bạn.`
  }

  return {
    id: `welcome-${plan.planId}-${Date.now()}`,
    role: 'assistant',
    content: welcomeText,
    timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
  }
}

export default function PlanAiCopilotDrawer({
  isOpen,
  onClose,
  plan,
  allergenConflictCount = 0,
  initialPrompt,
  onInitialPromptConsumed,
}: PlanAiCopilotDrawerProps) {
  const [inputMessage, setInputMessage] = useState('')
  const [messages, setMessages] = useState<MessageItem[]>([])
  const [quickChips, setQuickChips] = useState<string[]>([])
  const [applyingMsgId, setApplyingMsgId] = useState<string | null>(null)
  const lastPlanIdRef = useRef<number | null>(null)
  const lastPlanSigRef = useRef<string | null>(null)
  const consumedPromptRef = useRef<string | null>(null)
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
      const ctx = computePlanContext(plan)
      lastPlanIdRef.current = plan.planId
      lastPlanSigRef.current = `${plan.status}|${allergenConflictCount}|${ctx.stockIssueCount}|${ctx.isOverBudget}`
      consumedPromptRef.current = null
      setMessages([])
      setInputMessage('')
      setQuickChips(buildContextQuickChips(plan, allergenConflictCount))
    }
  }, [plan, allergenConflictCount])

  // Đồng bộ lại bộ quick chips khi trạng thái, dị ứng, tồn kho hoặc ngân sách thực đơn thay đổi từ bên ngoài
  useEffect(() => {
    if (!plan) return
    const ctx = computePlanContext(plan)
    const nextSig = `${plan.status}|${allergenConflictCount}|${ctx.stockIssueCount}|${ctx.isOverBudget}`
    if (lastPlanSigRef.current && lastPlanSigRef.current !== nextSig) {
      lastPlanSigRef.current = nextSig
      setQuickChips(buildContextQuickChips(plan, allergenConflictCount))
    }
  }, [plan, allergenConflictCount])

  // Reset consumedPromptRef khi đóng drawer hoặc initialPrompt được tiêu thụ xong (tránh liệt nút Banner từ lần bấm thứ 2)
  useEffect(() => {
    if (!isOpen || !initialPrompt) {
      consumedPromptRef.current = null
    }
  }, [isOpen, initialPrompt])

  // Khởi tạo tin nhắn chào mừng khi mở drawer
  useEffect(() => {
    if (isOpen && plan && messages.length === 0) {
      setMessages([buildWelcomeMessage(plan, allergenConflictCount)])
      setQuickChips(buildContextQuickChips(plan, allergenConflictCount))
    }
  }, [isOpen, plan, messages.length, allergenConflictCount])

  const handleSendMessage = useCallback(
    async (textToSend?: string) => {
      const text = (textToSend ?? inputMessage).trim()
      if (!text || copilotChatMutation.isPending || !plan) return

      const userMsg: MessageItem = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: text,
        timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      }

      setMessages((prev) => [...prev, userMsg])
      setInputMessage('')

      const history: CopilotChatMessage[] = messages
        .filter((m) => !m.isError)
        .slice(-6)
        .map((m) => ({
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
      } catch (err: unknown) {
        const errorMsg: MessageItem = {
          id: `err-${Date.now()}`,
          role: 'assistant',
          isError: true,
          content: getErrorMessage(
            err,
            'Xin lỗi, kết nối tới AI Đồng Hành đang gặp sự cố. Vui lòng thử lại sau ít phút!',
          ),
          timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        }
        setMessages((prev) => [...prev, errorMsg])
      }
    },
    [inputMessage, copilotChatMutation, messages, plan],
  )

  // Tự động gửi câu hỏi mồi khi mở Drawer từ các nút trên Banner cảnh báo
  useEffect(() => {
    if (
      isOpen &&
      plan &&
      initialPrompt &&
      messages.length > 0 &&
      consumedPromptRef.current !== initialPrompt &&
      !copilotChatMutation.isPending
    ) {
      consumedPromptRef.current = initialPrompt
      onInitialPromptConsumed?.()
      void handleSendMessage(initialPrompt)
    }
  }, [isOpen, plan, initialPrompt, messages.length, copilotChatMutation.isPending, handleSendMessage, onInitialPromptConsumed])

  if (!isOpen || !plan) return null

  const isDraft = plan.status === 'AI_DRAFT' || plan.status === 'DRAFT'
  const isConfirmed = plan.status === 'CONFIRMED'

  const handleResetChat = () => {
    if (copilotChatMutation.isPending) return
    consumedPromptRef.current = null
    setMessages([buildWelcomeMessage(plan)])
    setQuickChips(buildContextQuickChips(plan))
    setInputMessage('')
  }

  const handleApplyAction = async (msgId: string, action: PlanCopilotActionDto) => {
    if (!action || copilotApplyMutation.isPending) return

    if (!isDraft) {
      useUiStore
        .getState()
        .showToast(
          'Thực đơn đã xác nhận hoặc lưu trữ, không thể chỉnh sửa trực tiếp qua AI.',
          'warning',
        )
      return
    }

    setApplyingMsgId(msgId)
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
    } catch (err: unknown) {
      useUiStore.getState().showToast(getErrorMessage(err, 'Có lỗi khi áp dụng thay đổi'), 'error')
    } finally {
      setApplyingMsgId(null)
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
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleResetChat}
              disabled={copilotChatMutation.isPending}
              aria-label="Làm mới cuộc trò chuyện"
              title="Làm mới cuộc trò chuyện"
              className="rounded-full p-2 text-white/80 transition hover:bg-white/15 hover:text-white disabled:opacity-40"
            >
              <RotateCcw size={16} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="rounded-full p-2 text-white/80 transition hover:bg-white/15 hover:text-white"
            >
              <X size={18} />
            </button>
          </div>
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
                      msg.applied ? (
                        <div className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-leaf-200 bg-leaf-100 py-2 text-xs font-bold text-leaf-800">
                          <CheckCircle2 size={14} className="text-leaf-700" />
                          <span>Đã áp dụng vào thực đơn</span>
                        </div>
                      ) : !isActionTargetValid(msg.suggestedAction, plan) ? (
                        <p className="text-center text-xs italic text-ink-muted">
                          Món này đã được thay đổi trước đó trong thực đơn.
                        </p>
                      ) : (
                        <button
                          type="button"
                          disabled={copilotApplyMutation.isPending}
                          onClick={() => handleApplyAction(msg.id, msg.suggestedAction!)}
                          className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-leaf-600 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-leaf-700 disabled:opacity-60"
                        >
                          {copilotApplyMutation.isPending && applyingMsgId === msg.id ? (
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
                      )
                    ) : (
                      <p className="text-center text-xs italic text-ink-muted">
                        {isConfirmed
                          ? 'Thực đơn đã xác nhận, bạn có thể đổi món trực tiếp trên thẻ nếu cần.'
                          : 'Thực đơn đã lưu trữ (chế độ chỉ đọc).'}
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
