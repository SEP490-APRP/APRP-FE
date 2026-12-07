import { useQuery } from '@tanstack/react-query'
import { adminHubService } from '@/services'

/** Số đơn xe tải đã giao tới hub chưa xác nhận (gồm cả đơn đang chờ đối chất sự cố); xử lý xong thì số mất */
export function useHubArrivalBadge(enabled = true) {
  const hubs = useQuery({
    queryKey: ['admin-hubs'],
    queryFn: () => adminHubService.list(false),
    enabled,
    refetchInterval: enabled ? 30_000 : false,
    refetchOnWindowFocus: enabled,
    retry: 1,
  })
  const count = enabled
    ? (hubs.data ?? []).reduce((s, h) => s + (h.unconfirmedOrders ?? 0) + (h.issueOrders ?? 0), 0)
    : 0
  return { hubs, count }
}
