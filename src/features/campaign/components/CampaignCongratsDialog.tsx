import { CheckCircle2 } from 'lucide-react'
import { useEffect, useId } from 'react'
import type { CampaignResponse } from '@/services/campaign.types'

interface CampaignCongratsDialogProps {
  campaign: CampaignResponse | null
  onClose: () => void
  onViewReport: (campaignId: number) => void
}

/** Popup chúc mừng khi Admin mở portal hoặc trang chiến dịch và phát hiện chiến dịch mới hoàn tất */
export function CampaignCongratsDialog({ campaign, onClose, onViewReport }: CampaignCongratsDialogProps) {
  const titleId = useId()

  useEffect(() => {
    if (!campaign) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [campaign, onClose])

  if (!campaign) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[540px] max-h-[90dvh] overflow-y-auto overflow-hidden rounded-3xl bg-white shadow-2xl"
      >
        <div className="bg-gradient-to-br from-[#326318] via-[#3f7a20] to-[#5a9e31] px-5 py-6 sm:px-7 text-center text-white">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-md">
            <CheckCircle2 size={36} className="text-white" />
          </div>
          <span className="inline-block rounded-full bg-white/20 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider">
            Chiến dịch hoàn thành
          </span>
          <h3 id={titleId} className="mt-2 text-lg sm:text-xl font-extrabold leading-snug text-balance">
            Chúc mừng giải cứu thành công!
          </h3>
        </div>
        <div className="p-5 sm:p-6">
          <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 px-4 py-4 sm:px-5 text-center">
            <p className="text-[15px] sm:text-base font-extrabold leading-snug text-gray-900 text-balance break-words">
              {campaign.title}
            </p>
            <p className="mt-1 text-xs font-semibold text-emerald-700">{campaign.code}</p>
            <p className="mt-2 text-xs leading-relaxed text-gray-600 text-balance">
              Toàn bộ đơn hàng đã được giao tới người mua, hệ thống đã tự động hoàn tất và chi trả đầy đủ cho các nhà vườn.
            </p>
          </div>
          <div className="mt-5 flex flex-col-reverse sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 whitespace-nowrap rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-bold text-gray-600 hover:bg-gray-50 cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={() => onViewReport(campaign.campaignId)}
              className="flex-[1.5] whitespace-nowrap rounded-xl bg-[#326318] px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#254d12] cursor-pointer"
            >
              Xem báo cáo chiến dịch
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
