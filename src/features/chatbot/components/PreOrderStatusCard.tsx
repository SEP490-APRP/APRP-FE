import React from 'react'
import { PackageCheck, QrCode, AlertTriangle, ArrowRight } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { PreOrderStatusDto } from '@/services/chatbot.service'
import { useChatbotStore } from '../stores/useChatbotStore'

interface PreOrderStatusCardProps {
  data: PreOrderStatusDto
}

const DAMAGE_CLAIM_LABELS: Record<string, string> = {
  PENDING: 'Đang chờ duyệt',
  APPROVED: 'Đã duyệt bồi thường',
  REJECTED: 'Đã từ chối',
}

export const PreOrderStatusCard: React.FC<PreOrderStatusCardProps> = ({ data }) => {
  const navigate = useNavigate()
  const setOpen = useChatbotStore((s) => s.setOpen)

  const go = (url?: string) => {
    if (!url) return
    setOpen(false)
    navigate(url)
  }

  const preOrders = data.preOrders ?? []

  const formatMoney = (v?: number) =>
    v !== undefined ? new Intl.NumberFormat('vi-VN').format(v) + '\u00A0đ' : '0\u00A0đ'

  return (
    <div className="mt-3 w-full min-w-0 overflow-hidden p-3 rounded-xl bg-paper border border-leaf-200 shadow-xs space-y-2.5">
      <div className="flex items-center gap-2 border-b border-line pb-2">
        <div className="p-1.5 rounded-lg bg-leaf-700 text-sun-300">
          <PackageCheck className="w-4 h-4" />
        </div>
        <h4 className="text-xs font-bold text-ink">{data.title || 'Đơn đặt trước chiến dịch'}</h4>
      </div>

      {preOrders.length === 0 ? (
        <p className="text-xs text-ink-muted py-2">Bạn chưa có đơn đặt trước chiến dịch nào.</p>
      ) : (
        <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
          {preOrders.map((po) => {
            const claimLabel = po.damageClaimStatus
              ? (DAMAGE_CLAIM_LABELS[po.damageClaimStatus] ?? po.damageClaimStatus)
              : 'Đang xử lý'
            return (
              <button
                key={po.preOrderId}
                type="button"
                onClick={() => go(po.url || '/orders?tab=CAMPAIGN')}
                className="w-full text-left p-2.5 rounded-xl bg-white border border-line hover:border-leaf-600 transition-all cursor-pointer space-y-1.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <span className="text-[11px] font-bold text-leaf-800">Đơn chiến dịch #{po.preOrderId}</span>
                    <p className="text-xs font-bold text-ink line-clamp-1">{po.campaignTitle}</p>
                  </div>
                  <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-leaf-100 text-leaf-800">
                    {po.statusLabel}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-muted">
                  {po.crateSummary && <span>{po.crateSummary}</span>}
                  {po.hubName && <span>Hub: {po.hubName}</span>}
                </div>

                <div className="flex items-center justify-between text-[11px] pt-1 border-t border-line/60">
                  <span>
                    Đã cọc: <strong className="text-leaf-700">{formatMoney(po.depositAmount)}</strong>
                  </span>
                  <span>
                    Còn lại: <strong className="text-ink">{formatMoney(po.remainingAmount)}</strong>
                  </span>
                </div>

                {(po.qrCode || po.hasDamageClaim) && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {po.qrCode && (
                      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-paper border border-line text-ink">
                        <QrCode className="w-3 h-3 text-leaf-700" />
                        {po.qrCode}
                      </span>
                    )}
                    {po.hasDamageClaim && (
                      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-sun-100 text-soil-700 font-semibold">
                        <AlertTriangle className="w-3 h-3" />
                        Khiếu nại: {claimLabel}
                      </span>
                    )}
                  </div>
                )}
              </button>
            )
          })}
        </div>
      )}

      {data.navigationUrl && (
        <button
          type="button"
          onClick={() => go(data.navigationUrl)}
          className="w-full py-2 px-3 rounded-lg bg-leaf-700 hover:bg-leaf-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <span>{data.navigationLabel || 'Quản lý Đơn chiến dịch'}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  )
}

export default PreOrderStatusCard
