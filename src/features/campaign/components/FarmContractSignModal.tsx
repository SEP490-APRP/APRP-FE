import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, FileSignature, FileText, Loader2, X } from 'lucide-react'
import { SignaturePad } from '@/components/common/SignaturePad'
import { campaignService, type FarmRegistrationResponse } from '@/services'
import { formatKg, formatVnd } from '@/features/campaign/utils'
import { getErrorMessage } from '@/utils'
import { openFarmContractPdf } from '@/utils/farmContractPdf'

interface FarmContractSignModalProps {
  registration: FarmRegistrationResponse
  onClose: () => void
  onSigned?: (updated: FarmRegistrationResponse) => void
}

export function FarmContractSignModal({ registration: r, onClose, onSigned }: FarmContractSignModalProps) {
  const qc = useQueryClient()
  const [signature, setSignature] = useState<string | null>(null)
  const [agreed, setAgreed] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const unitPrice = r.effectivePricePerKg ?? r.agreedPricePerKg ?? r.campaignPricePerKg ?? r.proposedPricePerKg ?? 0
  const estGross = Number(unitPrice) * Number(r.allocatedVolumeKg ?? r.surplusVolumeKg ?? 0)
  const estNet = Math.round(estGross * 0.7)

  const signMut = useMutation({
    mutationFn: () => campaignService.signRegistrationContract(r.registrationId, signature!),
    onSuccess: (updated) => {
      qc.invalidateQueries({ queryKey: ['farmer-campaigns'] })
      qc.invalidateQueries({ queryKey: ['campaign-proposals'] })
      onSigned?.(updated)
      onClose()
    },
  })

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/55 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#e8efe2] bg-[#f6faf2] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#326318] text-white">
              <FileSignature size={18} />
            </span>
            <div>
              <h3 className="text-base font-black text-[#1c2216]">Ký hợp đồng cung ứng nông sản điện tử</h3>
              <p className="text-xs text-[#5d6657]">Chiến dịch: {r.campaignTitle} · Mã lô #{r.registrationId}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="rounded-full p-1.5 text-gray-500 hover:bg-white">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4 text-xs text-[#2c3428]">
          <div className="grid gap-3 rounded-2xl border border-[#e4ede0] bg-[#fbfdf9] p-4 sm:grid-cols-2">
            <div>
              <p className="font-bold text-[#326318]">BÊN A: CAPNONG (ĐIỀU PHỐI)</p>
              <p className="mt-1">Điểm tập kết: <b>{r.collectionSiteName || 'Theo thông báo chiến dịch'}</b></p>
              <p>Địa chỉ: {r.collectionSiteAddress || '—'}</p>
              <p>Ngày giao hàng: <b>{r.deliveryDate ? new Date(`${r.deliveryDate}T00:00:00`).toLocaleDateString('vi-VN') : '—'}</b></p>
            </div>
            <div>
              <p className="font-bold text-[#326318]">BÊN B: NHÀ VƯỜN / SHOP</p>
              <p className="mt-1">Tên shop: <b>{r.shopName || `Shop #${r.shopId}`}</b></p>
              <p>Sản phẩm: <b>{r.productName || 'Nông sản giải cứu'}</b></p>
              <p>Sản lượng: <b>{formatKg(r.surplusVolumeKg)}</b> · Giá thu mua: <b>{formatVnd(unitPrice)}/kg</b></p>
              <p>Ước tính thực nhận (70%): <b className="text-[#326318]">{formatVnd(estNet)}</b></p>
            </div>
          </div>

          <div className="rounded-2xl border border-[#e4ede0] bg-white p-3.5 leading-relaxed">
            <p className="mb-1.5 font-black text-[#1c2216]">Điều khoản chất lượng đầu vào & nghiệm thu:</p>
            <ul className="list-disc space-y-1 pl-4 text-[11.5px] text-[#4c5746]">
              <li>Giao đúng chủng loại, hết thời gian cách ly thuốc BVTV, độ chín thương mại phù hợp vận chuyển, không dập nát/thối nhũn/sâu bệnh (trầy xước nhẹ ≤ 3%–5%).</li>
              <li>Cân kiểm thực tế tại điểm tập kết, tách riêng hàng hư hỏng; chỉ thanh toán trên sản lượng đạt chuẩn (tối đa bằng mức phân bổ) × giá thu mua × 70%.</li>
            </ul>
            <button
              type="button"
              onClick={() => void openFarmContractPdf(r)}
              className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#326318] hover:underline"
            >
              <FileText size={13} /> Xem bản PDF hợp đồng đầy đủ
            </button>
          </div>

          <div className="grid gap-4 rounded-2xl border border-[#e4ede0] bg-[#fbfdf9] p-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-[#1c2216]">Chữ ký Bên A (CapNong)</p>
              <div className="flex h-[136px] flex-col items-center justify-center rounded-xl border border-[#e4ede0] bg-white p-2">
                {r.adminSignature ? (
                  <img src={r.adminSignature} alt="Chữ ký Admin CapNong" className="max-h-24 object-contain" />
                ) : (
                  <span className="text-[11px] font-semibold text-[#326318]">Admin đã duyệt xác nhận trên hệ thống</span>
                )}
                {r.adminSignedAt && (
                  <span className="mt-1 text-[10px] text-gray-500">Đã ký lúc {new Date(r.adminSignedAt).toLocaleString('vi-VN')}</span>
                )}
              </div>
            </div>

            <SignaturePad
              label="Chữ ký điện tử Bên B (Nhà vườn)"
              hint="Vẽ chữ ký tay của bạn để xác nhận giao lô hàng đạt chuẩn"
              value={signature}
              onChange={setSignature}
            />
          </div>

          <label className="flex cursor-pointer items-start gap-2 text-xs font-semibold text-[#1c2216]">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#326318]" />
            <span>Tôi xác nhận thông tin lô hàng chính xác và đồng ý ký điện tử vào Hợp đồng cung ứng nông sản này.</span>
          </label>

          {signMut.isError && (
            <p className="text-xs font-semibold text-red-600">{getErrorMessage(signMut.error, 'Không lưu được chữ ký hợp đồng.')}</p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-gray-100 bg-gray-50 px-5 py-3.5">
          <button type="button" onClick={onClose} className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-bold text-gray-700 hover:bg-gray-100">
            Để sau
          </button>
          <button
            type="button"
            disabled={!signature || !agreed || signMut.isPending}
            onClick={() => signMut.mutate()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#326318] px-4 py-2 text-xs font-bold text-white hover:bg-[#254d12] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {signMut.isPending ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
            Ký hợp đồng & Chốt lô hàng
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
