import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, Check } from 'lucide-react'

export interface SelectOption<T = string | number> {
  value: T
  label: string
  sublabel?: string
  icon?: React.ReactNode
}

interface CustomSelectProps<T = string | number> {
  id?: string
  ariaLabel?: string
  value: T
  onChange: (value: T) => void
  options: SelectOption<T>[]
  placeholder?: string
  className?: string
  size?: 'md' | 'sm' | 'field'
  variant?: 'filled' | 'outline'
  menuMinWidth?: number
  disabled?: boolean
  error?: boolean
}

interface MenuPosition {
  top: number
  left: number
  width: number
  maxHeight: number
  openUp: boolean
}

export function CustomSelect<T extends string | number>({
  id,
  ariaLabel,
  value,
  onChange,
  options,
  placeholder = 'Chọn một mục...',
  className = '',
  size = 'md',
  variant = 'filled',
  menuMinWidth,
  disabled = false,
  error = false,
}: CustomSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false)
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const selectedOption = options.find((opt) => opt.value === value)

  const updatePosition = useCallback(() => {
    const btn = buttonRef.current
    if (!btn) return
    const rect = btn.getBoundingClientRect()
    const viewportW = window.innerWidth
    const viewportH = window.innerHeight
    const pad = 12
    const gap = 6
    const desiredWidth = Math.min(Math.max(rect.width, menuMinWidth ?? rect.width), viewportW - pad * 2)
    const left = Math.max(pad, Math.min(rect.left, viewportW - desiredWidth - pad))
    const spaceBelow = viewportH - rect.bottom - pad - gap
    const spaceAbove = rect.top - pad - gap
    const openUp = spaceBelow < 180 && spaceAbove > spaceBelow
    const maxHeight = Math.min(260, Math.max(120, openUp ? spaceAbove : spaceBelow))
    setMenuPos({
      top: openUp ? rect.top - gap : rect.bottom + gap,
      left,
      width: desiredWidth,
      maxHeight,
      openUp,
    })
  }, [menuMinWidth])

  useLayoutEffect(() => {
    if (!isOpen) return
    updatePosition()
  }, [isOpen, updatePosition, options.length])

  useEffect(() => {
    if (!isOpen) return
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setIsOpen(false)
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation()
        setIsOpen(false)
      }
    }
    function handleViewportChange() {
      updatePosition()
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown, true)
    window.addEventListener('resize', handleViewportChange)
    window.addEventListener('scroll', handleViewportChange, true)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown, true)
      window.removeEventListener('resize', handleViewportChange)
      window.removeEventListener('scroll', handleViewportChange, true)
    }
  }, [isOpen, updatePosition])

  const triggerSizing =
    size === 'sm'
      ? 'px-2.5 py-1.5 rounded-xl text-[11px] gap-1.5'
      : size === 'field'
        ? 'px-3 py-2 rounded-xl text-sm gap-2'
        : 'px-3.5 py-2.5 rounded-2xl text-xs gap-2'

  const surfaceClasses =
    error
      ? 'border-[#c5221f] bg-red-50/40 text-red-900'
      : isOpen
        ? 'border-[#326318] bg-white ring-2 ring-[#326318]/15 shadow-sm'
        : variant === 'outline'
          ? 'bg-white border-[#dfe4db] hover:border-[#326318] shadow-2xs'
          : 'bg-[#f4f7f1] border-transparent hover:border-[#c3d1b8] hover:bg-[#edf2e8]'

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        disabled={disabled}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full ${triggerSizing} font-semibold text-[#1e2319] outline-none border transition-all flex items-center justify-between cursor-pointer select-none ${surfaceClasses} ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
      >
        <span className="flex min-w-0 items-center gap-2 text-left">
          {selectedOption?.icon && <span className="shrink-0 text-[#326318]">{selectedOption.icon}</span>}
          <span className="truncate">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          size={size === 'sm' ? 13 : size === 'field' ? 16 : 15}
          className={`shrink-0 text-[#7e8779] transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-[#326318]' : ''
          }`}
        />
      </button>

      {isOpen &&
        menuPos &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            style={{
              position: 'fixed',
              top: menuPos.top,
              left: menuPos.left,
              width: menuPos.width,
              maxHeight: menuPos.maxHeight,
              transform: menuPos.openUp ? 'translateY(-100%)' : undefined,
            }}
            className="z-[9999] overflow-y-auto scrollbar-modal rounded-2xl border border-[#e2dcce] bg-white p-1.5 shadow-2xl animate-in fade-in zoom-in-95 duration-150"
          >
            {options.length === 0 ? (
              <div className="p-3 text-center text-xs text-[#7e8779]">Không có lựa chọn nào</div>
            ) : (
              options.map((opt) => {
                const isSelected = opt.value === value
                return (
                  <button
                    key={String(opt.value)}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(opt.value)
                      setIsOpen(false)
                    }}
                    className={`mb-0.5 flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left ${size === 'field' ? 'text-sm' : 'text-xs'} font-semibold transition-all last:mb-0 ${
                      isSelected
                        ? 'bg-[#326318]/15 font-bold text-[#326318]'
                        : 'text-[#353d2f] hover:bg-[#326318]/10 hover:text-[#326318]'
                    }`}
                  >
                    <div className="flex min-w-0 items-start gap-2">
                      {opt.icon && <span className="mt-0.5 shrink-0">{opt.icon}</span>}
                      <div className="min-w-0">
                        <span className="block truncate">{opt.label}</span>
                        {opt.sublabel && (
                          <span className="mt-0.5 block truncate text-[11px] font-normal text-[#6b7563]">
                            {opt.sublabel}
                          </span>
                        )}
                      </div>
                    </div>
                    {isSelected && <Check size={14} className="shrink-0 text-[#326318]" />}
                  </button>
                )
              })
            )}
          </div>,
          document.body,
        )}
    </div>
  )
}
