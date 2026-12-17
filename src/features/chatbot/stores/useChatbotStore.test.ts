import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/services/chatbot.service', () => ({
  chatbotService: {
    sendMessage: vi.fn(),
    getChatHistory: vi.fn(),
    clearChatHistory: vi.fn(),
  },
}))

import { queryClient } from '@/app/providers/queryClient'
import { chatbotService, type AiItemOption, type ChatbotMessageResponse } from '@/services/chatbot.service'
import { useAuthStore } from '@/stores/useAuthStore'
import { useChatbotStore } from './useChatbotStore'

const mockService = vi.mocked(chatbotService)

const item = (itemId: number, name: string, extra: Partial<AiItemOption> = {}): AiItemOption => ({
  itemType: 'PRODUCT',
  itemId,
  name,
  ...extra,
})

const res = (type: ChatbotMessageResponse['type'], extra: Partial<ChatbotMessageResponse> = {}) =>
  ({ type, message: '', ...extra }) as ChatbotMessageResponse

const lastMessage = () => useChatbotStore.getState().messages.at(-1)!

const loginAs = (id: string) =>
  useAuthStore.setState({ user: { id, name: 'A', email: 'a@x.vn', role: 'buyer' }, token: 't' })

describe('useChatbotStore', () => {
  let invalidate: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.clearAllMocks()
    useAuthStore.setState({ user: null, token: null })
    useChatbotStore.getState().reset()
    invalidate = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue()
  })

  describe('addMultipleToCart', () => {
    it('báo thành công khi tất cả các món vào giỏ', async () => {
      mockService.sendMessage.mockResolvedValue(res('CART_UPDATED'))

      const added = await useChatbotStore.getState().addMultipleToCart([item(1, 'Cà chua'), item(2, 'Rau muống')])

      expect(added).toBe(2)
      expect(lastMessage().content).toContain('Đã thêm 2 món')
      expect(lastMessage().navigation?.url).toBe('/cart')
      expect(invalidate).toHaveBeenCalledTimes(1)
    })

    it('liệt kê món lỗi khi chỉ thêm được một phần, kể cả lỗi trả về với HTTP 200', async () => {
      mockService.sendMessage
        .mockResolvedValueOnce(res('CART_UPDATED'))
        .mockResolvedValueOnce(res('ERROR', { message: 'Hết hàng' }))
        .mockRejectedValueOnce(new Error('mạng lỗi'))

      const added = await useChatbotStore
        .getState()
        .addMultipleToCart([item(1, 'Cà chua'), item(2, 'Rau muống'), item(3, 'Gừng')])

      expect(added).toBe(1)
      expect(lastMessage().content).toContain('1/3')
      expect(lastMessage().content).toContain('Rau muống, Gừng')
    })

    it('không báo thành công và không tải lại giỏ khi không món nào vào giỏ', async () => {
      mockService.sendMessage.mockResolvedValue(res('ERROR', { message: 'Không thể thêm vào giỏ hàng' }))

      const added = await useChatbotStore.getState().addMultipleToCart([item(1, 'Cà chua')])

      expect(added).toBe(0)
      expect(lastMessage().status).toBe('error')
      expect(lastMessage().content).toBe('Không thể thêm vào giỏ hàng')
      expect(invalidate).not.toHaveBeenCalled()
    })

    it('giữ nút đăng nhập khi khách chưa đăng nhập bấm thêm giỏ', async () => {
      const navigation = { url: '/login', label: 'Đăng nhập' }
      mockService.sendMessage.mockResolvedValue(res('NAVIGATION', { message: 'Vui lòng đăng nhập', navigation }))

      await useChatbotStore.getState().addMultipleToCart([item(1, 'Cà chua')])

      expect(lastMessage().status).toBe('sent')
      expect(lastMessage().navigation).toEqual(navigation)
    })

    it('bỏ qua món hết hàng và mở khóa isLoading sau khi xong', async () => {
      mockService.sendMessage.mockResolvedValue(res('CART_UPDATED'))

      await useChatbotStore.getState().addMultipleToCart([item(1, 'Cà chua'), item(2, 'Gừng', { isOutOfStock: true })])

      expect(mockService.sendMessage).toHaveBeenCalledTimes(1)
      expect(useChatbotStore.getState().isLoading).toBe(false)
    })
  })

  describe('clearHistory', () => {
    it('giữ nguyên hội thoại và ném lỗi khi API thất bại', async () => {
      loginAs('1')
      mockService.sendMessage.mockResolvedValue(res('TEXT', { message: 'Chào' }))
      await useChatbotStore.getState().sendMessage('Xin chào')
      const before = useChatbotStore.getState().messages
      mockService.clearChatHistory.mockRejectedValue(new Error('lỗi'))

      await expect(useChatbotStore.getState().clearHistory()).rejects.toThrow('lỗi')

      expect(useChatbotStore.getState().messages).toEqual(before)
    })

    it('xóa hội thoại khi API thành công', async () => {
      loginAs('1')
      mockService.sendMessage.mockResolvedValue(res('TEXT', { message: 'Chào' }))
      await useChatbotStore.getState().sendMessage('Xin chào')
      mockService.clearChatHistory.mockResolvedValue()

      await useChatbotStore.getState().clearHistory()

      expect(useChatbotStore.getState().messages).toHaveLength(1)
      expect(lastMessage().id).toBe('welcome-msg')
    })

    it('khách chưa đăng nhập chỉ xóa tại máy, không gọi API', async () => {
      await useChatbotStore.getState().clearHistory()

      expect(mockService.clearChatHistory).not.toHaveBeenCalled()
    })
  })

  describe('reset khi đổi tài khoản', () => {
    it('xóa tin nhắn của tài khoản trước', async () => {
      mockService.sendMessage.mockResolvedValue(res('TEXT', { message: 'Đơn #1 của bạn' }))
      await useChatbotStore.getState().sendMessage('Đơn của tôi')

      useChatbotStore.getState().reset()

      expect(useChatbotStore.getState().messages).toHaveLength(1)
      expect(lastMessage().id).toBe('welcome-msg')
    })

    it('bỏ phản hồi về muộn của tài khoản trước', async () => {
      let resolve!: (value: ChatbotMessageResponse) => void
      mockService.sendMessage.mockReturnValue(new Promise((r) => (resolve = r)))
      const pending = useChatbotStore.getState().sendMessage('Đơn của tôi')

      useChatbotStore.getState().reset()
      resolve(res('TEXT', { message: 'Đơn #1 của bạn' }))
      await pending

      expect(useChatbotStore.getState().messages).toHaveLength(1)
      expect(useChatbotStore.getState().isLoading).toBe(false)
    })

    it('bỏ lịch sử về muộn của tài khoản trước', async () => {
      let resolve!: (value: never[]) => void
      mockService.getChatHistory.mockReturnValue(new Promise((r) => (resolve = r)))
      const pending = useChatbotStore.getState().loadHistory()

      useChatbotStore.getState().reset()
      resolve([{ id: 1, role: 'user', content: 'cũ', createdAt: '2026-01-01T00:00:00' }] as never[])
      await pending

      expect(lastMessage().id).toBe('welcome-msg')
    })
  })

  describe('khôi phục rich card & retry khi lỗi', () => {
    it('khôi phục payload thẻ từ lịch sử hội thoại đã lưu', async () => {
      loginAs('1')
      mockService.getChatHistory.mockResolvedValue([
        {
          id: 10,
          role: 'assistant',
          content: 'Tiến độ chiến dịch:',
          createdAt: '2026-12-16T10:00:00',
          responseType: 'CAMPAIGN_LIST',
          payload: res('CAMPAIGN_LIST', {
            message: 'Tiến độ chiến dịch:',
            campaignList: {
              title: 'Chiến dịch',
              campaigns: [],
            },
          }),
        },
      ])

      await useChatbotStore.getState().loadHistory()

      expect(lastMessage().responseType).toBe('CAMPAIGN_LIST')
      expect(lastMessage().campaignList?.title).toBe('Chiến dịch')
    })

    it('lưu lastFailedMessage khi gửi lỗi và gửi lại thành công khi retryLastFailed', async () => {
      mockService.sendMessage.mockRejectedValueOnce(new Error('Timeout'))
      await useChatbotStore.getState().sendMessage('Kiểm tra chiến dịch')

      expect(useChatbotStore.getState().lastFailedMessage).toBe('Kiểm tra chiến dịch')
      expect(lastMessage().status).toBe('error')

      mockService.sendMessage.mockResolvedValueOnce(res('TEXT', { message: 'OK' }))
      await useChatbotStore.getState().retryLastFailed()

      expect(useChatbotStore.getState().lastFailedMessage).toBeNull()
      expect(lastMessage().status).toBe('sent')
      expect(lastMessage().content).toBe('OK')
      expect(useChatbotStore.getState().messages.filter((m) => m.sender === 'user')).toHaveLength(1)
    })

    it('gán isHistory=true khi khôi phục tin nhắn cũ và không ghi đè chat mới gửi', async () => {
      loginAs('1')
      let resolveHistory!: (value: unknown[]) => void
      mockService.getChatHistory.mockReturnValue(new Promise((r) => (resolveHistory = r)))
      const pending = useChatbotStore.getState().loadHistory()

      mockService.sendMessage.mockResolvedValue(res('TEXT', { message: 'Trả lời mới' }))
      await useChatbotStore.getState().sendMessage('Câu mới')
      resolveHistory([{ id: 9, role: 'user', content: 'Tin cũ', createdAt: '2026-12-16T08:00:00' }])
      await pending

      expect(lastMessage().content).toBe('Trả lời mới')

      useChatbotStore.getState().reset()
      mockService.getChatHistory.mockResolvedValue([
        { id: 10, role: 'assistant', content: 'Cũ', createdAt: '2026-12-16T08:00:00', responseType: 'CAMPAIGN_LIST' },
      ])
      await useChatbotStore.getState().loadHistory()
      expect(lastMessage().isHistory).toBe(true)
    })

    it('syncScope giữ nguyên tin nhắn Guest khi remount cùng scope và chỉ reset khi đổi scope', async () => {
      mockService.sendMessage.mockResolvedValue(res('TEXT', { message: 'Chào khách' }))
      await useChatbotStore.getState().syncScope('guest:guest::')
      await useChatbotStore.getState().sendMessage('Xin chào')
      expect(useChatbotStore.getState().messages).toHaveLength(3)

      // Remount cùng scope (chuyển route quay lại) -> KHÔNG xóa chat
      await useChatbotStore.getState().syncScope('guest:guest::')
      expect(useChatbotStore.getState().messages).toHaveLength(3)

      // Đổi scope (đăng nhập Buyer) -> mới reset
      await useChatbotStore.getState().syncScope('1:buyer::')
      expect(useChatbotStore.getState().messages).toHaveLength(1)
    })

    it('cắt gọn currentPath tới 300 ký tự, xóa guest sessionStorage khi reset và bỏ qua clearHistory khi đổi phiên giữa chừng', async () => {
      window.sessionStorage.setItem('capnong_chatbot_session_id', 'guest-sess-1')
      const longPath = '/san-pham?' + 'x=1&'.repeat(120)
      mockService.sendMessage.mockResolvedValueOnce(res('TEXT', { message: 'OK' }))

      await useChatbotStore.getState().sendMessage('Xem sản phẩm', longPath)
      const sentArg = mockService.sendMessage.mock.calls[0][0]
      expect(sentArg.currentPath?.length).toBe(300)

      useChatbotStore.getState().reset()
      expect(window.sessionStorage.getItem('capnong_chatbot_session_id')).toBeNull()

      loginAs('1')
      let resolveClear!: () => void
      mockService.clearChatHistory.mockReturnValueOnce(new Promise((r) => (resolveClear = r)))
      const pendingClear = useChatbotStore.getState().clearHistory()

      // User gửi tin nhắn mới / đổi phiên trước khi API xóa hoàn tất -> không được xóa messages của phiên mới
      mockService.sendMessage.mockResolvedValueOnce(res('TEXT', { message: 'Tin nhắn phiên mới' }))
      useChatbotStore.getState().reset()
      await useChatbotStore.getState().sendMessage('Chào phiên mới')
      resolveClear()
      await pendingClear

      expect(lastMessage().content).toBe('Tin nhắn phiên mới')
    })
  })
})
