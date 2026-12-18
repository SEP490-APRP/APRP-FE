import React, { useEffect, useState, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, X, Sparkles, BookOpen } from 'lucide-react'

interface DetailStep {
  label: string
  description: string
  targetId?: string
  /** Chỉ highlight phần tử con đầu tiên trong container */
  firstChildOnly?: boolean
  /** Giới hạn highlight chỉ lấy phần header (64px đầu) của container lớn */
  headerOnly?: boolean
  /** true = giới hạn chiều cao highlight tối đa 160px */
  clampHeight?: boolean
  /** Thêm padding extra (px) vào 4 cạnh highlight */
  extraPad?: number
}

interface SidebarStep {
  sidebarItemId: string
  routePath: string
  title: string
  description: string
  details: DetailStep[]
}

const TOUR_STEPS: SidebarStep[] = [
  {
    sidebarItemId: 'sidebar-item-overview',
    routePath: 'overview',
    title: '📊 Tổng quan',
    description:
      'Trang điều hành chính của gian hàng: nắm nhanh đơn cần xử lý, tồn kho nông sản, Combo/Túi mù, đánh giá và dòng tiền thực tế.',
    details: [
      {
        label: '📈 4 chỉ số vận hành nhanh',
        description:
          'Hiển thị số đơn cần xử lý, nông sản đang mở bán, tổng Combo & Túi mù đang chạy và điểm đánh giá trung bình từ khách mua.',
        targetId: 'tour-overview-stats',
      },
      {
        label: '📦 Quản lý nhanh sản phẩm',
        description:
          'Xem nhanh danh sách Nông Sản, Combo và Túi Mù ngay tại trang chủ; bấm "+ Đăng Bán Nông Sản Mới" để tạo sản phẩm mới tức thì.',
        targetId: 'tour-overview-products',
      },
      {
        label: '🛒 Đơn hàng mới nhất',
        description:
          'Theo dõi các đơn hàng mới phát sinh, xác nhận nhanh hoặc mở nhanh yêu cầu trả hàng, và bấm "Xem Tất Cả Đơn Hàng" để vào danh sách đầy đủ.',
        targetId: 'tour-overview-orders',
      },
      {
        label: '💳 Tổng quan tài chính gian hàng',
        description:
          'Gồm 3 chỉ số tính từ đơn hàng thực tế: Doanh Thu Đã Hoàn Thành, Tiền Sắp Về Ví (đơn đang xử lý/giao) và Tổng Giá Trị Đơn Hàng. Bấm "Chi tiết ví & rút tiền" để vào Ví tiền.',
        targetId: 'tour-overview-finance-cards',
        clampHeight: false,
        extraPad: 6,
      },
    ],
  },
  {
    sidebarItemId: 'sidebar-item-revenue-report',
    routePath: 'revenue-report',
    title: '📈 Báo cáo doanh thu',
    description:
      'Theo dõi doanh số bán hàng thực tế, số đơn hoàn thành, điểm đánh giá và sản lượng nông sản đã giải cứu theo từng giai đoạn.',
    details: [
      {
        label: '📅 Bộ lọc chu kỳ',
        description:
          'Chuyển nhanh giữa "Tuần Này", "Tháng Này" và "6 Tháng" để so sánh xu hướng doanh thu theo từng khung thời gian.',
        targetId: 'tour-revenue-filter',
        extraPad: 4,
      },
      {
        label: '📊 Chỉ số hiệu quả kinh doanh',
        description:
          '4 thẻ đo lường trọng tâm: Doanh thu, Đơn hoàn thành, Đánh giá Shop và khối lượng nông sản giải cứu (kg).',
        targetId: 'tour-revenue-stats',
        extraPad: 6,
      },
      {
        label: '📈 Biểu đồ doanh số',
        description:
          'Trực quan hóa doanh thu thực tế theo ngày/tháng. Rê chuột vào từng cột để xem số liệu chi tiết.',
        targetId: 'tour-revenue-chart',
        extraPad: 6,
      },
    ],
  },
  {
    sidebarItemId: 'sidebar-item-products',
    routePath: 'products',
    title: '📦 Sản phẩm',
    description:
      'Quản lý kho nông sản tươi, tạo Combo vùng miền và đóng gói Túi Mù giải cứu đồng bộ tồn kho tự động.',
    details: [
      {
        label: '🌱 Đăng bán nông sản tươi',
        description:
          'Nhập thông tin theo đơn vị chuẩn kg, hạn sử dụng từ hôm nay trở đi, có thể dùng "AI gợi ý mô tả" và tải tối đa 8 ảnh nông sản thực tế để hệ thống kiểm duyệt tự động. Sản phẩm mới sẽ ở trạng thái "Chờ duyệt" để Admin phê duyệt mở bán.',
        targetId: 'tour-products-add-btn',
        extraPad: 4,
      },
      {
        label: '🧺 Tạo Combo Nông Sản',
        description:
          'Gộp nhiều nông sản đang mở bán thành gói Combo gắn theo 4 vùng miền (Miền Bắc, Miền Trung, Miền Nam, Miền Tây). Tạo xong mở bán ngay và tự động trừ kho nguyên liệu gốc.',
        targetId: 'tour-products-combo-btn',
        extraPad: 4,
      },
      {
        label: '🎁 Tạo & Sửa Túi Mù',
        description:
          'Đóng gói Túi Mù giá ưu đãi với công cụ tự tính tổng giá thị trường, cảnh báo mức tiết kiệm và cho phép chỉnh sửa sản phẩm/số lượng sau khi tạo.',
        targetId: 'tour-products-blindbox-btn',
        extraPad: 4,
      },
      {
        label: '🔍 Bộ lọc 2 tầng & Danh mục',
        description:
          'Tầng trên chuyển giữa Tất Cả, Nông Sản Tươi, Combo Món và Túi Mù. Tầng dưới lọc theo trạng thái (Đang bán, Chờ duyệt, Từ chối, Tạm dừng), tìm kiếm tên và chọn danh mục.',
        targetId: 'tour-products-tabs',
      },
      {
        label: '✏️ Danh sách & Quy tắc duyệt lại',
        description:
          'Mỗi mặt hàng hỗ trợ Sửa, Tạm dừng/Mở lại hoặc Xóa. Lưu ý: sửa tên hoặc đổi ảnh đại diện sản phẩm đang bán sẽ chuyển về "Chờ duyệt" và tự tạm ngưng các Combo/Túi mù đang chứa sản phẩm đó.',
        targetId: 'tour-products-list',
        firstChildOnly: true,
      },
    ],
  },
  {
    sidebarItemId: 'sidebar-item-orders',
    routePath: 'orders',
    title: '🛒 Đơn hàng',
    description:
      'Xử lý đơn hàng theo quy trình 3 bước chuẩn: Xác nhận đơn → Đóng gói & dán mã túi → Báo Sẵn sàng giao cho Shipper.',
    details: [
      {
        label: '📋 8 tab trạng thái & Xuất Excel',
        description:
          'Lọc theo Chờ xác nhận, Đang chuẩn bị, Sẵn sàng giao, Đang giao, Đã giao, Hoàn về/Thất bại và Đã hủy (hệ thống tự ẩn đơn khách chưa thanh toán PayOS). Hỗ trợ tìm theo mã đơn/SĐT và xuất báo cáo Excel.',
        targetId: 'tour-orders-tabs',
      },
      {
        label: '✅ Xác nhận, Đóng gói & Hoàn về',
        description:
          'Đơn "Chờ xác nhận" bấm "Xác Nhận Đơn Hàng" để chuyển sang "Đang chuẩn bị", ghi mã đối soát #ORD-... lên túi rồi bấm "Sẵn sàng giao" để điều phối Shipper. Khi có hàng hoàn về shop, bấm xác nhận đã nhận để hoàn kho.',
        targetId: 'tour-orders-list',
        firstChildOnly: true,
      },
    ],
  },
  {
    sidebarItemId: 'sidebar-item-campaigns',
    routePath: 'campaigns',
    title: '🔥 Chiến dịch giải cứu',
    description:
      'Tham gia các đợt thu mua giải cứu do CapNong mở, theo dõi duyệt/cân/chi trả lô hàng hoặc tự đề xuất chiến dịch cùng nhà vườn lân cận.',
    details: [
      {
        label: '📢 3 phân khu chiến dịch',
        description:
          '"Đang kêu gọi" hiển thị các chiến dịch đang mở nhận đăng ký; "Đăng ký của tôi" theo dõi trạng thái lô đã góp; "Đề xuất chiến dịch" giúp bạn khởi tạo đề xuất mới và mời shop lân cận.',
        targetId: 'tour-campaigns-tabs',
        extraPad: 4,
      },
      {
        label: '⚖️ Quy tắc góp lô, Ký cam kết & Chi trả 70/30',
        description:
          'Khi góp lô, chọn đúng mức bảo quản (2–3, 3–4 hoặc 5–6 ngày tính từ ngày chốt), sản lượng cam kết và ký biên bản hợp đồng điện tử. Sau khi cân nhận và hoàn tất chiến dịch, nhà vườn thực nhận 70% tiền hàng về ví (phí dịch vụ chiến dịch 30%).',
        targetId: 'tour-campaigns-content',
        firstChildOnly: true,
      },
    ],
  },
  {
    sidebarItemId: 'sidebar-item-disputes',
    routePath: 'disputes',
    title: '⚠️ Khiếu nại & Trợ giúp',
    description:
      'Tiếp nhận yêu cầu trả hàng/hoàn tiền từ khách mua, đối chiếu bằng chứng và xử lý minh bạch hoặc nhờ Admin hòa giải.',
    details: [
      {
        label: '📊 Chỉ số khiếu nại nhanh',
        description:
          'Theo dõi số yêu cầu Cần xử lý, Tranh chấp đang chờ Admin, Hoàn tất và Cờ vi phạm (bấm trực tiếp vào từng ô để lọc nhanh).',
        targetId: 'tour-disputes-stats',
        extraPad: 4,
      },
      {
        label: '⚖️ 3 hướng xử lý trả hàng/hoàn tiền',
        description:
          'Mở chi tiết để xem ảnh/video khui hàng của khách, sau đó chọn: (1) Đồng ý nhận hàng hoàn & trả phí ship hoàn qua Ví/COD để gọi Shipper (nếu ví thiếu tiền, hãy nạp thêm qua PayOS ở mục Ví tiền), (2) Hoàn tiền không cần trả hàng, hoặc (3) Từ chối để chuyển Admin hòa giải.',
        targetId: 'tour-disputes-list',
        firstChildOnly: true,
      },
    ],
  },
  {
    sidebarItemId: 'sidebar-item-reviews',
    routePath: 'reviews',
    title: '⭐ Đánh giá',
    description:
      'Theo dõi điểm chất lượng gian hàng và phản hồi trực tiếp đánh giá của người mua để nâng uy tín nhà vườn.',
    details: [
      {
        label: '📊 Tổng quan điểm & Tỷ lệ tích cực',
        description:
          'Hiển thị điểm trung bình sao, biểu đồ phân bổ 1–5 sao, tỷ lệ đánh giá tích cực và số lượt chưa phản hồi.',
        targetId: 'tour-reviews-stats',
        extraPad: 6,
      },
      {
        label: '🔎 Lọc đánh giá cần chăm sóc',
        description:
          'Lọc nhanh các đánh giá chưa phản hồi, có hình ảnh thực tế, theo số sao hoặc 1–2 sao cần ưu tiên chăm sóc.',
        targetId: 'tour-reviews-toolbar',
      },
      {
        label: '💬 Phản hồi & Xem đơn liên quan',
        description:
          'Xem chi tiết đơn hàng gắn với mỗi đánh giá, phóng to ảnh khách chụp và gửi phản hồi công khai ngay dưới nhận xét.',
        targetId: 'tour-reviews-list',
        firstChildOnly: true,
      },
    ],
  },
  {
    sidebarItemId: 'sidebar-item-blogs',
    routePath: 'blogs',
    title: '📖 Bài viết & Bảng tin',
    description:
      'Chia sẻ nhật ký canh tác, câu chuyện mùa vụ và mẹo bảo quản nông sản để xây dựng niềm tin với khách mua.',
    details: [
      {
        label: '✍️ Viết bài chia sẻ mới',
        description:
          'Bấm "Viết bài chia sẻ mới" để soạn nội dung kèm ảnh vườn, phân loại chủ đề và xuất bản lên mục Câu chuyện nông dân.',
        targetId: 'tour-blogs-create-btn',
        extraPad: 4,
      },
      {
        label: '📊 Theo dõi tương tác bài viết',
        description:
          'Xem tổng số bài đã đăng cùng lượt xem, lượt thích và bình luận từ cộng đồng người mua.',
        targetId: 'tour-blogs-stats',
      },
      {
        label: '🗂️ Tìm kiếm & Quản lý bài đăng',
        description:
          'Lọc bài viết theo danh mục hoặc từ khóa, chỉnh sửa nội dung hoặc xóa bài không còn phù hợp.',
        targetId: 'tour-blogs-list',
        firstChildOnly: true,
      },
    ],
  },
  {
    sidebarItemId: 'sidebar-item-vouchers',
    routePath: 'vouchers',
    title: '🎟️ Mã giảm giá',
    description:
      'Tự tạo mã giảm giá riêng của gian hàng để kích cầu đơn hàng, kèm công cụ dự toán thực nhận trước khi phát hành.',
    details: [
      {
        label: '➕ Tạo Mã Giảm Giá Mới',
        description:
          'Chọn loại giảm số tiền cố định, giảm theo % (có trần giảm tối đa) cho đơn hàng hoặc phí vận chuyển; cấu hình giá trị đơn tối thiểu, tổng lượt phát hành, giới hạn mỗi khách và chế độ công khai/riêng tư.',
        targetId: 'tour-vouchers-create-btn',
        extraPad: 4,
      },
      {
        label: '📈 Hiệu quả sử dụng mã',
        description:
          'Theo dõi nhanh tổng mã đã tạo, số mã đang hoạt động và tổng lượt khách hàng đã áp dụng thành công.',
        targetId: 'tour-vouchers-stats',
      },
      {
        label: '⚙️ Quản lý & Bật/Tắt mã',
        description:
          'Lọc theo Đang chạy, Tạm dừng hoặc Hết hạn; bật/tắt nhanh hiệu lực mã hoặc xóa các mã không còn sử dụng.',
        targetId: 'tour-vouchers-list',
        firstChildOnly: true,
      },
    ],
  },
  {
    sidebarItemId: 'sidebar-item-notifications',
    routePath: 'notifications',
    title: '🔔 Thông báo',
    description:
      'Cập nhật real-time về đơn hàng mới, kết quả duyệt nông sản, trạng thái Shipper, khiếu nại và biến động quyết toán ví.',
    details: [
      {
        label: '🏷️ Lọc theo nhóm sự kiện',
        description:
          'Lọc nhanh Tất cả, Chưa đọc, Đơn hàng & Vận chuyển hoặc Ví tiền & Phê duyệt; bấm "Đánh dấu đã đọc tất cả" khi đã xử lý xong.',
        targetId: 'tour-notifications-filters',
      },
      {
        label: '⚡ Hành động nhanh từ thông báo',
        description:
          'Mỗi thông báo có nút điều hướng trực tiếp tới đúng đơn hàng cần đóng gói, khiếu nại cần phản hồi, sản phẩm vừa duyệt hoặc ví tiền.',
        targetId: 'tour-notifications-list',
        firstChildOnly: true,
      },
    ],
  },
  {
    sidebarItemId: 'sidebar-item-messages',
    routePath: 'messages',
    title: '💬 Tin nhắn',
    description:
      'Nhắn tin trực tiếp real-time với khách mua để tư vấn nông sản, xác nhận giao hàng và hỗ trợ sau bán.',
    details: [
      {
        label: '💬 Không gian trò chuyện 2 cột',
        description:
          'Cột trái hiển thị danh sách khách hàng kèm thanh tìm kiếm và huy hiệu số tin chưa đọc; cột phải gửi tin nhắn, hình ảnh trực tiếp với người mua.',
        targetId: 'tour-messages-workspace',
      },
    ],
  },
  {
    sidebarItemId: 'sidebar-item-wallet',
    routePath: 'wallet',
    title: '💰 Ví tiền',
    description:
      'Theo dõi số dư khả dụng, tiền tạm giữ, nạp tiền qua PayOS và tạo lệnh rút tiền về ngân hàng.',
    details: [
      {
        label: '💳 3 thẻ tổng quan ví & Phí sàn 10%',
        description:
          'Gồm: (1) Số dư khả dụng (kèm Đang tạm giữ, Đang chờ rút & Đã rút ngân hàng), (2) Tổng doanh thu đã quyết toán sau khấu trừ 10% phí sàn, và (3) Tài khoản ngân hàng nhận tiền (bấm "+ Thêm TK" để liên kết nhiều tài khoản).',
        targetId: 'tour-wallet-cards',
        extraPad: 6,
      },
      {
        label: '➕ Nạp Tiền Vào Ví (PayOS)',
        description:
          'Bấm "Nạp Tiền Vào Ví" để nạp tiền qua QR/chuyển khoản PayOS khi cần trả cước ship hoàn hàng hoặc bù số dư âm. Tiền nạp vào số dư khả dụng ngay và không tính vào doanh thu bán hàng.',
        targetId: 'tour-wallet-topup-btn',
        extraPad: 4,
      },
      {
        label: '🏦 Rút Tiền Về Ngân Hàng',
        description:
          'Bấm "Rút Tiền Về Ngân Hàng" để gửi yêu cầu rút về tài khoản đã liên kết trong hồ sơ (mức rút tối thiểu 50.000đ/lần).',
        targetId: 'tour-wallet-withdraw-btn',
        extraPad: 4,
      },
      {
        label: '📜 Biến động, Lịch sử nạp & Lệnh rút',
        description:
          'Cột trái có 2 tab "Biến động số dư" và "Lịch sử nạp tiền" (hỗ trợ kiểm tra lại lệnh PayOS đang chờ); cột phải hiển thị 5 lệnh rút tiền gần nhất cùng trạng thái xử lý.',
        targetId: 'tour-wallet-history',
      },
    ],
  },
  {
    sidebarItemId: 'sidebar-item-profile',
    routePath: 'profile',
    title: '👤 Hồ sơ gian hàng',
    description:
      'Quản lý thông tin nhận diện nhà vườn, địa chỉ kho xuất hàng, chứng nhận pháp lý, tài khoản ngân hàng quyết toán và trạng thái hoạt động.',
    details: [
      {
        label: '🏷️ Nhận diện & Xác thực gian hàng',
        description:
          'Xem trạng thái xác thực gian hàng, điểm đánh giá và rê chuột lên ảnh đại diện để tải/đổi logo cửa hàng.',
        targetId: 'tour-profile-hero',
      },
      {
        label: '📝 3 nhóm hồ sơ quan trọng',
        description:
          'Quản lý Thông tin đại diện & địa chỉ kho xuất hàng, Chứng nhận/Giấy phép ĐKKD và Tài khoản ngân hàng nhận tiền. Bấm "Cập Nhật Hồ Sơ" ở góc trên phải để chỉnh sửa.',
        targetId: 'tour-profile-info',
      },
      {
        label: '🚪 Trạng thái mở bán & Đăng xuất',
        description:
          'Ở góc dưới thanh điều hướng, bạn có thể chuyển nhanh trạng thái ĐANG BÁN / TẠM NGHỈ hoặc bấm biểu tượng mũi tên đỏ để đăng xuất an toàn.',
        targetId: 'tour-sidebar-logout',
        extraPad: 4,
      },
    ],
  },
]

const STORAGE_KEY = 'capnong_farmer_tour_done'
const MAX_TOOLTIP_W = 332
const TOOLTIP_H = 296
const GAP = 14

interface Rect {
  top: number
  left: number
  width: number
  height: number
  radius: number
}

function getTooltipWidth(): number {
  return Math.min(MAX_TOOLTIP_W, Math.max(260, window.innerWidth - 24))
}

function getTargetRadius(el: HTMLElement): number {
  const raw = Number.parseFloat(window.getComputedStyle(el).borderTopLeftRadius || '16')
  if (!Number.isFinite(raw) || raw < 8) return 14
  return Math.min(24, Math.max(10, Math.round(raw + 2)))
}

function clampRectToViewport(r: DOMRect, pad: number, radius: number): Rect {
  const vh = window.innerHeight
  const vw = window.innerWidth
  const top = Math.max(10, r.top - pad)
  const left = Math.max(10, r.left - pad)
  const bottom = Math.min(vh - 10, r.bottom + pad)
  const right = Math.min(vw - 10, r.right + pad)
  return {
    top,
    left,
    width: Math.max(40, right - left),
    height: Math.max(40, bottom - top),
    radius,
  }
}

function findFirstShowcaseItem(container: HTMLElement): HTMLElement | null {
  const selectors = [
    'tbody tr:first-child',
    ':scope > div > div',
    ':scope > div',
    ':scope > article',
    ':scope > li',
  ]
  for (const sel of selectors) {
    const candidates = Array.from(container.querySelectorAll(sel)) as HTMLElement[]
    for (const node of candidates) {
      const rect = node.getBoundingClientRect()
      if (rect.width >= 160 && rect.height >= 64 && rect.height <= window.innerHeight * 0.62) {
        return node
      }
    }
  }
  return null
}

function getRect(
  id: string,
  firstChildOnly = false,
  headerOnly = false,
  clampHeight = false,
  extraPad = 0,
): Rect | null {
  const el = document.getElementById(id)
  if (!el) return null

  const p = 4 + extraPad
  const elRect = el.getBoundingClientRect()

  if (headerOnly) {
    const h = Math.min(120, elRect.height)
    return {
      top: elRect.top - p,
      left: elRect.left - p,
      width: elRect.width + p * 2,
      height: h + p * 2,
      radius: getTargetRadius(el),
    }
  }

  if (firstChildOnly) {
    // Nếu cả khối gọn vừa màn hình (VD: trạng thái trống ở Đánh giá / Voucher hoặc danh sách ngắn) -> bọc trọn cả khối
    const fitsCleanly = elRect.height <= Math.min(420, window.innerHeight * 0.56)
    const target = fitsCleanly ? el : findFirstShowcaseItem(el) || el
    const r = target.getBoundingClientRect()
    return clampRectToViewport(r, p, getTargetRadius(target))
  }

  if (clampHeight) {
    const h = Math.min(elRect.height + p * 2, 180)
    return {
      top: Math.max(10, elRect.top - p),
      left: Math.max(10, elRect.left - p),
      width: elRect.width + p * 2,
      height: h,
      radius: getTargetRadius(el),
    }
  }

  return clampRectToViewport(elRect, p, getTargetRadius(el))
}

function calcTooltipPos(rect: Rect): React.CSSProperties {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const tooltipW = getTooltipWidth()
  const centerY = rect.top + rect.height / 2

  // 1. Phía bên phải của element (nếu đủ chỗ)
  if (rect.left + rect.width + GAP + tooltipW <= vw - 12) {
    const top = Math.min(Math.max(centerY - TOOLTIP_H / 2, 12), vh - TOOLTIP_H - 12)
    return { top, left: rect.left + rect.width + GAP }
  }
  // 2. Phía bên trái của element (nếu đủ chỗ)
  if (rect.left - GAP - tooltipW >= 12) {
    const top = Math.min(Math.max(centerY - TOOLTIP_H / 2, 12), vh - TOOLTIP_H - 12)
    return { top, left: rect.left - GAP - tooltipW }
  }
  // 3. Phía bên dưới của element
  const centerX = rect.left + rect.width / 2
  const left = Math.min(Math.max(centerX - tooltipW / 2, 12), vw - tooltipW - 12)
  if (rect.top + rect.height + GAP + TOOLTIP_H <= vh - 12) {
    return { top: rect.top + rect.height + GAP, left }
  }
  // 4. Phía bên trên của element
  if (rect.top - GAP - TOOLTIP_H >= 12) {
    return { top: rect.top - GAP - TOOLTIP_H, left }
  }
  // 5. Nếu khối chiếm phần lớn màn hình (như Tin nhắn / Hồ sơ / Ví tiền) -> neo gọn góc dưới-phải để không che giữa nội dung
  const spaceAbove = rect.top
  const spaceBelow = vh - (rect.top + rect.height)
  if (spaceAbove >= TOOLTIP_H * 0.85 && spaceAbove >= spaceBelow) {
    return { top: Math.max(12, rect.top - GAP - TOOLTIP_H), left }
  }
  if (spaceBelow >= TOOLTIP_H * 0.85) {
    return { top: Math.min(vh - TOOLTIP_H - 12, rect.top + rect.height + GAP), left }
  }
  return { top: Math.max(16, vh - TOOLTIP_H - 24), left: Math.max(16, vw - tooltipW - 24) }
}

function waitForElement(id: string, maxMs = 1500): Promise<HTMLElement | null> {
  return new Promise((resolve) => {
    const el = document.getElementById(id)
    if (el) {
      resolve(el)
      return
    }
    const start = Date.now()
    const check = () => {
      const found = document.getElementById(id)
      if (found) {
        resolve(found)
        return
      }
      if (Date.now() - start > maxMs) {
        resolve(null)
        return
      }
      requestAnimationFrame(check)
    }
    requestAnimationFrame(check)
  })
}

async function scrollAndGetRect(
  id: string,
  firstChildOnly = false,
  headerOnly = false,
  clampHeight = false,
  extraPad = 0,
): Promise<Rect | null> {
  const el = await waitForElement(id)
  if (!el) return null
  const rect = el.getBoundingClientRect()
  const fitsInView = rect.height <= window.innerHeight * 0.75
  el.scrollIntoView({
    behavior: 'smooth',
    block: headerOnly ? 'start' : fitsInView ? 'center' : 'start',
  })
  await new Promise((r) => setTimeout(r, 380))
  return getRect(id, firstChildOnly, headerOnly, clampHeight, extraPad)
}

type Phase = 'sidebar' | 'detail'
interface Props {
  onNavigate: (path: string) => void
  isOpen?: boolean
  onClose?: () => void
  /** Tab hiện tại để mở hướng dẫn đúng vị trí người dùng đang đứng */
  initialTab?: string
}

const OnboardingTour: React.FC<Props> = ({ onNavigate, isOpen, onClose, initialTab }) => {
  const [visible, setVisible] = useState(false)
  const [sidebarIdx, setSidebarIdx] = useState(0)
  const [detailIdx, setDetailIdx] = useState(0)
  const [phase, setPhase] = useState<Phase>('sidebar')
  const [highlight, setHighlight] = useState<Rect | null>(null)
  const [tooltipStyle, setTooltipStyle] = useState<React.CSSProperties>({})
  const [opacity, setOpacity] = useState(1)

  const sIdx = useRef(0)
  const dIdx = useRef(0)
  const phaseRef = useRef<Phase>('sidebar')
  const initialTabRef = useRef(initialTab)
  sIdx.current = sidebarIdx
  dIdx.current = detailIdx
  phaseRef.current = phase
  initialTabRef.current = initialTab

  const dismiss = useCallback(() => {
    localStorage.setItem(STORAGE_KEY, 'true')
    localStorage.setItem('farmer_onboarding_done', 'true')
    setVisible(false)
    onClose?.()
  }, [onClose])

  const applyRect = useCallback((rect: Rect | null) => {
    if (!rect) {
      const tooltipW = getTooltipWidth()
      setHighlight(null)
      setTooltipStyle({
        top: Math.max(16, window.innerHeight / 2 - TOOLTIP_H / 2),
        left: Math.max(12, window.innerWidth / 2 - tooltipW / 2),
      })
    } else {
      setHighlight(rect)
      setTooltipStyle(calcTooltipPos(rect))
    }
  }, [])

  const withFade = useCallback((fn: () => Promise<void> | void) => {
    setOpacity(0)
    setTimeout(async () => {
      await fn()
      setOpacity(1)
    }, 180)
  }, [])

  const focusSidebar = useCallback(
    async (idx: number) => {
      const rect = await scrollAndGetRect(TOUR_STEPS[idx].sidebarItemId)
      applyRect(rect)
    },
    [applyRect],
  )

  const focusDetail = useCallback(
    async (stepIdx: number, detIdx: number) => {
      const d = TOUR_STEPS[stepIdx]?.details[detIdx]
      if (d?.targetId) {
        const rect = await scrollAndGetRect(
          d.targetId,
          d.firstChildOnly,
          d.headerOnly,
          d.clampHeight,
          d.extraPad,
        )
        applyRect(rect)
      } else {
        applyRect(null)
      }
    },
    [applyRect],
  )

  const navigateAndFocus = useCallback(
    async (
      path: string,
      targetId?: string,
      firstChildOnly = false,
      headerOnly = false,
      clampHeight = false,
      extraPad = 0,
    ) => {
      onNavigate(path)
      if (targetId) {
        const rect = await scrollAndGetRect(
          targetId,
          firstChildOnly,
          headerOnly,
          clampHeight,
          extraPad,
        )
        applyRect(rect)
      } else {
        await new Promise((r) => setTimeout(r, 320))
        applyRect(null)
      }
    },
    [onNavigate, applyRect],
  )

  useEffect(() => {
    if (isOpen === true) {
      const matchedIdx = initialTabRef.current
        ? TOUR_STEPS.findIndex((s) => s.routePath === initialTabRef.current)
        : -1
      const startIdx = matchedIdx >= 0 ? matchedIdx : 0
      setVisible(true)
      setSidebarIdx(startIdx)
      setDetailIdx(0)
      setPhase('sidebar')
      const t = setTimeout(() => {
        void focusSidebar(startIdx)
      }, 240)
      return () => clearTimeout(t)
    } else {
      setVisible(false)
    }
  }, [isOpen, focusSidebar])

  useEffect(() => {
    if (!visible) return
    const handleResize = () => {
      if (phaseRef.current === 'sidebar') {
        const rect = getRect(TOUR_STEPS[sIdx.current].sidebarItemId)
        applyRect(rect)
      } else {
        const d = TOUR_STEPS[sIdx.current].details[dIdx.current]
        if (d?.targetId) {
          const rect = getRect(
            d.targetId,
            d.firstChildOnly,
            d.headerOnly,
            d.clampHeight ?? false,
            d.extraPad,
          )
          applyRect(rect)
        }
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismiss()
      }
    }
    window.addEventListener('resize', handleResize)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [visible, applyRect, dismiss])

  const jumpToSidebarStep = useCallback(
    (targetIdx: number) => {
      if (targetIdx < 0 || targetIdx >= TOUR_STEPS.length) return
      withFade(async () => {
        setSidebarIdx(targetIdx)
        setDetailIdx(0)
        setPhase('sidebar')
        await navigateAndFocus(TOUR_STEPS[targetIdx].routePath)
        await focusSidebar(targetIdx)
      })
    },
    [withFade, navigateAndFocus, focusSidebar],
  )

  const handleSidebarPrev = useCallback(() => {
    const cur = sIdx.current
    if (cur <= 0) return
    jumpToSidebarStep(cur - 1)
  }, [jumpToSidebarStep])

  const handleSidebarNext = useCallback(() => {
    const cur = sIdx.current
    if (cur >= TOUR_STEPS.length - 1) {
      dismiss()
      return
    }
    jumpToSidebarStep(cur + 1)
  }, [dismiss, jumpToSidebarStep])

  const handleSidebarDetail = useCallback(() => {
    const cur = sIdx.current
    const step = TOUR_STEPS[cur]
    const d = step.details[0]
    withFade(async () => {
      setDetailIdx(0)
      setPhase('detail')
      await navigateAndFocus(
        step.routePath,
        d?.targetId,
        d?.firstChildOnly,
        d?.headerOnly,
        d?.clampHeight,
        d?.extraPad,
      )
    })
  }, [withFade, navigateAndFocus])

  const handleDetailSkip = useCallback(() => {
    const cur = sIdx.current
    if (cur >= TOUR_STEPS.length - 1) {
      dismiss()
      return
    }
    jumpToSidebarStep(cur + 1)
  }, [dismiss, jumpToSidebarStep])

  const handleDetailPrev = useCallback(() => {
    const si = sIdx.current
    const di = dIdx.current
    if (di > 0) {
      withFade(async () => {
        const prev = di - 1
        setDetailIdx(prev)
        await focusDetail(si, prev)
      })
    } else {
      withFade(async () => {
        setPhase('sidebar')
        await focusSidebar(si)
      })
    }
  }, [withFade, focusDetail, focusSidebar])

  const handleDetailNext = useCallback(() => {
    const si = sIdx.current
    const di = dIdx.current
    const maxD = TOUR_STEPS[si].details.length - 1
    if (di < maxD) {
      withFade(async () => {
        const next = di + 1
        setDetailIdx(next)
        await focusDetail(si, next)
      })
    } else {
      handleDetailSkip()
    }
  }, [withFade, focusDetail, handleDetailSkip])

  if (!visible) return null

  const currentSidebar = TOUR_STEPS[sidebarIdx]
  const currentDetail = currentSidebar.details[detailIdx]
  const isFirstSidebar = sidebarIdx === 0
  const isLastSidebar = sidebarIdx === TOUR_STEPS.length - 1
  const isLastDetail = detailIdx === currentSidebar.details.length - 1
  const tooltipW = getTooltipWidth()

  return createPortal(
    <>
      {/* Overlay */}
      <div className="fixed inset-0 z-[9998] pointer-events-none">
        <svg width="100%" height="100%" className="absolute inset-0">
          <defs>
            <mask id="tour-mask">
              <rect width="100%" height="100%" fill="white" />
              {highlight && (
                <rect
                  x={highlight.left}
                  y={highlight.top}
                  width={highlight.width}
                  height={highlight.height}
                  rx={highlight.radius}
                  fill="black"
                  style={{ transition: 'all 0.28s cubic-bezier(0.4,0,0.2,1)' }}
                />
              )}
            </mask>
          </defs>
          <rect width="100%" height="100%" fill="rgba(15,23,42,0.48)" mask="url(#tour-mask)" />
        </svg>
      </div>

      {/* Highlight border */}
      {highlight && (
        <div
          className="fixed z-[9999] pointer-events-none border-2 border-primary/90"
          style={{
            top: highlight.top,
            left: highlight.left,
            width: highlight.width,
            height: highlight.height,
            borderRadius: highlight.radius,
            boxShadow: '0 0 0 4px rgba(50, 99, 24, 0.14)',
            transition: 'all 0.28s cubic-bezier(0.4,0,0.2,1)',
            animation: 'tour-pulse 1.8s ease-in-out infinite',
          }}
        />
      )}

      {/* Tooltip */}
      <div
        role="dialog"
        aria-modal="false"
        aria-label="Hướng dẫn sử dụng Kênh Nhà Vườn"
        className="fixed z-[10000] pointer-events-auto"
        style={{
          ...tooltipStyle,
          width: tooltipW,
          transition:
            'top 0.28s cubic-bezier(0.4,0,0.2,1), left 0.28s cubic-bezier(0.4,0,0.2,1), opacity 0.18s ease',
          opacity,
        }}
      >
        <div className="bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden">
          {/* Header */}
          <div className="bg-gradient-to-r from-primary/10 to-green-50 px-5 pt-4 pb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {phase === 'detail' ? (
                <BookOpen className="size-4 text-primary shrink-0" />
              ) : (
                <Sparkles className="size-4 text-primary shrink-0" />
              )}
              <p className="text-[10px] font-black text-primary uppercase tracking-widest truncate">
                {phase === 'sidebar'
                  ? `Mục ${sidebarIdx + 1}/${TOUR_STEPS.length} — ${currentSidebar.title}`
                  : `Chi tiết ${detailIdx + 1}/${currentSidebar.details.length} · ${currentSidebar.title}`}
              </p>
            </div>
            <button
              type="button"
              onClick={dismiss}
              className="text-gray-400 hover:text-gray-600 transition-colors shrink-0 cursor-pointer"
              title="Thoát hướng dẫn (Esc)"
              aria-label="Thoát hướng dẫn"
            >
              <X className="size-4" />
            </button>
          </div>

          {/* Body */}
          <div className="px-5 py-4">
            <h3 className="text-sm font-black text-gray-900 mb-2">
              {phase === 'sidebar' ? currentSidebar.title : currentDetail.label}
            </h3>
            <p className="text-xs text-gray-600 leading-relaxed">
              {phase === 'sidebar' ? currentSidebar.description : currentDetail.description}
            </p>
          </div>

          {/* Interactive Progress Segments */}
          <div className="px-5 pb-2 flex items-center gap-1">
            {phase === 'sidebar'
              ? TOUR_STEPS.map((step, i) => (
                  <button
                    key={step.routePath}
                    type="button"
                    title={`Mục ${i + 1}: ${step.title}`}
                    aria-label={`Chuyển đến mục ${i + 1}: ${step.title}`}
                    onClick={() => jumpToSidebarStep(i)}
                    className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                      i === sidebarIdx
                        ? 'bg-primary flex-[2.2]'
                        : i < sidebarIdx
                          ? 'bg-primary/40 flex-1 hover:bg-primary/65'
                          : 'bg-gray-200 flex-1 hover:bg-gray-300'
                    }`}
                  />
                ))
              : currentSidebar.details.map((det, i) => (
                  <button
                    key={det.label}
                    type="button"
                    title={det.label}
                    aria-label={`Chi tiết ${i + 1}: ${det.label}`}
                    onClick={() =>
                      withFade(async () => {
                        setDetailIdx(i)
                        await focusDetail(sidebarIdx, i)
                      })
                    }
                    className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                      i === detailIdx
                        ? 'bg-primary flex-[2.2]'
                        : i < detailIdx
                          ? 'bg-primary/40 flex-1 hover:bg-primary/65'
                          : 'bg-gray-200 flex-1 hover:bg-gray-300'
                    }`}
                  />
                ))}
          </div>

          {/* Actions */}
          <div className="px-5 pb-4 pt-2 flex gap-2">
            {phase === 'sidebar' ? (
              <>
                {isFirstSidebar ? (
                  <button
                    type="button"
                    onClick={dismiss}
                    className="flex-1 px-3 py-2.5 rounded-xl border border-gray-200 text-xs font-bold text-gray-500 hover:bg-gray-50 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Bỏ qua
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSidebarPrev}
                    className="px-3 py-2.5 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 hover:bg-gray-50 transition-colors flex items-center justify-center gap-0.5 whitespace-nowrap cursor-pointer"
                    title="Mục trước"
                  >
                    <ChevronLeft className="size-3.5" /> Trước
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSidebarDetail}
                  className="flex-1 px-3 py-2.5 rounded-xl border border-primary/30 text-xs font-bold text-primary hover:bg-primary/5 transition-colors flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <BookOpen className="size-3.5" /> Chi tiết
                </button>
                <button
                  type="button"
                  onClick={handleSidebarNext}
                  className="flex-1 px-3 py-2.5 rounded-xl bg-primary text-white text-xs font-black flex items-center justify-center gap-1 hover:bg-primary/90 transition-colors shadow-sm shadow-primary/30 whitespace-nowrap cursor-pointer"
                >
                  {isLastSidebar ? 'Hoàn tất' : 'Tiếp'}
                  {!isLastSidebar && <ChevronRight className="size-3.5" />}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleDetailPrev}
                  className="px-3 py-2.5 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 hover:bg-gray-50 transition-colors flex items-center justify-center gap-0.5 whitespace-nowrap cursor-pointer"
                >
                  <ChevronLeft className="size-3.5" /> Trước
                </button>
                <button
                  type="button"
                  onClick={handleDetailSkip}
                  title="Chuyển sang mục tiếp theo"
                  className="px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs font-bold text-gray-500 hover:bg-gray-50 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Bỏ qua
                </button>
                <button
                  type="button"
                  onClick={handleDetailNext}
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-primary text-white text-xs font-black flex items-center justify-center gap-1 hover:bg-primary/90 transition-colors shadow-sm shadow-primary/30 whitespace-nowrap cursor-pointer"
                >
                  {isLastDetail ? '✓ Xong mục' : 'Tiếp tục'}
                  {!isLastDetail && <ChevronRight className="size-3.5" />}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Arrow */}
        {highlight &&
          tooltipStyle.left !== undefined &&
          Number(tooltipStyle.left) > highlight.left + highlight.width && (
            <div
              className="absolute -left-2 pointer-events-none"
              style={{
                top: Math.min(
                  Math.max(
                    (Number(tooltipStyle.top ?? 0) > 0
                      ? highlight.top + highlight.height / 2 - Number(tooltipStyle.top)
                      : TOOLTIP_H / 2) - 8,
                    16,
                  ),
                  TOOLTIP_H - 32,
                ),
                width: 0,
                height: 0,
                borderTop: '8px solid transparent',
                borderBottom: '8px solid transparent',
                borderRight: '8px solid white',
                filter: 'drop-shadow(-2px 0 2px rgba(0,0,0,0.07))',
              }}
            />
          )}
      </div>

      <style>{`
        @keyframes tour-pulse {
          0%,100% { box-shadow: 0 0 0 4px rgba(34,197,94,0.18); }
          50%      { box-shadow: 0 0 0 10px rgba(34,197,94,0.06); }
        }
      `}</style>
    </>,
    document.body,
  )
}

export default OnboardingTour
