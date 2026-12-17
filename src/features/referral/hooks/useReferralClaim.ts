import { useEffect } from 'react'
import { useAuth } from '@/stores/useAuthStore'
import { referralService } from '@/services'

const PENDING_REFERRAL_KEY = 'capnong_pending_referral'
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000

function shouldDropPendingOnError(err: unknown): boolean {
  const status = (err as { response?: { status?: number }; status?: number })?.response?.status
    ?? (err as { status?: number })?.status
  const code = (err as { response?: { data?: { code?: number } }; data?: { code?: number } })?.response?.data?.code
    ?? (err as { data?: { code?: number } })?.data?.code
  if (status && status >= 400 && status < 500 && status !== 401 && status !== 429) {
    return true
  }
  if (code && code >= 20001 && code <= 20006) {
    return true
  }
  return false
}

export function clearPendingReferral() {
  try {
    localStorage.removeItem(PENDING_REFERRAL_KEY)
  } catch {
    // Ignore storage errors
  }
}

export function useReferralClaim() {
  const { isAuthenticated, user } = useAuth()

  useEffect(() => {
    if (!isAuthenticated || user?.role !== 'buyer') return

    const pending = localStorage.getItem(PENDING_REFERRAL_KEY)
    if (!pending) return

    try {
      const data = JSON.parse(pending) as { code: string; timestamp: number }
      if (data?.code && Date.now() - (data.timestamp || 0) < SEVEN_DAYS_MS) {
        referralService
          .claimReferral(data.code)
          .then(() => {
            clearPendingReferral()
          })
          .catch((err) => {
            if (shouldDropPendingOnError(err)) {
              clearPendingReferral()
            }
          })
      } else {
        clearPendingReferral()
      }
    } catch {
      clearPendingReferral()
    }
  }, [isAuthenticated, user?.role])
}

export function savePendingReferral(code: string) {
  try {
    localStorage.setItem(
      PENDING_REFERRAL_KEY,
      JSON.stringify({
        code,
        timestamp: Date.now(),
      }),
    )
  } catch {
    // Ignore storage errors
  }
}

