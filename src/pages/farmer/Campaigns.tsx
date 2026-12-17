import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CalendarClock,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  FileSignature,
  FileText,
  GitCompare,
  HandCoins,
  Lock,
  ImagePlus,
  Lightbulb,
  Loader2,
  MapPin,
  Megaphone,
  Navigation,
  Package,
  ShieldCheck,
  Sprout,
  Users,
  X,
  XCircle,
} from 'lucide-react'
import {
  campaignService,
  uploadService,
  notificationService,
  type CampaignResponse,
  type FarmRegistrationResponse,
  type NotificationItem,
  type ShelfLifeTier,
} from '@/services'
import { formatKg, formatVnd, timeLeftLabel, openingText, registrationOpen } from '@/features/campaign/utils'
import { downloadFarmContractPdf, openFarmContractPdf } from '@/utils/farmContractPdf'
import { FarmContractSignModal } from '@/features/campaign/components/FarmContractSignModal'
import { SupplyPolicyModal } from '@/features/campaign/components/SupplyPolicyModal'
import { SignaturePad } from '@/components/common/SignaturePad'
import { getErrorMessage } from '@/utils'
import { ShopPageHeader } from '@/features/shop'
import logoIcon from '@/assets/logo-icon.png'
import CampaignProposals from './CampaignProposals'
import { ProposalAdjustmentModal } from './ProposalAdjustmentModal'
import { campaignProposalService } from '@/services/campaignProposal.service'
import type { CampaignProposal } from '@/services/campaignProposal.types'

const FARMER_KEEP_RATE = 0.7 // nhà vườn nhận 70% sau phí dịch vụ 30% (khớp capnong.campaign.farmer-fee-rate)

// 3 mức bảo quản, số ngày tính từ NGÀY CHỐT chiến dịch (vd chốt ngày 20: mức 1 tươi tới 22–23, mức 2 tới 23–24, mức 3 tới 25–26)
export const SHELF_LIFE: { id: ShelfLifeTier; level: number; min: number; max: number; label: string; hint: string; tone: string }[] = [
  { id: 'DAYS_2_3', level: 1, min: 2, max: 3, label: '2 – 3 ngày', hint: 'Rau ăn lá, quả chín mềm: dễ dập héo, giao gấp', tone: 'text-[#b3261e] bg-[#fdecea]' },
  { id: 'DAYS_3_4', level: 2, min: 3, max: 4, label: '3 – 4 ngày', hint: 'Cà chua, dưa leo, bắp: giữ được vài ngày ở nơi mát', tone: 'text-[#8a5a00] bg-[#fff3d6]' },
  { id: 'DAYS_5_6', level: 3, min: 5, max: 6, label: '5 – 6 ngày', hint: 'Củ, quả vỏ dày (bí, khoai, dưa hấu): bảo quản lâu', tone: 'text-[#2b5619] bg-[#e7f3de]' },
]
const SHELF_MAX_DAYS: Record<ShelfLifeTier, number> = { DAYS_2_3: 3, DAYS_3_4: 4, DAYS_5_6: 6 } // khớp ShelfLifeTier.maxDays ở BE
const addDays = (iso: string, n: number) => {
  const s = (iso || '').split(/[T ]/)[0]
  const d = new Date(s + 'T00:00:00')
  if (isNaN(d.getTime())) return ''
  d.setDate(d.getDate() + n)
  return localIsoDate(d)
}
const localIsoDate = (d: Date) => (isNaN(d.getTime()) ? '' : new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10))
const fmtDay = (iso: string) => iso.slice(8, 10) // 'YYYY-MM-DD' -> 'DD'
const shelfLabel = (t?: ShelfLifeTier | null) => SHELF_LIFE.find((s) => s.id === t)?.label ?? '—'
const fmtDate = (v?: string | null) => (v ? new Date(v).toLocaleDateString('vi-VN') : '—')

const keys = {
  calls: ['shop-campaigns', 'calls'] as const,
  adminInvites: ['notifications', 'my', 'campaign-invites'] as const,
  mine: ['shop-campaigns', 'mine'] as const,
}

const REGISTRATION_FILTERS = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'PENDING', label: 'Chờ duyệt' },
  { id: 'APPROVED', label: 'Đã duyệt' },
  { id: 'REJECTED', label: 'Bị từ chối' },
  { id: 'CANCELLED', label: 'Đã huỷ' },
] as const

type RegFilterKey = (typeof REGISTRATION_FILTERS)[number]['id']

/** Kênh Nhà Vườn › Chiến dịch giải cứu: xem lời kêu gọi, đăng ký lô hàng, theo dõi duyệt / cân / chi trả */
export default function Campaigns({ onInfo, initialView }: { onInfo?: (msg: string) => void; initialView?: 'calls' | 'mine' | 'propose' }) {
  const [view, setView] = useState<'calls' | 'mine' | 'propose'>(initialView ?? 'calls')
  useEffect(() => {
    if (initialView) setView(initialView)
  }, [initialView])
  const [regFilter, setRegFilter] = useState<RegFilterKey>('ALL')
  const [registering, setRegistering] = useState<CampaignResponse | null>(null)
  const [policyModal, setPolicyModal] = useState<'view' | { acceptFor: CampaignResponse } | null>(null)
  const [policyAccepted, setPolicyAccepted] = useState(false)
  const calls = useQuery({ queryKey: keys.calls, queryFn: () => campaignService.getOpenFarmCalls(), retry: 1 })
  const mine = useQuery({ queryKey: keys.mine, queryFn: () => campaignService.getMyRegistrations(), retry: 1 })
  // Lời mời cùng đề xuất chiến dịch từ shop lân cận (cùng key với tab Đề xuất để làm mới cùng lúc)
  const invites = useQuery({ queryKey: ['campaign-proposals', 'invites'], queryFn: () => campaignProposalService.getInvites(), retry: 1 })
  const pendingInvites = (invites.data ?? []).filter((p) => p.myInvite?.status === 'PENDING')
  // Lời mời góp hàng CapNong (Admin) gửi trực tiếp: lấy từ thông báo của shop, hiện popup giống lời mời của shop lân cận
  const adminInvites = useQuery({
    queryKey: keys.adminInvites,
    queryFn: async () => (await notificationService.getMyNotifications()).result ?? [],
    retry: 1,
  })
  const [dismissTick, setDismissTick] = useState(0)
  const myProposals = useQuery({
    queryKey: ['campaign-proposals', 'mine'],
    queryFn: () => campaignProposalService.getMine(),
    retry: 1,
  })
  const [adjustingProposal, setAdjustingProposal] = useState<CampaignProposal | null>(null)
  const [editProposal, setEditProposal] = useState<CampaignProposal | null>(null)
  const pendingAdjustmentProposals = useMemo(() => {
    const merged = new Map<number, CampaignProposal>()
    for (const p of myProposals.data ?? []) merged.set(p.proposalId, p)
    for (const p of invites.data ?? []) {
      if ((p.myInvite?.status === 'ACCEPTED' || p.myMemberStatus === 'ACCEPTED') && !merged.has(p.proposalId)) {
        merged.set(p.proposalId, p)
      }
    }
    return [...merged.values()].filter(
      (p) =>
        ((p.status === 'APPROVED' && (p.adjustments?.length ?? 0) > 0 && !p.alreadyRegistered && !p.adjustmentDeclined) ||
          (p.status === 'NEEDS_CHANGES' && !!p.adminNote?.trim())) &&
        p.myMemberStatus !== 'DECLINED' &&
        !localStorage.getItem(`declined_adj_proposal_${p.proposalId}`),
    )
  }, [myProposals.data, invites.data, dismissTick])

  useEffect(() => {
    if (pendingAdjustmentProposals.length > 0 && !adjustingProposal) {
      const first = pendingAdjustmentProposals[0]
      const seenKey = `seen_adj_proposal_${first.proposalId}`
      if (!sessionStorage.getItem(seenKey)) {
        sessionStorage.setItem(seenKey, '1')
        setAdjustingProposal(first)
      }
    }
  }, [pendingAdjustmentProposals, adjustingProposal])
  const [invitePopup, setInvitePopup] = useState(false)
  // Một shop có thể góp nhiều lô vào cùng chiến dịch
  const myByCampaign = useMemo(() => {
    const m = new Map<number, FarmRegistrationResponse[]>()
    for (const r of [...(mine.data ?? [])].reverse()) m.set(r.campaignId, [...(m.get(r.campaignId) ?? []), r])
    return m
  }, [mine.data])
  // Chỉ giữ lời mời của chiến dịch đang mở đăng ký góp hàng, shop chưa góp lô và chưa bấm từ chối
  const pendingAdminInvites = useMemo(
    () => invitesFromNotifications(adminInvites.data ?? [], calls.data ?? []).filter((i) => !inviteDismissed(i) && !myByCampaign.has(i.campaign.campaignId)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [adminInvites.data, calls.data, myByCampaign, dismissTick],
  )
  const invitedIds = new Set(pendingAdminInvites.map((i) => i.campaign.campaignId))

  const regCounts = useMemo(() => {
    const list = mine.data ?? []
    return {
      ALL: list.length,
      PENDING: list.filter((r) => r.status === 'PENDING' && r.campaignStatus !== 'CANCELLED').length,
      APPROVED: list.filter((r) => r.status === 'APPROVED' && r.campaignStatus !== 'CANCELLED').length,
      REJECTED: list.filter((r) => r.status === 'REJECTED').length,
      CANCELLED: list.filter((r) => r.status === 'CANCELLED' || r.campaignStatus === 'CANCELLED').length,
    }
  }, [mine.data])

  const filteredRegistrations = useMemo(() => {
    const list = mine.data ?? []
    if (regFilter === 'PENDING') return list.filter((r) => r.status === 'PENDING' && r.campaignStatus !== 'CANCELLED')
    if (regFilter === 'APPROVED') return list.filter((r) => r.status === 'APPROVED' && r.campaignStatus !== 'CANCELLED')
    if (regFilter === 'REJECTED') return list.filter((r) => r.status === 'REJECTED')
    if (regFilter === 'CANCELLED') return list.filter((r) => r.status === 'CANCELLED' || r.campaignStatus === 'CANCELLED')
    return list
  }, [mine.data, regFilter])

  // Tự bật popup một lần cho mỗi lời mời mới (admin mời lại là thông báo mới nên bật lại)
  useEffect(() => {
    const fresh = pendingAdminInvites.filter((i) => !inviteSeen(i))
    if (fresh.length > 0) {
      setInvitePopup(true)
      fresh.forEach(markInviteSeen)
    }
  }, [pendingAdminInvites])

  return (
    <div className="space-y-6 animate-fadeIn">
      <ShopPageHeader
        title="Chiến Dịch Giải Cứu Nông Sản"
        subtitle="Tham gia đợt thu mua giải cứu đang kêu gọi, theo dõi lô hàng đã góp hoặc đề xuất mở chiến dịch"
      />

      {/* 3 việc khác nhau: mỗi thẻ có biểu tượng, tên và một dòng giải thích để shop phân biệt */}
      <div id="tour-campaigns-tabs" role="tablist" aria-label="Chiến dịch giải cứu" className="grid gap-3 sm:grid-cols-3">
        {(
          [
            { id: 'calls', icon: Megaphone, title: 'Đang kêu gọi', desc: 'Chiến dịch CapNong đang cần hàng, đăng ký góp lô', n: calls.data?.length ?? 0, alert: 0 },
            { id: 'mine', icon: ClipboardList, title: 'Đăng ký của tôi', desc: 'Lô hàng bạn đã góp: duyệt, cân hàng, chi trả', n: mine.data?.length ?? 0, alert: 0 },
            { id: 'propose', icon: Lightbulb, title: 'Đề xuất chiến dịch', desc: 'Tự đề xuất mở chiến dịch, rủ shop lân cận', n: null, alert: pendingInvites.length },
          ] as const
        ).map(({ id, icon: Icon, title, desc, n, alert }) => {
          const on = view === id
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setView(id)}
              className={`relative flex items-start gap-3 rounded-2xl border-2 p-4 text-left transition ${on ? 'border-[#326318] bg-[#f1f7ec] shadow-sm' : 'border-[#e8ece3] bg-white hover:border-[#b9d6a3] hover:bg-[#fafcf8]'}`}
            >
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${on ? 'bg-[#326318] text-white' : 'bg-[#f1f5ec] text-[#4a7c2f]'}`}>
                <Icon size={20} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className={`text-sm font-black ${on ? 'text-[#1f3d0f]' : 'text-[#1c2216]'}`}>{title}</span>
                  {n != null && <span className="rounded-full bg-[#e7efe0] px-2 py-0.5 text-[11px] font-bold text-[#3c6224]">{n}</span>}
                </span>
                <span className="mt-0.5 block text-xs leading-snug text-[#6b7465]">{desc}</span>
              </span>
              {alert > 0 && (
                <span className="absolute -right-1.5 -top-1.5 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-[#e8590c] px-1.5 text-[11px] font-black text-white shadow" aria-label={`${alert} lời mời mới`}>
                  {alert}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {pendingAdjustmentProposals.length > 0 && (
        <button
          type="button"
          onClick={() => setAdjustingProposal(pendingAdjustmentProposals[0])}
          className="flex w-full items-center gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50 px-4 py-3.5 text-left transition hover:bg-amber-100 shadow-sm"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
            <GitCompare size={20} />
          </span>
          <span className="min-w-0 flex-1 text-sm text-amber-950">
            <b className="font-extrabold">
              Đề xuất #{pendingAdjustmentProposals[0].code} đã được CapNong duyệt mở chiến dịch (có điều chỉnh)
            </b>
            <span className="block truncate text-xs text-amber-800 mt-0.5">
              Thay đổi: {pendingAdjustmentProposals[0].adjustments?.join('; ')}. Bấm để xem đối chiếu và chấp thuận hoặc từ chối tham gia.
            </span>
          </span>
          <span className="shrink-0 rounded-full bg-[#326318] px-3.5 py-1.5 text-xs font-black text-white shadow-xs">
            Xem đối chiếu
          </span>
        </button>
      )}

      {pendingAdminInvites.length > 0 && (
        <button
          type="button"
          onClick={() => setInvitePopup(true)}
          className="flex w-full items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-left transition hover:bg-amber-100"
        >
          <img src={logoIcon} alt="" className="h-10 w-10 shrink-0 rounded-full border border-amber-200 bg-white object-contain p-1" />
          <span className="min-w-0 flex-1 text-sm text-amber-900">
            <b>CapNong mời bạn góp hàng cho {pendingAdminInvites.length} chiến dịch</b>
            <span className="block truncate text-xs">
              {pendingAdminInvites[0].campaign.title}
              {pendingAdminInvites.length > 1 ? ` và ${pendingAdminInvites.length - 1} chiến dịch khác` : ''}. Bấm để xem và trả lời.
            </span>
          </span>
          <span className="shrink-0 rounded-full bg-[#326318] px-3 py-1.5 text-xs font-bold text-white">Xem lời mời</span>
        </button>
      )}

      {view !== 'propose' && pendingInvites.length > 0 && (
        <button
          type="button"
          onClick={() => setView('propose')}
          className="flex w-full items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-left transition hover:bg-amber-100"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e8590c] text-white"><Users size={18} /></span>
          <span className="min-w-0 flex-1 text-sm text-amber-900">
            <b>Bạn có {pendingInvites.length} lời mời cùng đề xuất chiến dịch</b>
            <span className="block text-xs">
              {pendingInvites[0].initiatorShopName} rủ bạn góp hàng giải cứu {pendingInvites[0].productName}
              {pendingInvites.length > 1 ? ` và ${pendingInvites.length - 1} lời mời khác` : ''}. Bấm để xem chi tiết và trả lời.
            </span>
          </span>
          <span className="shrink-0 rounded-full bg-[#326318] px-3 py-1.5 text-xs font-bold text-white">Xem lời mời</span>
        </button>
      )}

      <div id="tour-campaigns-content">
        {view === 'propose' ? (
          <CampaignProposals onInfo={onInfo} initialEditing={editProposal} />
        ) : view === 'calls' ? (
          calls.isLoading ? (
            <Skeleton />
          ) : calls.isError ? (
            <Empty text={getErrorMessage(calls.error, 'Chưa tải được danh sách chiến dịch.')} />
          ) : !calls.data?.length ? (
            <Empty text="Hiện chưa có chiến dịch nào kêu gọi nhà vườn. CapNong sẽ gửi thông báo khi có chiến dịch mới." />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e3ecd9] bg-[#f6faf2] px-4 py-3">
                <p className="text-xs font-medium text-[#4c5746]">
                  Xem trước <b>Chính sách chất lượng hàng hóa đầu vào</b> và nguyên tắc thanh toán (70%/30%) trước khi đăng ký góp hàng.
                </p>
                <button
                  type="button"
                  onClick={() => setPolicyModal('view')}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#c8dac0] bg-white px-4 py-2 text-xs font-bold text-[#326318] transition hover:bg-[#eef5e9]"
                >
                  <ShieldCheck size={14} /> Chính sách hàng hóa
                </button>
              </div>
              <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
                {calls.data.map((c) => (
                  <CallCard
                    key={c.campaignId}
                    c={c}
                    mine={myByCampaign.get(c.campaignId) ?? []}
                    invited={invitedIds.has(c.campaignId)}
                    onRegister={() => {
                      if (!policyAccepted) {
                        setPolicyModal({ acceptFor: c })
                        return
                      }
                      setRegistering(c)
                    }}
                  />
                ))}
              </div>
            </div>
          )
        ) : mine.isLoading ? (
          <Skeleton />
        ) : !mine.data?.length ? (
          <Empty text="Bạn chưa đăng ký chiến dịch nào." />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Lọc lô hàng đã đăng ký">
              {REGISTRATION_FILTERS.map((f) => {
                const on = regFilter === f.id
                const count = regCounts[f.id]
                return (
                  <button
                    key={f.id}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => setRegFilter(f.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${on
                      ? 'border-[#326318] bg-[#326318] text-white'
                      : 'border-[#e4ede0] bg-white text-[#5d6657] hover:border-[#9ed67d] hover:bg-[#fafcf8]'
                      }`}
                  >
                    <span>{f.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${on ? 'bg-white/20 text-white' : 'bg-[#eef2ea] text-[#7e8779]'
                        }`}
                    >
                      {count}
                    </span>
                  </button>
                )
              })}
            </div>

            {filteredRegistrations.length === 0 ? (
              <Empty
                text={`Không có lô hàng nào ở mục "${REGISTRATION_FILTERS.find((f) => f.id === regFilter)?.label
                  }".`}
              />
            ) : (
              filteredRegistrations.map((r) => {
                const matched = calls.data?.find((c) => c.campaignId === r.campaignId)
                const resolvedReg = r.deliveryDate
                  ? r
                  : { ...r, deliveryDate: matched?.startDate ?? matched?.deliveryDate ?? null }
                return <RegistrationRow key={r.registrationId} r={resolvedReg} />
              })
            )}
          </div>
        )}
      </div>

      {
        invitePopup && pendingAdminInvites.length > 0 && (
          <AdminInvitePopup
            invites={pendingAdminInvites}
            onClose={() => setInvitePopup(false)}
            onRegister={(c) => { setInvitePopup(false); setView('calls'); setRegistering(c) }}
            onDeclined={() => { setDismissTick((t) => t + 1); onInfo?.('Đã từ chối lời mời góp hàng.') }}
          />
        )
      }

      {
        registering && (
          <RegisterDialog
            c={registering}
            onClose={() => setRegistering(null)}
            onDone={() => {
              setRegistering(null)
              setView('mine')
              onInfo?.('Đã gửi đăng ký. CapNong sẽ duyệt lô hàng của bạn.')
            }}
          />
        )
      }
  {policyModal && (
    <SupplyPolicyModal
      requireAccept={policyModal !== 'view'}
      onClose={() => setPolicyModal(null)}
      onAccept={() => {
        setPolicyAccepted(true)
        const target = policyModal !== 'view' ? policyModal.acceptFor : null
        setPolicyModal(null)
        if (target) setRegistering(target)
      }}
    />
  )}

      {
        adjustingProposal && (
          <ProposalAdjustmentModal
            proposal={adjustingProposal}
            onClose={() => setAdjustingProposal(null)}
            onEditForChanges={(prop) => {
              setAdjustingProposal(null)
              setEditProposal(prop)
              setView('propose')
            }}
            onAcceptSuccess={() => {
              setAdjustingProposal(null)
              setView('mine')
              onInfo?.('Bạn đã chấp thuận tham gia! Vườn của bạn đã có sẵn trong danh sách Đăng ký của tôi.')
            }}
            onDeclineSuccess={() => {
              setAdjustingProposal(null)
              setDismissTick((t) => t + 1)
              onInfo?.('Đã từ chối tham gia chiến dịch.')
            }}
          />
        )
      }
    </div >
  )
}

/* ─────────────────────────── Thẻ lời kêu gọi ─────────────────────────── */

function CallCard({ c, mine, invited = false, onRegister }: { c: CampaignResponse; mine: FarmRegistrationResponse[]; invited?: boolean; onRegister: () => void }) {
  const gathered = Number(c.approvedSurplusKg ?? 0)
  const pct = c.targetVolumeKg > 0 ? Math.min(100, (gathered / c.targetVolumeKg) * 100) : 0
  const remaining = Math.max(0, c.targetVolumeKg - gathered)
  const myKg = mine.reduce((s, r) => s + Number(r.surplusVolumeKg ?? 0), 0)
  // Kêu gọi bổ sung: mọi nhà vườn đã giao xong mà vẫn thiếu hàng cho người mua
  const topUp = !!c.topUpOpen
  const need = Number(c.topUpRemainingKg ?? 0)
  return (
    <article className={`flex h-full flex-col overflow-hidden rounded-3xl border bg-white shadow-sm ${invited ? 'border-amber-300 ring-1 ring-amber-200' : 'border-[#e4ede0]'}`}>
      {/* Đầu thẻ: ảnh bìa phía trên, tiêu đề bên dưới (thẻ xếp hàng ngang nhiều cột) */}
      <div className="relative h-40 shrink-0 bg-[#eef5e7]">
        {c.coverImageUrl ? (
          <img src={c.coverImageUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <Sprout size={40} className="absolute inset-0 m-auto text-[#4a7c2f]" />
        )}
        {invited && (
          <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-[#e8590c] px-2.5 py-1 text-[11px] font-extrabold text-white shadow">
            <Megaphone size={12} /> CapNong mời bạn
          </span>
        )}
      </div>
      <div className="flex flex-col gap-4 px-5 pt-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#e7f3de] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-[#2b5619]">
              {[c.categoryName, c.season].filter(Boolean).join(' · ') || 'Chiến dịch'}
            </span>
            {topUp ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#fdecea] px-2.5 py-0.5 text-[11px] font-extrabold text-[#b3261e]">
                <Clock size={12} /> Cần bổ sung gấp
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#fff3d6] px-2.5 py-0.5 text-[11px] font-extrabold text-[#8a5a00]">
                <Clock size={12} /> {timeLeftLabel(c.farmCutoffAt ?? c.cutoffAt)}
              </span>
            )}
          </div>
          <h4 className="mt-2 line-clamp-2 text-lg font-black leading-snug text-[#1c2216]">{c.title}</h4>
          <a
            href={`/chien-dich/${c.campaignId}`}
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-block text-sm font-bold text-[#326318] hover:underline"
          >
            Đọc bài chiến dịch →
          </a>
        </div>
      </div>

      {/* 3 con số chính */}
      {topUp ? (
        <dl className="mt-4 grid grid-cols-3 divide-x divide-[#f6d9d5] border-y border-[#f6d9d5] bg-[#fff7f5]">
          <BigStat label="Giá thu mua" value={formatVnd(c.rescuePricePerKg)} unit="/kg" />
          <BigStat label="Còn cần bổ sung" value={formatKg(need)} unit={`/ ${formatKg(c.topUpKg)}`} />
          <BigStat label="Mở bổ sung" value={c.topUpCallAt ? fmtDate(c.topUpCallAt) : '—'} />
        </dl>
      ) : (
        <dl className="mt-4 grid grid-cols-3 divide-x divide-[#eef2ea] border-y border-[#eef2ea] bg-[#fafcf8]">
          <BigStat label="Giá thu mua" value={formatVnd(c.rescuePricePerKg)} unit="/kg" />
          <BigStat label="Còn cần gom" value={formatKg(remaining)} unit={`/ ${formatKg(c.targetVolumeKg)}`} />
          <BigStat label="Hạn góp hàng" value={fmtDate(c.farmCutoffAt ?? c.cutoffAt)} />
        </dl>
      )}

      <div className="flex flex-1 flex-col gap-4 p-5">
        {topUp && (
          <p className="rounded-2xl bg-[#fdecea] px-4 py-3 text-sm text-[#7a1d16]">
            Các nhà vườn đã giao hết phần được chia nhưng hàng đạt chuẩn vẫn thiếu <b>{formatKg(need)}</b> để giao cho người mua.
            Bạn có thể đăng ký thêm lô, tối đa {formatKg(need)}. Được duyệt thì mang đúng số kg được chia tới điểm gom, không nhận phần dư.
          </p>
        )}

        {/* Tiến độ gom */}
        <div className={topUp ? 'hidden' : undefined}>
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-bold text-[#1c2216]">Đã gom {formatKg(gathered)}</span>
            <span className="text-[#5d6657]">{c.approvedFarmCount ?? 0} nhà vườn được duyệt · {Math.round(pct)}%</span>
          </div>
          <div className="mt-2 h-2.5 rounded-full bg-[#e9efe4]">
            <div className="h-full rounded-full bg-gradient-to-r from-[#4a7c2f] to-[#8bc56b]" style={{ width: `${pct}%` }} />
          </div>
        </div>

        {/* Điểm gom + bản đồ */}
        <SiteLocation c={c} label="Điểm gom hàng" compact />

        {/* Các lô mình đã đăng ký */}
        {mine.length > 0 && (
          <div className="rounded-2xl border border-[#e4ede0] p-4">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#5d6657]">
              Lô bạn đã đăng ký · {mine.length} lô · {formatKg(myKg)}
            </p>
            <ul className="mt-3 flex flex-col gap-2">
              {mine.map((r, i) => (
                <li key={r.registrationId} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="min-w-0 text-[#1c2216]">
                    <b>Lô {i + 1}</b> · {r.productName || 'Nông sản'} · {formatKg(r.surplusVolumeKg)}
                  </span>
                  <StatusChip status={r.status} />
                </li>
              ))}
            </ul>
          </div>
        )}

        <button
          type="button"
          disabled={!registrationOpen(c)}
          onClick={onRegister}
          className="mt-auto inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#326318] px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#244a10] active:scale-[0.99] disabled:bg-gray-300 disabled:text-gray-600"
        >
          {registrationOpen(c) ? <><Sprout size={16} /> {topUp ? 'Đăng ký lô bổ sung' : mine.length ? 'Đăng ký thêm lô hàng' : 'Đăng ký góp hàng'}</> : <><Clock size={16} /> {openingText(c)}</>}
        </button>
      </div>
    </article>
  )
}

function BigStat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="min-w-0 px-3 py-3 sm:px-4">
      <dt className="truncate text-[11px] font-bold uppercase tracking-wide text-[#7e8779]">{label}</dt>
      <dd className="mt-0.5 truncate text-base font-black text-[#1c2216] sm:text-lg">
        {value}
        {unit && <span className="ml-1 text-xs font-semibold text-[#7e8779]">{unit}</span>}
      </dd>
    </div>
  )
}

/* ─────────────────────────── Popup lời mời góp hàng của CapNong ─────────────────────────── */

/** Lời mời góp hàng CapNong gửi qua thông báo (không có bảng riêng) */
type CampaignInvite = { notiId: number; message: string | null; campaign: CampaignResponse }

const INVITE_TITLE = 'CapNong mời bạn góp hàng cho chiến dịch giải cứu'

/**
 * Đọc lời mời từ thông báo: thông báo mới có type CAMPAIGN_INVITE + referenceId = mã chiến dịch;
 * thông báo cũ chỉ có tiêu đề, nên dò tên chiến dịch trong nội dung. Mỗi chiến dịch giữ lời mời mới nhất.
 */
function invitesFromNotifications(notis: NotificationItem[], calls: CampaignResponse[]): CampaignInvite[] {
  const out = new Map<number, CampaignInvite>()
  const sorted = [...notis].sort((a, b) => (b.notiId ?? b.id) - (a.notiId ?? a.id))
  for (const n of sorted) {
    if (n.type !== 'CAMPAIGN_INVITE' && n.title !== INVITE_TITLE) continue
    const title = /Chiến dịch "(.+?)" cần/.exec(n.message ?? '')?.[1]
    const c = calls.find((x) => (n.referenceId != null ? x.campaignId === n.referenceId : x.title === title))
    if (!c || out.has(c.campaignId)) continue
    const note = (n.message ?? '').split('Lời nhắn: ')[1]?.trim() || null
    out.set(c.campaignId, { notiId: n.notiId ?? n.id, message: note, campaign: c })
  }
  return [...out.values()]
}

// Lời mời tới trước giờ đăng ký thì bật lại một lần nữa khi chiến dịch mở
const inviteSeenKey = (i: CampaignInvite) => `capnong-campaign-invite-seen-${i.notiId}${registrationOpen(i.campaign) ? '' : '-sap-mo'}`
const inviteDismissKey = (i: CampaignInvite) => `capnong-campaign-invite-declined-${i.notiId}`
function readFlag(key: string) {
  try { return localStorage.getItem(key) === '1' } catch { return false }
}
function setFlag(key: string) {
  try { localStorage.setItem(key, '1') } catch { /* trình duyệt chặn lưu trữ: popup có thể hiện lại */ }
}
const inviteSeen = (i: CampaignInvite) => readFlag(inviteSeenKey(i))
const markInviteSeen = (i: CampaignInvite) => setFlag(inviteSeenKey(i))
const inviteDismissed = (i: CampaignInvite) => readFlag(inviteDismissKey(i))

function AdminInvitePopup({ invites, onClose, onRegister, onDeclined }: {
  invites: CampaignInvite[]
  onClose: () => void
  onRegister: (c: CampaignResponse) => void
  onDeclined: () => void
}) {
  const qc = useQueryClient()
  const [idx, setIdx] = useState(0)
  const inv = invites[Math.min(idx, invites.length - 1)]
  const c = inv.campaign
  // Từ chối: ghi nhớ trên máy và đánh dấu thông báo đã đọc
  const decline = useMutation({
    mutationFn: async () => {
      setFlag(inviteDismissKey(inv))
      try { await notificationService.markAsRead(inv.notiId) } catch { /* không chặn việc từ chối */ }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] })
      onDeclined()
      if (invites.length <= 1) onClose()
    },
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const gathered = Number(c.approvedSurplusKg ?? 0)
  const remaining = Math.max(0, c.targetVolumeKg - gathered)

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/50 sm:items-center sm:p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="admin-invite-title" onClick={(e) => e.stopPropagation()}
        className="flex max-h-[94vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <div className="flex items-center gap-3 border-b border-[#f1f4ed] bg-[#fffaf0] px-5 py-3">
          <img src={logoIcon} alt="" className="h-10 w-10 shrink-0 rounded-full border border-[#e8ece3] bg-white object-contain p-1" />
          <p className="min-w-0 flex-1 text-sm text-[#5d6657]">
            <b className="text-[#1c2216]">CapNong</b>
            <ShieldCheck size={13} className="mx-1 -mt-0.5 inline text-emerald-600" /> mời bạn góp hàng cho chiến dịch giải cứu
          </p>
          {invites.length > 1 && <span className="shrink-0 text-xs font-bold text-[#7e8779]">{idx + 1}/{invites.length}</span>}
          <button type="button" aria-label="Đóng" onClick={onClose} className="rounded-full p-1.5 text-[#5d6657] hover:bg-[#f1f4ed]"><X size={18} /></button>
        </div>

        <div className="overflow-y-auto">
          {c.coverImageUrl && <img src={c.coverImageUrl} alt="" className="h-44 w-full object-cover" />}
          <div className="space-y-3 p-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#e7f3de] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-[#2b5619]">
                {[c.categoryName, c.season].filter(Boolean).join(' · ') || 'Chiến dịch'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#fff3d6] px-2.5 py-0.5 text-[11px] font-extrabold text-[#8a5a00]">
                <Clock size={12} /> {timeLeftLabel(c.farmCutoffAt ?? c.cutoffAt)}
              </span>
            </div>
            <h4 id="admin-invite-title" className="text-xl font-black leading-tight text-[#1c2216]">{c.title}</h4>
            {inv.message && <p className="rounded-2xl bg-[#f6faf2] px-3 py-2 text-sm italic text-[#2b5619]">“{inv.message}”</p>}
            <dl className="grid grid-cols-3 divide-x divide-[#eef2ea] rounded-2xl border border-[#eef2ea] bg-[#fafcf8]">
              <BigStat label="Giá thu mua" value={formatVnd(c.rescuePricePerKg)} unit="/kg" />
              <BigStat label="Còn cần gom" value={formatKg(remaining)} />
              <BigStat label="Hạn góp hàng" value={fmtDate(c.farmCutoffAt ?? c.cutoffAt)} />
            </dl>
            {c.collectionSiteName && (
              <p className="flex items-start gap-2 text-xs text-[#5d6657]">
                <MapPin size={14} className="mt-0.5 shrink-0 text-[#4a7c2f]" />
                <span><b className="text-[#1c2216]">{c.collectionSiteName}</b>{c.collectionSiteAddress ? ` · ${c.collectionSiteAddress}` : ''}</span>
              </p>
            )}
            <a href={`/chien-dich/${c.campaignId}`} target="_blank" rel="noreferrer" className="inline-block text-sm font-bold text-[#326318] hover:underline">
              Đọc bài chiến dịch →
            </a>
            {decline.isError && <p className="text-sm font-semibold text-[#b3261e]">{getErrorMessage(decline.error, 'Chưa từ chối được lời mời.')}</p>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-[#f1f4ed] px-5 py-4">
          <button type="button" disabled={decline.isPending} onClick={() => decline.mutate()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#e3e8de] px-4 py-2.5 text-sm font-bold text-[#5d6657] hover:border-[#b3261e] hover:text-[#b3261e] disabled:opacity-50">
            {decline.isPending ? <Loader2 size={15} className="animate-spin" /> : <XCircle size={15} />} Từ chối
          </button>
          {invites.length > 1 && (
            <button type="button" onClick={() => setIdx((idx + 1) % invites.length)} className="rounded-full px-3 py-2.5 text-sm font-bold text-[#326318] hover:bg-[#f1f7ec]">
              Lời mời tiếp
            </button>
          )}
          <span className="flex-1" />
          <button type="button" onClick={onClose} className="rounded-full px-4 py-2.5 text-sm font-bold text-[#5d6657] hover:bg-[#f1f4ed]">Để sau</button>
          <button type="button" disabled={!registrationOpen(c)} onClick={() => onRegister(c)}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-[#326318] px-5 py-2.5 text-sm font-extrabold text-white hover:bg-[#244a10] disabled:bg-gray-300 disabled:text-gray-600">
            {registrationOpen(c) ? <><Sprout size={16} /> Đăng ký góp hàng</> : <><Clock size={16} /> {openingText(c)}</>}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

/* ─────────────────────────── Form đăng ký lô hàng ─────────────────────────── */

export function RegisterDialog({ c, onClose, onDone }: { c: CampaignResponse; onClose: () => void; onDone: () => void }) {
  const qc = useQueryClient()
  const topUp = !!c.topUpOpen
  const today = localIsoDate(new Date())
  const [kg, setKg] = useState('')
  const [harvestDate, setHarvestDate] = useState(() => (topUp ? today : ''))
  const [images, setImages] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)
  const [shelf, setShelf] = useState<ShelfLifeTier | null>(() => (topUp ? 'DAYS_3_4' : null))
  const [committed, setCommitted] = useState(false)
  const [note, setNote] = useState('')
  const [touched, setTouched] = useState(false)
  const [step, setStep] = useState<'form' | 'contract'>('form')
  const [shopSignature, setShopSignature] = useState<string | null>(null)
  const [contractAgreed, setContractAgreed] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const kgNum = Number(kg)
  // Giá thu mua cố định theo bài chiến dịch của CapNong
  const price = Number(c.rescuePricePerKg ?? 0)
  const estimate = kgNum > 0 ? kgNum * price * FARMER_KEEP_RATE : 0
  // Kêu gọi bổ sung: giới hạn số kg còn thiếu; ngày giao dự kiến đã qua thì tính từ ngày mai
  const topUpMax = Number(c.topUpRemainingKg ?? 0)
  const tomorrow = localIsoDate(new Date(Date.now() + 86400e3))
  const baseDelivery = c.deliveryDate ? c.deliveryDate.slice(0, 10) : null
  const deliveryDate = topUp && (!baseDelivery || baseDelivery < tomorrow) ? tomorrow : baseDelivery

  // Ngày thu hoạch phải trước ngày bắt đầu mở điểm tập kết (chiến dịch cũ chưa có ngày bắt đầu: không sau ngày chốt)
  // Mốc tính bảo quản = ngày kết thúc mở điểm tập kết (lô bổ sung thu hoạch sau mốc đó thì tính từ ngày thu hoạch)
  const cutoffDate = localIsoDate(new Date(c.cutoffAt))
  const startDate = c.startDate ? c.startDate.slice(0, 10) : null
  const endDate = c.endDate ? c.endDate.slice(0, 10) : null
  const harvestMax = topUp ? addDays(today, 2) : startDate ? addDays(startDate, -1) : cutoffDate
  const baseAnchor = endDate ?? cutoffDate
  const anchor = harvestDate && harvestDate > baseAnchor ? harvestDate : baseAnchor
  const freshUntil = (t: ShelfLifeTier) => addDays(anchor, SHELF_MAX_DAYS[t])
  const errors = {
    kg: !(kgNum > 0) ? 'Nhập số kg lớn hơn 0' : topUp && kgNum > topUpMax ? `Chiến dịch chỉ còn cần bổ sung ${formatKg(topUpMax)}` : null,
    harvest: topUp
      ? null
      : !harvestDate
        ? 'Chọn ngày thu hoạch'
        : harvestDate > harvestMax
          ? startDate ? `Ngày thu hoạch phải trước ngày bắt đầu mở điểm tập kết ${fmtDate(startDate)}` : `Ngày thu hoạch không được sau ngày chốt ${fmtDate(harvestMax)}`
          : null,
    images: images.length === 0 ? 'Thêm ít nhất 1 ảnh lô hàng' : null,
    shelf: !shelf
      ? 'Chọn thời gian bảo quản'
      : !topUp && deliveryDate && deliveryDate > freshUntil(shelf)
        ? `${shelfLabel(shelf)} chỉ giữ tươi tới ${fmtDate(freshUntil(shelf))}, nhưng ngày giao là ${fmtDate(deliveryDate)}. Chọn độ bền dài hơn.`
        : null,
    commit: !committed ? 'Bạn cần tick cam kết' : null,
  }
  const valid = Object.values(errors).every((e) => !e)

  const submit = useMutation({
    mutationFn: () =>
      campaignService.registerFarm(c.campaignId, {
        surplusVolumeKg: kgNum,
        harvestDate: topUp ? today : harvestDate,
        productImageUrls: images,
        shelfLifeTier: (shelf ?? 'DAYS_3_4') as ShelfLifeTier,
        priceCommitted: committed,
        note: note.trim() || undefined,
        shopSignature: shopSignature ?? undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['shop-campaigns'] })
      onDone()
    },
  })

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return
    setUploading(true)
    try {
      const room = 5 - images.length
      for (const f of Array.from(files).slice(0, room)) {
        const res = await uploadService.uploadImage(f, 'campaigns')
        const url = res.result?.url
        if (url) setImages((prev) => [...prev, url].slice(0, 5))
      }
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const err = (k: keyof typeof errors) =>
    touched && errors[k] ? <p className="mt-1 text-xs font-semibold text-[#b3261e]">{errors[k]}</p> : null

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  // Render ra body để phủ cả thanh header của Kênh Nhà Vườn
  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="dk-title">
      <div className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <header className="flex items-start justify-between gap-4 border-b border-[#eef2ea] px-6 py-4">
          <div className="min-w-0 flex-1">
            {topUp ? (
              <p className="inline-flex items-center gap-1.5 rounded-full bg-[#fdecea] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#b3261e]">
                <Clock size={12} /> Bổ sung hàng gấp trong ngày · Thiếu {formatKg(topUpMax)}
              </p>
            ) : (
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#4a7c2f]">Đăng ký góp hàng</p>
            )}
            <h4 id="dk-title" className="mt-1 text-lg font-black leading-snug text-[#1c2216] sm:text-xl">{c.title}</h4>
            <SiteLocation c={c} />
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="rounded-full p-2 text-[#5d6657] hover:bg-[#f4f7f1]">
            <X size={18} />
          </button>
        </header>

        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault()
            if (step === 'form') {
              setTouched(true)
              if (!valid) return
              setStep('contract')
              return
            }
            if (!shopSignature || !contractAgreed) return
            submit.mutate()
          }}
        >
          {step === 'contract' ? (
            <>
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5 text-xs text-[#2c3428]">
                <div className="rounded-2xl border border-[#e4ede0] bg-[#f6faf2] p-4">
                  <p className="flex items-center gap-1.5 text-sm font-black text-[#326318]">
                    <FileSignature size={16} /> BIÊN BẢN CAM KẾT CUNG ỨNG NÔNG SẢN (BÊN B)
                  </p>
                  <p className="mt-1 text-[11.5px] text-[#5d6657]">
                    Kiểm tra thông tin lô hàng, đọc điều khoản chất lượng đầu vào và ký điện tử để hoàn tất đăng ký góp hàng.
                  </p>
                </div>

                <div className="grid gap-3 rounded-2xl border border-[#e4ede0] bg-[#fbfdf9] p-4 sm:grid-cols-2">
                  <div>
                    <p className="font-bold text-[#326318]">THÔNG TIN LÔ HÀNG ĐĂNG KÝ</p>
                    <p className="mt-1">Chiến dịch: <b>{c.title}</b></p>
                    <p>Nông sản: <b>{c.productName || c.title}</b></p>
                    <p>Số lượng đăng ký: <b>{formatKg(kgNum)}</b></p>
                    <p>Ngày thu hoạch: <b>{fmtDate(topUp ? today : harvestDate)}</b></p>
                    <p>Bảo quản: <b>{shelf ? shelfLabel(shelf) : '—'}</b></p>
                  </div>
                  <div>
                    <p className="font-bold text-[#326318]">ĐIỂM TẬP KẾT & TÀI CHÍNH</p>
                    <p className="mt-1">Điểm tập kết: <b>{c.collectionSiteName || '—'}</b></p>
                    <p>Địa chỉ: {c.collectionSiteAddress || '—'}</p>
                    <p>Ngày mở điểm tập kết: <b>{fmtDate(startDate ?? deliveryDate)}</b></p>
                    <p>Giá thu mua cố định: <b>{formatVnd(price)}/kg</b></p>
                    <p>Tạm tính thực nhận (70%): <b className="text-[#326318]">{formatVnd(estimate)}</b></p>
                  </div>
                </div>

                <div className="space-y-2 rounded-2xl border border-[#e4ede0] bg-white p-4 leading-relaxed">
                  <p className="text-xs font-black text-[#1c2216]">Điều kiện kiểm tra chất lượng đầu vào & Nghiệm thu:</p>
                  <ul className="list-disc space-y-1.5 pl-4 text-[11.5px] text-[#4c5746]">
                    <li><b>Nguồn gốc & An toàn:</b> Giao đúng chủng loại và vườn đã đăng ký; đảm bảo hết thời gian cách ly phân bón, thuốc BVTV; không lẫn đất đá, tạp chất hay mùi hóa chất.</li>
                    <li><b>Độ chín & Bảo quản:</b> Đạt độ chín thương mại phù hợp với gói bảo quản đã chọn (<b>{shelf ? shelfLabel(shelf) : 'tiêu chuẩn'}</b>), không quá non hoặc chín nhũn, héo úa.</li>
                    <li><b>Cảm quan & Dung sai dập nát:</b> Tuyệt đối không lẫn hàng dập nát chảy nước, thối nhũn, nấm mốc hoặc sâu đục. Khuyết tật nhẹ ngoài vỏ tối đa <b>3%–5%</b> trọng lượng lô.</li>
                    <li><b>Đóng gói & Thanh toán:</b> Đóng sọt nhựa/thùng thoáng khí, không chất đè gây dập. Tại điểm tập kết, CapNong cân thực tế và tách phần hư hỏng; chỉ thanh toán trên sản lượng đạt chuẩn × giá thu mua × 70%.</li>
                  </ul>
                </div>

                <div className="rounded-2xl border border-[#e4ede0] bg-[#fbfdf9] p-4">
                  <SignaturePad
                    label="Chữ ký điện tử Bên B (Nhà vườn)"
                    hint="Ký tay vào khung dưới đây để xác nhận cam kết giao hàng đạt chuẩn"
                    value={shopSignature}
                    onChange={setShopSignature}
                    height={120}
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-2 text-xs font-semibold text-[#1c2216]">
                  <input
                    type="checkbox"
                    checked={contractAgreed}
                    onChange={(e) => setContractAgreed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#326318]"
                  />
                  <span>Tôi đã đọc toàn bộ hợp đồng, đồng ý với điều kiện kiểm tra chất lượng đầu vào và ký điện tử xác nhận.</span>
                </label>

                {submit.isError && (
                  <p className="rounded-xl bg-[#fdecea] px-4 py-3 text-sm font-semibold text-[#b3261e]">
                    {getErrorMessage(submit.error, 'Chưa gửi được đăng ký, bạn thử lại nhé.')}
                  </p>
                )}
              </div>

              <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#eef2ea] bg-white px-6 py-4">
                <button
                  type="button"
                  onClick={() => setStep('form')}
                  disabled={submit.isPending}
                  className="rounded-full border border-gray-200 bg-white px-4 py-2.5 text-xs font-bold text-gray-700 hover:bg-gray-50"
                >
                  Quay lại sửa
                </button>
                <button
                  type="submit"
                  disabled={!shopSignature || !contractAgreed || submit.isPending}
                  className={`inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full px-6 py-3 text-sm font-extrabold text-white shadow-md transition disabled:cursor-not-allowed disabled:opacity-45 ${topUp ? 'bg-[#b3261e] hover:bg-[#8c1d18]' : 'bg-[#326318] hover:bg-[#244a10]'}`}
                >
                  {submit.isPending ? <Loader2 size={16} className="animate-spin" /> : <FileSignature size={16} />}
                  {topUp ? 'Ký hợp đồng & Gửi bổ sung gấp' : 'Ký hợp đồng & Gửi đăng ký'}
                </button>
              </footer>
            </>
          ) : (
            <>
              <div className="min-h-0 flex-1 space-y-7 overflow-y-auto px-6 py-5">
                {topUp && (
                  <div className="rounded-2xl border border-[#f6d9d5] bg-[#fff7f5] px-4 py-3 text-sm text-[#7a1d16]">
                    <p className="font-bold">Chiến dịch đang thiếu {formatKg(topUpMax)} tại điểm tập kết hôm nay ({fmtDate(today)}).</p>
                    <p className="mt-1 text-xs leading-relaxed">
                      Bạn không cần chọn ngày thu hoạch — chỉ cần nhập số kg có thể gom giao gấp trong ngày và gửi ảnh lô hàng. Admin sẽ duyệt ngay để bạn chở ra điểm tập kết.
                    </p>
                  </div>
                )}

                {/* 1. Số lượng */}
                <Step n={1} title={topUp ? 'Bạn có thể gom bao nhiêu kg hôm nay?' : 'Số lượng & ngày thu hoạch'} icon={CalendarClock}>
                  {topUp ? (
                    <div className="space-y-3">
                      <label className="block text-xs font-bold text-[#1c2216]">
                        Số kg có thể gom giao trong ngày (tối đa {formatKg(topUpMax)})
                        <div className="relative mt-1.5">
                          <input
                            type="number"
                            min={1}
                            max={topUpMax > 0 ? topUpMax : undefined}
                            step="any"
                            inputMode="decimal"
                            value={kg}
                            onChange={(e) => setKg(e.target.value)}
                            placeholder={`Ví dụ: ${Math.min(100, topUpMax)}`}
                            className="w-full rounded-xl border border-[#dfe6d8] bg-[#fbfcf9] px-3 py-2.5 pr-10 text-sm font-bold"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#7e8779]">kg</span>
                        </div>
                        {err('kg')}
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {[50, 100, 200].filter((x) => x > 0 && x < topUpMax).map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setKg(String(preset))}
                            className={`rounded-full border px-3 py-1 text-xs font-bold transition ${Number(kg) === preset ? 'border-[#326318] bg-[#eef6e7] text-[#326318]' : 'border-[#dfe6d8] bg-white text-[#5d6657] hover:border-[#326318]'}`}
                          >
                            {preset} kg
                          </button>
                        ))}
                        {topUpMax > 0 && (
                          <button
                            type="button"
                            onClick={() => setKg(String(topUpMax))}
                            className={`rounded-full border px-3 py-1 text-xs font-bold transition ${Number(kg) === topUpMax ? 'border-[#b3261e] bg-[#fdecea] text-[#b3261e]' : 'border-[#f2c6c2] bg-[#fff7f5] text-[#b3261e] hover:border-[#b3261e]'}`}
                          >
                            Gom đủ phần thiếu ({formatKg(topUpMax)})
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="text-xs font-bold text-[#1c2216]">
                          Số kg dư có thể góp
                          <div className="relative mt-1.5">
                            <input
                              type="number"
                              min={1}
                              step="any"
                              inputMode="decimal"
                              value={kg}
                              onChange={(e) => setKg(e.target.value)}
                              className="w-full rounded-xl border border-[#dfe6d8] bg-[#fbfcf9] px-3 py-2.5 pr-10 text-sm font-medium"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#7e8779]">kg</span>
                          </div>
                          {err('kg')}
                        </label>
                        <label className="text-xs font-bold text-[#1c2216]">
                          Ngày thu hoạch dự kiến
                          <input
                            type="date"
                            max={harvestMax}
                            value={harvestDate}
                            onChange={(e) => setHarvestDate(e.target.value)}
                            className="mt-1.5 w-full rounded-xl border border-[#dfe6d8] bg-[#fbfcf9] px-3 py-2.5 text-sm font-medium"
                          />
                          <span className="mt-1 block text-[11px] font-medium text-[#7e8779]">
                            Chậm nhất {fmtDate(harvestMax)}{startDate ? ` (trước ngày bắt đầu mở điểm tập kết ${fmtDate(startDate)})` : ' (ngày chốt)'}
                          </span>
                          {err('harvest')}
                        </label>
                      </div>

                      {/* Mốc thời gian để shop chọn ngày thu hoạch phù hợp */}
                      <ol className="mt-4 grid gap-x-2 gap-y-3 rounded-2xl border border-[#e3ecd9] bg-[#f6faf2] p-3.5 text-xs sm:grid-cols-2">
                        <li className="flex gap-2">
                          <CalendarClock size={15} className="mt-0.5 shrink-0 text-[#4a7c2f]" />
                          <span>
                            <span className="block font-bold text-[#1c2216]">Hạn đăng ký</span>
                            <span className="text-[#5d6657]">{fmtDate(c.farmCutoffAt ?? c.cutoffAt)}</span>
                          </span>
                        </li>
                        {(startDate || endDate) && (
                          <li className="flex gap-2">
                            <CalendarClock size={15} className="mt-0.5 shrink-0 text-[#4a7c2f]" />
                            <span>
                              <span className="block font-bold text-[#1c2216]">Mở điểm tập kết</span>
                              <span className="text-[#5d6657]">
                                {startDate && `Từ ${fmtDate(startDate)}`}{startDate && endDate ? ' ' : ''}{endDate && `đến ${fmtDate(endDate)}`}
                              </span>
                            </span>
                          </li>
                        )}
                        <li className="flex gap-2">
                          <MapPin size={15} className="mt-0.5 shrink-0 text-[#4a7c2f]" />
                          <span>
                            <span className="block font-bold text-[#1c2216]">Mang hàng tới điểm tập kết</span>
                            <span className="text-[#5d6657]">
                              Sau khi được duyệt, {deliveryDate ? `chậm nhất trước ngày ${fmtDate(deliveryDate)}` : 'CapNong sẽ hẹn ngày'}
                            </span>
                          </span>
                        </li>
                        <li className="flex gap-2">
                          <Package size={15} className="mt-0.5 shrink-0 text-[#4a7c2f]" />
                          <span>
                            <span className="block font-bold text-[#1c2216]">Giao tới người mua</span>
                            <span className="text-[#5d6657]">{deliveryDate ? `Dự kiến ${fmtDate(deliveryDate)}` : 'Sẽ thông báo sau'}</span>
                          </span>
                        </li>
                      </ol>
                      <p className="mt-2 text-[11px] leading-relaxed text-[#7e8779]">
                        {startDate ? `Ngày thu hoạch phải trước ngày bắt đầu mở điểm tập kết ${fmtDate(startDate)}` : `Ngày thu hoạch không được sau ngày chốt ${fmtDate(cutoffDate)}`}. Độ bền ở bước 3 tính từ ngày kết thúc mở điểm tập kết{endDate ? ` ${fmtDate(endDate)}` : ''}, và hàng phải còn tươi
                        tới ngày giao{deliveryDate ? ` ${fmtDate(deliveryDate)}` : ''}.
                      </p>
                    </>
                  )}
                </Step>

                {/* 2. Ảnh */}
                <Step n={2} title="Ảnh minh hoạ lô hàng" icon={Camera} hint="1 – 5 ảnh chụp thật tại vườn giúp CapNong duyệt nhanh hơn.">
                  <div className="flex flex-wrap gap-3">
                    {images.map((url) => (
                      <div key={url} className="relative h-24 w-24 overflow-hidden rounded-2xl border border-[#dfe6d8]">
                        <img src={url} alt="" className="h-full w-full object-cover" />
                        <button
                          type="button"
                          aria-label="Xoá ảnh"
                          onClick={() => setImages((prev) => prev.filter((u) => u !== url))}
                          className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                    {images.length < 5 && (
                      <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        disabled={uploading}
                        className="flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-[#c7d6bd] text-[11px] font-bold text-[#4a7c2f] hover:bg-[#f4f7f1]"
                      >
                        {uploading ? <Loader2 size={20} className="animate-spin" /> : <ImagePlus size={20} />}
                        {uploading ? 'Đang tải' : 'Thêm ảnh'}
                      </button>
                    )}
                    <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => onFiles(e.target.files)} />
                  </div>
                  {err('images')}
                </Step>

                {/* 3. Bảo quản */}
                <Step
                  n={3}
                  title={topUp ? 'Độ tươi của hàng bổ sung' : 'Độ bền sau ngày kết thúc mở điểm tập kết'}
                  icon={Clock}
                  hint={topUp ? 'Mặc định giữ tươi 3–4 ngày; chọn lại nếu hàng của bạn giữ tươi ngắn hoặc dài hơn.' : `Kết thúc mở điểm tập kết ${fmtDate(baseAnchor)}: tính từ ngày đó, hàng của bạn còn tươi thêm bao nhiêu ngày?`}
                >
                  <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Thời gian bảo quản">
                    {SHELF_LIFE.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        role="radio"
                        aria-checked={shelf === s.id}
                        onClick={() => setShelf(s.id)}
                        className={`rounded-2xl border p-3.5 text-left transition ${shelf === s.id ? 'border-[#326318] bg-[#f4f7f1] ring-2 ring-[#326318]/25' : 'border-[#dfe6d8] hover:border-[#9ed67d]'}`}
                      >
                        <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-extrabold ${s.tone}`}>{s.label}</span>
                        {!topUp && (
                          <span className="mt-2 block text-sm font-bold text-[#1c2216]">
                            Tươi tới {fmtDay(addDays(anchor, s.min))} – {fmtDate(addDays(anchor, s.max))}
                          </span>
                        )}
                        {!topUp && deliveryDate && deliveryDate > addDays(anchor, s.max) && (
                          <span className="mt-1 block text-[11px] font-bold text-[#b3261e]">Không kịp ngày giao {fmtDate(deliveryDate)}</span>
                        )}
                        <span className="mt-1 block text-xs leading-snug text-[#5d6657]">{s.hint}</span>
                      </button>
                    ))}
                  </div>
                  {!topUp && shelf === 'DAYS_2_3' && (startDate || endDate) && (
                    <p className="mt-3 rounded-xl border border-[#f5c6c3] bg-[#fdecea] px-3.5 py-2.5 text-xs leading-relaxed text-[#8a1c16]">
                      <b>Lưu ý mang hàng sớm cho nhóm 2–3 ngày (Gấp):</b> Sau khi được duyệt, bạn cần mang hàng tới điểm tập kết vào{' '}
                      <b>ngày {fmtDate(startDate && endDate && startDate < endDate ? startDate : endDate ? addDays(endDate, -1) : startDate)}</b>
                      {endDate ? ` (sớm hơn ngày kết thúc tập kết ${fmtDate(endDate)})` : ''} để xe đợt 1 chạy giao ngay, tránh hư hỏng.
                    </p>
                  )}
                  {err('shelf')}
                </Step>

                {/* 4. Giá & cam kết */}
                <Step n={4} title="Giá thu mua & cam kết" icon={HandCoins}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl border border-[#dfe6d8] bg-white p-3.5 text-xs text-[#5d6657]">
                      <p className="flex items-center gap-1.5 font-bold text-[#1c2216]"><Lock size={13} className="text-[#4a7c2f]" /> Giá thu mua cố định</p>
                      <p className="mt-1 text-xl font-black text-[#1c2216]">{formatVnd(price)}<span className="text-sm font-bold text-[#7e8779]">/kg</span></p>
                      <p className="mt-1">Theo bài đăng chiến dịch của CapNong.</p>
                    </div>
                    <div className="rounded-2xl bg-[#f4f7f1] p-3.5 text-xs text-[#5d6657]">
                      <p>Tạm tính bạn nhận (sau phí 30%)</p>
                      <p className="mt-1 text-xl font-black text-[#326318]">{formatVnd(estimate)}</p>
                      <p className="mt-1">Tính theo số kg cân đạt chuẩn tại điểm gom × giá thu mua.</p>
                    </div>
                  </div>

                  <label className={`mt-4 flex cursor-pointer gap-3 rounded-2xl border p-4 ${committed ? 'border-[#326318] bg-[#f4f7f1]' : 'border-[#dfe6d8]'}`}>
                    <input type="checkbox" checked={committed} onChange={(e) => setCommitted(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#326318]" />
                    <span className="text-sm leading-relaxed text-[#1c2216]">
                      <strong>Tôi cam kết</strong> bán đúng giá thu mua của chiến dịch, giao đủ số kg đã khai và đúng chất lượng như ảnh, mang hàng tới điểm gom đúng hẹn. Hàng không đạt
                      chuẩn khi cân kiểm sẽ không được tính tiền.
                    </span>
                  </label>
                  {err('commit')}

                  <label className="mt-4 block text-xs font-bold text-[#1c2216]">
                    {topUp ? 'Thời gian dự kiến mang tới điểm tập kết (tuỳ chọn)' : 'Ghi chú cho CapNong (tuỳ chọn)'}
                    <textarea
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      rows={2}
                      placeholder={topUp ? 'Vd: Chiều nay khoảng 14h mình chở ra điểm tập kết' : 'Vd: có thể tự chở hàng tới điểm gom, liên hệ sau 17h'}
                      className="mt-1.5 w-full rounded-xl border border-[#dfe6d8] bg-[#fbfcf9] px-3 py-2.5 text-sm font-medium"
                    />
                  </label>
                </Step>

                {submit.isError && (
                  <p className="rounded-xl bg-[#fdecea] px-4 py-3 text-sm font-semibold text-[#b3261e]">
                    {getErrorMessage(submit.error, 'Chưa gửi được đăng ký, bạn thử lại nhé.')}
                  </p>
                )}

              </div>

              <footer className="flex flex-col gap-3 border-t border-[#eef2ea] bg-white px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-0.5 text-xs leading-relaxed text-[#5d6657]">
                  {topUp ? (
                    <>
                      <p className="flex items-center gap-1.5 font-bold text-[#b3261e]">
                        <Clock size={14} className="shrink-0" /> Giao gấp trong hôm nay ({fmtDate(today)})
                      </p>
                      <p>Admin sẽ duyệt ngay khi nhận được đăng ký bổ sung.</p>
                    </>
                  ) : (
                    <>
                      <p className="flex items-center gap-1.5 font-bold text-[#1c2216]">
                        <CalendarClock size={14} className="shrink-0 text-[#4a7c2f]" /> Hạn góp hàng: {fmtDate(c.farmCutoffAt ?? c.cutoffAt)}
                      </p>
                      <p>CapNong sẽ duyệt lô hàng trước {fmtDate(c.cutoffAt)}.</p>
                    </>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={submit.isPending || uploading}
                  className={`inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full px-6 py-3 text-sm font-extrabold text-white shadow-md transition disabled:opacity-60 ${topUp ? 'bg-[#b3261e] hover:bg-[#8c1d18]' : 'bg-[#326318] hover:bg-[#244a10]'}`}
                >
                  <FileSignature size={16} />
                  Tiếp tục: Xem & Ký hợp đồng
                </button>
              </footer>
            </>
          )}
        </form>
      </div>
    </div>,
    document.body,
  )
}

/* ─────────────────────────── Đăng ký của tôi ─────────────────────────── */

/* ─────────────────────────── Điểm tập kết: chỉ đường + bản đồ ─────────────────────────── */

function SiteLocation({ c, label = 'Mang hàng tới', compact }: { c: CampaignResponse; label?: string; compact?: boolean }) {
  const [showMap, setShowMap] = useState(false)
  const hasCoord = c.collectionSiteLatitude != null && c.collectionSiteLongitude != null
  const q = hasCoord ? `${c.collectionSiteLatitude},${c.collectionSiteLongitude}` : (c.collectionSiteAddress ?? '')
  return (
    <div className={`${compact ? '' : 'mt-3 '}overflow-hidden rounded-2xl border border-[#e3ecd9] bg-[#f6faf2]`}>
      <div className="flex items-start gap-3 px-4 py-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[#4a7c2f] shadow-sm">
          <MapPin size={16} />
        </span>
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#7e8779]">{label}</p>
          <p className="text-sm font-bold text-[#1c2216]">{c.collectionSiteName || 'Điểm gom sẽ được thông báo'}</p>
          {c.collectionSiteAddress && <p className="text-xs leading-relaxed text-[#5d6657]">{c.collectionSiteAddress}</p>}
          {q && (
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowMap((v) => !v)}
                aria-expanded={showMap}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-[#2b5619] shadow-sm ring-1 ring-[#d6e6c8] hover:bg-[#eef6e7]"
              >
                <MapPin size={13} /> {showMap ? 'Ẩn bản đồ' : 'Xem bản đồ'}
              </button>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#4a7c2f] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#2b5619]"
              >
                <Navigation size={13} /> Chỉ đường
              </a>
            </div>
          )}
        </div>
      </div>
      {showMap && q && (
        <iframe
          title="Bản đồ điểm tập kết"
          src={`https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=16&hl=vi&output=embed`}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="block h-56 w-full border-0 sm:h-64"
        />
      )}
    </div>
  )
}

function RegistrationRow({ r }: { r: FarmRegistrationResponse }) {
  const [signing, setSigning] = useState(false)
  const steps = [
    { label: 'Gửi đăng ký', done: true },
    { label: 'Được duyệt', done: r.status === 'APPROVED' },
    { label: 'Cân tại điểm gom', done: !!r.intakeAt },
    { label: 'Nhận tiền', done: !!r.paidOutAt },
  ]
  return (
    <article className="flex flex-col gap-4 rounded-3xl border border-[#e4ede0] bg-white p-5 shadow-sm md:flex-row">
      <div className="h-28 w-full shrink-0 overflow-hidden rounded-2xl bg-[#f4f7f1] md:w-36">
        {r.productImageUrls?.[0] ? (
          <img src={r.productImageUrls[0]} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-[#9db58e]"><Package size={28} /></div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold text-[#7e8779]">{r.campaignTitle}</p>
            <h4 className="text-base font-black text-[#1c2216]">{r.productName || 'Lô hàng'}</h4>
          </div>
          <StatusChip status={r.status} />
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-4">
          <Mini label="Số kg khai" value={formatKg(r.surplusVolumeKg)} />
          <Mini label="Thu hoạch" value={fmtDate(r.harvestDate)} />
          <Mini label="Bảo quản" value={shelfLabel(r.shelfLifeTier)} />
          <Mini
            label="Giá thu mua"
            value={r.effectivePricePerKg != null ? `${formatVnd(r.effectivePricePerKg)}/kg` : '—'}
          />
          {r.allocatedVolumeKg != null && <Mini label="Được phân bổ" value={formatKg(r.allocatedVolumeKg)} />}
          {r.receivedWeightKg != null && (
            <Mini label="Cân thực tế" value={`${formatKg(r.receivedWeightKg)}${r.qualityPassed === false ? ' · không đạt' : ''}`} />
          )}
          {r.intakeAt != null && r.countedWeightKg != null && <Mini label="Kg được tính tiền" value={formatKg(r.countedWeightKg)} />}
          {r.payoutAmount == null && r.estimatedPayoutAmount != null && <Mini label="Tiền dự tính" value={`${formatVnd(r.estimatedPayoutAmount)} · nhận khi hoàn thành`} />}
          {r.payoutAmount != null && <Mini label="Đã nhận" value={formatVnd(r.payoutAmount)} />}
          <Mini label="Điểm gom" value={r.collectionSiteName || '—'} />
        </dl>
        {r.shelfLifeTier === 'DAYS_2_3' && r.status !== 'REJECTED' && r.status !== 'CANCELLED' && r.intakeAt == null && (
          <p className="mt-3 rounded-xl border border-[#f5c6c3] bg-[#fdecea] px-3 py-2 text-xs font-semibold text-[#8a1c16]">
            Hàng giữ tươi 2–3 ngày (Gấp): mang tới điểm tập kết vào ngày đầu mở điểm gom để xe đợt 1 giao sớm.
          </p>
        )}
        {r.reviewNote && <p className="mt-3 rounded-xl bg-[#f4f7f1] px-3 py-2 text-xs text-[#5d6657]">CapNong: {r.reviewNote}</p>}
        {r.status === 'AWAITING_SIGNATURE' && (
          <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <p className="font-bold">CapNong đã duyệt & ký Bên A — chờ bạn ký hợp đồng điện tử để chốt lô hàng.</p>
            <button
              type="button"
              onClick={() => setSigning(true)}
              className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-[#326318] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#254d12]"
            >
              <FileSignature size={14} /> Xem & Ký hợp đồng điện tử
            </button>
          </div>
        )}
        {(r.status === 'APPROVED' || r.status === 'PENDING' || r.status === 'AWAITING_SIGNATURE') && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void openFarmContractPdf(r)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#c8dac0] bg-[#f7faf4] px-3 py-1.5 text-xs font-bold text-[#326318] transition hover:bg-[#eaf3e4]"
            >
              <FileText size={13} />
              {r.status === 'PENDING' ? 'Xem cam kết cung ứng (PDF)' : 'Xem hợp đồng cung ứng (PDF)'}
            </button>
            <button
              type="button"
              onClick={() => void downloadFarmContractPdf(r)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#e4ede0] bg-white px-3 py-1.5 text-xs font-bold text-[#5d6657] transition hover:border-[#c8dac0] hover:text-[#1c2216]"
            >
              <Download size={13} />
              Tải PDF
            </button>
          </div>
        )}
        {r.status !== 'REJECTED' && r.status !== 'CANCELLED' && (
          <ol className="mt-4 flex items-center gap-2 text-[11px] font-bold">
            {steps.map((s, i) => (
              <li key={s.label} className="flex flex-1 items-center gap-2">
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${s.done ? 'bg-[#326318] text-white' : 'bg-[#e9efe4] text-[#7e8779]'}`}>
                  {s.done ? <CheckCircle2 size={12} /> : i + 1}
                </span>
                <span className={s.done ? 'text-[#326318]' : 'text-[#7e8779]'}>{s.label}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
      {signing && <FarmContractSignModal registration={r} onClose={() => setSigning(false)} />}
    </article>
  )
}

/* ─────────────────────────── Thành phần nhỏ ─────────────────────────── */

function Step({ n, title, icon: Icon, hint, children }: { n: number; title: string; icon: typeof Package; hint?: string; children: ReactNode }) {
  return (
    <section>
      <h5 className="flex items-center gap-2 text-sm font-black text-[#1c2216]">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#326318] text-[11px] text-white">{n}</span>
        <Icon size={16} className="text-[#4a7c2f]" />
        {title}
      </h5>
      {hint && <p className="ml-8 mt-0.5 text-xs text-[#7e8779]">{hint}</p>}
      <div className="mt-3 sm:ml-8">{children}</div>
    </section>
  )
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[#7e8779]">{label}</dt>
      <dd className="truncate font-bold text-[#1c2216]">{value}</dd>
    </div>
  )
}

function StatusChip({ status }: { status: FarmRegistrationResponse['status'] }) {
  const map = {
    PENDING: { t: 'Chờ duyệt', c: 'bg-[#fff3d6] text-[#8a5a00]', I: Clock },
    AWAITING_SIGNATURE: { t: 'Chờ ký hợp đồng', c: 'bg-amber-100 text-amber-900', I: FileText },
    APPROVED: { t: 'Đã duyệt', c: 'bg-[#e7f3de] text-[#2b5619]', I: CheckCircle2 },
    REJECTED: { t: 'Bị từ chối', c: 'bg-[#fdecea] text-[#b3261e]', I: XCircle },
    CANCELLED: { t: 'Chiến dịch đã huỷ', c: 'bg-gray-100 text-gray-600', I: XCircle },
  }[status]
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-extrabold ${map.c}`}>
      <map.I size={13} /> {map.t}
    </span>
  )
}

function Skeleton() {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {[0, 1].map((k) => (
        <div key={k} className="h-64 animate-pulse rounded-3xl bg-[#f1f4ed]" />
      ))}
    </div>
  )
}

function Empty({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center rounded-3xl border border-dashed border-[#d6dcce] bg-white px-6 py-14 text-center">
      <img src={logoIcon} alt="CapNong" className="h-14 w-14 object-contain" />
      <p className="mt-3 max-w-md text-sm text-[#5d6657]">{text}</p>
    </div>
  )
}
