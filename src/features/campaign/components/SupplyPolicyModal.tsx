import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, FileCheck2, ShieldCheck, X } from 'lucide-react'

interface SupplyPolicyModalProps {
  requireAccept?: boolean
  onClose: () => void
  onAccept?: () => void
}

export function SupplyPolicyModal({ requireAccept = false, onClose, onAccept }: SupplyPolicyModalProps) {
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#e8efe2] bg-[#f6faf2] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#326318] text-white">
              <ShieldCheck size={18} />
            </span>
            <div>
              <h3 className="text-base font-black text-[#1c2216]">Chính sách hàng hóa & Tiêu chuẩn đầu vào</h3>
              <p className="text-xs text-[#5d6657]">Áp dụng cho toàn bộ nhà vườn tham gia chiến dịch giải cứu CapNong</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="rounded-full p-1.5 text-gray-500 hover:bg-white">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4 text-xs leading-relaxed text-[#2c3428]">
          <section className="rounded-2xl border border-[#e4ede0] bg-[#fbfdf9] p-4">
            <h4 className="mb-2 flex items-center gap-1.5 text-sm font-black text-[#326318]">
              <FileCheck2 size={15} /> 1. Tiêu chuẩn chất lượng nông sản đầu vào
            </h4>
            <ul className="list-disc space-y-1.5 pl-5">
              <li><b>Nguồn gốc & An toàn:</b> Giao đúng chủng loại và đúng vườn đã đăng ký; đảm bảo hết thời gian cách ly phân bón, thuốc BVTV; không lẫn đất đá, rác thải hay mùi hóa chất.</li>
              <li><b>Độ chín & Độ tươi thương mại:</b> Đạt độ chín phù hợp theo gói bảo quản (2–3 ngày, 3–4 ngày, hoặc 5–6 ngày) để chịu được trung chuyển ra Hub và giao tới người mua; không giao hàng quá non hoặc chín nhũn, héo úa.</li>
              <li><b>Ngưỡng dung sai dập nát / khuyết tật:</b> Tuyệt đối không lẫn hàng dập nát chảy nước, thối nhũn, nấm mốc hoặc sâu đục. Khuyết tật nhẹ ngoài vỏ (không ảnh hưởng ruột) tối đa <b>≤ 3%–5%</b> trọng lượng lô.</li>
              <li><b>Quy cách đóng gói:</b> Đóng sọt nhựa hoặc thùng thoáng khí, lót chống va đập, không chất đè quá tải gây dập cơ học khi mang tới điểm tập kết.</li>
            </ul>
          </section>

          <section className="rounded-2xl border border-[#e4ede0] bg-white p-4">
            <h4 className="mb-2 text-sm font-black text-[#1c2216]">2. Quy trình kiểm hàng, thanh toán & ký hợp đồng</h4>
            <ul className="list-disc space-y-1.5 pl-5">
              <li><b>Kiểm định tại điểm tập kết:</b> CapNong cân thực tế, tách riêng phần hư hỏng/không đạt và chụp ảnh đối chứng. Hệ thống chỉ tính tiền trên <b>sản lượng đạt chuẩn</b> (tối đa bằng mức phân bổ).</li>
              <li><b>Từ chối nhận lô vi phạm:</b> Nếu lô hàng sai chủng loại, mất an toàn hoặc hư hỏng diện rộng vượt ngưỡng cho phép, CapNong có quyền từ chối tiếp nhận.</li>
              <li><b>Tỷ lệ thanh toán:</b> Nhà vườn thực nhận <b>70%</b> giá trị sản lượng đạt chuẩn (phí dịch vụ nền tảng <b>30%</b>), giải ngân vào Ví CapNong sau khi chiến dịch hoàn tất.</li>
              <li><b>Ký hợp đồng điện tử:</b> Sau khi Admin duyệt đề xuất & ký Bên A, hợp đồng điện tử sẽ gửi về cho Shop ký xác nhận Bên B để chính thức chốt lô hàng.</li>
            </ul>
          </section>
        </div>

        <div className="border-t border-gray-100 bg-gray-50 px-5 py-4">
          {requireAccept ? (
            <div className="space-y-3">
              <label className="flex cursor-pointer items-start gap-2.5 text-xs font-semibold text-[#1c2216]">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => setChecked(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#326318]"
                />
                <span>Tôi đã đọc, hiểu rõ và cam kết tuân thủ chính sách chất lượng hàng hóa đầu vào của CapNong khi đề xuất chiến dịch.</span>
              </label>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={onClose} className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-bold text-gray-700 hover:bg-gray-100">
                  Đóng
                </button>
                <button
                  type="button"
                  disabled={!checked}
                  onClick={() => onAccept?.()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#326318] px-4 py-2 text-xs font-bold text-white hover:bg-[#254d12] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <CheckCircle2 size={14} /> Đồng ý & Tiếp tục tạo đề xuất
                </button>
              </div>
            </div>
          ) : (
            <div className="flex justify-end">
              <button type="button" onClick={onClose} className="rounded-xl bg-[#326318] px-5 py-2 text-xs font-bold text-white hover:bg-[#254d12]">
                Đã hiểu
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
