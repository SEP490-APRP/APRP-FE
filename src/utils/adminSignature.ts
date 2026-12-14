let cachedSignature: string | null = null

/** Tạo chữ ký & dấu xác nhận điện tử mặc định của đại diện CapNong (PNG DataURL) */
export function getDefaultAdminSignature(): string {
  if (cachedSignature) return cachedSignature
  if (typeof document === 'undefined') return ''

  const w = 320
  const h = 110
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, w, h)

  // Con dấu tròn CapNong bên trái
  const cx = 56
  const cy = 55
  ctx.save()
  ctx.strokeStyle = '#c92a2a'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(cx, cy, 40, 0, Math.PI * 2)
  ctx.stroke()

  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.arc(cx, cy, 34, 0, Math.PI * 2)
  ctx.stroke()

  ctx.fillStyle = '#c92a2a'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = 'bold 9px sans-serif'
  ctx.fillText('CAPNONG', cx, cy - 12)
  ctx.font = 'bold 10px sans-serif'
  ctx.fillText('ĐÃ DUYỆT', cx, cy + 2)
  ctx.font = '8px sans-serif'
  ctx.fillText('VIỆT NAM', cx, cy + 16)
  ctx.restore()

  // Nét chữ ký tay cách điệu bên phải
  ctx.save()
  ctx.strokeStyle = '#183153'
  ctx.lineWidth = 2.4
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(118, 58)
  ctx.bezierCurveTo(132, 22, 152, 20, 146, 62)
  ctx.bezierCurveTo(142, 74, 162, 34, 178, 46)
  ctx.bezierCurveTo(188, 54, 175, 70, 198, 44)
  ctx.bezierCurveTo(212, 28, 226, 64, 244, 48)
  ctx.bezierCurveTo(260, 34, 272, 54, 294, 46)
  ctx.stroke()

  // Nét gạch chân chữ ký
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.moveTo(122, 74)
  ctx.quadraticCurveTo(205, 66, 290, 72)
  ctx.stroke()

  ctx.fillStyle = '#326318'
  ctx.font = 'bold 10px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('ĐẠI DIỆN NỀN TẢNG CAPNONG', 206, 92)
  ctx.restore()

  cachedSignature = canvas.toDataURL('image/png')
  return cachedSignature
}
