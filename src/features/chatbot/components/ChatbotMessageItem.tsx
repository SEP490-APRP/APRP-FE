import React, { useEffect, useState } from 'react'
import { User, RotateCcw } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '@/stores'
import { useChatbotStore, type ChatbotMessage } from '../stores/useChatbotStore'
import { ItemOptionsCard } from './ItemOptionsCard'
import { CartUpdatedCard } from './CartUpdatedCard'
import { CheckoutDraftCard } from './CheckoutDraftCard'
import { NavigationCard } from './NavigationCard'
import { OrderTrackingCard } from './OrderTrackingCard'
import { ReturnGuidanceCard } from './ReturnGuidanceCard'
import { OrderCancelCard } from './OrderCancelCard'
import { BudgetComboCard } from './BudgetComboCard'
import { RecipeCard } from './RecipeCard'
import { MysteryBoxQaCard } from './MysteryBoxQaCard'
import { VoucherListCard } from './VoucherListCard'
import { ShippingTipsCard } from './ShippingTipsCard'
import { PreservationTipsCard } from './PreservationTipsCard'
import { HumanHandoverCard } from './HumanHandoverCard'
import { RoleGuidanceCard } from './RoleGuidanceCard'
import { ReorderCard } from './ReorderCard'
import { FlashRescueCard } from './FlashRescueCard'
import { MealPlanBridgeCard } from './MealPlanBridgeCard'
import { SeasonalCalendarCard } from './SeasonalCalendarCard'
import { GreenImpactCard } from './GreenImpactCard'
import { PaymentAssistanceCard } from './PaymentAssistanceCard'
import { WalletInfoCard } from './WalletInfoCard'
import { UpdateShippingInfoCard } from './UpdateShippingInfoCard'
import { CampaignListCard } from './CampaignListCard'
import { PreOrderStatusCard } from './PreOrderStatusCard'
import { RoleDashboardCard } from './RoleDashboardCard'
import { ReferralSummaryCard } from './ReferralSummaryCard'

interface ChatbotMessageItemProps {
  message: ChatbotMessage
  isLatest?: boolean
}

export const ChatbotMessageItem: React.FC<ChatbotMessageItemProps> = ({ message, isLatest = false }) => {
  const isBot = message.sender === 'assistant'
  const { user } = useAuth()
  const { pathname, search } = useLocation()
  const sendMessage = useChatbotStore((s) => s.sendMessage)
  const retryLastFailed = useChatbotStore((s) => s.retryLastFailed)
  const lastFailedMessage = useChatbotStore((s) => s.lastFailedMessage)
  const isLoading = useChatbotStore((s) => s.isLoading)
  const [avatarError, setAvatarError] = useState(false)

  const rawAvatar = user?.avatar || (user as any)?.logoUrl || (user as any)?.avatarUrl
  const avatarUrl = typeof rawAvatar === 'string' && rawAvatar.trim() ? rawAvatar.trim() : undefined
  const userName = user?.name || (user as any)?.fullName || (user as any)?.shopName
  const userInitial = userName?.trim() ? userName.trim().charAt(0).toUpperCase() : null

  useEffect(() => {
    setAvatarError(false)
  }, [avatarUrl])

  // Format **bold**, `code`, and --- dividers with bubble-contrast safety
  const renderInlineTokens = (segment: string, isDefaultBot: boolean) => {
    const parts = segment.split(/(\*\*[\s\S]*?\*\*|`[^`\n]+`)/g)
    return parts.map((part, index) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
        return (
          <strong key={index} className={isDefaultBot ? 'font-bold text-[#254b12]' : 'font-bold'}>
            {part.slice(2, -2)}
          </strong>
        )
      }
      if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
        return (
          <code
            key={index}
            className={
              isDefaultBot
                ? 'px-1 py-0.5 rounded bg-paper border border-line text-[11px] font-mono text-leaf-900'
                : 'px-1 py-0.5 rounded bg-black/15 text-[11px] font-mono'
            }
          >
            {part.slice(1, -1)}
          </code>
        )
      }
      return <span key={index}>{part}</span>
    })
  }

  const renderFormattedContent = (content?: string) => {
    if (!content) return null
    const isDefaultBot = isBot && message.status !== 'error'
    const blocks = content.split(/(?:\r?\n){1,2}---+(?=\r?\n|$)/g)
    return blocks.map((block, idx) => (
      <React.Fragment key={idx}>
        {idx > 0 && <hr className={isDefaultBot ? 'my-2 border-line' : 'my-2 border-white/25'} />}
        <span>{renderInlineTokens(block.replace(/^\r?\n+|\r?\n+$/g, ''), isDefaultBot)}</span>
      </React.Fragment>
    ))
  }

  const formatTime = (date: Date) => {
    try {
      return new Intl.DateTimeFormat('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      }).format(date)
    } catch {
      return ''
    }
  }

  return (
    <div
      className={`w-full min-w-0 flex items-start gap-2.5 ${
        isBot ? 'justify-start' : 'justify-end'
      }`}
    >
      {/* Bot Avatar (nằm bên trái) */}
      {isBot && (
        <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 shadow-2xs border bg-white border-[#cfe6c4] p-0.5">
          <img
            src="/logo-icon.png"
            alt="CapNong AI"
            className="w-full h-full object-contain rounded-full"
          />
        </div>
      )}

      {/* Bubble Container */}
      <div
        className={`min-w-0 space-y-1 flex flex-col ${
          isBot ? 'flex-1 max-w-[calc(100%-2.625rem)] items-start' : 'max-w-[84%] items-end'
        }`}
      >
        <div
          className={`max-w-full min-w-0 p-3 sm:p-3.5 rounded-2xl text-xs sm:text-[13px] leading-relaxed shadow-2xs whitespace-pre-line text-left break-words [overflow-wrap:anywhere] overflow-hidden ${
            message.status === 'error'
              ? 'bg-[#fdecea] border border-[#d32f2f]/30 text-[#d32f2f] rounded-tl-xs'
              : isBot
                ? 'w-full bg-white border border-[#e2e6dc] text-[#1c2216] rounded-tl-xs'
                : 'bg-[#326318] text-white rounded-tr-xs shadow-xs'
          }`}
        >
          {renderFormattedContent(message.content)}

          {/* Interactive Cards (12 Enhanced Cases) */}
          {isBot && message.itemOptions && message.itemOptions.length > 0 && (
            <ItemOptionsCard items={message.itemOptions} isHistory={message.isHistory} />
          )}

          {isBot && (message.cart || message.selectedProduct) && (
            <CartUpdatedCard
              cart={message.cart}
              selectedProduct={message.selectedProduct}
            />
          )}

          {isBot && message.checkout && (
            <CheckoutDraftCard checkout={message.checkout} />
          )}

          {isBot && message.navigation && (
            <NavigationCard navigation={message.navigation} />
          )}

          {/* Case 1.1: Order Tracking */}
          {isBot && message.orderTracking && (
            <OrderTrackingCard tracking={message.orderTracking} />
          )}

          {/* Case 1.2: Return Guidance */}
          {isBot && message.returnGuidance && (
            <ReturnGuidanceCard guidance={message.returnGuidance} />
          )}

          {/* Case 1.3: Cancel Order */}
          {isBot && message.orderCancel && (
            <OrderCancelCard orderCancel={message.orderCancel} />
          )}

          {/* Case 2.1: Budget Combo */}
          {isBot && message.budgetCombo && (
            <BudgetComboCard combo={message.budgetCombo} isHistory={message.isHistory} />
          )}

          {/* Case 2.2: Recipe Suggestion */}
          {isBot && message.recipe && (
            <RecipeCard recipe={message.recipe} isHistory={message.isHistory} />
          )}

          {/* Case 2.3: Mystery Box QA & Allergy Warning */}
          {isBot && message.mysteryBoxQa && (
            <MysteryBoxQaCard mysteryBox={message.mysteryBoxQa} isHistory={message.isHistory} />
          )}

          {/* Case 3.1: Voucher List */}
          {isBot && message.vouchers && (
            <VoucherListCard vouchers={message.vouchers} isHistory={message.isHistory} />
          )}

          {/* Case 3.2: Shipping Tips */}
          {isBot && message.shippingTips && (
            <ShippingTipsCard tips={message.shippingTips} />
          )}

          {/* Case 4.2: Preservation Tips */}
          {isBot && message.preservationTips && message.preservationTips.length > 0 && (
            <PreservationTipsCard tips={message.preservationTips} />
          )}

          {/* Case 5.1: Human Handover */}
          {isBot && message.humanHandover && (
            <HumanHandoverCard handover={message.humanHandover} />
          )}

          {/* Case 5.2: Role Guidance */}
          {isBot && message.roleGuidance && (
            <RoleGuidanceCard roleGuidance={message.roleGuidance} />
          )}

          {/* Case 6.1: Reorder Recent */}
          {isBot && message.reorder && (
            <ReorderCard reorder={message.reorder} isHistory={message.isHistory} />
          )}

          {/* Case 6.2: Flash Rescue */}
          {isBot && message.flashRescue && (
            <FlashRescueCard rescue={message.flashRescue} isHistory={message.isHistory} />
          )}

          {/* Case 7.1: Meal Plan Bridge */}
          {isBot && message.mealPlanBridge && (
            <MealPlanBridgeCard bridge={message.mealPlanBridge} isHistory={message.isHistory} />
          )}

          {/* Case 7.2: Seasonal Calendar */}
          {isBot && message.seasonalCalendar && (
            <SeasonalCalendarCard calendar={message.seasonalCalendar} />
          )}

          {/* Case 8.1: Green Impact */}
          {isBot && message.greenImpact && (
            <GreenImpactCard impact={message.greenImpact} />
          )}

          {/* Case 9.1: Payment Assistance */}
          {isBot && message.paymentAssistance && (
            <PaymentAssistanceCard payment={message.paymentAssistance} />
          )}

          {/* Case 9.2: Wallet Info */}
          {isBot && message.walletInfo && (
            <WalletInfoCard wallet={message.walletInfo} />
          )}

          {/* Case 10.1: Update Shipping Info */}
          {isBot && message.updateShippingInfo && (
            <UpdateShippingInfoCard info={message.updateShippingInfo} />
          )}

          {/* Full-system Multi-role & Campaign Cards */}
          {isBot && message.campaignList && (
            <CampaignListCard data={message.campaignList} />
          )}

          {isBot && message.preOrderStatus && (
            <PreOrderStatusCard data={message.preOrderStatus} />
          )}

          {isBot && message.roleDashboard && (
            <RoleDashboardCard data={message.roleDashboard} />
          )}

          {isBot && message.referralSummary && (
            <ReferralSummaryCard data={message.referralSummary} />
          )}

          {/* Retry button on latest error */}
          {isBot && isLatest && message.status === 'error' && lastFailedMessage && (
            <div className="mt-2 pt-2 border-t border-sale/20">
              <button
                type="button"
                disabled={isLoading}
                onClick={() => void retryLastFailed(`${pathname}${search}`)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-sale/40 text-sale text-[11px] font-bold hover:bg-sale-soft cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Thử gửi lại</span>
              </button>
            </div>
          )}
        </div>

        {/* Dynamic Quick Replies on latest live bot message */}
        {isBot && isLatest && !message.isHistory && message.quickReplies && message.quickReplies.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {message.quickReplies.slice(0, 3).map((qr, idx) => (
              <button
                key={idx}
                type="button"
                disabled={isLoading}
                onClick={() => void sendMessage(qr, `${pathname}${search}`)}
                className="px-2.5 py-1 rounded-full bg-white border border-leaf-200 hover:border-leaf-700 hover:bg-leaf-50 text-leaf-800 text-[11px] font-medium transition-all shadow-2xs cursor-pointer disabled:opacity-50 text-left"
              >
                {qr}
              </button>
            ))}
          </div>
        )}

        {/* Timestamp */}
        <div
          className={`text-[10px] text-[#5f6b57] px-1 ${
            isBot ? 'text-left' : 'text-right'
          }`}
        >
          {formatTime(message.timestamp)}
        </div>
      </div>

      {/* User Avatar (nằm bên phải, lấy từ profile người dùng: buyer / shop / shipper nếu có) */}
      {!isBot && (
        <div
          className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 shadow-2xs border border-[#cfe6c4] overflow-hidden bg-[#eaf4e6] text-[#254b12]"
          title={userName || 'Bạn'}
        >
          {avatarUrl && !avatarError ? (
            <img
              src={avatarUrl}
              alt={userName || 'User'}
              className="w-full h-full object-cover rounded-full"
              onError={() => setAvatarError(true)}
            />
          ) : userInitial ? (
            <span className="font-bold text-xs select-none">{userInitial}</span>
          ) : (
            <User className="w-4 h-4 text-[#326318]" />
          )}
        </div>
      )}
    </div>
  )
}
