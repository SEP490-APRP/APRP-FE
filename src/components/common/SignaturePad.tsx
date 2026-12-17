import { useEffect, useRef, useState } from 'react'
import { RotateCcw } from 'lucide-react'

interface SignaturePadProps {
  label?: string
  hint?: string
  value: string | null
  onChange: (dataUrl: string | null) => void
  height?: number
}

/** Khung ký điện tử hỗ trợ cả chuột và cảm ứng, xuất ảnh PNG DataURL */
export function SignaturePad({
  label = 'Chữ ký điện tử',
  hint = 'Ký tay trực tiếp vào khung bên dưới',
  value,
  onChange,
  height = 136,
}: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawingRef = useRef(false)
  const [hasStroke, setHasStroke] = useState(Boolean(value))

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ratio = window.devicePixelRatio || 1
    const rect = canvas.getBoundingClientRect()
    const w = Math.max(280, Math.round(rect.width))
    canvas.width = w * ratio
    canvas.height = height * ratio
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.scale(ratio, ratio)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, w, height)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 2.2
    ctx.strokeStyle = '#1c2216'
  }, [height])

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const { x, y } = point(e)
    drawingRef.current = true
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + 0.01, y + 0.01)
    ctx.stroke()
    setHasStroke(true)
  }

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx) return
    const { x, y } = point(e)
    ctx.lineTo(x, y)
    ctx.stroke()
  }

  const finishStroke = () => {
    if (!drawingRef.current) return
    drawingRef.current = false
    const canvas = canvasRef.current
    if (!canvas) return
    onChange(canvas.toDataURL('image/png'))
  }

  const clear = () => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const ratio = window.devicePixelRatio || 1
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width / ratio, canvas.height / ratio)
    setHasStroke(false)
    onChange(null)
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-[#1c2216]">{label}</p>
          <p className="text-[11px] text-[#6d7768]">{hint}</p>
        </div>
        <button
          type="button"
          onClick={clear}
          disabled={!hasStroke}
          className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-bold text-gray-600 hover:bg-gray-50 disabled:opacity-40"
        >
          <RotateCcw size={12} /> Ký lại
        </button>
      </div>
      <div className="relative overflow-hidden rounded-xl border-2 border-dashed border-[#c8dac0] bg-white">
        <canvas
          ref={canvasRef}
          style={{ height }}
          className="block w-full touch-none cursor-crosshair"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
        />
        {!hasStroke && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs font-medium text-gray-400">
            Ký tên tại đây...
          </span>
        )}
      </div>
    </div>
  )
}
