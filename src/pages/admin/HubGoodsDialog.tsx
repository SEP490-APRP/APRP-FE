import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import type { DeliveryHub } from '@/services'
import type { HubState } from '@/features/campaign/hubGoods'
import HubGoodsWorkspace from './HubGoodsWorkspace'

/**
 * Cửa sổ xem & đối soát hàng ở một Hub (dành cho Admin tổng khi mở từ danh sách nhiều Hub).
 * Toàn bộ nghiệp vụ nằm trong HubGoodsWorkspace để dùng chung với màn hình inline của Quản lý Hub.
 */
export default function HubGoodsDialog({
  hub,
  initialState,
  onClose,
}: {
  hub: DeliveryHub
  initialState?: HubState | null
  onClose: () => void
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-end justify-center bg-slate-900/55 backdrop-blur-sm sm:items-center sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="hub-goods-title"
        onClick={(e) => e.stopPropagation()}
        className="flex h-[100dvh] w-full max-w-4xl flex-col overflow-hidden rounded-none bg-[#f6f8f3] shadow-2xl sm:h-[92dvh] sm:rounded-3xl"
      >
        <HubGoodsWorkspace hub={hub} initialState={initialState} variant="modal" onClose={onClose} />
      </div>
    </div>,
    document.body,
  )
}
