import { useCallback, useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { returnService } from '@/services/return.service'
import { adminCampaignService, type DamageClaim } from '@/services'

/**
 * Số lượng khiếu nại & yêu cầu hoàn tiền đang chờ Admin xử lý:
 * - Khiếu nại đổi trả sàn (DISPUTED hoặc PENDING)
 * - Báo hàng hư dập nát từ các chiến dịch giải cứu (PENDING)
 *
 * "Đã xem" (Seen tracking) lưu theo trình duyệt (localStorage):
 * Khi Admin bấm vào xem chiến dịch có báo hư hoặc mở tab khiếu nại hoàn tiền,
 * các mục đó được đánh dấu đã xem và số huy hiệu biến mất.
 */
const DAMAGE_CLAIMS_KEY = 'capnong.admin.seenDamageClaims'
const DAMAGE_CLAIMS_EVENT = 'capnong:seen-damage-claims'

const DISPUTES_KEY = 'capnong.admin.seenDisputes'
const DISPUTES_EVENT = 'capnong:seen-disputes'

export function readSeenDamageClaims(): Set<number> {
  try {
    const raw = localStorage.getItem(DAMAGE_CLAIMS_KEY)
    return new Set(raw ? (JSON.parse(raw) as number[]) : [])
  } catch {
    return new Set()
  }
}

export function markDamageClaimsSeen(claimIds: number[]) {
  if (!claimIds.length) return
  const current = readSeenDamageClaims()
  let changed = false
  for (const id of claimIds) {
    if (!current.has(id)) {
      current.add(id)
      changed = true
    }
  }
  if (!changed) return
  try {
    localStorage.setItem(DAMAGE_CLAIMS_KEY, JSON.stringify([...current].slice(-500)))
  } catch {}
  window.dispatchEvent(new Event(DAMAGE_CLAIMS_EVENT))
}

export function readSeenDisputes(): Set<number> {
  try {
    const raw = localStorage.getItem(DISPUTES_KEY)
    return new Set(raw ? (JSON.parse(raw) as number[]) : [])
  } catch {
    return new Set()
  }
}

export function markDisputesSeen(disputeIds: number[]) {
  if (!disputeIds.length) return
  const current = readSeenDisputes()
  let changed = false
  for (const id of disputeIds) {
    if (!current.has(id)) {
      current.add(id)
      changed = true
    }
  }
  if (!changed) return
  try {
    localStorage.setItem(DISPUTES_KEY, JSON.stringify([...current].slice(-500)))
  } catch {}
  window.dispatchEvent(new Event(DISPUTES_EVENT))
}

export function useDisputeBadge(enabled = true) {
  const [seenClaims, setSeenClaims] = useState(readSeenDamageClaims)
  const [seenDisputes, setSeenDisputes] = useState(readSeenDisputes)

  useEffect(() => {
    const syncClaims = () => setSeenClaims(readSeenDamageClaims())
    const syncDisputes = () => setSeenDisputes(readSeenDisputes())
    window.addEventListener(DAMAGE_CLAIMS_EVENT, syncClaims)
    window.addEventListener(DISPUTES_EVENT, syncDisputes)
    window.addEventListener('storage', syncClaims)
    window.addEventListener('storage', syncDisputes)
    return () => {
      window.removeEventListener(DAMAGE_CLAIMS_EVENT, syncClaims)
      window.removeEventListener(DISPUTES_EVENT, syncDisputes)
      window.removeEventListener('storage', syncClaims)
      window.removeEventListener('storage', syncDisputes)
    }
  }, [])

  const disputes = useQuery({
    queryKey: ['admin-disputes-badge'],
    queryFn: async () => {
      try {
        return (await returnService.getDisputes()).result ?? []
      } catch {
        return []
      }
    },
    enabled,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    retry: 1,
  })

  const damageClaims = useQuery({
    queryKey: ['admin-damage-claims-badge'],
    queryFn: async () => {
      try {
        return await adminCampaignService.allDamageClaims()
      } catch {
        return []
      }
    },
    enabled,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    retry: 1,
  })

  // Đơn đổi trả sàn đang chờ xử lý hoặc cần phân xử mà admin chưa xem
  const pendingDisputesList = useMemo(() => {
    return (disputes.data ?? []).filter(
      (d) => (d.status === 'DISPUTED' || d.status === 'PENDING') && !seenDisputes.has(d.id),
    )
  }, [disputes.data, seenDisputes])

  // Báo hàng hư chiến dịch chờ duyệt hoàn tiền mà admin chưa xem
  const pendingDamageClaimsList = useMemo(() => {
    return (damageClaims.data ?? []).filter(
      (c) => c.status === 'PENDING' && !seenClaims.has(c.claimId),
    )
  }, [damageClaims.data, seenClaims])

  // Gom nhóm số báo hư chưa xem theo campaignId
  const unseenClaimsByCampaign = useMemo(() => {
    const map: Record<number, number> = {}
    for (const c of pendingDamageClaimsList) {
      map[c.campaignId] = (map[c.campaignId] ?? 0) + 1
    }
    return map
  }, [pendingDamageClaimsList])

  const pendingDisputes = pendingDisputesList.length
  const pendingDamageClaims = pendingDamageClaimsList.length
  const count = pendingDisputes + pendingDamageClaims

  const markAllClaimsSeen = useCallback(() => {
    const list = damageClaims.data ?? []
    const pendingIds = list.filter((c) => c.status === 'PENDING').map((c) => c.claimId)
    markDamageClaimsSeen(pendingIds)
  }, [damageClaims.data])

  const markCampaignClaimsSeen = useCallback((campaignId: number) => {
    const list = damageClaims.data ?? []
    const campaignClaimIds = list
      .filter((c) => c.campaignId === campaignId && c.status === 'PENDING')
      .map((c) => c.claimId)
    markDamageClaimsSeen(campaignClaimIds)
  }, [damageClaims.data])

  const markAllDisputesSeen = useCallback(() => {
    const list = disputes.data ?? []
    const pendingIds = list
      .filter((d) => d.status === 'DISPUTED' || d.status === 'PENDING')
      .map((d) => d.id)
    markDisputesSeen(pendingIds)
  }, [disputes.data])

  return {
    pendingDisputes,
    pendingDamageClaims,
    unseenClaimsByCampaign,
    count,
    markAllClaimsSeen,
    markCampaignClaimsSeen,
    markAllDisputesSeen,
    markDamageClaimsSeen,
    markDisputesSeen,
    refetch: () => {
      void disputes.refetch()
      void damageClaims.refetch()
    },
  }
}
