import { useEffect, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Clock3, Leaf, Minus, X } from 'lucide-react'
import vegImg from '@/assets/fresh-veg-promo.png'
import { formatKg, formatVnd } from '@/features/campaign/utils'
import type { CampaignResponse } from '@/services'

/**
 * Giao diện banner chiến dịch dùng chung cho trang chủ (popup, thẻ góc, viên thuốc)
 * và màn xem trước khi Admin tuỳ chỉnh banner.
 */

export type BannerMode = 'AUTO' | 'IMAGE'
export type BannerTheme = 'ORANGE' | 'GREEN' | 'RED' | 'CLEAN' | 'RIBBON'

export interface BannerConfig {
  mode: BannerMode
  theme: BannerTheme
  headline: string
  subline: string
  badge: string
  ctaText: string
  /** AUTO: ảnh minh hoạ (trống = ảnh bìa); IMAGE: ảnh banner hoàn chỉnh */
  imageUrl: string
  showOnHome: boolean
}

export const BANNER_THEMES: Record<BannerTheme, {
  name: string
  bg: string
  rays: string
  shadow: string
  tile: string
  tileMid: string
  burst: string
  head: string
  accent: string
  soft: string
  border: string
  glow: string
}> = {
  ORANGE: {
    name: 'Cam bùng nổ',
    bg: 'radial-gradient(125% 75% at 50% 0%, #fff099 0%, #ffbe3b 32%, #ff7e1a 68%, #eb5a0c 100%)',
    rays: 'rgba(255,255,255,.55)',
    shadow: '#c94908',
    tile: '#326318',
    tileMid: '#1a3a0c',
    burst: '#d32f2f',
    head: 'linear-gradient(90deg, #ff7a18, #ffc23c)',
    accent: '#d95409',
    soft: '#fff1e2',
    border: '#f7cfa9',
    glow: 'radial-gradient(circle, rgba(255,226,112,.62) 0%, rgba(255,136,36,.38) 48%, transparent 74%)',
  },
  GREEN: {
    name: 'Xanh ngọc nhà vườn',
    bg: 'radial-gradient(120% 70% at 50% 0%, #ccfbf1 0%, #34d399 36%, #0f766e 70%, #134e4a 100%)',
    rays: 'rgba(255,255,255,.45)',
    shadow: '#115e59',
    tile: '#134e4a',
    tileMid: '#042f2e',
    burst: '#ea580c',
    head: 'linear-gradient(90deg, #0f766e, #14b8a6)',
    accent: '#0f766e',
    soft: '#e6fffa',
    border: '#99f6e4',
    glow: 'radial-gradient(circle, rgba(45,212,191,.48) 0%, rgba(15,118,110,.34) 50%, transparent 74%)',
  },
  RED: {
    name: 'Đỏ khẩn cấp',
    bg: 'radial-gradient(120% 70% at 50% 0%, #ffd6b8 0%, #ff7a59 36%, #d32f2f 70%, #861212 100%)',
    rays: 'rgba(255,255,255,.45)',
    shadow: '#6e0f0f',
    tile: '#3e220d',
    tileMid: '#2a1607',
    burst: '#326318',
    head: 'linear-gradient(90deg, #d32f2f, #ff7a59)',
    accent: '#b71c1c',
    soft: '#fde3df',
    border: '#f5c2bb',
    glow: 'radial-gradient(circle, rgba(255,180,120,.5) 0%, rgba(211,47,47,.35) 50%, transparent 74%)',
  },
  CLEAN: {
    name: 'Trắng xanh hiện đại',
    bg: 'linear-gradient(180deg, #ffffff 0%, #f3faee 58%, #2e6b1d 58%, #1e4d12 100%)',
    rays: 'rgba(50,99,24,.06)',
    shadow: '#1e4d12',
    tile: '#255517',
    tileMid: '#183b0e',
    burst: '#326318',
    head: 'linear-gradient(90deg, #2b5619, #4a7c2f)',
    accent: '#2b5619',
    soft: '#eef6e7',
    border: '#cfe6c4',
    glow: 'radial-gradient(circle, rgba(166,227,125,.48) 0%, rgba(47,96,23,.26) 52%, transparent 74%)',
  },
  RIBBON: {
    name: 'Ruy-băng năng động',
    bg: 'linear-gradient(155deg, #fffdf9 0%, #f6faf2 62%, #ffe8d6 100%)',
    rays: 'rgba(242,106,27,.08)',
    shadow: '#c84a0c',
    tile: '#2b5619',
    tileMid: '#1d3c10',
    burst: '#f26a1b',
    head: 'linear-gradient(90deg, #f26a1b, #ff9f43)',
    accent: '#c84a0c',
    soft: '#fff3e8',
    border: '#f6d2b5',
    glow: 'radial-gradient(circle, rgba(255,193,102,.48) 0%, rgba(242,106,27,.26) 52%, transparent 74%)',
  },
}

/** % đã đặt so với ngưỡng (đủ ngưỡng thì nhà vườn thu hoạch) */
export const thresholdPct = (c: CampaignResponse) =>
  c.minThresholdKg > 0 ? Math.min(100, Math.round((Number(c.bookedVolumeKg ?? 0) / c.minThresholdKg) * 100)) : 0

export const depositPctOf = (c: CampaignResponse) => Math.round(Number(c.depositPercent ?? 0) * 100)

const priceK = (v: number) => {
  const k = Number(v) / 1000
  return `${k.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}K`
}

/** Banner tự dựng từ thông tin chiến dịch (khi Admin chưa sửa gì) */
export function defaultBanner(c: CampaignResponse): BannerConfig {
  return {
    mode: 'AUTO',
    theme: 'ORANGE',
    headline: c.title,
    subline: c.approvedFarmCount > 0 ? `${c.approvedFarmCount} nhà vườn đang chờ bạn đặt trước` : 'Đặt trước để nhà vườn yên tâm thu hoạch',
    badge: `CHỈ CỌC ${depositPctOf(c)}%`,
    ctaText: 'ĐẶT TRƯỚC NGAY',
    imageUrl: '',
    showOnHome: true,
  }
}

/** Banner đang dùng = cấu hình Admin đã lưu, chỗ nào trống thì lấy từ thông tin chiến dịch */
export function bannerOf(c: CampaignResponse): BannerConfig {
  const d = defaultBanner(c)
  return {
    mode: c.bannerMode === 'IMAGE' && c.bannerImageUrl ? 'IMAGE' : 'AUTO',
    theme: (['ORANGE', 'GREEN', 'RED', 'CLEAN', 'RIBBON'] as const).includes(c.bannerTheme as BannerTheme) ? (c.bannerTheme as BannerTheme) : d.theme,
    headline: c.bannerHeadline || d.headline,
    subline: c.bannerSubline || d.subline,
    badge: c.bannerBadge || d.badge,
    ctaText: c.bannerCtaText || d.ctaText,
    imageUrl: c.bannerImageUrl || '',
    showOnHome: c.bannerOnHome !== false,
  }
}

/** Ảnh minh hoạ cho mẫu tự dựng: ảnh Admin chọn > ảnh bìa > rổ rau có sẵn */
const heroOf = (c: CampaignResponse, b: BannerConfig) => (b.mode === 'AUTO' && b.imageUrl) || c.coverImageUrl || ''

export const BANNER_KEYFRAMES = `
@keyframes csPop{0%{opacity:0;transform:translateY(22px) scale(.86)}65%{opacity:1;transform:translateY(-3px) scale(1.018)}100%{opacity:1;transform:none}}
@keyframes csUp{from{opacity:0;transform:translateY(24px)}to{opacity:1;transform:none}}
@keyframes csBub{0%{opacity:0;transform:scale(.3)}70%{transform:scale(1.08)}100%{opacity:1;transform:none}}
@keyframes csGlow{0%,100%{opacity:.52;transform:scale(.97)}50%{opacity:.88;transform:scale(1.04)}}
@keyframes csSparkle{0%,100%{opacity:0;transform:scale(.35) rotate(0deg)}45%,55%{opacity:1;transform:scale(1) rotate(22deg)}}
@keyframes csShine{0%,56%{transform:translateX(-160%) skewX(-24deg);opacity:0}64%{opacity:.9}88%{transform:translateX(260%) skewX(-24deg);opacity:.9}100%{transform:translateX(260%) skewX(-24deg);opacity:0}}
@keyframes csImgSheen{0%,72%{transform:translateX(-150%) skewX(-22deg);opacity:0}80%{opacity:.5}96%{transform:translateX(240%) skewX(-22deg);opacity:.5}100%{transform:translateX(240%) skewX(-22deg);opacity:0}}
@keyframes csFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
@keyframes csBannerBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}
@keyframes csHeroBreathe{0%,100%{transform:scale(1) translateY(0)}50%{transform:scale(1.08) translateY(-3px)}}
@keyframes csArrowNudge{0%,70%,100%{transform:translateX(0)}82%{transform:translateX(3px)}92%{transform:translateX(1px)}}
@keyframes csDotPulse{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.45);opacity:.45}}
.cs-pop{animation:csPop .48s cubic-bezier(.16,1,.3,1) both}
.cs-up{animation:csUp .38s cubic-bezier(.2,1.2,.4,1) both}
.cs-bub{animation:csBub .42s ease-out both}
.cs-glow{animation:csGlow 3.6s ease-in-out infinite}
.cs-sparkle{animation:csSparkle 2.8s ease-in-out infinite}
.cs-float{animation:csFloat 3.6s ease-in-out infinite}
.cs-banner-bob{animation:csBannerBob 2.6s ease-in-out infinite;will-change:transform}
.cs-hero-breathe{animation:csHeroBreathe 3.2s ease-in-out infinite;will-change:transform}
.cs-dot-pulse{animation:csDotPulse 1.8s ease-in-out infinite}
.cs-arrow-nudge{animation:csArrowNudge 2.2s ease-in-out infinite}
.cs-cta-shine{position:relative;overflow:hidden}
.cs-cta-shine::after{content:'';position:absolute;inset:0;width:42%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.68),transparent);pointer-events:none;animation:csShine 3.4s ease-in-out infinite}
.cs-img-sheen{position:relative;overflow:hidden}
.cs-img-sheen::after{content:'';position:absolute;inset:0;width:36%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.38),transparent);pointer-events:none;animation:csImgSheen 4.2s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){
  .cs-pop,.cs-up,.cs-bub,.cs-glow,.cs-sparkle,.cs-dot-pulse,.cs-arrow-nudge{animation:none!important}
  .cs-cta-shine::after,.cs-img-sheen::after{animation:none!important;opacity:0!important}
}
`

function SparkleStar({ className, delay }: { className: string; delay: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="currentColor"
      className={`cs-sparkle pointer-events-none absolute ${className}`}
      style={{ animationDelay: delay }}
    >
      <path d="M12 1.5L14.4 9.6L22.5 12L14.4 14.4L12 22.5L9.6 14.4L1.5 12L9.6 9.6L12 1.5Z" />
    </svg>
  )
}

function PopupAmbientSparkles({ tone = 'gold' }: { tone?: 'gold' | 'green' }) {
  const main = tone === 'green' ? 'text-[#c9f28b]' : 'text-[#fff4a8]'
  const soft = tone === 'green' ? 'text-[#ffea79]' : 'text-white'
  return (
    <>
      <SparkleStar className={`-left-3 top-7 size-5 ${main} drop-shadow-[0_0_6px_rgba(255,244,168,.85)]`} delay="0s" />
      <SparkleStar className={`-right-2 bottom-24 size-4 ${soft} drop-shadow-[0_0_6px_rgba(255,255,255,.85)]`} delay="0.9s" />
      <SparkleStar className={`left-3 -top-2.5 size-3.5 ${soft} drop-shadow-[0_0_5px_rgba(255,255,255,.8)]`} delay="1.6s" />
      <SparkleStar className={`-left-2 bottom-16 size-3 ${main} drop-shadow-[0_0_5px_rgba(255,244,168,.8)]`} delay="2.1s" />
    </>
  )
}

interface Nav {
  index: number
  total: number
  onPrev?: () => void
  onNext?: () => void
}

/* ───────────── Popup lớn ───────────── */

const WAVE_PALETTES: Record<'CLEAN' | 'ORANGE' | 'GREEN' | 'RED', {
  sparkleTone: 'green' | 'gold'
  border: string
  topBg: string
  decorPrimary: string
  decorSecondary: string
  decorLight: string
  countdownCls: string
  badgeBg: string
  badgeText: string
  paperBorder: string
  vegBg: string
  waveColor: string
  bottomBg: string
  priceText: string
  ctaCls: string
}> = {
  CLEAN: {
    sparkleTone: 'green',
    border: '#dcecd2',
    topBg: 'linear-gradient(180deg, #ffffff 0%, #f3faee 58%, #e4f3da 100%)',
    decorPrimary: '#4a7c2f',
    decorSecondary: '#326318',
    decorLight: '#8bc56b',
    countdownCls: 'border-[#cfe5c0] bg-white/90 text-[#2b5619]',
    badgeBg: '#326318',
    badgeText: '#ffea79',
    paperBorder: '#d6e9c9',
    vegBg: '#eef6e7',
    waveColor: '#2f6017',
    bottomBg: 'linear-gradient(180deg, #2f6017 0%, #1b3d0c 100%)',
    priceText: '#ffea79',
    ctaCls: 'bg-white text-[#2b5619] hover:bg-[#f4f9ef]',
  },
  ORANGE: {
    sparkleTone: 'gold',
    border: '#f7d6a8',
    topBg: 'linear-gradient(180deg, #fffdf8 0%, #fff3df 58%, #ffe3bd 100%)',
    decorPrimary: '#d97706',
    decorSecondary: '#ea580c',
    decorLight: '#fbbf24',
    countdownCls: 'border-[#f5cfa0] bg-white/95 text-[#b45309]',
    badgeBg: '#d95409',
    badgeText: '#fff6cc',
    paperBorder: '#f5cfa0',
    vegBg: '#fff3e0',
    waveColor: '#e85d04',
    bottomBg: 'linear-gradient(180deg, #e85d04 0%, #9a3412 100%)',
    priceText: '#fff08a',
    ctaCls: 'bg-gradient-to-b from-[#fff8d6] to-[#ffe169] text-[#7c2d12] hover:brightness-105',
  },
  GREEN: {
    sparkleTone: 'green',
    border: '#99f6e4',
    topBg: 'linear-gradient(180deg, #f4fffd 0%, #dffcf6 58%, #bdf5ea 100%)',
    decorPrimary: '#0d9488',
    decorSecondary: '#0f766e',
    decorLight: '#2dd4bf',
    countdownCls: 'border-[#99f6e4] bg-white/95 text-[#0f766e]',
    badgeBg: '#ea580c',
    badgeText: '#ffffff',
    paperBorder: '#99f6e4',
    vegBg: '#e6fffa',
    waveColor: '#0f766e',
    bottomBg: 'linear-gradient(180deg, #0f766e 0%, #134e4a 100%)',
    priceText: '#fde047',
    ctaCls: 'bg-gradient-to-b from-[#fef08a] to-[#facc15] text-[#134e4a] hover:brightness-105',
  },
  RED: {
    sparkleTone: 'gold',
    border: '#f7c5c2',
    topBg: 'linear-gradient(180deg, #fffafa 0%, #ffeded 58%, #ffd8d6 100%)',
    decorPrimary: '#dc2626',
    decorSecondary: '#b91c1c',
    decorLight: '#fb923c',
    countdownCls: 'border-[#f5b8b4] bg-white/95 text-[#991b1b]',
    badgeBg: '#b91c1c',
    badgeText: '#ffea79',
    paperBorder: '#f5c2be',
    vegBg: '#ffe8e6',
    waveColor: '#c62828',
    bottomBg: 'linear-gradient(180deg, #c62828 0%, #7a1111 100%)',
    priceText: '#ffea79',
    ctaCls: 'bg-gradient-to-b from-[#fff5d6] to-[#ffd54f] text-[#6e0f0f] hover:brightness-105',
  },
}

function BannerModernWave({
  c, b, countdown, closeBtn, glowHalo, hero, pct, many, nav, cta,
}: {
  c: CampaignResponse
  b: BannerConfig
  countdown: string
  closeBtn: ReactNode
  glowHalo: ReactNode
  hero: string
  pct: number
  many: boolean
  nav?: Nav
  cta: (className: string, children: ReactNode) => ReactNode
}) {
  const wp = WAVE_PALETTES[b.theme === 'RIBBON' ? 'CLEAN' : b.theme]
  return (
    <div className="cs-banner-bob relative">
      {glowHalo}
      <PopupAmbientSparkles tone={wp.sparkleTone} />
      {closeBtn}
      <div
        className="relative overflow-hidden rounded-[22px] border shadow-[0_24px_60px_rgba(0,0,0,.28)]"
        style={{ borderColor: wp.border, background: wp.topBg }}
      >
        {/* Hoa văn chấm bi & lá cây tinh tế ở nền sáng */}
        <svg aria-hidden className="cs-float pointer-events-none absolute right-0 top-0 h-44 w-44 opacity-10" style={{ color: wp.decorPrimary }} viewBox="0 0 180 180" fill="none">
          <circle cx="140" cy="36" r="64" fill="currentColor" />
          <path d="M126 12C154 22 170 50 162 82C132 76 116 46 126 12Z" fill={wp.decorSecondary} fillOpacity=".22" />
          <path d="M96 34C116 32 134 48 134 70C112 72 96 56 96 34Z" fill={wp.decorLight} fillOpacity=".3" />
        </svg>
        <svg aria-hidden className="pointer-events-none absolute left-3 top-14 h-20 w-20 opacity-15" style={{ color: wp.decorPrimary }} viewBox="0 0 80 80" fill="currentColor">
          {[0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3].map((col) => (
            <circle key={`${r}-${col}`} cx={10 + col * 18} cy={10 + r * 18} r="2.2" />
          )))}
        </svg>

        <div className="relative px-5 pb-3 pt-4">
          <div className="flex items-center justify-between gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-extrabold shadow-2xs ${wp.countdownCls}`}>
              <Leaf size={12} /> Còn {countdown}
            </span>
            <div className="flex items-center gap-1.5">
              {b.badge.trim() && (
                <span
                  className="rounded-full px-2.5 py-1 text-[10.5px] font-black shadow-xs"
                  style={{ background: wp.badgeBg, color: wp.badgeText }}
                >
                  {b.badge}
                </span>
              )}
              {many && (
                <span className="rounded-full bg-[#1c2216]/80 px-2 py-1 text-[10.5px] font-bold text-white">
                  {nav!.index + 1}/{nav!.total}
                </span>
              )}
            </div>
          </div>

          <div className="relative mt-3 flex items-center justify-center">
            {hero ? (
              <div className="cs-img-sheen w-full rounded-2xl border-2 border-white shadow-[0_10px_24px_rgba(0,0,0,.14)]">
                <img
                  src={hero}
                  alt=""
                  className="cs-hero-breathe block h-[138px] w-full object-cover"
                />
              </div>
            ) : (
              <img src={vegImg} alt="" className="cs-float h-[136px] object-contain drop-shadow-[0_10px_14px_rgba(0,0,0,.18)]" />
            )}
            {hero && (
              <img
                src={vegImg}
                alt=""
                aria-hidden
                className="cs-float pointer-events-none absolute -bottom-2 -right-1 h-16 w-16 rounded-full border-2 border-white object-contain p-1 shadow-md"
                style={{ background: wp.vegBg }}
              />
            )}
          </div>

          {/* Thẻ giấy trắng nghiêng nhẹ chứa tiêu đề */}
          <div
            className="relative -mt-3 mx-0.5 -rotate-1 rounded-2xl border bg-white px-4 py-3 text-center shadow-[0_10px_28px_rgba(0,0,0,.12)]"
            style={{ borderColor: wp.paperBorder }}
          >
            <h2 className="text-balance text-[18px] font-extrabold leading-snug text-[#1c2216]">
              {b.headline}
            </h2>
            {b.subline && <p className="mt-1 text-[12px] font-medium text-[#5d6657]">{b.subline}</p>}
          </div>
        </div>

        {/* Sóng hữu cơ chuyển sang nền màu chủ đạo */}
        <svg aria-hidden viewBox="0 0 400 22" preserveAspectRatio="none" className="-mb-px block h-5 w-full" style={{ color: wp.waveColor }}>
          <path d="M0,14 C100,26 260,0 400,12 L400,22 L0,22 Z" fill="currentColor" />
        </svg>

        <div className="px-5 pb-4 pt-2 text-white" style={{ background: wp.bottomBg }}>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-center backdrop-blur-xs">
              <p className="text-[10.5px] font-medium text-white/75">Giá giải cứu</p>
              <p className="text-[16px] font-black tabular-nums" style={{ color: wp.priceText }}>
                {formatVnd(c.rescuePricePerKg)}/kg
              </p>
            </div>
            <div className="rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-center backdrop-blur-xs">
              <p className="text-[10.5px] font-medium text-white/75">Đã đặt · Thùng</p>
              <p className="text-[16px] font-black tabular-nums">{pct}% · 5–50kg</p>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-2">
            {many && <NavBtn dir="prev" onClick={nav!.onPrev} light />}
            {cta(
              `cs-cta-shine flex flex-1 items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-[14px] font-extrabold shadow-md transition hover:scale-[1.015] ${wp.ctaCls}`,
              <>{b.ctaText} <ChevronRight size={17} strokeWidth={2.5} className="cs-arrow-nudge" /></>,
            )}
            {many && <NavBtn dir="next" onClick={nav!.onNext} light />}
          </div>
          <p className="mt-2 text-center text-[10.5px] text-white/80">
            Hoàn 100% tiền cọc về ví nếu chưa đủ ngưỡng khi chốt
          </p>
        </div>
      </div>
    </div>
  )
}

export function BannerPopupCard({
  c, b, countdown, onClose, cta, nav,
}: {
  c: CampaignResponse
  b: BannerConfig
  countdown: string
  onClose?: () => void
  /** Nút / link hành động; nhận className và nội dung */
  cta: (className: string, children: ReactNode) => ReactNode
  nav?: Nav
}) {
  const t = BANNER_THEMES[b.theme]
  const many = !!nav && nav.total > 1
  const closeBtn = onClose && (
    <button
      type="button"
      onClick={onClose}
      aria-label="Đóng"
      title="Đóng"
      className="absolute -right-3.5 -top-3.5 z-20 grid size-9 cursor-pointer place-items-center rounded-full border-2 border-white bg-[#1c2216]/90 text-white shadow-[0_6px_18px_rgba(0,0,0,0.45)] ring-2 ring-black/15 backdrop-blur-xs transition-all duration-200 hover:scale-110 hover:rotate-90 hover:bg-[#1c2216] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffea79]"
    >
      <X size={18} strokeWidth={3} />
    </button>
  )

  const glowHalo = (
    <span
      aria-hidden
      className="cs-glow pointer-events-none absolute -inset-4 -z-10 rounded-[32px] blur-2xl"
      style={{ background: t.glow }}
    />
  )

  if (b.mode === 'IMAGE') {
    return (
      <div className="relative">
        {glowHalo}
        <PopupAmbientSparkles tone={b.theme === 'GREEN' || b.theme === 'CLEAN' ? 'green' : 'gold'} />
        {closeBtn}
        <div className="overflow-hidden rounded-[22px] bg-white shadow-[0_24px_60px_rgba(0,0,0,.35)]">
          {cta('cs-img-sheen block', <img src={b.imageUrl} alt={b.headline} className="block max-h-[62vh] w-full object-contain" />)}
          <div className="flex items-center gap-2 p-3" style={{ background: t.head }}>
            {many && <NavBtn dir="prev" onClick={nav!.onPrev} />}
            <span className="flex items-center gap-1 rounded-lg bg-[#1c2216] px-2 py-1.5 text-[12px] font-black tabular-nums text-[#ffea79]">
              <Clock3 size={13} /> {countdown}
            </span>
            {cta(
              'cs-cta-shine flex flex-1 items-center justify-center gap-1 rounded-lg bg-gradient-to-b from-[#fff36b] to-[#ffd21f] py-2 text-[14px] font-black text-[#7a2b00] shadow-[0_2px_0_#b97a00] transition hover:brightness-105',
              <>{b.ctaText} <ChevronRight size={16} strokeWidth={3} className="cs-arrow-nudge" /></>,
            )}
            {many && <NavBtn dir="next" onClick={nav!.onNext} />}
          </div>
        </div>
      </div>
    )
  }

  const hero = heroOf(c, b)
  const pct = thresholdPct(c)

  // Các mẫu sóng hữu cơ hiện đại (CLEAN, ORANGE, GREEN, RED)
  if (b.theme !== 'RIBBON') {
    return (
      <BannerModernWave
        c={c}
        b={b}
        countdown={countdown}
        closeBtn={closeBtn}
        glowHalo={glowHalo}
        hero={hero}
        pct={pct}
        many={many}
        nav={nav}
        cta={cta}
      />
    )
  }

  // Mẫu 2 (RIBBON): Nền sáng lưới + hoạ tiết chéo + dải ruy-băng 3D có đuôi gấp + ảnh nghiêng kèm sticker
  if (b.theme === 'RIBBON') {
    return (
      <div className="relative">
        {glowHalo}
        <PopupAmbientSparkles tone="gold" />
        {closeBtn}
        <div
          className="relative overflow-hidden rounded-[22px] border border-[#f2d6be] bg-[#fffdf9] p-5 text-[#1c2216] shadow-[0_24px_60px_rgba(0,0,0,.28)]"
          style={{
            backgroundImage: 'linear-gradient(to right, rgba(50,99,24,.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(50,99,24,.045) 1px, transparent 1px)',
            backgroundSize: '18px 18px',
          }}
        >
          {/* Hoạ tiết góc chéo & chấm tròn trang trí */}
          <svg aria-hidden className="pointer-events-none absolute -right-4 -top-4 h-36 w-36 text-[#f26a1b]/15" viewBox="0 0 140 140" fill="none">
            <path d="M30 0L140 0L140 110Z" fill="currentColor" />
            <path d="M64 0L140 0L140 76Z" fill="#ff9f43" fillOpacity=".35" />
          </svg>
          <svg aria-hidden className="cs-float pointer-events-none absolute -bottom-6 -left-6 h-32 w-32 text-[#4a7c2f]/10" viewBox="0 0 120 120" fill="currentColor">
            <circle cx="52" cy="70" r="46" />
          </svg>

          <div className="relative flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-[#f5c9a6] bg-[#fff4ea] px-3 py-1 text-[11px] font-extrabold text-[#c84a0c]">
              <Clock3 size={12} /> Chốt sau {countdown}
            </span>
            <div className="flex items-center gap-1.5">
              {b.badge.trim() && (
                <span className="rounded-lg bg-[#d32f2f] px-2.5 py-1 text-[11px] font-black text-[#ffea79] shadow-xs">
                  {b.badge}
                </span>
              )}
              {many && (
                <span className="rounded-full bg-[#1c2216]/80 px-2 py-1 text-[10.5px] font-bold text-white">
                  {nav!.index + 1}/{nav!.total}
                </span>
              )}
            </div>
          </div>

          {/* Khung ảnh nghiêng nhẹ kèm sticker rổ rau */}
          <div className="relative mt-3.5 rounded-2xl border-2 border-white bg-[#eef6e7] p-1 shadow-md">
            <div className="cs-img-sheen overflow-hidden rounded-xl">
              {hero ? (
                <img src={hero} alt="" className="h-[140px] w-full object-cover transition-transform duration-500 hover:scale-[1.03]" />
              ) : (
                <div className="grid h-[140px] place-items-center">
                  <img src={vegImg} alt="" className="cs-float h-[126px] object-contain drop-shadow-md" />
                </div>
              )}
            </div>
            {hero && (
              <img
                src={vegImg}
                alt=""
                aria-hidden
                className="cs-float pointer-events-none absolute -bottom-2 -right-2 h-14 w-14 rotate-6 rounded-2xl border-2 border-white bg-[#fff8ee] object-contain p-1 shadow-md"
              />
            )}
          </div>

          {/* Dải ruy-băng chéo có đuôi gấp 2 bên */}
          <div className="relative -mt-2.5 mx-1">
            <span aria-hidden className="absolute -bottom-1.5 left-1.5 h-3 w-3 rotate-45 bg-[#943104]" />
            <span aria-hidden className="absolute -bottom-1.5 right-1.5 h-3 w-3 rotate-45 bg-[#943104]" />
            <div className="relative -skew-x-3 rounded-xl bg-gradient-to-r from-[#e8590c] via-[#f26a1b] to-[#f7832a] px-4 py-2.5 text-center text-white shadow-[0_5px_0_#b23c06]">
              <h2 className="skew-x-3 text-balance text-[17px] font-black leading-snug tracking-tight">
                {b.headline}
              </h2>
            </div>
          </div>
          {b.subline && <p className="relative mt-3 text-center text-[12px] font-semibold text-[#5d6657]">{b.subline}</p>}

          <div className="relative mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-[#e3ecd9] bg-white px-3 py-2 text-center shadow-2xs">
              <p className="text-[10.5px] font-semibold text-[#5d6657]">Giá giải cứu</p>
              <p className="text-[16px] font-black text-[#c84a0c] tabular-nums">{formatVnd(c.rescuePricePerKg)}/kg</p>
            </div>
            <div className="rounded-xl border border-[#e3ecd9] bg-white px-3 py-2 text-center shadow-2xs">
              <p className="text-[10.5px] font-semibold text-[#5d6657]">Đã đặt · Thùng</p>
              <p className="text-[16px] font-black text-[#326318] tabular-nums">{pct}% · 5–50kg</p>
            </div>
          </div>

          <div className="relative mt-3 flex items-center gap-2">
            {many && <NavBtn dir="prev" onClick={nav!.onPrev} />}
            {cta(
              'cs-cta-shine flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#326318] px-4 py-2.5 text-[14px] font-extrabold text-white shadow-[0_4px_0_#1e420e] transition hover:scale-[1.015] hover:bg-[#254d12]',
              <>{b.ctaText} <ChevronRight size={17} strokeWidth={2.5} className="cs-arrow-nudge" /></>,
            )}
            {many && <NavBtn dir="next" onClick={nav!.onNext} />}
          </div>
          <p className="relative mt-2 text-center text-[10.5px] text-[#5d6657]">
            Hoàn 100% cọc nếu chưa đủ {formatKg(c.minThresholdKg)} khi chốt
          </p>
        </div>
      </div>
    )
  }

  return null
}

/* ───────────── Thẻ góc ───────────── */

export function BannerCornerCard({
  c, b, countdown, onMinimize, cta, nav,
}: {
  c: CampaignResponse
  b: BannerConfig
  countdown: string
  onMinimize?: () => void
  cta: (className: string, children: ReactNode) => ReactNode
  nav?: Nav
}) {
  const t = BANNER_THEMES[b.theme]
  const pct = thresholdPct(c)
  const many = !!nav && nav.total > 1
  const thumb = (b.mode === 'AUTO' && b.imageUrl) || c.coverImageUrl || vegImg
  return (
    <div className="relative overflow-hidden rounded-2xl border bg-white shadow-[0_14px_40px_rgba(0,0,0,.25)]" style={{ borderColor: t.border }}>
      <div className="flex items-center justify-between gap-2 px-3 py-2 text-[11px] font-black tracking-wide text-white" style={{ background: t.head }}>
        <span className="flex items-center gap-1.5">
          <Leaf size={13} className="text-[#ffea79]" /> CHIẾN DỊCH GIẢI CỨU
          {many && <span className="rounded-full bg-white/25 px-1.5">{nav!.index + 1}/{nav!.total}</span>}
        </span>
        {onMinimize && (
          <button type="button" onClick={onMinimize} aria-label="Thu nhỏ" className="grid size-6 place-items-center rounded-full hover:bg-white/25">
            <Minus size={15} strokeWidth={3} />
          </button>
        )}
      </div>

      {b.mode === 'IMAGE' ? (
        <div className="p-3 pb-2">
          {cta('block', <img src={b.imageUrl} alt={b.headline} className="block h-[110px] w-full rounded-xl object-cover" />)}
          <h3 className="mt-2 line-clamp-1 text-[14px] font-black text-[#1c2216]">{b.headline}</h3>
        </div>
      ) : (
        <div className="grid grid-cols-[76px_1fr] gap-3 p-3">
          <div className="relative">
            <img src={thumb} alt="" className="size-[76px] rounded-xl object-cover" style={{ background: t.soft }} />
            <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md px-1.5 py-px text-[10px] font-black text-white" style={{ background: t.burst }}>
              Cọc {depositPctOf(c)}%
            </span>
          </div>
          <div className="min-w-0">
            <h3 className="line-clamp-2 text-[15px] font-black leading-tight text-[#1c2216]">{b.headline}</h3>
            <p className="mt-1 text-[13px] font-black" style={{ color: t.accent }}>
              {formatVnd(c.rescuePricePerKg)}
              <span className="font-semibold text-[#5f6b57]">/kg</span>
            </p>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full" style={{ background: t.soft }}>
              <div className="h-full rounded-full" style={{ width: `${pct}%`, background: t.head }} />
            </div>
            <p className="mt-1 text-[11px] text-[#5f6b57]">Đã đặt {pct}% ngưỡng thu hoạch</p>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 px-3 pb-3">
        <span className="flex items-center gap-1 rounded-lg bg-[#1c2216] px-2 py-1.5 text-[12px] font-black tabular-nums text-[#ffea79]">
          <Clock3 size={13} /> {countdown}
        </span>
        {cta(
          'cs-cta-shine flex flex-1 items-center justify-center gap-1 rounded-lg bg-gradient-to-b from-[#fff36b] to-[#ffd21f] py-2 text-[13px] font-black text-[#7a2b00] shadow-[0_2px_0_#b97a00] transition hover:brightness-105',
          <>Đặt trước <ChevronRight size={15} strokeWidth={3} className="cs-arrow-nudge" /></>,
        )}
        {many && (
          <button type="button" onClick={nav!.onNext} aria-label="Chiến dịch khác" className="grid size-8 place-items-center rounded-lg border" style={{ borderColor: t.border, color: t.accent }}>
            <ChevronRight size={16} />
          </button>
        )}
      </div>
    </div>
  )
}

/* ───────────── Viên thuốc thu nhỏ ───────────── */

export function BannerPill({ c, b, countdown, onClick, className = '', style, alwaysExpanded = false }: {
  c: CampaignResponse
  b: BannerConfig
  countdown: string
  onClick?: () => void
  className?: string
  style?: CSSProperties
  alwaysExpanded?: boolean
}) {
  const t = BANNER_THEMES[b.theme]
  const thumb = b.imageUrl || c.coverImageUrl || vegImg
  const [peeking, setPeeking] = useState(false)
  const [hovered, setHovered] = useState(false)

  // Mặc định thu gọn như icon nút chat; mỗi 10s đổi trạng thái mở/thu (10s gọn, 10s kéo dài)
  useEffect(() => {
    if (alwaysExpanded) return
    const interval = window.setInterval(() => {
      setPeeking((p) => !p)
    }, 10000)
    return () => window.clearInterval(interval)
  }, [alwaysExpanded])

  const expanded = alwaysExpanded || peeking || hovered

  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      aria-label={`Mở chiến dịch ${b.headline}`}
      title={`${b.headline} — Còn ${countdown}`}
      className={`group flex h-14 items-center rounded-full border-2 border-white py-1.5 pl-1.5 text-white shadow-lg transition-[padding,box-shadow,transform] duration-700 ease-in-out hover:shadow-2xl active:scale-95 ${
        expanded ? 'pr-4' : 'pr-1.5'
      } ${className}`}
      style={{ background: t.head, ...style }}
    >
      <span className="relative grid size-10 shrink-0 place-items-center rounded-full bg-white/95">
        <img src={thumb} alt="" className="size-9 rounded-full object-cover transition-transform duration-200 group-hover:scale-105" />
        <span className="absolute -left-2 -top-2 rounded-full border-2 border-white bg-[#d32f2f] px-1.5 py-px text-[9px] font-black leading-none shadow-sm">
          MỚI
        </span>
      </span>
      <span
        className={`flex flex-col items-start overflow-hidden leading-tight transition-[max-width,margin-left,opacity] duration-700 ease-in-out ${
          expanded ? 'ml-2.5 max-w-[180px] opacity-100' : 'ml-0 max-w-0 opacity-0'
        }`}
      >
        <span className="hidden max-w-[165px] truncate text-[11px] font-bold sm:block">{b.headline}</span>
        <span className="flex items-center gap-1 whitespace-nowrap text-[12px] font-black tabular-nums text-[#ffea79]">
          <Clock3 size={12} /> {countdown}
        </span>
      </span>
    </button>
  )
}

function Tile({ bg, label, big, unit, mid }: { bg: string; label: string; big: string; unit: string; mid?: boolean }) {
  return (
    <div
      className={`rounded-xl border-2 border-[#ffea79] px-1 py-1.5 text-center text-[10.5px] font-bold leading-tight ${mid ? '-translate-y-1' : ''}`}
      style={{ background: bg }}
    >
      {label}
      <b className="block text-[19px] font-black leading-tight text-[#ffea79]">{big}</b>
      {unit}
    </div>
  )
}

function NavBtn({ dir, onClick, light }: { dir: 'prev' | 'next'; onClick?: () => void; light?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={dir === 'prev' ? 'Chiến dịch trước' : 'Chiến dịch sau'}
      className={`grid size-9 shrink-0 place-items-center rounded-full ${light ? 'bg-white/25 hover:bg-white/40' : 'bg-white/30 text-white hover:bg-white/50'}`}
    >
      {dir === 'prev' ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
    </button>
  )
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Đồng hồ đếm ngược tới giờ chốt, cập nhật mỗi giây */
export function useCountdown(cutoffAt?: string) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!cutoffAt) return
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [cutoffAt])
  const ms = cutoffAt ? Math.max(0, new Date(cutoffAt).getTime() - now) : 0
  const s = Math.floor(ms / 1000)
  const d = Math.floor(s / 86400)
  return `${d > 0 ? `${d} ngày ` : ''}${pad(Math.floor((s % 86400) / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`
}
