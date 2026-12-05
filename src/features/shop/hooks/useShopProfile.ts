import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { authService } from '@/services'
import { useAuthStore } from '@/stores'
import type { UserResponse } from '@/services/user.types'

export const shopProfileKeys = {
  all: ['users', 'me'] as const,
  me: (userId?: string | number | null) => ['users', 'me', userId ?? 'anon'] as const,
}

export function useShopProfile() {
  const userId = useAuthStore((s) => s.user?.id)
  return useQuery({
    queryKey: shopProfileKeys.me(userId),
    enabled: !!userId,
    queryFn: async () => {
      try {
        const res = await authService.getMyInfo()
        return res.result as UserResponse | undefined
      } catch (err) {
        console.warn('Lỗi khi lấy thông tin shop /users/me:', err)
        return undefined
      }
    },
    staleTime: 60 * 1000,
  })
}

export function useUpdateShopProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (data: Record<string, unknown>) => {
      const res = await authService.updateMyInfo(data)
      return res.result
    },
    onSuccess: (updated) => {
      const userId = useAuthStore.getState().user?.id
      queryClient.setQueryData(shopProfileKeys.me(userId), updated)
      queryClient.invalidateQueries({ queryKey: shopProfileKeys.all })
      if (updated) {
        const currentUser = useAuthStore.getState().user
        if (currentUser) {
          useAuthStore.getState().setUser({
            ...currentUser,
            name: updated.fullName || currentUser.name,
            shopName: updated.shopName || currentUser.shopName,
            avatar: updated.logoUrl || currentUser.avatar,
            phone: updated.phoneNumber || currentUser.phone,
            address: updated.address || currentUser.address,
          })
        }
      }
    },
  })
}
