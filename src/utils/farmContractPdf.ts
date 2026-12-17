import pdfMake from 'pdfmake/build/pdfmake'
import vfsFonts from 'pdfmake/build/vfs_fonts'
import type { FarmRegistrationResponse, ShelfLifeTier } from '@/services/campaign.types'

let vfsReady = false
function ensureVfs() {
  if (vfsReady) return
  pdfMake.addVirtualFileSystem(vfsFonts)
  vfsReady = true
}

function fmtVnd(value?: number | null): string {
  if (value == null || !Number.isFinite(Number(value))) return '—'
  return `${Math.round(Number(value)).toLocaleString('vi-VN')} đ`
}

function fmtKg(value?: number | null): string {
  if (value == null || !Number.isFinite(Number(value))) return '—'
  return `${Number(value).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} kg`
}

function fmtDate(value?: string | null): string {
  if (!value) return '—'
  const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value
  const d = new Date(isoDate)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleDateString('vi-VN')
}

function fmtDateTime(value?: string | null): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleString('vi-VN')
}

function shelfLifeLabel(tier?: ShelfLifeTier | null): string {
  if (tier === 'DAYS_2_3') return 'Nhóm gấp: Giữ tươi 2–3 ngày'
  if (tier === 'DAYS_3_4') return 'Nhóm trung bình: Giữ tươi 3–4 ngày'
  if (tier === 'DAYS_5_6') return 'Nhóm tiêu chuẩn: Giữ tươi 5–6 ngày'
  return 'Theo tiêu chuẩn chiến dịch'
}

function shelfLifeQcNote(tier?: ShelfLifeTier | null): string {
  if (tier === 'DAYS_2_3') {
    return 'Hàng bảo quản ngắn (2–3 ngày): thu hoạch sát ngày giao, còn độ giòn/chắc tự nhiên, không héo úa hoặc chín nhũn, ưu tiên giao ngay ngày đầu mở điểm tập kết.'
  }
  if (tier === 'DAYS_3_4') {
    return 'Hàng bảo quản trung bình (3–4 ngày): đạt độ chín thương mại 50–70%, vỏ lành, đảm bảo giữ tươi đủ thời gian trung chuyển ra Hub và giao khách.'
  }
  if (tier === 'DAYS_5_6') {
    return 'Hàng bảo quản 5–6 ngày: thu hoạch độ già chuẩn, vỏ khô ráo sạch sẽ, không nứt dập hay ẩm mốc để lưu trữ và phân phối ổn định.'
  }
  return 'Đạt độ chín thương mại phù hợp vận chuyển đường dài, không quá non hoặc quá chín mềm nhũn.'
}

function buildContractDefinition(r: FarmRegistrationResponse): object {
  const unitPrice = r.effectivePricePerKg ?? r.agreedPricePerKg ?? r.campaignPricePerKg ?? r.proposedPricePerKg ?? 0
  const supplementKg = Number(r.supplementKg ?? 0)
  const originalAllocatedKg =
    r.allocatedVolumeKg != null && supplementKg > 0 && Number(r.allocatedVolumeKg) > supplementKg
      ? Number(r.allocatedVolumeKg) - supplementKg
      : r.allocatedVolumeKg
  const targetKg = originalAllocatedKg ?? r.surplusVolumeKg ?? 0
  const grossEst = Number(unitPrice) * Number(targetKg)
  const netEst = Math.round(grossEst * 0.7)
  const contractCode = `CN-HD-${r.campaignId}-${r.registrationId}`
  const isDraft = r.status === 'PENDING'

  const docRows: (string | object)[][] = [
    [
      { text: 'Nông sản cung ứng', bold: true, fillColor: '#f4f7f1' },
      r.productName || 'Nông sản giải cứu',
      { text: 'Ngày thu hoạch dự kiến', bold: true, fillColor: '#f4f7f1' },
      fmtDate(r.harvestDate),
    ],
    [
      { text: 'Sản lượng đăng ký', bold: true, fillColor: '#f4f7f1' },
      fmtKg(r.surplusVolumeKg),
      { text: 'Sản lượng phân bổ', bold: true, fillColor: '#f4f7f1' },
      originalAllocatedKg != null ? fmtKg(originalAllocatedKg) : 'Chờ chốt ngưỡng',
    ],
    [
      { text: 'Giá thu mua cố định', bold: true, fillColor: '#f4f7f1' },
      unitPrice > 0 ? `${fmtVnd(unitPrice)}/kg` : '—',
      { text: 'Phí dịch vụ nền tảng', bold: true, fillColor: '#f4f7f1' },
      '30% (Nhà vườn thực nhận 70%)',
    ],
    [
      { text: 'Gói bảo quản', bold: true, fillColor: '#f4f7f1' },
      shelfLifeLabel(r.shelfLifeTier),
      { text: 'Ước tính thực nhận (70%)', bold: true, fillColor: '#f4f7f1' },
      unitPrice > 0 && targetKg > 0 ? fmtVnd(netEst) : '—',
    ],
  ]

  const content: object[] = [
    {
      columns: [
        {
          width: '*',
          stack: [
            { text: 'NỀN TẢNG KẾT NỐI NÔNG SẢN CAPNONG', fontSize: 10, bold: true, color: '#326318' },
            { text: 'CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM', fontSize: 9, color: '#5d6657', margin: [0, 2, 0, 0] },
            { text: 'Độc lập - Tự do - Hạnh phúc', fontSize: 9, italics: true, color: '#5d6657' },
          ],
        },
        {
          width: 'auto',
          alignment: 'right',
          stack: [
            { text: `Số: ${contractCode}`, fontSize: 9, bold: true, color: '#1c2216' },
            { text: `Ngày xuất: ${new Date().toLocaleDateString('vi-VN')}`, fontSize: 8.5, color: '#5d6657' },
          ],
        },
      ],
      margin: [0, 0, 0, 12],
    },
    {
      text: isDraft
        ? 'BIÊN BẢN CAM KẾT CUNG ỨNG & TIÊU CHUẨN CHẤT LƯỢNG (DỰ THẢO)'
        : 'BIÊN BẢN CAM KẾT CUNG ỨNG & THU MUA NÔNG SẢN GIẢI CỨU',
      fontSize: 13,
      bold: true,
      alignment: 'center',
      color: '#1c2216',
      margin: [0, 0, 0, 4],
    },
    {
      text: `Chiến dịch: ${r.campaignTitle} (Mã chiến dịch #${r.campaignId})`,
      fontSize: 9.5,
      alignment: 'center',
      color: '#4c5746',
      margin: [0, 0, 0, 12],
    },

    {
      unbreakable: true,
      stack: [
        { text: 'I. THÔNG TIN CÁC BÊN THAM GIA', style: 'sectionTitle' },
        {
          table: {
            dontBreakRows: true,
            widths: ['50%', '50%'],
            body: [
              [
                {
                  stack: [
                    { text: 'BÊN A: ĐƠN VỊ ĐIỀU PHỐI (CAPNONG)', bold: true, fontSize: 9.5, color: '#326318', margin: [0, 0, 0, 4] },
                    { text: `Điểm tập kết: ${r.collectionSiteName || 'Theo thông báo chiến dịch'}`, fontSize: 9 },
                    { text: `Địa chỉ: ${r.collectionSiteAddress || '—'}`, fontSize: 9, margin: [0, 2, 0, 0] },
                    { text: `Ngày mở điểm tập kết: ${fmtDate(r.deliveryDate)}`, fontSize: 9, margin: [0, 2, 0, 0] },
                  ],
                  margin: [4, 4, 4, 4],
                },
                {
                  stack: [
                    { text: 'BÊN B: NHÀ VƯỜN / CƠ SỞ CUNG ỨNG', bold: true, fontSize: 9.5, color: '#326318', margin: [0, 0, 0, 4] },
                    { text: `Tên shop / nhà vườn: ${r.shopName || `Shop #${r.shopId}`}`, fontSize: 9 },
                    { text: `Số điện thoại: ${r.shopPhone || '—'}`, fontSize: 9, margin: [0, 2, 0, 0] },
                    { text: `Mã lô đăng ký: #${r.registrationId}`, fontSize: 9, margin: [0, 2, 0, 0] },
                  ],
                  margin: [4, 4, 4, 4],
                },
              ],
            ],
          },
          layout: 'lightHorizontalLines',
          margin: [0, 0, 0, 10],
        },
      ],
    },

    {
      unbreakable: true,
      stack: [
        { text: 'II. THÔNG TIN LÔ HÀNG ĐÓNG GÓP & GIÁ THU MUA', style: 'sectionTitle' },
        {
          table: {
            dontBreakRows: true,
            widths: ['24%', '26%', '25%', '25%'],
            body: docRows,
          },
          fontSize: 9,
          margin: [0, 0, 0, 10],
        },
      ],
    },

    {
      unbreakable: true,
      stack: [
        { text: 'III. ĐIỀU KIỆN KIỂM TRA CHẤT LƯỢNG ĐẦU VÀO (QC TẠI ĐIỂM TẬP KẾT)', style: 'sectionTitle' },
        {
          ul: [
            {
              text: [
                { text: '1. Nguồn gốc & An toàn thực phẩm: ', bold: true },
                'Giao đúng chủng loại nông sản và đúng nhà vườn đã đăng ký. Đảm bảo đã hết thời gian cách ly phân bón, thuốc bảo vệ thực vật theo quy định an toàn; không lẫn đất đá, rác thải, tạp chất hoặc có mùi lạ/hóa chất.',
              ],
              margin: [0, 0, 0, 4],
            },
            {
              text: [
                { text: '2. Độ chín & Thời hạn bảo quản: ', bold: true },
                shelfLifeQcNote(r.shelfLifeTier),
              ],
              margin: [0, 0, 0, 4],
            },
            {
              text: [
                { text: '3. Cảm quan & Ngưỡng dung sai hư hỏng: ', bold: true },
                'Tuyệt đối không lẫn hàng dập nát chảy nước, thối nhũn, nấm mốc hoặc sâu đục quả/củ. Các khuyết tật nhẹ ngoài vỏ (không ảnh hưởng phần ăn được) không vượt quá 3%–5% tổng trọng lượng lô hàng.',
              ],
              margin: [0, 0, 0, 4],
            },
            {
              text: [
                { text: '4. Quy cách đóng gói & Giao nhận: ', bold: true },
                'Nông sản được đóng sọt nhựa hoặc thùng thoáng khí, sạch sẽ, lót chống va đập và không chất đè quá tải gây dập cơ học. Nhà vườn giao hàng đúng khung thời gian mở điểm tập kết đã công bố.',
              ],
            },
          ],
          fontSize: 9,
          lineHeight: 1.3,
          margin: [0, 0, 0, 10],
        },
      ],
    },

    {
      unbreakable: true,
      stack: [
        { text: 'IV. QUY TRÌNH NGHIỆM THU & NGUYÊN TẮC THANH TOÁN', style: 'sectionTitle' },
        {
          ol: [
            'Tại điểm tập kết, CapNong tiến hành cân thực tế, kiểm tra chất lượng đầu vào và chụp ảnh đối chứng trực tiếp trên hệ thống.',
            'Hàng hư hỏng/không đạt chuẩn (nếu có) được tách riêng khỏi lô; hệ thống chỉ ghi nhận sản lượng đạt chuẩn (tối đa bằng sản lượng phân bổ) để tính tiền chi trả.',
            'Trường hợp lô hàng sai chủng loại, mất an toàn thực phẩm hoặc tỷ lệ hư hỏng vượt ngưỡng nghiệm thu, CapNong có quyền từ chối tiếp nhận và Bên B tự chịu chi phí vận chuyển về.',
            'Tiền hàng được giải ngân vào Ví CapNong của Bên B sau khi chiến dịch hoàn tất và hết thời hạn khiếu nại chất lượng của người mua.',
          ],
          fontSize: 9,
          lineHeight: 1.3,
          margin: [0, 0, 0, 10],
        },
      ],
    },
  ]

  if (r.intakeAt != null) {
    const shortfall = Number(r.shortfallKg ?? 0)
    content.push({
      unbreakable: true,
      stack: [
        { text: 'V. KẾT QUẢ CÂN KIỂM THỰC TẾ TẠI ĐIỂM TẬP KẾT', style: 'sectionTitle' },
        {
          table: {
            dontBreakRows: true,
            widths: ['20%', '20%', '20%', '20%', '20%'],
            body: [
              [
                { text: 'Cân thực tế', bold: true, fillColor: '#f4f7f1' },
                { text: 'Hư hỏng / loại', bold: true, fillColor: '#f4f7f1' },
                { text: 'Thiếu so cam kết', bold: true, fillColor: '#f4f7f1' },
                { text: 'Đạt chuẩn tính tiền', bold: true, fillColor: '#f4f7f1' },
                { text: 'Trạng thái / Chi trả', bold: true, fillColor: '#f4f7f1' },
              ],
              [
                fmtKg(r.receivedWeightKg),
                fmtKg(r.rejectedWeightKg),
                shortfall > 0 ? fmtKg(shortfall) : '0 kg',
                fmtKg(r.countedWeightKg ?? r.acceptedWeightKg),
                r.payoutAmount != null ? `Đã trả ${fmtVnd(r.payoutAmount)}` : r.qualityPassed === false ? 'Không đạt' : 'Đạt chuẩn',
              ],
            ],
          },
          fontSize: 8.5,
          margin: [0, 0, 0, r.intakeNote ? 4 : 10],
        },
        ...(r.intakeNote
          ? [{ text: `Ghi chú nghiệm thu: ${r.intakeNote}`, fontSize: 8.5, italics: true, color: '#4c5746', margin: [0, 0, 0, 10] }]
          : []),
      ],
    })
  }

  if (supplementKg > 0) {
    const suppNet = Math.round(supplementKg * Number(unitPrice) * 0.7)
    const totalCountedKg = Number(r.countedWeightKg ?? r.acceptedWeightKg ?? supplementKg)
    const totalNet = Math.round(totalCountedKg * Number(unitPrice) * 0.7)
    content.push({
      unbreakable: true,
      stack: [
        { text: 'VI. PHỤ LỤC BỔ SUNG SẢN LƯỢNG TẠI ĐIỂM TẬP KẾT', style: 'sectionTitle' },
        {
          table: {
            dontBreakRows: true,
            widths: ['25%', '25%', '25%', '25%'],
            body: [
              [
                { text: 'Sản lượng bổ sung', bold: true, fillColor: '#f4f7f1' },
                { text: 'Đơn giá áp dụng', bold: true, fillColor: '#f4f7f1' },
                { text: 'Tiền bổ sung (70%)', bold: true, fillColor: '#f4f7f1' },
                { text: 'Tổng thực nhận (Gốc + BS)', bold: true, fillColor: '#f4f7f1' },
              ],
              [
                `+${fmtKg(supplementKg)}`,
                unitPrice > 0 ? `${fmtVnd(unitPrice)}/kg` : '—',
                unitPrice > 0 ? fmtVnd(suppNet) : '—',
                r.payoutAmount != null ? fmtVnd(r.payoutAmount) : unitPrice > 0 ? fmtVnd(totalNet) : '—',
              ],
            ],
          },
          fontSize: 8.5,
          margin: [0, 0, 0, 10],
        },
      ],
    })
  }

  content.push({
    unbreakable: true,
    columns: [
      {
        width: '50%',
        alignment: 'center',
        stack: [
          { text: 'ĐẠI DIỆN BÊN A (CAPNONG)', bold: true, fontSize: 9.5 },
          ...(r.adminSignature
            ? [{ image: r.adminSignature, width: 120, alignment: 'center', margin: [0, 6, 0, 4] }]
            : []),
          {
            text: r.adminSignedAt
              ? `Đã ký điện tử lúc ${fmtDateTime(r.adminSignedAt)}`
              : r.reviewedAt
                ? `Đã duyệt hệ thống lúc ${fmtDateTime(r.reviewedAt)}`
                : 'Chờ Admin duyệt chiến dịch',
            fontSize: 8.5,
            italics: true,
            color: '#4c5746',
            margin: [0, 4, 0, 0],
          },
          {
            text: r.reviewNote && !/^Tự động duyệt theo đề xuất/i.test(r.reviewNote) ? `Ghi chú: ${r.reviewNote}` : '',
            fontSize: 8,
            color: '#5d6657',
            margin: [0, 4, 0, 0],
          },
        ],
      },
      {
        width: '50%',
        alignment: 'center',
        stack: [
          { text: 'ĐẠI DIỆN BÊN B (NHÀ VƯỜN / SHOP)', bold: true, fontSize: 9.5 },
          ...(r.shopSignature
            ? [{ image: r.shopSignature, width: 120, alignment: 'center', margin: [0, 6, 0, 4] }]
            : []),
          {
            text: r.shopSignedAt
              ? `Đã ký điện tử lúc ${fmtDateTime(r.shopSignedAt)}`
              : r.priceCommitted
                ? 'Đã xác nhận cam kết giá & chất lượng điện tử'
                : 'Chờ Nhà vườn ký xác nhận',
            fontSize: 8.5,
            italics: true,
            color: '#4c5746',
            margin: [0, 4, 0, 0],
          },
          { text: r.shopName || '', bold: true, fontSize: 9, margin: [0, 6, 0, 0] },
        ],
      },
    ],
    margin: [0, 10, 0, 0],
  })

  return {
    pageSize: 'A4',
    pageMargins: [36, 36, 36, 36],
    defaultStyle: { font: 'Roboto', fontSize: 9.5, color: '#1c2216' },
    styles: {
      sectionTitle: { fontSize: 10, bold: true, color: '#326318', margin: [0, 4, 0, 6] },
    },
    content,
  }
}

/** Tải file PDF hợp đồng / biên bản cam kết cung ứng nông sản cho 1 lô đăng ký */
export async function downloadFarmContractPdf(r: FarmRegistrationResponse): Promise<void> {
  ensureVfs()
  const fileName = `Hop_dong_cung_ung_CN-${r.campaignId}_lo-${r.registrationId}.pdf`
  await pdfMake.createPdf(buildContractDefinition(r)).download(fileName)
}

/** Mở xem trước PDF hợp đồng ở tab mới (fallback tải về nếu trình duyệt chặn popup) */
export async function openFarmContractPdf(r: FarmRegistrationResponse): Promise<void> {
  ensureVfs()
  const bytes = await pdfMake.createPdf(buildContractDefinition(r)).getBuffer()
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const win = window.open(url, '_blank', 'noopener,noreferrer')
  if (!win) {
    const a = document.createElement('a')
    a.href = url
    a.download = `Hop_dong_cung_ung_CN-${r.campaignId}_lo-${r.registrationId}.pdf`
    a.click()
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
