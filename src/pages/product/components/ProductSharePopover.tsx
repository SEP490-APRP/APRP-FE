import React, { useState, useEffect, useCallback } from 'react'
import { Check, Copy, X, Sparkles, Loader2 } from 'lucide-react'
import { FacebookIcon } from './productDetail.utils'
import { globalShowAlert } from '@/components/common/Popup'
import { referralService } from '@/services'
import { useAuth } from '@/stores'
import { buildReferralShareUrl, copyToClipboard } from '@/utils'

import type { ReferralTargetType } from '@/services'

interface ProductSharePopoverProps {
  isOpen: boolean
  onClose: () => void
  productUrl: string
  shopUrl?: string | null
  productId?: number
  shopId?: number
  comboId?: number
  mysteryBoxId?: number
  targetType?: ReferralTargetType
  targetId?: number
  type?: 'product' | 'shop'
  align?: 'left' | 'right'
}

const formatRateLabel = (rate?: number | null) => {
  const num = rate != null && Number.isFinite(Number(rate)) ? Number(rate) : 2
  const pct = num > 1 ? num : num * 100
  return `${Number(pct.toFixed(1))}%`
}

export const ProductSharePopover: React.FC<ProductSharePopoverProps> = ({
  isOpen,
  onClose,
  productUrl,
  shopUrl,
  productId,
  shopId,
  comboId,
  mysteryBoxId,
  targetType,
  targetId,
  type = 'product',
  align = 'right',
}) => {
  const [productCopied, setProductCopied] = useState(false)
  const [shopCopied, setShopCopied] = useState(false)
  const [referralPrimaryUrl, setReferralPrimaryUrl] = useState<string | null>(null)
  const [referralShopUrl, setReferralShopUrl] = useState<string | null>(null)
  const [commissionRate, setCommissionRate] = useState<number | null>(null)
  const [loadingLink, setLoadingLink] = useState(false)
  const [loadingShopLink, setLoadingShopLink] = useState(false)
  const [linkError, setLinkError] = useState<string | null>(null)

  const { isAuthenticated, user } = useAuth()
  const isBuyer = isAuthenticated && user?.role === 'buyer'
  const isMobileBrowser = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)

  const resolvedPrimaryType: ReferralTargetType =
    targetType ||
    (type === 'shop'
      ? 'SHOP'
      : comboId
        ? 'BUILD_COMBO'
        : mysteryBoxId
          ? 'MYSTERY_BOX'
          : 'PRODUCT')

  const resolvedPrimaryId =
    type === 'shop'
      ? targetId ?? shopId
      : targetId ?? comboId ?? mysteryBoxId ?? productId

  // Reset state mỗi khi đổi đối tượng chia sẻ, đổi user hoặc đóng popover
  useEffect(() => {
    setReferralPrimaryUrl(null)
    setReferralShopUrl(null)
    setCommissionRate(null)
    setLinkError(null)
    setProductCopied(false)
    setShopCopied(false)
  }, [isOpen, isBuyer, productId, shopId, comboId, mysteryBoxId, targetType, targetId, type])

  // Chỉ tạo link cho đối tượng chính đang mở popover (không tạo sẵn link SHOP gây rác)
  useEffect(() => {
    if (!isOpen || !isBuyer || !resolvedPrimaryId) {
      setLoadingLink(false)
      return
    }

    let isMounted = true
    setLoadingLink(true)
    setLinkError(null)

    referralService
      .getOrCreateLink({
        targetType: resolvedPrimaryType,
        targetId: Number(resolvedPrimaryId),
      })
      .then((res) => {
        if (!isMounted) return
        const shareLink = buildReferralShareUrl(res.referralCode, res.shareUrl)
        if (type === 'shop' || resolvedPrimaryType === 'SHOP') {
          setReferralShopUrl(shareLink)
        } else {
          setReferralPrimaryUrl(shareLink)
        }
        if (res.commissionRate != null) {
          setCommissionRate(res.commissionRate)
        }
      })
      .catch((err: unknown) => {
        if (!isMounted) return
        const msg =
          (err as { message?: string })?.message ||
          'Không thể tạo link tiếp thị lúc này, tạm dùng liên kết gốc.'
        setLinkError(msg)
      })
      .finally(() => {
        if (isMounted) setLoadingLink(false)
      })

    return () => {
      isMounted = false
    }
  }, [isOpen, isBuyer, resolvedPrimaryType, resolvedPrimaryId, type])

  const ensureShopReferralUrl = useCallback(async (): Promise<string> => {
    if (referralShopUrl) return referralShopUrl
    if (isBuyer && shopId) {
      setLoadingShopLink(true)
      try {
        const res = await referralService.getOrCreateLink({
          targetType: 'SHOP',
          targetId: Number(shopId),
        })
        const link = buildReferralShareUrl(res.referralCode, res.shareUrl)
        setReferralShopUrl(link)
        if (res.commissionRate != null && commissionRate == null) {
          setCommissionRate(res.commissionRate)
        }
        return link
      } catch {
        // Fallback to plain shopUrl
      } finally {
        setLoadingShopLink(false)
      }
    }
    return shopUrl || productUrl
  }, [referralShopUrl, isBuyer, shopId, commissionRate, shopUrl, productUrl])

  if (!isOpen) return null

  const getEffectiveUrl = (target: 'product' | 'shop') => {
    if (target === 'shop') {
      return referralShopUrl || shopUrl || productUrl
    }
    return referralPrimaryUrl || productUrl
  }

  const isPrimaryAffiliateActive =
    type === 'shop' ? Boolean(referralShopUrl) : Boolean(referralPrimaryUrl)

  const handleCopy = async (target: 'product' | 'shop') => {
    const targetUrl =
      target === 'shop' && type === 'product'
        ? await ensureShopReferralUrl()
        : getEffectiveUrl(target)

    const ok = await copyToClipboard(targetUrl)
    if (!ok) {
      globalShowAlert('Không thể sao chép liên kết. Vui lòng thử lại.', 'Thông báo', 'error')
      return
    }

    if (target === 'product') {
      setProductCopied(true)
      setTimeout(() => setProductCopied(false), 2000)
    } else {
      setShopCopied(true)
      setTimeout(() => setShopCopied(false), 2000)
    }
  }

  const shareFacebook = (target: 'product' | 'shop') => {
    const targetUrl = encodeURIComponent(getEffectiveUrl(target))
    window.open(
      `https://www.facebook.com/sharer/sharer.php?u=${targetUrl}`,
      '_blank',
      'width=600,height=400',
    )
  }

  const shareZalo = async (target: 'product' | 'shop') => {
    const rawUrl = getEffectiveUrl(target)
    const url = encodeURIComponent(rawUrl)
    if (isMobileBrowser) {
      window.location.href = `zalo://share?url=${url}`
      return
    }
    const ok = await copyToClipboard(rawUrl)
    if (ok) {
      globalShowAlert(
        isPrimaryAffiliateActive
          ? 'Đã sao chép link tiếp thị! Mở Zalo và dán vào hội thoại để chia sẻ nhận hoa hồng.'
          : 'Đã sao chép liên kết! Mở Zalo và dán vào hội thoại để chia sẻ với bạn bè.',
        'Chia sẻ Zalo',
        'info',
      )
    } else {
      globalShowAlert('Không thể sao chép liên kết. Vui lòng thử lại.', 'Chia sẻ Zalo', 'error')
    }
  }

  const shareMessenger = async (target: 'product' | 'shop') => {
    const rawUrl = getEffectiveUrl(target)
    const url = encodeURIComponent(rawUrl)
    if (isMobileBrowser) {
      window.location.href = `fb-messenger://share?link=${url}`
      return
    }
    const ok = await copyToClipboard(rawUrl)
    if (ok) {
      globalShowAlert(
        isPrimaryAffiliateActive
          ? 'Đã sao chép link tiếp thị! Hãy dán vào Messenger để chia sẻ nhận hoa hồng.'
          : 'Đã sao chép liên kết! Hãy dán vào Messenger để chia sẻ với bạn bè.',
        'Chia sẻ Messenger',
        'info',
      )
    } else {
      globalShowAlert('Không thể sao chép liên kết. Vui lòng thử lại.', 'Chia sẻ Messenger', 'error')
    }
  }

  const alignClass = align === 'left' ? 'left-0' : 'right-0'
  const rateLabel = formatRateLabel(commissionRate)
  const copiedNow = type === 'product' ? productCopied : shopCopied

  return (
    <div
      className={`absolute ${alignClass} top-full mt-1.5 z-50 bg-white rounded-2xl shadow-xl border border-gray-100 p-4 w-72 animate-in fade-in slide-in-from-top-2`}
    >
      <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-gray-100">
        <div className="flex items-center gap-1.5">
          <p className="text-xs font-black text-gray-700 uppercase tracking-widest">
            {isPrimaryAffiliateActive
              ? type === 'shop'
                ? 'Chia sẻ nhà vườn'
                : 'Chia sẻ nhận hoa hồng'
              : type === 'shop'
                ? 'Chia sẻ nhà vườn'
                : 'Chia sẻ liên kết'}
          </p>
          {isPrimaryAffiliateActive && (
            <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-leaf-50 text-[10px] font-bold text-leaf-700">
              <Sparkles className="size-2.5" />
              {rateLabel}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng chia sẻ"
          className="size-6 flex items-center justify-center hover:bg-gray-100 rounded-lg cursor-pointer"
        >
          <X className="size-3.5 text-gray-400" />
        </button>
      </div>

      {isPrimaryAffiliateActive ? (
        <p className="text-[11px] text-gray-500 mb-2 leading-relaxed">
          {type === 'shop' ? (
            <>
              Chia sẻ liên kết nhà vườn của bạn. Nhận tự động{' '}
              <span className="font-bold text-leaf-700">{rateLabel} hoa hồng</span> khi bạn bè mua
              bất kỳ nông sản nào từ nhà vườn này!
            </>
          ) : (
            <>
              Chia sẻ liên kết của bạn. Nhận tự động{' '}
              <span className="font-bold text-leaf-700">{rateLabel} hoa hồng</span> vào ví khi bạn
              bè đặt mua!
            </>
          )}
        </p>
      ) : !isAuthenticated ? (
        <p className="text-[11px] text-gray-500 mb-2 leading-relaxed">
          Đăng nhập tài khoản Người mua để tạo link tiếp thị nhận hoa hồng tự động khi chia sẻ.
        </p>
      ) : linkError ? (
        <p className="text-[11px] text-amber-700 bg-amber-50 rounded-lg px-2.5 py-1.5 mb-2 leading-relaxed">
          {linkError}
        </p>
      ) : null}

      <div className="space-y-1.5">
        <button
          type="button"
          disabled={loadingLink}
          onClick={() => void handleCopy(type)}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-gray-50 text-xs font-bold text-gray-700 transition-colors cursor-pointer disabled:opacity-50"
        >
          {loadingLink ? (
            <Loader2 className="size-4 animate-spin text-leaf-700 shrink-0" />
          ) : copiedNow ? (
            <Check className="size-4 text-leaf-700 shrink-0" />
          ) : (
            <Copy className="size-4 text-gray-400 shrink-0" />
          )}
          <span>
            {loadingLink
              ? 'Đang tạo link tiếp thị...'
              : copiedNow
                ? isPrimaryAffiliateActive
                  ? 'Đã sao chép link tiếp thị!'
                  : 'Đã sao chép liên kết!'
                : isPrimaryAffiliateActive
                  ? 'Sao chép link tiếp thị'
                  : 'Sao chép liên kết'}
          </span>
        </button>

        <button
          type="button"
          disabled={loadingLink}
          onClick={() => shareFacebook(type)}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-blue-50 text-xs font-bold text-blue-600 transition-colors cursor-pointer disabled:opacity-50"
        >
          <FacebookIcon className="size-4 shrink-0" />
          <span>Chia sẻ Facebook</span>
        </button>

        <button
          type="button"
          disabled={loadingLink}
          onClick={() => void shareZalo(type)}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-blue-50 text-xs font-bold text-blue-500 transition-colors cursor-pointer disabled:opacity-50"
        >
          <span className="size-4 rounded-full bg-blue-500 text-white text-[8px] font-black flex items-center justify-center shrink-0">
            Z
          </span>
          <span>Chia sẻ Zalo</span>
        </button>

        <button
          type="button"
          disabled={loadingLink}
          onClick={() => void shareMessenger(type)}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-indigo-50 text-xs font-bold text-indigo-600 transition-colors cursor-pointer disabled:opacity-50"
        >
          <svg className="size-4 shrink-0" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2C6.477 2 2 6.145 2 11.243c0 2.913 1.405 5.514 3.608 7.24V22l3.259-1.793c.872.242 1.795.372 2.748.372 5.523 0 10-4.145 10-9.336C21.615 6.145 17.523 2 12 2zm1.067 12.573l-2.545-2.715-4.965 2.715 5.463-5.8 2.609 2.715 4.9-2.715-5.462 5.8z" />
          </svg>
          <span>Chia sẻ Messenger</span>
        </button>

        {type === 'product' && shopUrl && (
          <>
            <div className="border-t border-gray-100 my-1 pt-1" />
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">
              {isBuyer ? 'Chia sẻ nhà vườn (nhận hoa hồng)' : 'Chia sẻ cửa hàng'}
            </p>
            <button
              type="button"
              disabled={loadingLink || loadingShopLink}
              onClick={() => void handleCopy('shop')}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-gray-50 text-xs font-bold text-gray-700 transition-colors cursor-pointer disabled:opacity-50"
            >
              {loadingShopLink ? (
                <Loader2 className="size-3.5 animate-spin text-leaf-700 shrink-0" />
              ) : shopCopied ? (
                <Check className="size-3.5 text-leaf-700 shrink-0" />
              ) : (
                <Copy className="size-3.5 text-gray-400 shrink-0" />
              )}
              <span>
                {loadingShopLink
                  ? 'Đang tạo link nhà vườn...'
                  : shopCopied
                    ? 'Đã sao chép link nhà vườn!'
                    : isBuyer
                      ? 'Sao chép link tiếp thị nhà vườn'
                      : 'Sao chép link cửa hàng'}
              </span>
            </button>
          </>
        )}
      </div>
    </div>
  )
}
