import type { AuthUser } from '@/types/auth.types'
import type {
  ChatbotConfigResponse,
  ChatbotPersona,
  ChatbotSuggestionItem,
} from '@/services/chatbot.types'

export interface RoleChatbotUiConfig {
  persona: ChatbotPersona
  assistantTitle: string
  assistantSubtitle: string
  roleBadge: string
  welcomeMessage: string
  inputPlaceholder: string
  headerGradientClass: string
  fabTitle: string
  suggestions: ChatbotSuggestionItem[]
}

export function resolveWebPersona(user: AuthUser | null | undefined): ChatbotPersona {
  if (!user) return 'GUEST'
  if (user.role === 'admin') {
    if (user.managedHubId != null) return 'HUB_ADMIN'
    if (user.managedCampaignId != null) return 'CAMPAIGN_ADMIN'
    return 'SYSTEM_ADMIN'
  }
  if (user.role === 'shop') return 'SHOP'
  if (user.role === 'shipper') return 'SHIPPER'
  return 'BUYER'
}

export function resolveWebMessageRoute(persona: ChatbotPersona): string | null {
  switch (persona) {
    case 'BUYER':
      return '/tin-nhan'
    case 'SHOP':
      return '/shop?tab=messages'
    case 'SYSTEM_ADMIN':
      return '/admin/messages'
    case 'HUB_ADMIN':
    case 'CAMPAIGN_ADMIN':
    case 'SHIPPER':
    case 'GUEST':
    default:
      return null
  }
}

export function getRoleChatbotUiConfig(
  user: AuthUser | null | undefined,
  serverConfig?: ChatbotConfigResponse | null,
): RoleChatbotUiConfig {
  const persona = (serverConfig?.persona as ChatbotPersona) || resolveWebPersona(user)
  const displayName = user?.shopName || user?.fullName || user?.name

  const defaultsByPersona: Record<ChatbotPersona, Omit<RoleChatbotUiConfig, 'persona'>> = {
    GUEST: {
      assistantTitle: 'Trợ Lý CapNong',
      assistantSubtitle: 'Khám phá nông sản sạch & Chiến dịch giải cứu',
      roleBadge: 'Khách tham quan',
      welcomeMessage:
        'Xin chào! Mình là **Trợ lý CapNong**.\n\nMình có thể hỗ trợ bạn tìm **nông sản tươi sạch**, xem các **Chiến dịch giải cứu đang mở**, chính sách đổi trả 24h hoặc hướng dẫn đăng ký làm **Nhà vườn / Tài xế**.',
      inputPlaceholder: 'Hỏi về nông sản, chiến dịch giải cứu, hoặc đăng ký đối tác...',
      headerGradientClass: 'from-[#326318] via-[#3d7520] to-[#254b12]',
      fabTitle: 'Trợ Lý CapNong - Khám phá nông sản & chiến dịch',
      suggestions: [
        { id: 'g_camp', label: '🔥 Chiến dịch đang mở', prompt: 'Chiến dịch giải cứu nào đang mở?' },
        { id: 'g_flash', label: '⚡ Giảm giá giải cứu', prompt: 'Hôm nay có nông sản nào đang giảm giá giải cứu?' },
        { id: 'g_rule', label: '📦 Phí ship & Thùng chiến dịch', prompt: 'Quy định đặt cọc, thùng kg và phí ship chiến dịch thế nào?' },
        { id: 'g_combo', label: '🎁 Túi mù & Combo', prompt: 'Tìm hiểu về túi mù nông sản' },
        { id: 'g_partner', label: '🧑‍🌾 Đăng ký bán hàng / Tài xế', prompt: 'Làm sao để đăng ký mở gian hàng hoặc làm tài xế CapNong?' },
        { id: 'g_return', label: '🛡️ Chính sách đổi trả 24h', prompt: 'Chính sách đổi trả hoàn tiền trong 24h như thế nào?' },
      ],
    },
    BUYER: {
      assistantTitle: 'Trợ Lý Đi Chợ CapNong',
      assistantSubtitle: 'Nông sản sạch, Chiến dịch & Đơn hàng 24/7',
      roleBadge: 'Khách hàng',
      welcomeMessage:
        `Chào ${displayName || 'bạn'}! Mình là **Trợ lý Đi Chợ CapNong**.\n\nMình sẵn sàng hỗ trợ bạn:\n- 🔥 Xem & đặt trước **Chiến dịch giải cứu**, tra đơn chiến dịch\n- 🛵 Tra cứu đơn hàng thường & đổi trả 24h\n- 💰 Kiểm tra **Ví CapNong** & hoa hồng **tiếp thị liên kết 2%**\n- 🥗 Tư vấn thực đơn theo **Hồ sơ sức khỏe** & săn Voucher`,
      inputPlaceholder: 'Tìm nông sản, tra đơn #123, xem chiến dịch, ví hoặc thực đơn...',
      headerGradientClass: 'from-[#326318] via-[#3d7520] to-[#254b12]',
      fabTitle: 'Trợ Lý Đi Chợ CapNong 24/7',
      suggestions: [
        { id: 'b_camp', label: '🔥 Chiến dịch đang mở', prompt: 'Chiến dịch giải cứu nào đang mở?' },
        { id: 'b_pre', label: '📦 Đơn đặt trước chiến dịch', prompt: 'Kiểm tra đơn đặt trước chiến dịch của tôi' },
        { id: 'b_order', label: '🛵 Tra đơn hàng thường', prompt: 'Kiểm tra đơn hàng của tôi' },
        { id: 'b_wallet', label: '💰 Ví & Tiếp thị liên kết', prompt: 'Kiểm tra số dư ví CapNong và hoa hồng tiếp thị liên kết' },
        { id: 'b_voucher', label: '🎟️ Săn Voucher / Freeship', prompt: 'Hôm nay có mã giảm giá hay freeship nào không?' },
        { id: 'b_meal', label: '🥗 Thực đơn theo hồ sơ', prompt: 'Tư vấn thực đơn theo hồ sơ sức khỏe của tôi' },
        { id: 'b_flash', label: '⚡ Giải cứu giờ chót', prompt: 'Có nông sản nào đang giảm giá sốc hôm nay không?' },
        { id: 'b_return', label: '🔄 Đổi trả 24h', prompt: 'Hướng dẫn đổi trả hàng bị dập hỏng' },
      ],
    },
    SHOP: {
      assistantTitle: 'Trợ Lý Nhà Vườn CapNong',
      assistantSubtitle: 'Quản lý đơn, Kho hàng & Chiến dịch giải cứu',
      roleBadge: 'Nhà vườn',
      welcomeMessage:
        `Chào nhà vườn **${displayName || 'đối tác'}**!\n\nMình giúp bạn:\n- 📋 Kiểm tra nhanh **việc cần xử lý hôm nay** (đơn mới, khiếu nại, tồn kho, cờ rủi ro)\n- 🌾 Theo dõi **đợt kêu gọi & lô chiến dịch**, **hợp đồng điện tử chờ ký**\n- 💰 Xem **Ví doanh thu** & quy định chiết khấu (10% thường / 30% chiến dịch)\n- 📦 Hướng dẫn tạo Combo, Túi Mù, Voucher & AI viết mô tả`,
      inputPlaceholder: 'Hỏi việc cần xử lý, chiến dịch kêu gọi, hợp đồng hoặc ví shop...',
      headerGradientClass: 'from-[#254b12] via-[#326318] to-[#4a7c2f]',
      fabTitle: 'Trợ Lý Nhà Vườn CapNong',
      suggestions: [
        { id: 's_todo', label: '📋 Việc cần xử lý hôm nay', prompt: 'Tóm tắt việc nhà vườn cần xử lý hôm nay' },
        { id: 's_camp', label: '🌾 Chiến dịch & Lô của tôi', prompt: 'Kiểm tra chiến dịch đang kêu gọi và các lô của tôi' },
        { id: 's_contract', label: '✍️ Hợp đồng chờ ký', prompt: 'Quy trình ký hợp đồng chiến dịch và đề xuất chiến dịch mới' },
        { id: 's_wallet', label: '💰 Ví shop & Chiết khấu', prompt: 'Kiểm tra ví nhà vườn và quy định chiết khấu sàn' },
        { id: 's_dispute', label: '⚖️ Xử lý khiếu nại', prompt: 'Hướng dẫn xử lý khiếu nại hoàn trả từ khách' },
        { id: 's_ai', label: '📦 Combo, Túi Mù & Mô tả AI', prompt: 'Hướng dẫn tạo combo, túi mù và dùng AI viết mô tả sản phẩm' },
      ],
    },
    SHIPPER: {
      assistantTitle: 'Trợ Lý Tài Xế CapNong',
      assistantSubtitle: 'Điều phối đơn, Chuyến xe Hub & COD',
      roleBadge: 'Tài xế',
      welcomeMessage:
        'Chào tài xế! Bạn vui lòng sử dụng ứng dụng **CapNong Mobile** để nhận đơn và bật trực tuyến. Mình vẫn sẵn sàng giải đáp quy trình **khóa nhận thêm đơn**, biểu phí **chuyến xe giao Hub**, **COD** và ví tài xế.',
      inputPlaceholder: 'Hỏi về nhiệm vụ tài xế, chuyến xe Hub, khóa nhận đơn hoặc ví COD...',
      headerGradientClass: 'from-[#254b12] via-[#326318] to-[#1a3a0c]',
      fabTitle: 'Trợ Lý Tài Xế CapNong',
      suggestions: [
        { id: 'd_todo', label: '🛵 Quy trình nhận đơn', prompt: 'Hướng dẫn quy trình nhận đơn và TaskGuard shipper' },
        { id: 'd_wallet', label: '💰 Ví tài xế & COD', prompt: 'Quy định ví tài xế, tiền cọc COD và phí sàn 3%' },
      ],
    },
    SYSTEM_ADMIN: {
      assistantTitle: 'Trợ Lý Vận Hành Admin',
      assistantSubtitle: 'Hàng chờ duyệt, Chiến dịch & Tài chính sàn',
      roleBadge: 'Quản trị tổng',
      welcomeMessage:
        'Chào **Quản trị viên tổng**!\n\nMình hỗ trợ bạn:\n- 📊 Tổng hợp trực tiếp **hàng chờ duyệt** (KYC, Sản phẩm, Đề xuất, Tranh chấp, Rút tiền, COD)\n- 🌾 Theo dõi tiến độ **Chiến dịch giải cứu** & xử lý hụt sản lượng\n- 🏢 Tra cứu **mạng lưới Hub** & phân quyền quản trị con',
      inputPlaceholder: 'Hỏi hàng chờ duyệt hôm nay, chiến dịch, tranh chấp hoặc đối soát...',
      headerGradientClass: 'from-[#1a3a0c] via-[#254b12] to-[#326318]',
      fabTitle: 'Trợ Lý Vận Hành Admin',
      suggestions: [
        { id: 'a_queue', label: '📊 Hàng chờ duyệt hôm nay', prompt: 'Tổng hợp hàng chờ duyệt hôm nay của toàn hệ thống' },
        { id: 'a_camp', label: '🌾 Tình trạng chiến dịch', prompt: 'Tình trạng các chiến dịch giải cứu đang hoạt động' },
        { id: 'a_dispute', label: '⚖️ Tranh chấp & Khiếu nại', prompt: 'Kiểm tra tranh chấp hoàn trả và khiếu nại hư hỏng chờ xử lý' },
        { id: 'a_finance', label: '💳 Rút tiền & Đối soát COD', prompt: 'Kiểm tra yêu cầu rút tiền và đơn COD chờ đối soát' },
        { id: 'a_subadmin', label: '🏢 Phân quyền quản trị con', prompt: 'Hướng dẫn phân quyền và phạm vi của Hub Admin và Campaign Admin' },
        { id: 'a_shortfall', label: '📉 Xử lý hụt sản lượng', prompt: 'Quy trình xử lý hụt sản lượng shortfall trong chiến dịch' },
      ],
    },
    HUB_ADMIN: {
      assistantTitle: 'Trợ Lý Điểm Trung Chuyển',
      assistantSubtitle: `Phạm vi kho: ${user?.managedHubName || 'Hub được phân công'}`,
      roleBadge: 'Quản lý Hub',
      welcomeMessage:
        `Chào quản lý **${user?.managedHubName || 'Điểm trung chuyển'}**!\n\nMình chỉ truy xuất dữ liệu trong phạm vi Hub của bạn:\n- 📦 Thùng hàng đang chờ tài xế & hoàn hàng thất bại\n- 🚚 Chuyến xe giao Hub đang tới\n- ⚠️ Sự cố quét QR & khiếu nại hư hỏng thuộc Hub`,
      inputPlaceholder: 'Hỏi tình hình thùng hàng, xe tới Hub hoặc quy trình quét QR...',
      headerGradientClass: 'from-[#254b12] via-[#1a3a0c] to-[#326318]',
      fabTitle: 'Trợ Lý Điểm Trung Chuyển',
      suggestions: [
        { id: 'h_status', label: '📦 Tình hình tại Hub hôm nay', prompt: 'Kiểm tra tình hình đơn hàng và sự cố tại Hub của tôi hôm nay' },
        { id: 'h_trips', label: '🚚 Chuyến xe đang tới Hub', prompt: 'Có chuyến xe HubTrip nào đang trên đường tới Hub không?' },
        { id: 'h_claims', label: '⚠️ Sự cố & Khiếu nại hư hỏng', prompt: 'Kiểm tra khiếu nại hư hỏng và hàng hoàn chờ xử lý tại Hub' },
        { id: 'h_qr', label: '📱 Quy trình quét QR nhận hàng', prompt: 'Hướng dẫn quy trình quét QR nhận thùng từ xe tải và báo sự cố' },
        { id: 'h_return', label: '↩️ Tài xế hoàn hàng', prompt: 'Quy trình xác nhận hoặc từ chối hàng giao thất bại shipper trả về Hub' },
      ],
    },
    CAMPAIGN_ADMIN: {
      assistantTitle: 'Trợ Lý Điều Phối Chiến Dịch',
      assistantSubtitle: `Phạm vi: ${user?.managedCampaignTitle || 'Chiến dịch được giao'}`,
      roleBadge: 'Điều phối chiến dịch',
      welcomeMessage:
        `Chào điều phối viên chiến dịch **${user?.managedCampaignTitle || 'được phân công'}**!\n\nMình hỗ trợ bạn kiểm tra tiến độ kg, lô nhà vườn, cân đo đầu vào, xử lý **hụt sản lượng**, đóng gói QR & các **chuyến xe giao Hub** trong đúng chiến dịch này.`,
      inputPlaceholder: 'Hỏi tiến độ chiến dịch, lô nhà vườn, hụt sản lượng hoặc chuyến xe Hub...',
      headerGradientClass: 'from-[#254b12] via-[#326318] to-[#1a3a0c]',
      fabTitle: 'Trợ Lý Điều Phối Chiến Dịch',
      suggestions: [
        { id: 'c_status', label: '📈 Tiến độ chiến dịch', prompt: 'Kiểm tra tiến độ kg, lô nhà vườn và đơn đặt trước của chiến dịch' },
        { id: 'c_intake', label: '⚖️ Cân đo & Hụt sản lượng', prompt: 'Hướng dẫn cân đo đầu vào và xử lý hụt sản lượng shortfall' },
        { id: 'c_trips', label: '🚚 Chuyến xe giao Hub', prompt: 'Kiểm tra các chuyến xe HubTrip của chiến dịch này' },
        { id: 'c_pack', label: '🏷️ Đóng gói & Tem QR', prompt: 'Quy trình đóng thùng, in tem QR và phát đơn cho shipper' },
        { id: 'c_scope', label: '❓ Giới hạn quyền hạn', prompt: 'Những thao tác nào tôi không được làm và cần báo System Admin?' },
      ],
    },
  }

  const base = defaultsByPersona[persona] || defaultsByPersona.GUEST
  if (!serverConfig) {
    return { persona, ...base }
  }

  return {
    persona,
    assistantTitle: serverConfig.assistantTitle || base.assistantTitle,
    assistantSubtitle: serverConfig.assistantSubtitle || base.assistantSubtitle,
    roleBadge: serverConfig.roleBadge || base.roleBadge,
    welcomeMessage: serverConfig.welcomeMessage || base.welcomeMessage,
    inputPlaceholder: serverConfig.inputPlaceholder || base.inputPlaceholder,
    headerGradientClass: base.headerGradientClass,
    fabTitle: serverConfig.assistantTitle || base.fabTitle,
    suggestions:
      serverConfig.suggestions && serverConfig.suggestions.length > 0
        ? serverConfig.suggestions
        : base.suggestions,
  }
}
