import { useRef, useState, type ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Camera, Loader2 } from 'lucide-react'
import { shipperHubTripService, uploadService, type HubTrip } from '@/services'
import CrateScanDialog from './CrateScanDialog'

/** Số thùng còn phải nhận trước khi chạy */
export const boxesLeft = (t: HubTrip) => Math.max(0, (t.boxTotal ?? 0) - (t.boxLoaded ?? 0))

/** Chuyến sau khi đổi các thùng đã nhận của một đơn (hiện ngay trong lúc chờ máy chủ lưu) */
function withLoaded(t: HubTrip, orderId: number, loaded: number[]): HubTrip {
  const boxes = (t.boxes ?? []).map((b) => (b.orderId === orderId ? { ...b, loaded } : b))
  return { ...t, boxes, boxLoaded: boxes.reduce((s, b) => s + b.loaded.length, 0) }
}

/** Cửa sổ tài xế nhận hàng lên xe: quét tem hoặc bấm từng thùng, đủ hết mới chạy ra hub */
export default function HubTripBoxesDialog({
  t,
  onClose,
  onChanged,
  onError,
  confirm,
}: {
  t: HubTrip
  onClose: () => void
  onChanged: () => void
  onError: (e: unknown) => void
  /** Đã nhận đủ: chụp ảnh và chạy ra hub luôn từ cửa sổ này */
  confirm: ReactNode
}) {
  const qc = useQueryClient()
  const [failed, setFailed] = useState(false)
  const [shortageOpen, setShortageOpen] = useState(false)
  const [note, setNote] = useState('')
  const [photo, setPhoto] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const mutationKey = ['hub-boxes', t.tripId]
  const save = useMutation({
    mutationKey,
    // Lưu lần lượt: quét liên tiếp không ghi đè nhau
    scope: { id: `hub-boxes-${t.tripId}` },
    mutationFn: ({ orderId, loaded }: { orderId: number; loaded: number[] }) => shipperHubTripService.loadBoxes(t.tripId, orderId, loaded),
    onMutate: ({ orderId, loaded }) => {
      setFailed(false)
      qc.setQueryData<HubTrip[]>(['shipper-hub-trips', 'mine'], (old) => old?.map((x) => (x.tripId === t.tripId ? withLoaded(x, orderId, loaded) : x)))
    },
    onError: (e) => {
      setFailed(true)
      onError(e)
    },
    onSettled: () => {
      if (qc.isMutating({ mutationKey }) <= 1) onChanged()
    },
  })
  const report = useMutation({
    mutationFn: () => shipperHubTripService.reportShortage(t.tripId, note.trim(), photo!),
    onSuccess: () => {
      setShortageOpen(false)
      setNote('')
      setPhoto(null)
      onChanged()
      onClose()
    },
    onError,
  })
  const upload = async (f?: File) => {
    if (!f) return
    setUploading(true)
    try {
      const res = await uploadService.uploadImage(f, 'pod')
      setPhoto(res.result?.url ?? null)
    } catch (e) {
      onError(e)
    } finally {
      setUploading(false)
    }
  }
  const left = boxesLeft(t)
  const complete = (t.boxTotal ?? 0) > 0 && left === 0

  return (
    <>
      <CrateScanDialog
        title={`Nhận hàng lên xe ${t.tripNo}`}
        subtitle={`${t.campaignTitle} · ${t.collectionSiteName || 'Điểm tập kết'}${failed ? ' · Chưa lưu được, kiểm tra lại các thùng vừa chọn' : ''}`}
        word="nhận"
        boxes={t.boxes ?? []}
        line={(b) => `Giao tới ${b.hubName ?? 'hub'}`}
        saving={save.isPending}
        onSet={(b, loaded) => save.mutate({ orderId: b.orderId, loaded })}
        onClose={onClose}
        action={
          complete && !save.isPending ? (
            confirm
          ) : left > 0 && !save.isPending ? (
            <button
              type="button"
              onClick={() => setShortageOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500 bg-amber-50 px-3.5 py-2.5 text-xs font-black text-amber-800 hover:bg-amber-100"
            >
              <AlertTriangle size={14} /> Báo thiếu {left} thùng tại điểm tập kết
            </button>
          ) : null
        }
      />

      {shortageOpen && (
        <div className="fixed inset-0 z-[1010] flex items-center justify-center bg-black/60 p-4" onClick={() => !report.isPending && setShortageOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Báo thiếu hàng tại điểm tập kết" onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-md flex-col gap-4 rounded-3xl bg-white p-6 shadow-2xl">
            <h4 className="flex items-center gap-2 text-lg font-black text-gray-900">
              <AlertTriangle size={20} className="text-amber-600" /> Báo thiếu hàng tại điểm tập kết
            </h4>
            <p className="text-xs leading-relaxed text-gray-600">
              Bạn đã nhận <b>{t.boxLoaded ?? 0}/{t.boxTotal ?? 0} thùng</b> (thiếu <b>{left} thùng</b>). Chụp ảnh thực tế tại điểm tập kết để Admin chọn <b>Chờ bù hàng</b> hoặc <b>Chốt cho xe chạy sớm</b> (bạn sẽ không bị trừ tiền phần thiếu này).
            </p>
            <div className="flex flex-col gap-2">
              <label className="text-xs font-bold text-gray-700">Ghi chú tình trạng thiếu hàng *</label>
              <textarea
                rows={3}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="VD: Kho tập kết báo chỉ còn 222/232 thùng, thiếu 10 thùng của đơn..."
                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm outline-none focus:border-[#326318]"
              />
              <span className="text-right text-[11px] text-gray-400">{note.length}/500</span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden"
                onChange={(e) => {
                  void upload(e.target.files?.[0])
                  e.target.value = ''
                }} />
              {photo && <img src={photo} alt="Ảnh thiếu hàng" className="h-16 w-16 rounded-xl border border-gray-200 object-cover" />}
              <button type="button" disabled={uploading || report.isPending} onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#326318] px-3 py-2 text-xs font-bold text-[#326318] disabled:opacity-50">
                {uploading ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />} {photo ? 'Chụp lại ảnh' : 'Chụp ảnh hiện trường *'}
              </button>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" disabled={report.isPending} onClick={() => setShortageOpen(false)}
                className="rounded-xl border border-gray-300 px-4 py-2 text-xs font-bold text-gray-700">Hủy</button>
              <button type="button" disabled={!note.trim() || !photo || uploading || report.isPending} onClick={() => report.mutate()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-black text-white hover:bg-amber-700 disabled:opacity-40">
                {report.isPending && <Loader2 size={14} className="animate-spin" />} Gửi báo thiếu cho Admin
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
