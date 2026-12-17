import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  ExternalLink,
  Gift,
  Package,
  RefreshCw,
  ShoppingBag,
  Store,
  UserCheck,
} from 'lucide-react'
import { referralService, type ReferralResolveResponse } from '@/services/referral.service'
import { clearPendingReferral, savePendingReferral } from '@/features/referral/hooks/useReferralClaim'
import { useAuth } from '@/stores/useAuthStore'
import { formatCurrency } from '@/utils'

export default function ReferralRedirectPage() {
  const { referralCode = '' } = useParams<{ referralCode: string }>()
  const navigate = useNavigate()
  const { isAuthenticated, user } = useAuth()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [resolveData, setResolveData] = useState<ReferralResolveResponse | null>(null)
  const [countdown, setCountdown] = useState(5)
  const processedCodeRef = useRef<string | null>(null)
  const claimedCodeRef = useRef<string | null>(null)

  const targetUrl = resolveData?.targetType === 'PRODUCT'
    ? `/san-pham/${resolveData.targetId}`
    : resolveData?.targetType === 'BUILD_COMBO'
      ? `/combo/${resolveData.targetId}`
      : resolveData?.targetType === 'MYSTERY_BOX'
        ? `/mystery-box/${resolveData.targetId}`
        : `/cua-hang/${resolveData?.targetId}`

  const handleNavigateWeb = useCallback(() => {
    if (!resolveData) return
    navigate(targetUrl)
  }, [navigate, resolveData, targetUrl])

  // Phân giải link và chỉ ghi nhận click 1 lần duy nhất cho mỗi referralCode
  useEffect(() => {
    if (!referralCode) {
      setError('Mã giới thiệu không hợp lệ')
      setLoading(false)
      return
    }

    if (processedCodeRef.current === referralCode) return
    processedCodeRef.current = referralCode

    setLoading(true)
    setError(null)
    setCountdown(5)

    let isMounted = true
    referralService
      .resolveLink(referralCode)
      .then((data) => {
        if (!isMounted) return
        setResolveData(data)
        setLoading(false)

        if (!isAuthenticated || user?.role !== 'buyer') {
          savePendingReferral(referralCode)
        }
        void referralService.trackClick(referralCode).catch(() => {})
      })
      .catch((err: unknown) => {
        if (!isMounted) return
        const msg = (err as { message?: string })?.message || 'Liên kết giới thiệu không tồn tại hoặc đã hết hạn'
        setError(msg)
        setLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [referralCode, isAuthenticated, user?.role])

  // Nếu người dùng đã đăng nhập với vai trò Buyer -> claim ngay và xóa pending để tránh rò rỉ sang tài khoản khác
  useEffect(() => {
    if (!resolveData || !referralCode) return
    if (!isAuthenticated || user?.role !== 'buyer') return
    if (claimedCodeRef.current === referralCode) return
    claimedCodeRef.current = referralCode

    void referralService
      .claimReferral(referralCode)
      .then(() => {
        clearPendingReferral()
      })
      .catch(() => {
        clearPendingReferral()
      })
  }, [resolveData, referralCode, isAuthenticated, user?.role])

  // Đếm ngược thuần (tách điều hướng ra ngoài state updater theo chuẩn React 19)
  useEffect(() => {
    if (loading || error || !resolveData) return
    const timer = setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)

    return () => clearInterval(timer)
  }, [loading, error, resolveData])

  useEffect(() => {
    if (!loading && !error && resolveData && countdown === 0) {
      handleNavigateWeb()
    }
  }, [countdown, loading, error, resolveData, handleNavigateWeb])

  const handleOpenApp = () => {
    window.location.href = `capnong://ref/${encodeURIComponent(referralCode)}?fromWeb=1`
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 py-16 text-center">
        <RefreshCw className="h-10 w-10 animate-spin text-[#326318]" />
        <h2 className="mt-4 text-lg font-bold text-[#1c2216]">Đang xác thực liên kết giới thiệu...</h2>
        <p className="mt-1 text-sm text-[#6e7767]">Vui lòng đợi giây lát</p>
      </div>
    )
  }

  if (error || !resolveData) {
    return (
      <div className="mx-auto my-12 max-w-md px-4 text-center">
        <div className="rounded-3xl border border-red-100 bg-red-50 p-8 shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 text-red-600">
            <AlertCircle size={28} />
          </div>
          <h2 className="mt-4 text-xl font-black text-[#1c2216]">Liên kết không khả dụng</h2>
          <p className="mt-2 text-sm text-[#6e7767]">{error || 'Không tìm thấy thông tin chia sẻ'}</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-[#326318] px-6 py-3 text-sm font-bold text-white hover:bg-[#254b12] transition"
          >
            Về trang chủ CapNong
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto my-8 max-w-lg px-4 sm:px-6">
      <div className="overflow-hidden rounded-3xl border border-[#e8ece3] bg-white shadow-xl">
        {/* Banner header */}
        <div className="bg-gradient-to-r from-[#326318] to-[#1f420e] p-6 text-white text-center">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold backdrop-blur-sm">
            <UserCheck size={14} />
            Liên kết giới thiệu nông sản
          </div>
          <h1 className="mt-3 text-xl font-black sm:text-2xl">
            {resolveData.targetType === 'PRODUCT'
              ? 'Sản Phẩm Được Giới Thiệu'
              : resolveData.targetType === 'BUILD_COMBO'
                ? 'Combo Nông Sản Được Giới Thiệu'
                : resolveData.targetType === 'MYSTERY_BOX'
                  ? 'Túi Mù Nông Sản Được Giới Thiệu'
                  : 'Gian Hàng Được Giới Thiệu'}
          </h1>
          <p className="mt-1 text-xs opacity-90">
            Người chia sẻ: <span className="font-bold underline">{resolveData.referrerName}</span>
          </p>
        </div>

        {/* Target Preview */}
        <div className="p-6">
          <div className="flex gap-4 rounded-2xl border border-[#f1f4ed] bg-[#fbfcfb] p-4">
            {resolveData.imageUrl ? (
              <img
                src={resolveData.imageUrl}
                alt={resolveData.targetName}
                className="h-24 w-24 rounded-xl object-cover"
              />
            ) : (
              <div className="flex h-24 w-24 items-center justify-center rounded-xl bg-[#eaf5e1] text-[#326318]">
                {resolveData.targetType === 'PRODUCT' ? (
                  <ShoppingBag size={32} />
                ) : resolveData.targetType === 'BUILD_COMBO' ? (
                  <Package size={32} />
                ) : resolveData.targetType === 'MYSTERY_BOX' ? (
                  <Gift size={32} />
                ) : (
                  <Store size={32} />
                )}
              </div>
            )}
            <div className="flex flex-1 flex-col justify-center">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#326318]">
                {resolveData.targetType === 'PRODUCT'
                  ? 'Nông sản an lành'
                  : resolveData.targetType === 'BUILD_COMBO'
                    ? 'Combo nông sản'
                    : resolveData.targetType === 'MYSTERY_BOX'
                      ? 'Túi mù may mắn'
                      : 'Gian hàng nông dân'}
              </span>
              <h3 className="line-clamp-2 text-base font-bold text-[#1c2216]">
                {resolveData.targetName}
              </h3>
              {(resolveData.shopName || resolveData.price != null) && (
                <p className="mt-0.5 text-xs text-[#6e7767]">
                  {resolveData.shopName ? resolveData.shopName : ''}
                  {resolveData.shopName && resolveData.price != null ? ' · ' : ''}
                  {resolveData.price != null ? (
                    <span className="font-bold text-[#326318]">{formatCurrency(resolveData.price)}</span>
                  ) : null}
                </p>
              )}
              <p className="mt-1 text-xs text-[#6e7767]">
                Mã liên kết: <code className="rounded bg-[#e8ece3] px-1.5 py-0.5 font-mono text-[11px] text-[#326318]">{resolveData.referralCode}</code>
              </p>
            </div>
          </div>

          <div className="mt-6 space-y-3">
            <button
              type="button"
              onClick={handleNavigateWeb}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#326318] py-3.5 text-sm font-bold text-white shadow-md hover:bg-[#254b12] transition"
            >
              Xem ngay trên Web ({countdown}s)
              <ArrowRight size={16} />
            </button>

            <button
              type="button"
              onClick={handleOpenApp}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[#326318] bg-[#f3f6ef] py-3 text-sm font-bold text-[#326318] hover:bg-[#eaf5e1] transition"
            >
              <ExternalLink size={16} />
              Mở trong ứng dụng CapNong
            </button>
          </div>

          <p className="mt-5 text-center text-xs text-[#858f7e]">
            Mua hàng qua liên kết này để nhận ưu đãi và đồng hành cùng nhà vườn bản địa!
          </p>
        </div>
      </div>
    </div>
  )
}
