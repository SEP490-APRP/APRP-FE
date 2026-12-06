import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { MoreVertical } from 'lucide-react'

export interface RowActionItem {
  label: string
  icon?: ReactNode
  href?: string
  target?: string
  onClick?: () => void
  disabled?: boolean
  tone?: 'default' | 'danger' | 'success'
  dividerBefore?: boolean
}

/**
 * Menu dấu 3 chấm (⋮) cho cột thao tác cuối bảng.
 * Render qua portal (fixed) để không bao giờ bị cắt bởi `overflow-x-auto` của bảng.
 */
export default function RowActionMenu({
  items,
  ariaLabel = 'Thao tác',
  badgeCount,
}: {
  items: RowActionItem[]
  ariaLabel?: string
  badgeCount?: number
}) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number; openUp: boolean }>({
    top: 0,
    left: 0,
    openUp: false,
  })
  const btnRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const toggle = () => {
    if (open) {
      setOpen(false)
      return
    }
    const rect = btnRef.current?.getBoundingClientRect()
    if (!rect) return
    const menuWidth = 220
    const estimatedHeight = items.length * 40 + 16
    const openUp = window.innerHeight - rect.bottom < estimatedHeight && rect.top > estimatedHeight
    const left = Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8))
    const top = openUp ? rect.top - 6 : rect.bottom + 6
    setPos({ top, left, openUp })
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (btnRef.current?.contains(target) || menuRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    const onScroll = () => setOpen(false)
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onScroll)
    }
  }, [open])

  const toneClass = (tone?: RowActionItem['tone']) => {
    if (tone === 'danger') return 'text-red-600 hover:bg-red-50'
    if (tone === 'success') return 'text-emerald-700 hover:bg-emerald-50'
    return 'text-gray-700 hover:bg-[#f4f8f0] hover:text-[#326318]'
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
        className={`relative inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
          open
            ? 'border-[#326318] bg-[#eef6e7] text-[#326318]'
            : badgeCount && badgeCount > 0
              ? 'border-rose-200 bg-rose-50 text-rose-600 hover:border-rose-300 hover:bg-rose-100'
              : 'border-transparent text-gray-500 hover:border-gray-200 hover:bg-gray-100 hover:text-gray-800'
        }`}
      >
        <MoreVertical size={16} />
        {!!badgeCount && badgeCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-black text-white ring-2 ring-white">
            {badgeCount}
          </span>
        )}
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{
              position: 'fixed',
              top: pos.top,
              left: pos.left,
              width: 220,
              transform: pos.openUp ? 'translateY(-100%)' : undefined,
            }}
            className="z-50 overflow-hidden rounded-xl border border-gray-200 bg-white py-1.5 shadow-lg ring-1 ring-black/5"
            onClick={(e) => e.stopPropagation()}
          >
            {items.map((item, idx) => {
              const cls = `flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold transition-colors disabled:opacity-50 ${toneClass(item.tone)}`
              return (
                <div key={`${item.label}-${idx}`}>
                  {item.dividerBefore && <div className="my-1 border-t border-gray-100" />}
                  {item.href ? (
                    <a
                      role="menuitem"
                      href={item.href}
                      target={item.target ?? '_blank'}
                      rel="noreferrer"
                      onClick={() => setOpen(false)}
                      className={cls}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </a>
                  ) : (
                    <button
                      role="menuitem"
                      type="button"
                      disabled={item.disabled}
                      onClick={() => {
                        setOpen(false)
                        item.onClick?.()
                      }}
                      className={cls}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </button>
                  )}
                </div>
              )
            })}
          </div>,
          document.body,
        )}
    </>
  )
}
