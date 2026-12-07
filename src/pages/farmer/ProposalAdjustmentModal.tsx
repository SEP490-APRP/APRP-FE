import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  AlertCircle,
  CheckCircle2,
  XCircle,
  X,
  Loader2,
  GitCompare,
  Sparkles,
} from 'lucide-react'
import type { CampaignProposal } from '@/services/campaignProposal.types'
import { campaignProposalService } from '@/services/campaignProposal.service'
import { formatKg } from '@/features/campaign/utils'
import { getErrorMessage } from '@/utils'

export function ProposalAdjustmentModal({
  proposal,
  onClose,
  onAcceptSuccess,
  onDeclineSuccess,
  onEditForChanges,
}: {
  proposal: CampaignProposal
  onClose: () => void
  onAcceptSuccess: () => void
  onDeclineSuccess: () => void
  onEditForChanges?: (p: CampaignProposal) => void
}) {
  const qc = useQueryClient()
  const isNeedsChanges = proposal.status === 'NEEDS_CHANGES'

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const accept = useMutation({
    mutationFn: () => campaignProposalService.acceptAdjustment(proposal.proposalId),
    onSuccess: () => {
      localStorage.removeItem(`declined_adj_proposal_${proposal.proposalId}`)
      qc.invalidateQueries({ queryKey: ['shop-campaigns'] })
      qc.invalidateQueries({ queryKey: ['campaign-proposals'] })
      onAcceptSuccess()
    },
  })

  const decline = useMutation({
    mutationFn: async () => {
      localStorage.setItem(`declined_adj_proposal_${proposal.proposalId}`, '1')
      return campaignProposalService.declineAdjustment(proposal.proposalId)
    },
    onSuccess: () => {
      localStorage.setItem(`declined_adj_proposal_${proposal.proposalId}`, '1')
      qc.invalidateQueries({ queryKey: ['shop-campaigns'] })
      qc.invalidateQueries({ queryKey: ['campaign-proposals'] })
      onDeclineSuccess()
    },
  })

  const p = proposal
  const adjs = p.adjustments ?? []

  return createPortal(
    <div
      className="fixed inset-0 z-[1100] flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl animate-in fade-in zoom-in-95 duration-200"
      >
        {/* Header */}
        <div className="flex items-center gap-3 border-b border-amber-200 bg-[#fffaf0] px-6 py-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-500 text-white shadow-sm shadow-amber-200">
            <GitCompare size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-extrabold text-[#1c2216]">
              {isNeedsChanges ? `Đề nghị điều chỉnh đề xuất #${p.code}` : `Đối chiếu thay đổi đề xuất #${p.code}`}
            </h3>
            <p className="text-xs text-[#6b7465]">
              {isNeedsChanges ? (
                <>Trạng thái: <b className="font-bold text-orange-700">Cần bổ sung / điều chỉnh</b></>
              ) : (
                <>Chiến dịch tạo từ đề xuất: <b className="font-bold text-[#1c2216]">{p.campaignCode || 'Đang mở'}</b></>
              )}
            </p>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#5d6657] hover:bg-[#f1f4ed] transition"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-6 space-y-5 text-left">
          {/* Thông tin sản phẩm */}
          <div className="rounded-2xl border border-[#e8ece3] bg-[#fafcf8] p-4 flex items-center gap-4">
            {p.photoUrls && p.photoUrls[0] ? (
              <img
                src={p.photoUrls[0]}
                alt={p.productName || 'Nông sản'}
                className="h-16 w-16 shrink-0 rounded-xl object-cover border border-[#e8ece3]"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-[#eef4e8] text-[#326318] font-black">
                <Sparkles size={24} />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <span className="rounded-full bg-[#e7f3de] px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-[#2b5619]">
                {p.categoryName || 'Nông sản giải cứu'}
              </span>
              <h4 className="mt-1 font-black text-base text-[#1c2216] truncate">
                {p.productName}
              </h4>
              <p className="text-xs text-[#6b7465] mt-0.5 flex items-center gap-2">
                <span>Số lượng {p.myInvite ? 'bạn cam kết' : 'đề xuất'}: <b>{formatKg(p.myInvite?.estimatedKg ?? p.totalEstimatedKg)}</b></span>
              </p>
            </div>
          </div>

          {/* Hộp đối chiếu điều chỉnh */}
          <div className="rounded-2xl border-2 border-amber-200 bg-amber-50/70 p-4 space-y-3">
            <div className="flex items-center gap-2 text-amber-900">
              <AlertCircle size={18} className="shrink-0 text-amber-600" />
              <p className="text-sm font-black">
                {isNeedsChanges
                  ? 'CapNong đề nghị bạn điều chỉnh một số thông số trước khi duyệt:'
                  : 'CapNong đã duyệt và điều chỉnh một số thông số:'}
              </p>
            </div>

            {(isNeedsChanges ? (p.adminNote ? p.adminNote.split(/;\s*/).map((s) => s.trim()).filter(Boolean) : []) : adjs).length > 0 ? (
              <div className="space-y-2">
                {(isNeedsChanges ? (p.adminNote ? p.adminNote.split(/;\s*/).map((s) => s.trim()).filter(Boolean) : []) : adjs).map((adj, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-2.5 rounded-xl border border-amber-200/80 bg-white px-3.5 py-2.5 text-xs text-amber-950 font-semibold shadow-xs"
                  >
                    <span className="mt-1 flex h-2 w-2 shrink-0 rounded-full bg-amber-500" />
                    <span className="leading-relaxed capitalize">{adj}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-amber-800 italic">
                Các thông số chính đã được giữ nguyên.
              </p>
            )}

            <p className="text-[12px] leading-relaxed text-amber-800">
              Admin đã điều chỉnh các thông số trên để phù hợp với quy trình thu gom, điều phối vận chuyển và tiếp cận người mua tốt nhất.
            </p>
          </div>

          {/* Ghi chú quyết định */}
          <div className="rounded-2xl border border-[#e8ece3] bg-[#f9faf7] p-4 text-xs space-y-2 text-[#5d6657]">
            <p className="font-bold text-[#1c2216]">Lựa chọn của bạn:</p>
            {isNeedsChanges ? (
              <ul className="list-disc pl-4 space-y-1">
                <li>
                  <b className="text-emerald-800">Sửa đề xuất &amp; Gửi lại:</b> Mở lại biểu mẫu để cập nhật giá, ngày hoặc địa điểm theo góp ý của CapNong rồi gửi duyệt lại.
                </li>
                <li>
                  <b className="text-gray-700">Để sau:</b> Đóng cửa sổ này để xem hoặc chỉnh sửa sau.
                </li>
              </ul>
            ) : (
              <ul className="list-disc pl-4 space-y-1">
                <li>
                  <b className="text-emerald-800">Chấp thuận tham gia:</b> Hệ thống sẽ <b>tự động ghi nhận đăng ký</b> của vườn vào chiến dịch với số kg cam kết ({formatKg(p.myInvite?.estimatedKg ?? p.totalEstimatedKg)}) theo thông số đã điều chỉnh.
                </li>
                <li>
                  <b className="text-rose-800">Từ chối:</b> Vườn bạn sẽ không tham gia vào đợt giải cứu này.
                </li>
              </ul>
            )}
          </div>

          {(accept.isError || decline.isError) && (
            <p className="rounded-xl bg-red-50 p-3 text-xs font-bold text-red-700">
              {getErrorMessage(accept.error || decline.error, 'Có lỗi xảy ra khi gửi phản hồi.')}
            </p>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#f1f4ed] bg-[#fafcf8] px-6 py-4">
          {isNeedsChanges ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full px-4 py-2.5 text-xs font-bold text-[#5d6657] hover:bg-[#f1f4ed] transition"
              >
                Để sau
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onEditForChanges?.(p)
                }}
                className="inline-flex items-center gap-2 rounded-full bg-[#326318] px-6 py-2.5 text-xs font-black text-white hover:bg-[#254b12] shadow-md shadow-[#326318]/20 transition"
              >
                <CheckCircle2 size={14} /> Sửa đề xuất & Gửi lại
              </button>
            </>
          ) : (
            <>
          <button
            type="button"
            disabled={accept.isPending || decline.isPending}
            onClick={() => decline.mutate()}
            className="inline-flex items-center gap-1.5 rounded-full border border-gray-300 bg-white px-5 py-2.5 text-xs font-bold text-gray-700 hover:border-red-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-50 transition"
          >
            {decline.isPending ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />}
            Từ chối
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={accept.isPending || decline.isPending}
              onClick={onClose}
              className="rounded-full px-4 py-2.5 text-xs font-bold text-[#5d6657] hover:bg-[#f1f4ed] transition"
            >
              Để sau
            </button>
            <button
              type="button"
              disabled={accept.isPending || decline.isPending}
              onClick={() => accept.mutate()}
              className="inline-flex items-center gap-2 rounded-full bg-[#326318] px-6 py-2.5 text-xs font-black text-white hover:bg-[#254b12] shadow-md shadow-[#326318]/20 disabled:opacity-50 transition"
            >
              {accept.isPending ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <CheckCircle2 size={14} />
              )}
              Chấp thuận tham gia
            </button>
          </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
