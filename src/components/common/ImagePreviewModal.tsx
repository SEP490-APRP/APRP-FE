import React, { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X, ZoomIn } from 'lucide-react'

export interface PreviewImageData {
  url: string
  title: string
  subtitle?: string
}

interface ImagePreviewModalProps {
  image: PreviewImageData | null
  onClose: () => void
}

/** Lightbox xem ảnh minh chứng trực tiếp trong hệ thống (không mở tab ngoài). */
export const ImagePreviewModal: React.FC<ImagePreviewModalProps> = ({ image, onClose }) => {
  useEffect(() => {
    if (!image) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [image, onClose])

  if (!image || typeof document === 'undefined') return null

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={image.title}
      onClick={onClose}
      className="fixed inset-0 z-[11000] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#12160f] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 text-white">
          <div className="min-w-0 flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#a8db7e]">
              <ZoomIn size={16} />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold">{image.title}</p>
              {image.subtitle && <p className="truncate text-xs text-white/70">{image.subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng xem ảnh"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white transition hover:bg-white/20"
          >
            <X size={18} />
          </button>
        </div>
        <div className="flex flex-1 items-center justify-center overflow-auto bg-black/40 p-3">
          <img
            src={image.url}
            alt={image.title}
            className="max-h-[75vh] max-w-full rounded-xl object-contain"
          />
        </div>
      </div>
    </div>,
    document.body,
  )
}
