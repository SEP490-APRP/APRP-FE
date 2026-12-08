/**
 * Thay cho mẫu `catch (err: any) { err?.data?.message }` lặp lại ở các trang admin.
 * Nhận `unknown` và tự thu hẹp kiểu, nên không cần `any`.
 * Tự động ánh xạ ErrorCode Backend (chuẩn tiếng Anh) sang thông điệp tiếng Việt thân thiện với người dùng.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/**
 * Bảng ánh xạ mã lỗi nghiệp vụ Backend (ErrorCode) sang thông điệp tiếng Việt thân thiện
 */
const BACKEND_ERROR_CODE_MAP: Record<number, string> = {
  // Sản phẩm (Series 3000)
  3001: 'Không tìm thấy thông tin sản phẩm',
  3002: 'Vui lòng nhập tên nông sản',
  3003: 'Tên nông sản không được vượt quá 255 ký tự',
  3004: 'Vui lòng nhập giá bán',
  3005: 'Giá bán phải lớn hơn hoặc bằng 0',
  3006: 'Vui lòng nhập số lượng tồn kho',
  3007: 'Số lượng tồn kho phải lớn hơn hoặc bằng 0',
  3008: 'Vui lòng chọn hạn sử dụng',
  3009: 'Hạn sử dụng không được ở trong quá khứ',
  3010: 'Vui lòng chọn danh mục nông sản',
  3011: 'Vui lòng chọn đơn vị tính',
  3012: 'Bạn không có quyền chỉnh sửa sản phẩm này',
  3013: 'Tài khoản chưa đăng ký quyền gian hàng',
  3014: 'Phần trăm giảm giá phải từ 0 đến 100',
  3015: 'Không tìm thấy hình ảnh sản phẩm',
  3016: 'Đường dẫn ảnh là bắt buộc',
  3017: 'Đường dẫn ảnh quá dài',
  3018: 'Ảnh không thuộc về sản phẩm này',
  3019: 'Sản phẩm không ở trạng thái chờ duyệt',
  3020: 'Vui lòng cung cấp lý do từ chối',
  3021: 'Gian hàng không thể tự kích hoạt sản phẩm; yêu cầu Admin phê duyệt',
  3022: 'Ảnh không phải nông sản thực tế hoặc không phù hợp quy định kiểm duyệt AI',
  3023: 'Lỗi trong quá trình thẩm định hình ảnh bằng AI',
  3024: 'Mỗi sản phẩm chỉ được tải lên tối đa 8 hình ảnh',
  3025: 'Nội dung hoặc tên sản phẩm chứa từ khóa không phù hợp',
  3026: 'Hệ thống AI đang bận. Vui lòng thử lại sau giây lát',
  3027: 'Trạng thái sản phẩm không hợp lệ',

  // Tải tệp & hình ảnh (Series 4000)
  4001: 'Tệp hình ảnh không hợp lệ',
  4002: 'Dung lượng ảnh vượt quá giới hạn cho phép (tối đa 10MB)',
  4003: 'Tải tệp lên máy chủ lưu trữ thất bại',

  // Thực đơn AI & Hồ sơ sức khỏe (Series 11000)
  11001: 'Không tìm thấy chất gây dị ứng',
  11002: 'Tên chất gây dị ứng đã tồn tại',
  11003: 'Không tìm thấy tình trạng sức khỏe',
  11004: 'Tên tình trạng sức khỏe đã tồn tại',
  11005: 'Không tìm thấy thông tin dinh dưỡng của sản phẩm',
  11006: 'Không tìm thấy kế hoạch bữa ăn',
  11007: 'Bạn không có quyền xem hoặc sửa kế hoạch này',
  11008: 'Không thể chuyển kế hoạch sang trạng thái này',
  11009:
    'Kho nông sản hiện không có đủ combo rau củ còn hàng phù hợp với yêu cầu (ngân sách, khẩu phần hoặc danh mục bữa) của bạn.',
  11010: 'Combo nông sản này hiện đã hết hàng hoặc tạm thời ngưng cung cấp.',
  11011: 'Món ăn chứa thành phần nằm trong danh mục dị ứng của bạn.',
  11012: 'Tổng chi phí thực đơn vượt quá ngân sách bạn đã đặt ra.',
  11013: 'Dịch vụ AI đang tạm ngưng, vui lòng thử lại sau',
  11014: 'AI trả về dữ liệu không hợp lệ, vui lòng thử lại',
  11015: 'Yêu cầu cập nhật hồ sơ đã được xác nhận',
  11016: 'Không tìm thấy yêu cầu cập nhật hồ sơ',
  11017: 'Không tìm thấy bữa ăn trong kế hoạch',
  11018:
    'Loại combo không phù hợp với bữa ăn (Bữa sáng không thể dùng combo trưa/tối và ngược lại)',
  11019:
    "Thực đơn đang ở trạng thái nháp. Vui lòng bấm 'Xác nhận thực đơn' để bắt đầu theo dõi bữa ăn!",
  11020: 'Thực đơn này đã được lưu trữ, không thể chỉnh sửa thêm!',
  11021: "Thực đơn đã xác nhận không thể xóa. Vui lòng chọn 'Lưu trữ' thay thế!",

  // Tài khoản & Vi phạm bom hàng (Series 1000)
  1026: 'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ bộ phận hỗ trợ',
  1034: 'Tài khoản của bạn đang bị tạm khóa 7 ngày do vi phạm chính sách giao nhận (bom hàng 5 lần)',

  // Thanh toán & Ví (Series 16000)
  16015: 'Tài khoản của bạn đã bị tước quyền thanh toán khi nhận hàng (COD) do có từ 3 lần giao hàng thất bại (bom hàng). Vui lòng chọn thanh toán trực tuyến qua PayOS.',

  // Khiếu nại & Cờ rủi ro (Series 17000)
  17015: 'Không tìm thấy cờ rủi ro vi phạm',

  // Điểm trung chuyển & Admin con (Series 18000)
  18077: 'Tài khoản của bạn chỉ có quyền quản lý điểm trung chuyển được phân công',
  18078: 'Không tìm thấy tài khoản quản lý điểm trung chuyển',
  18079: 'Điểm trung chuyển này đã ngưng hoạt động, không thể gán tài khoản mới',
  18080: 'Tài khoản của bạn chỉ có quyền quản lý chiến dịch được phân công',
  18081: 'Thao tác này chỉ dành cho Admin tổng của hệ thống',
  18082: 'Hãy khoá tài khoản hoặc chờ chiến dịch kết thúc / hub ngưng hoạt động trước khi xoá',
  18083: 'Tài khoản này đang gắn dữ liệu nghiệp vụ khác nên không thể xoá hẳn; hãy dùng chức năng Khoá tài khoản',
  18087: 'Cần phân công Hub hoặc Chiến dịch trước khi mở khoá tài khoản nhân sự',
}

/**
 * Bản dịch các câu thông báo tiếng Anh từ Backend sang tiếng Việt
 */
const ENGLISH_MESSAGE_TRANSLATIONS: Record<string, string> = {
  'product image is not agricultural produce or is inappropriate':
    'Ảnh không phải nông sản thực tế hoặc không phù hợp quy định kiểm duyệt AI',
  'each product can have a maximum of 8 images':
    'Mỗi sản phẩm chỉ được tải lên tối đa 8 hình ảnh',
  'file size exceeds limit':
    'Dung lượng ảnh vượt quá giới hạn cho phép (tối đa 10MB)',
  'an error occurred during image moderation':
    'Lỗi trong quá trình thẩm định hình ảnh bằng AI',
  'user is not registered as a shop/farmer':
    'Tài khoản của bạn chưa đăng ký quyền gian hàng',
  'shop cannot activate product directly; requires admin approval':
    'Gian hàng không thể tự kích hoạt sản phẩm; yêu cầu Admin phê duyệt',
  'product not found':
    'Không tìm thấy sản phẩm',
  'expiry date must not be in the past':
    'Hạn sử dụng không được ở trong quá khứ',
  'rejection reason is required':
    'Vui lòng nhập lý do từ chối',
  'allergen warning: product contains allergens':
    'Món ăn chứa thành phần nằm trong danh mục dị ứng của bạn.',
  'no suitable combos found':
    'Kho nông sản hiện không có đủ combo rau củ còn hàng phù hợp với yêu cầu (ngân sách, khẩu phần hoặc danh mục bữa) của bạn.',
  'meal type mismatch':
    'Loại combo không phù hợp với bữa ăn (Bữa sáng không thể dùng combo trưa/tối và ngược lại)',
}

const VIETNAMESE_CHARS = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i
/** Câu có từ tiếng Anh và không có dấu tiếng Việt */
function looksEnglish(msg: string): boolean {
  return !VIETNAMESE_CHARS.test(msg) && /(the|is|not|error|failed|found|invalid|required|cannot|must|exception|request|timeout|unauthorized|forbidden)/i.test(msg)
}

export function getErrorMessage(
  error: unknown,
  fallback = 'Đã có lỗi xảy ra. Vui lòng thử lại.',
): string {
  if (isRecord(error)) {
    const code =
      (isRecord(error.data) && typeof error.data.code === 'number' ? error.data.code : undefined) ??
      (isRecord(error.response) &&
      isRecord(error.response.data) &&
      typeof error.response.data.code === 'number'
        ? (error.response.data.code as number)
        : undefined)

    let rawMsg: string | undefined
    if (isRecord(error.data) && typeof error.data.message === 'string' && error.data.message.trim()) {
      rawMsg = error.data.message.trim()
    } else if (
      isRecord(error.response) &&
      isRecord(error.response.data) &&
      typeof error.response.data.message === 'string' &&
      error.response.data.message.trim()
    ) {
      rawMsg = error.response.data.message.trim()
    } else if (typeof error.message === 'string' && error.message.trim()) {
      rawMsg = error.message.trim()
    }

    // Nếu Backend trả câu thông báo chi tiết bằng tiếng Việt (chứa tên combo/dị ứng cụ thể), giữ nguyên để người dùng dễ hiểu
    if (rawMsg && VIETNAMESE_CHARS.test(rawMsg)) {
      return rawMsg
    }

    // Ưu tiên ánh xạ theo mã lỗi nghiệp vụ code
    if (code && BACKEND_ERROR_CODE_MAP[code]) {
      return BACKEND_ERROR_CODE_MAP[code]
    }

    if (rawMsg) {
      const lower = rawMsg.toLowerCase()
      for (const [enKey, viVal] of Object.entries(ENGLISH_MESSAGE_TRANSLATIONS)) {
        if (lower.includes(enKey)) {
          return viVal
        }
      }

      if (rawMsg.includes('Failed to fetch') || rawMsg.includes('Network Error')) {
        return fallback
      }
      // Web chỉ hiện tiếng Việt: câu tiếng Anh chưa dịch (lỗi hệ thống, thư viện) -> dùng câu dự phòng tiếng Việt
      if (looksEnglish(rawMsg)) {
        return fallback
      }
      return rawMsg
    }
  }
  return fallback
}
