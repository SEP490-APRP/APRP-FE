import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertCircle,
  Check,
  Clock,
  Loader2,
  Navigation,
  PackageCheck,
  Phone,
  Play,
  RefreshCw,
  Square,
  Truck,
  X,
  ZoomIn,
} from 'lucide-react'
import { ImagePreviewModal, type PreviewImageData } from '@/components/common/ImagePreviewModal'
import { CustomSelect } from '@/components/common/CustomSelect'
import { Client } from '@stomp/stompjs'
import SockJS from 'sockjs-client'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { loadGoogleMapsScript } from './GoogleMapTrackingModal'
import { adminHubTripService, shipperHubTripService } from '@/services/campaign.service'
import type { HubTripLocationEvent, HubTripTrackingResponse, HubTripTrackingStop } from '@/services/campaign.types'
import { getWebSocketUrl, TOKEN_KEY } from '@/services/api.config'
import { STORAGE_KEYS } from '@/utils'
import { formatEta } from '@/utils/eta'
import { formatHubName } from '@/features/campaign/preOrderStatus'
import { formatKg } from '@/features/campaign/utils'
import { getErrorMessage } from '@/utils'

interface RoutePoint {
  lat: number
  lng: number
}

export interface HubTripTrackingModalProps {
  tripId: number
  mode: 'admin' | 'shipper'
  onClose: () => void
  /** Callback dành cho Hub Admin bấm nhanh kiểm nhận hàng khi xe đã tới Hub */
  onGoToReceive?: () => void
  /** Callback cập nhật vị trí mới nhất về component cha (shipper check-in / arrive) */
  onPositionChange?: (lat: number, lng: number, isFake?: boolean) => void
}

const DEFAULT_LAT = 10.8515
const DEFAULT_LNG = 106.7719

function calculateBearing(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180
  const toDeg = (r: number) => (r * 180) / Math.PI
  const dLng = toRad(lng2 - lng1)
  const y = Math.sin(dLng) * Math.cos(toRad(lat2))
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLng)
  return (toDeg(Math.atan2(y, x)) + 360) % 360
}

function createDirectRoute(fromLat: number, fromLng: number, toLat: number, toLng: number, steps = 25): RoutePoint[] {
  const pts: RoutePoint[] = []
  for (let i = 0; i <= steps; i++) {
    const f = i / steps
    pts.push({ lat: fromLat + (toLat - fromLat) * f, lng: fromLng + (toLng - fromLng) * f })
  }
  return pts
}

async function fetchRouteWithRetry(fromLat: number, fromLng: number, toLat: number, toLng: number): Promise<RoutePoint[]> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), 3500)
      const url = `https://router.project-osrm.org/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`
      const res = await fetch(url, { signal: ctrl.signal })
      clearTimeout(timer)
      const data = await res.json()
      const coords = data?.routes?.[0]?.geometry?.coordinates
      if (Array.isArray(coords) && coords.length > 1) {
        return coords.map(([lng, lat]: [number, number]) => ({ lat, lng }))
      }
    } catch {
      // retry once, then direct fallback
    }
  }
  return createDirectRoute(fromLat, fromLng, toLat, toLng, 25)
}

/** Tìm chỉ số gần nhất theo hướng đơn điệu (monotonic) để tuyến không nhảy lùi khi đi qua giao lộ */
function findMonotonicClosestIndex(points: RoutePoint[], curLat: number, curLng: number, minIdx: number): number {
  if (!points.length) return 0
  const start = Math.max(0, Math.min(minIdx, points.length - 1))
  let bestIdx = start
  let bestDist = Infinity
  for (let i = start; i < points.length; i++) {
    const d = (points[i].lat - curLat) ** 2 + (points[i].lng - curLng) ** 2
    if (d < bestDist) {
      bestDist = d
      bestIdx = i
    }
  }
  return bestIdx
}

function truckSvg(heading: number): string {
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">
      <defs>
        <filter id="tshadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#000" flood-opacity="0.35"/>
        </filter>
      </defs>
      <circle cx="24" cy="24" r="21" fill="#326318" stroke="#ffffff" stroke-width="3" filter="url(#tshadow)"/>
      <g transform="rotate(${heading}, 24, 24)">
        <polygon points="24,5 29,12 19,12" fill="#ffea79"/>
        <g transform="translate(13, 15) scale(0.9)" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
          <rect x="1" y="4" width="13" height="10" rx="2"/>
          <path d="M14 8h4l3 3v3h-7z"/>
          <circle cx="5.5" cy="16.5" r="2"/>
          <circle cx="17.5" cy="16.5" r="2"/>
        </g>
      </g>
    </svg>
  `
}

function pinHtml(label: string, bg: string, ring = '#ffffff'): string {
  return `<div style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9999px;background:${bg};color:#fff;font-weight:800;font-size:12px;border:2.5px solid ${ring};box-shadow:0 3px 10px rgba(0,0,0,0.28);font-family:'Be Vietnam Pro',sans-serif">${label}</div>`
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  ACCEPTED: { label: 'Đã nhận lịch', cls: 'bg-[#ffea79] text-[#4a3f00]' },
  ARRIVED_AT_SITE: { label: 'Tại điểm tập kết', cls: 'bg-amber-100 text-amber-900' },
  IN_TRANSIT: { label: 'Đang chở ra Hub', cls: 'bg-blue-100 text-blue-900' },
  DELIVERED: { label: 'Đã tới Hub', cls: 'bg-emerald-100 text-emerald-900' },
  CANCELLED: { label: 'Đã huỷ', cls: 'bg-neutral-200 text-neutral-700' },
}

export const HubTripTrackingModal: React.FC<HubTripTrackingModalProps> = ({
  tripId,
  mode,
  onClose,
  onGoToReceive,
  onPositionChange,
}) => {
  const [data, setData] = useState<HubTripTrackingResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [wsError, setWsError] = useState<string | null>(null)
  const [useLeaflet, setUseLeaflet] = useState(false)
  const [mapReady, setMapReady] = useState(false)
  const [followTruck, setFollowTruck] = useState(true)

  // Live telemetry state
  const [truckPos, setTruckPos] = useState<RoutePoint | null>(null)
  const [tripStatus, setTripStatus] = useState<string>('IN_TRANSIT')
  const [activeStopIdx, setActiveStopIdx] = useState<number>(0)
  const [trackingActive, setTrackingActive] = useState<boolean>(true)
  const [gpsOff, setGpsOff] = useState<boolean>(false)
  const [distanceKm, setDistanceKm] = useState<number | null>(null)
  const [estimatedMinutes, setEstimatedMinutes] = useState<number | null>(null)
  const [lastUpdated, setLastUpdated] = useState<string | null>(null)

  // Shipper simulator state (when mode === 'shipper')
  const [simPlaying, setSimPlaying] = useState(false)
  const [simLegIdx, setSimLegIdx] = useState(0)
  const [realGpsActive, setRealGpsActive] = useState(false)
  const [gpsNotice, setGpsNotice] = useState<string | null>(null)
  const [previewPhoto, setPreviewPhoto] = useState<PreviewImageData | null>(null)
  const previewOpenRef = useRef(false)
  previewOpenRef.current = previewPhoto != null

  const mapContainerRef = useRef<HTMLDivElement>(null)
  const googleMapRef = useRef<any>(null)
  const googleMarkersRef = useRef<any[]>([])
  const leafletMapRef = useRef<L.Map | null>(null)
  const leafletMarkersRef = useRef<L.Marker[]>([])
  const markerRef = useRef<any>(null)
  const legPolylinesRef = useRef<any[]>([])
  const legRoutesRef = useRef<RoutePoint[][]>([])
  const lastTrimIdxRef = useRef<Record<number, number>>({})
  const stompRef = useRef<Client | null>(null)
  const animFrameRef = useRef<number | null>(null)
  const renderedPosRef = useRef<RoutePoint | null>(null)
  const bearingRef = useRef<number>(0)
  const followRef = useRef(true)
  const userDragRef = useRef(false)
  const lastPanRef = useRef(0)
  const simIdxRef = useRef(0)
  const dataRef = useRef<HubTripTrackingResponse | null>(null)
  const onPositionChangeRef = useRef(onPositionChange)
  const tripStateRef = useRef({ status: '', activeStopIndex: -99, trackingActive: true })
  const onCloseRef = useRef(onClose)
  const snapshotInFlightRef = useRef(false)
  const drawAllLegsRef = useRef<(curPos: RoutePoint | null) => void>(() => undefined)

  useEffect(() => {
    dataRef.current = data
  }, [data])

  useEffect(() => {
    onPositionChangeRef.current = onPositionChange
  }, [onPositionChange])

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    followRef.current = followTruck
  }, [followTruck])

  // Escape key & body scroll lock
  useEffect(() => {
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewOpenRef.current) return
        e.stopPropagation()
        onCloseRef.current()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [])

  // Reset position refs when tripId changes
  useEffect(() => {
    setTruckPos(null)
    renderedPosRef.current = null
    setData(null)
    setMapReady(false)
  }, [tripId])

  const loadSnapshot = useCallback(
    async (silent = false) => {
      if (silent && snapshotInFlightRef.current) return
      snapshotInFlightRef.current = true
      const keepMounted = silent && dataRef.current != null
      if (keepMounted) setRefreshing(true)
      else setLoading(true)
      setError(null)
      try {
        const res =
          mode === 'admin'
            ? await adminHubTripService.tracking(tripId)
            : await shipperHubTripService.tracking(tripId)
        setData(res)
        setTripStatus(res.status)
        setActiveStopIdx(res.activeStopIndex)
        setTrackingActive(res.trackingActive)
        setGpsOff(Boolean(res.gpsOff))
        setDistanceKm(res.distanceKm ?? null)
        setEstimatedMinutes(res.estimatedMinutes ?? null)
        setLastUpdated(res.locationUpdatedAt ?? null)
        tripStateRef.current = {
          status: res.status,
          activeStopIndex: res.activeStopIndex,
          trackingActive: res.trackingActive,
        }
        if (res.latitude != null && res.longitude != null) {
          const pt = { lat: Number(res.latitude), lng: Number(res.longitude) }
          setTruckPos(pt)
          renderedPosRef.current = pt
        }
        if (res.status === 'IN_TRANSIT' && res.activeStopIndex >= 0) {
          setSimLegIdx(res.activeStopIndex + 1)
        } else {
          setSimLegIdx(0)
        }
      } catch (e) {
        if (!keepMounted) {
          setError(getErrorMessage(e, 'Không tải được dữ liệu theo dõi chuyến xe.'))
        }
      } finally {
        snapshotInFlightRef.current = false
        setLoading(false)
        setRefreshing(false)
      }
    },
    [mode, tripId],
  )

  useEffect(() => {
    void loadSnapshot(false)
  }, [loadSnapshot])

  // Build ordered waypoints: [Site, Stop 0, Stop 1, ...]
  const waypoints = useMemo(() => {
    if (!data) return [] as { label: string; lat: number; lng: number; kind: 'site' | 'hub'; stop?: HubTripTrackingStop }[]
    const list: { label: string; lat: number; lng: number; kind: 'site' | 'hub'; stop?: HubTripTrackingStop }[] = []
    if (data.collectionSiteLatitude != null && data.collectionSiteLongitude != null) {
      list.push({
        label: data.collectionSiteName || 'Điểm tập kết',
        lat: Number(data.collectionSiteLatitude),
        lng: Number(data.collectionSiteLongitude),
        kind: 'site',
      })
    }
    for (const s of data.stops) {
      if (s.hubLatitude != null && s.hubLongitude != null) {
        list.push({
          label: s.masked ? s.hubName || 'Điểm trung gian' : formatHubName(s.hubName),
          lat: Number(s.hubLatitude),
          lng: Number(s.hubLongitude),
          kind: 'hub',
          stop: s,
        })
      }
    }
    return list
  }, [data])

  const waypointsRef = useRef(waypoints)
  waypointsRef.current = waypoints

  const waypointsCoordKey = useMemo(
    () => waypoints.map((w) => `${w.kind}:${w.lat.toFixed(6)},${w.lng.toFixed(6)}`).join('|'),
    [waypoints],
  )

  // Index of active leg inside `legRoutesRef`:
  // leg 0 = Site -> Stop 0 (when site exists), leg i = Stop (i-1) -> Stop i
  const activeLegIndex = useMemo(() => {
    if (!data || waypoints.length < 2) return -1
    if (tripStatus !== 'IN_TRANSIT') return -1
    const hasSite = waypoints[0]?.kind === 'site'
    if (activeStopIdx < 0) return -1
    if (hasSite) return activeStopIdx
    if (activeStopIdx === 0) return -1
    return activeStopIdx - 1
  }, [data, waypoints, tripStatus, activeStopIdx])

  // Fetch OSRM routes for all legs (stable theo toạ độ để không bị fetch lại khi nhận snapshot STOMP)
  useEffect(() => {
    const wps = waypointsRef.current
    if (wps.length < 2) return
    let cancelled = false
    ;(async () => {
      const legs: RoutePoint[][] = []
      for (let i = 0; i < wps.length - 1; i++) {
        const a = wps[i]
        const b = wps[i + 1]
        const pts = await fetchRouteWithRetry(a.lat, a.lng, b.lat, b.lng)
        if (cancelled) return
        legs.push(pts)
      }
      legRoutesRef.current = legs
      lastTrimIdxRef.current = {}
      if (mapReady) {
        drawAllLegsRef.current(renderedPosRef.current)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [waypointsCoordKey, mapReady])

  const drawAllLegs = useCallback(
    (curPos: RoutePoint | null) => {
      const legs = legRoutesRef.current
      if (!legs.length) return

      const applyPath = (idx: number, pts: RoutePoint[], strokeColor: string, opacity: number, dashed: boolean) => {
        const poly = legPolylinesRef.current[idx]
        if (!poly) return
        if (useLeaflet && leafletMapRef.current) {
          poly.setLatLngs(pts.map((p) => [p.lat, p.lng]))
          poly.setStyle({
            color: strokeColor,
            opacity,
            weight: dashed ? 4 : 6,
            dashArray: dashed ? '8 8' : undefined,
          })
        } else if (googleMapRef.current && window.google?.maps) {
          poly.setPath(pts)
          poly.setOptions({
            strokeColor,
            strokeOpacity: dashed ? 0 : opacity,
            strokeWeight: dashed ? 4 : 6,
            icons: dashed
              ? [
                  {
                    icon: {
                      path: 'M 0,-1 0,1',
                      strokeOpacity: opacity,
                      strokeColor,
                      scale: 3,
                    },
                    offset: '0',
                    repeat: '14px',
                  },
                ]
              : null,
          })
        }
      }

      legs.forEach((fullPts, idx) => {
        const destConfirmed = Boolean(waypointsRef.current[idx + 1]?.stop?.confirmed)
        if (tripStatus === 'DELIVERED' || destConfirmed || (activeLegIndex >= 0 && idx < activeLegIndex)) {
          // Chặng đã đi qua / đã hoàn thành -> mờ xám nét đứt
          applyPath(idx, fullPts, '#94a3b8', 0.5, true)
        } else if (idx === activeLegIndex) {
          // Chặng đang chạy -> cam đậm + cắt tuyến đơn điệu theo vị trí xe
          let displayPts = fullPts
          if (curPos) {
            const prevIdx = lastTrimIdxRef.current[idx] ?? 0
            const closest = findMonotonicClosestIndex(fullPts, curPos.lat, curPos.lng, prevIdx)
            lastTrimIdxRef.current[idx] = closest
            displayPts = [curPos, ...fullPts.slice(closest + 1)]
          }
          applyPath(idx, displayPts, '#EA580C', 0.95, false)
        } else {
          // Chặng sắp tới -> xanh lá thương hiệu nét đứt
          applyPath(idx, fullPts, '#326318', 0.8, true)
        }
      })
    },
    [activeLegIndex, tripStatus, useLeaflet],
  )
  drawAllLegsRef.current = drawAllLegs

  // Re-draw legs whenever activeLegIndex updates
  useEffect(() => {
    if (mapReady) {
      drawAllLegs(renderedPosRef.current)
    }
  }, [mapReady, activeLegIndex, drawAllLegs])

  // Initialize Map (Google Maps primary, Leaflet fallback)
  useEffect(() => {
    const wps = waypointsRef.current
    if (!data || !mapContainerRef.current) return
    let mounted = true
    const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''
    const prevGmFail = window.gm_authFailure

    const initLeaflet = () => {
      if (!mounted || !mapContainerRef.current) return
      setUseLeaflet(true)
      const centerLat = truckPos?.lat ?? wps[0]?.lat ?? DEFAULT_LAT
      const centerLng = truckPos?.lng ?? wps[0]?.lng ?? DEFAULT_LNG

      if (leafletMapRef.current) {
        leafletMapRef.current.remove()
        leafletMapRef.current = null
      }
      leafletMarkersRef.current = []
      const map = L.map(mapContainerRef.current, { zoomControl: true }).setView([centerLat, centerLng], 13)
      leafletMapRef.current = map

      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap',
        referrerPolicy: 'origin',
      }).addTo(map)

      map.on('dragstart', () => {
        userDragRef.current = true
        setFollowTruck(false)
      })
      map.on('dragend', () => {
        userDragRef.current = false
      })

      // Waypoint markers
      const boundsPts: L.LatLngTuple[] = []
      let hubPinNum = 0
      wps.forEach((wp) => {
        boundsPts.push([wp.lat, wp.lng])
        const isSite = wp.kind === 'site'
        if (!isSite) hubPinNum += 1
        const done = wp.stop?.confirmed
        const masked = wp.stop?.masked
        const bg = isSite ? '#d97706' : done ? '#10b981' : masked ? '#94a3b8' : '#326318'
        const label = isSite ? 'K' : done ? '✓' : String(hubPinNum)
        const icon = L.divIcon({
          html: pinHtml(label, bg),
          className: '',
          iconSize: [30, 30],
          iconAnchor: [15, 15],
        })
        const marker = L.marker([wp.lat, wp.lng], { icon }).addTo(map).bindTooltip(wp.label, { direction: 'top' })
        leafletMarkersRef.current.push(marker)
      })

      // Pre-create polylines for legs
      legPolylinesRef.current = []
      for (let i = 0; i < Math.max(0, wps.length - 1); i++) {
        const poly = L.polyline([], { color: '#326318', weight: 5, opacity: 0.8 }).addTo(map)
        legPolylinesRef.current.push(poly)
      }

      // Truck marker
      const tPos = renderedPosRef.current
      const truckIcon = L.divIcon({
        html: truckSvg(bearingRef.current),
        className: '',
        iconSize: [48, 48],
        iconAnchor: [24, 24],
      })
      const m = L.marker([tPos?.lat ?? centerLat, tPos?.lng ?? centerLng], { icon: truckIcon, zIndexOffset: 900 }).addTo(map)
      if (!tPos || !trackingActive) {
        m.setOpacity(0)
      }
      markerRef.current = m

      if (boundsPts.length >= 2) {
        map.fitBounds(boundsPts, { padding: [45, 45] })
      }
      setMapReady(true)
    }

    const initGoogle = async () => {
      if (!apiKey) {
        initLeaflet()
        return
      }
      window.gm_authFailure = () => {
        prevGmFail?.()
        if (googleMapRef.current && window.google?.maps?.event) {
          window.google.maps.event.clearInstanceListeners(googleMapRef.current)
        }
        googleMapRef.current = null
        googleMarkersRef.current = []
        if (mapContainerRef.current) {
          mapContainerRef.current.innerHTML = ''
        }
        initLeaflet()
      }
      try {
        await loadGoogleMapsScript(apiKey)
        if (!mounted || !mapContainerRef.current || !window.google?.maps) {
          initLeaflet()
          return
        }
        setUseLeaflet(false)
        const centerLat = truckPos?.lat ?? wps[0]?.lat ?? DEFAULT_LAT
        const centerLng = truckPos?.lng ?? wps[0]?.lng ?? DEFAULT_LNG
        const map = new window.google.maps.Map(mapContainerRef.current, {
          center: { lat: centerLat, lng: centerLng },
          zoom: 13,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
        })
        googleMapRef.current = map
        map.addListener('dragstart', () => {
          userDragRef.current = true
          setFollowTruck(false)
        })
        map.addListener('dragend', () => {
          userDragRef.current = false
        })

        const bounds = new window.google.maps.LatLngBounds()
        googleMarkersRef.current = []
        let hubPinNum = 0
        wps.forEach((wp) => {
          const pos = { lat: wp.lat, lng: wp.lng }
          bounds.extend(pos)
          const isSite = wp.kind === 'site'
          if (!isSite) hubPinNum += 1
          const done = wp.stop?.confirmed
          const masked = wp.stop?.masked
          const color = isSite ? '#d97706' : done ? '#10b981' : masked ? '#94a3b8' : '#326318'
          googleMarkersRef.current.push(
            new window.google.maps.Marker({
              position: pos,
              map,
              title: wp.label,
              label: { text: isSite ? 'K' : done ? '✓' : String(hubPinNum), color: '#fff', fontWeight: 'bold', fontSize: '12px' },
              icon: {
                path: window.google.maps.SymbolPath.CIRCLE,
                scale: 13,
                fillColor: color,
                fillOpacity: 1,
                strokeColor: '#ffffff',
                strokeWeight: 2.5,
              },
            }),
          )
        })

        legPolylinesRef.current = []
        for (let i = 0; i < Math.max(0, wps.length - 1); i++) {
          legPolylinesRef.current.push(
            new window.google.maps.Polyline({
              map,
              path: [],
              strokeColor: '#326318',
              strokeWeight: 5,
            }),
          )
        }

        const tPos = renderedPosRef.current
        const marker = new window.google.maps.Marker({
          position: tPos ?? { lat: centerLat, lng: centerLng },
          map: tPos && trackingActive ? map : null,
          icon: {
            url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(truckSvg(bearingRef.current)),
            scaledSize: new window.google.maps.Size(48, 48),
            anchor: new window.google.maps.Point(24, 24),
          },
          zIndex: 999,
        })
        markerRef.current = marker

        if (wps.length >= 2) {
          map.fitBounds(bounds, 50)
        }
        setMapReady(true)
      } catch {
        initLeaflet()
      }
    }

    void initGoogle()

    return () => {
      mounted = false
      setMapReady(false)
      window.gm_authFailure = prevGmFail
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current)
      if (leafletMapRef.current) {
        leafletMapRef.current.remove()
        leafletMapRef.current = null
      }
      leafletMarkersRef.current = []
      googleMarkersRef.current.forEach((m) => m.setMap?.(null))
      googleMarkersRef.current = []
      legPolylinesRef.current.forEach((p) => p?.setMap?.(null))
      legPolylinesRef.current = []
      if (markerRef.current?.setMap) markerRef.current.setMap(null)
      markerRef.current = null
      if (googleMapRef.current && window.google?.maps?.event) {
        window.google.maps.event.clearInstanceListeners(googleMapRef.current)
      }
      googleMapRef.current = null
    }
  }, [data?.tripId, waypointsCoordKey])

  // Cập nhật icon trạng thái ghim điểm dừng (✓) khi nhận snapshot mới qua STOMP
  useEffect(() => {
    if (!mapReady) return
    let hubPinNum = 0
    waypoints.forEach((wp, i) => {
      const isSite = wp.kind === 'site'
      if (!isSite) hubPinNum += 1
      const done = wp.stop?.confirmed
      const masked = wp.stop?.masked
      const color = isSite ? '#d97706' : done ? '#10b981' : masked ? '#94a3b8' : '#326318'
      const labelText = isSite ? 'K' : done ? '✓' : String(hubPinNum)
      if (useLeaflet) {
        const m = leafletMarkersRef.current[i]
        if (m) {
          m.setIcon(
            L.divIcon({
              html: pinHtml(labelText, color),
              className: '',
              iconSize: [30, 30],
              iconAnchor: [15, 15],
            }),
          )
        }
      } else {
        const gm = googleMarkersRef.current[i]
        if (gm && window.google?.maps) {
          gm.setLabel({ text: labelText, color: '#fff', fontWeight: 'bold', fontSize: '12px' })
          gm.setIcon({
            path: window.google.maps.SymbolPath.CIRCLE,
            scale: 13,
            fillColor: color,
            fillOpacity: 1,
            strokeColor: '#ffffff',
            strokeWeight: 2.5,
          })
        }
      }
    })
  }, [waypoints, mapReady, useLeaflet])

  // Smooth marker animation (60fps, 1200ms) + route trimming per frame
  const animateMarkerTo = useCallback(
    (targetLat: number, targetLng: number, active: boolean) => {
      if (!markerRef.current || !mapReady) return
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current)
        animFrameRef.current = null
      }

      if (!active) {
        if (useLeaflet) markerRef.current.setOpacity(0)
        else markerRef.current.setMap(null)
        return
      }
      if (useLeaflet) markerRef.current.setOpacity(1)
      else if (googleMapRef.current) markerRef.current.setMap(googleMapRef.current)

      const start = renderedPosRef.current ?? { lat: targetLat, lng: targetLng }
      const newBearing =
        Math.abs(targetLat - start.lat) + Math.abs(targetLng - start.lng) > 0.00002
          ? calculateBearing(start.lat, start.lng, targetLat, targetLng)
          : bearingRef.current

      if (Math.abs(newBearing - bearingRef.current) > 10) {
        bearingRef.current = newBearing
        if (useLeaflet) {
          markerRef.current.setIcon(
            L.divIcon({
              html: truckSvg(newBearing),
              className: '',
              iconSize: [48, 48],
              iconAnchor: [24, 24],
            }),
          )
        } else if (window.google?.maps) {
          markerRef.current.setIcon({
            url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(truckSvg(newBearing)),
            scaledSize: new window.google.maps.Size(48, 48),
            anchor: new window.google.maps.Point(24, 24),
          })
        }
      }

      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current)
      const duration = 1200
      const startTime = performance.now()

      const tick = (now: number) => {
        const elapsed = Math.min(1, (now - startTime) / duration)
        const ease = 0.5 - Math.cos(elapsed * Math.PI) / 2
        const curLat = start.lat + (targetLat - start.lat) * ease
        const curLng = start.lng + (targetLng - start.lng) * ease
        const curPt = { lat: curLat, lng: curLng }
        renderedPosRef.current = curPt

        if (useLeaflet) {
          markerRef.current?.setLatLng([curLat, curLng])
        } else {
          markerRef.current?.setPosition(curPt)
        }
        drawAllLegs(curPt)

        if (followRef.current && !userDragRef.current && now - lastPanRef.current > 800) {
          lastPanRef.current = now
          if (useLeaflet && leafletMapRef.current) {
            leafletMapRef.current.panTo([curLat, curLng], { animate: true })
          } else if (googleMapRef.current) {
            googleMapRef.current.panTo(curPt)
          }
        }

        if (elapsed < 1) {
          animFrameRef.current = requestAnimationFrame(tick)
        }
      }
      animFrameRef.current = requestAnimationFrame(tick)
    },
    [drawAllLegs, mapReady, useLeaflet],
  )

  useEffect(() => {
    if (mapReady && truckPos) {
      animateMarkerTo(truckPos.lat, truckPos.lng, trackingActive && !gpsOff)
    }
  }, [mapReady, truckPos, trackingActive, gpsOff, animateMarkerTo])

  // WebSocket STOMP subscription
  useEffect(() => {
    if (!data?.wsTopic) return
    const token = localStorage.getItem(TOKEN_KEY) || localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)
    if (!token) return
    setWsError(null)

    const client = new Client({
      webSocketFactory: () => new SockJS(getWebSocketUrl()),
      connectHeaders: { Authorization: `Bearer ${token}` },
      reconnectDelay: 3000,
      onConnect: () => {
        setWsError(null)
        client.subscribe(data.wsTopic, (msg) => {
          try {
            const ev = JSON.parse(msg.body) as HubTripLocationEvent
            const prev = tripStateRef.current
            const stateChanged =
              (ev.tripStatus != null && ev.tripStatus !== prev.status) ||
              (ev.activeStopIndex != null && ev.activeStopIndex !== prev.activeStopIndex) ||
              (ev.trackingActive != null && Boolean(ev.trackingActive) !== prev.trackingActive)

            if (ev.tripStatus) setTripStatus(ev.tripStatus)
            if (ev.activeStopIndex != null) setActiveStopIdx(ev.activeStopIndex)
            if (ev.trackingActive != null) setTrackingActive(Boolean(ev.trackingActive))
            if (ev.gpsOff != null) setGpsOff(Boolean(ev.gpsOff))
            if (ev.distanceKm !== undefined) setDistanceKm(ev.distanceKm ?? null)
            if (ev.estimatedMinutes !== undefined) setEstimatedMinutes(ev.estimatedMinutes ?? null)
            if (ev.updatedAt) setLastUpdated(ev.updatedAt)
            if (ev.latitude != null && ev.longitude != null) {
              const pt = { lat: Number(ev.latitude), lng: Number(ev.longitude) }
              setTruckPos(pt)
              onPositionChangeRef.current?.(pt.lat, pt.lng, Boolean(ev.isFake))
            }
            if (stateChanged) {
              tripStateRef.current = {
                status: ev.tripStatus ?? prev.status,
                activeStopIndex: ev.activeStopIndex ?? prev.activeStopIndex,
                trackingActive: ev.trackingActive != null ? Boolean(ev.trackingActive) : prev.trackingActive,
              }
              void loadSnapshot(true)
            }
          } catch {
            // ignore malformed frame
          }
        })
      },
      onStompError: () => setWsError('Mất kết nối kênh theo dõi trực tiếp, đang thử kết nối lại...'),
      onWebSocketError: () => setWsError('Không kết nối được máy chủ theo dõi vị trí.'),
    })
    client.activate()
    stompRef.current = client
    return () => {
      void client.deactivate()
      stompRef.current = null
    }
  }, [data?.wsTopic, loadSnapshot])

  // Publish helper for Shipper mode (Real GPS & Demo Fake GPS)
  const publishShipperLocation = useCallback(
    (lat: number, lng: number, isFake: boolean) => {
      setTruckPos({ lat, lng })
      setGpsOff(false)
      onPositionChangeRef.current?.(lat, lng, isFake)
      if (stompRef.current?.connected) {
        stompRef.current.publish({
          destination: '/app/shipper/hub-trip/location',
          body: JSON.stringify({ tripId, latitude: lat, longitude: lng, isFake, gpsOff: false }),
        })
      }
    },
    [tripId],
  )

  // Browser watchPosition when shipper turns on real GPS
  useEffect(() => {
    if (mode !== 'shipper' || !realGpsActive) return
    if (!navigator.geolocation) {
      setGpsNotice('Trình duyệt không hỗ trợ định vị GPS.')
      setRealGpsActive(false)
      return
    }
    setGpsNotice(null)
    const watchId = navigator.geolocation.watchPosition(
      (pos) => publishShipperLocation(pos.coords.latitude, pos.coords.longitude, false),
      () => {
        setGpsNotice('Không lấy được GPS (hãy cấp quyền vị trí hoặc dùng Demo GPS bên cạnh).')
        setRealGpsActive(false)
        if (stompRef.current?.connected) {
          stompRef.current.publish({
            destination: '/app/shipper/hub-trip/location',
            body: JSON.stringify({ tripId, gpsOff: true }),
          })
        }
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 },
    )
    return () => navigator.geolocation.clearWatch(watchId)
  }, [mode, realGpsActive, publishShipperLocation, tripId])

  // Demo Fake GPS playback along selected leg (dùng waypointsCoordKey ổn định để không bị reset về 0 khi nhận snapshot)
  useEffect(() => {
    if (mode !== 'shipper' || !simPlaying) return
    const wps = waypointsRef.current
    const route =
      simLegIdx === 0 && wps[0]
        ? createDirectRoute(
            truckPos?.lat ?? wps[0].lat + 0.012,
            truckPos?.lng ?? wps[0].lng + 0.012,
            wps[0].lat,
            wps[0].lng,
            18,
          )
        : legRoutesRef.current[Math.max(0, simLegIdx - 1)] ?? []
    if (!route.length) {
      setSimPlaying(false)
      return
    }
    lastTrimIdxRef.current = {}
    simIdxRef.current = 0
    const timer = setInterval(() => {
      const pt = route[simIdxRef.current]
      if (!pt) {
        setSimPlaying(false)
        return
      }
      publishShipperLocation(pt.lat, pt.lng, true)
      simIdxRef.current += 1
      if (simIdxRef.current >= route.length) {
        setSimPlaying(false)
      }
    }, 800)
    return () => clearInterval(timer)
  }, [mode, simPlaying, simLegIdx, waypointsCoordKey, publishShipperLocation])

  const fitFullRoute = () => {
    setFollowTruck(false)
    if (!waypoints.length) return
    if (useLeaflet && leafletMapRef.current) {
      leafletMapRef.current.fitBounds(
        waypoints.map((w) => [w.lat, w.lng] as L.LatLngTuple),
        { padding: [45, 45] },
      )
    } else if (googleMapRef.current && window.google?.maps) {
      const b = new window.google.maps.LatLngBounds()
      waypoints.forEach((w) => b.extend({ lat: w.lat, lng: w.lng }))
      googleMapRef.current.fitBounds(b, 50)
    }
  }

  const jumpFakeToWaypoint = (wpIdx: number) => {
    const wp = waypoints[wpIdx]
    if (!wp) return
    setSimPlaying(false)
    lastTrimIdxRef.current = {}
    setSimLegIdx(wpIdx)
    publishShipperLocation(wp.lat + 0.00008, wp.lng + 0.00008, true)
  }

  const stBadge = STATUS_BADGE[tripStatus] ?? STATUS_BADGE.IN_TRANSIT
  const activeStop = activeStopIdx >= 0 && data ? data.stops[activeStopIdx] : null
  const ownHubStop = data?.stops.find((s) => s.ownHub)

  return createPortal(
    <div
      className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/60 p-3 sm:p-5 backdrop-blur-sm"
      onClick={() => onCloseRef.current()}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-[#e5e2da] bg-[#f8faf6] shadow-2xl"
      >
        {/* Header thương hiệu CapNong */}
        <header className="flex flex-wrap items-center justify-between gap-3 bg-[#326318] px-5 py-3.5 text-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/15">
              <Truck size={20} className="text-[#ffea79]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-black tracking-tight">
                  {data ? `Theo dõi Xe ${data.tripNo}` : `Theo dõi chuyến #${tripId}`}
                </h2>
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${stBadge.cls}`}>
                  {stBadge.label}
                </span>
                {gpsOff && (
                  <span className="rounded-full bg-rose-500 px-2.5 py-0.5 text-[11px] font-bold text-white">
                    Tài xế đang tắt GPS
                  </span>
                )}
              </div>
              {data && (
                <p className="truncate text-xs text-white/80">
                  {data.campaignTitle} · {formatKg(data.totalKg)}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFollowTruck((v) => !v)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                followTruck ? 'bg-[#ffea79] text-[#326318]' : 'bg-white/15 text-white hover:bg-white/25'
              }`}
            >
              {followTruck ? 'Đang bám xe' : 'Bám theo xe'}
            </button>
            <button
              type="button"
              onClick={fitFullRoute}
              className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/25"
            >
              Toàn tuyến
            </button>
            <button
              type="button"
              onClick={() => void loadSnapshot(true)}
              disabled={refreshing}
              className="rounded-xl bg-white/15 p-1.5 text-white hover:bg-white/25 disabled:opacity-60"
              title="Làm mới"
            >
              <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-white/15 p-1.5 text-white hover:bg-white/25"
              aria-label="Đóng bản đồ"
            >
              <X size={18} />
            </button>
          </div>
        </header>

        {loading ? (
          <div className="flex flex-1 items-center justify-center gap-2 text-sm font-semibold text-[#5f6b57]">
            <Loader2 size={20} className="animate-spin text-[#326318]" /> Đang tải lộ trình và vị trí xe...
          </div>
        ) : error ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
            <AlertCircle size={36} className="text-rose-600" />
            <p className="max-w-md text-sm font-bold text-rose-700">{error}</p>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-[#326318] px-4 py-2 text-xs font-bold text-white"
            >
              Đóng
            </button>
          </div>
        ) : (
          <div className="grid flex-1 min-h-0 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px]">
            {/* Bản đồ */}
            <div className="relative min-h-[320px] bg-[#eef6e7]">
              <div ref={mapContainerRef} className="h-full w-full" />

              {/* Floating ETA pill */}
              <div className="pointer-events-none absolute left-3 top-3 z-[400] flex flex-col gap-1.5">
                {wsError && (
                  <div className="rounded-2xl border border-amber-300 bg-amber-50/95 px-3.5 py-2 text-xs font-bold text-amber-900 shadow-md">
                    {wsError}
                  </div>
                )}
                {!trackingActive ? (
                  <div className="rounded-2xl border border-[#cfe6c4] bg-white/95 px-3.5 py-2 text-xs font-bold text-[#326318] shadow-md">
                    {ownHubStop?.confirmed
                      ? 'Hub của bạn đã xác nhận nhận xong hàng · Đã ngừng theo dõi tuyến tiếp theo.'
                      : 'Chuyến xe không còn ở trạng thái di chuyển trực tiếp.'}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-[#cfe6c4] bg-white/95 px-3.5 py-2 shadow-md">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#5f6b57]">
                      {tripStatus === 'ARRIVED_AT_SITE'
                        ? `Đang bốc hàng tại ${data?.collectionSiteName || 'Điểm tập kết'}`
                        : data?.viewerScope === 'HUB_ADMIN' && ownHubStop
                          ? ownHubStop.arrivedAt
                            ? `Xe đã tới ${formatHubName(ownHubStop.hubName)} · Chờ kiểm nhận`
                            : `Dự kiến tới ${formatHubName(ownHubStop.hubName)}${
                                activeStop?.masked ? ` (đang ghé ${activeStop.hubName})` : ''
                              }`
                          : tripStatus === 'IN_TRANSIT' && activeStop
                            ? `Hướng tới ${activeStop.masked ? activeStop.hubName : formatHubName(activeStop.hubName)}`
                            : `Hướng tới ${data?.collectionSiteName || 'Điểm tập kết'}`}
                    </p>
                    <p className="text-sm font-extrabold text-[#326318] tabular-nums">
                      {distanceKm != null
                        ? formatEta(distanceKm, estimatedMinutes ?? undefined)
                        : truckPos
                          ? 'Đang cập nhật vị trí trực tiếp...'
                          : 'Chờ tín hiệu GPS từ tài xế...'}
                    </p>
                    {lastUpdated && (
                      <p className="text-[10px] text-[#6b7563] tabular-nums">
                        Cập nhật: {new Date(lastUpdated).toLocaleTimeString('vi-VN')}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Thanh mô phỏng & phát GPS dành riêng cho Shipper Web */}
              {mode === 'shipper' && trackingActive && (
                <div className="absolute bottom-3 left-3 right-3 z-[400] flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#cfe6c4] bg-white/95 p-2.5 text-xs shadow-lg">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSimPlaying(false)
                        if (realGpsActive && stompRef.current?.connected) {
                          stompRef.current.publish({
                            destination: '/app/shipper/hub-trip/location',
                            body: JSON.stringify({ tripId, gpsOff: true }),
                          })
                        }
                        setRealGpsActive((v) => !v)
                      }}
                      className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 font-bold ${
                        realGpsActive ? 'bg-[#326318] text-white' : 'border border-[#e5e2da] bg-white text-[#1c2216]'
                      }`}
                    >
                      <Navigation size={13} />
                      {realGpsActive ? 'Đang phát GPS thật' : 'Bật GPS thật'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setRealGpsActive(false)
                        setSimPlaying((v) => !v)
                      }}
                      className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 font-bold ${
                        simPlaying ? 'bg-amber-600 text-white' : 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                      }`}
                    >
                      {simPlaying ? <Square size={12} /> : <Play size={12} />}
                      {simPlaying ? 'Dừng chạy thử' : 'Chạy thử Demo GPS'}
                    </button>
                    {waypoints.length > 0 && (
                      <div className="min-w-[190px]">
                        <CustomSelect<number>
                          ariaLabel="Chọn chặng Demo GPS"
                          size="sm"
                          variant="outline"
                          value={simLegIdx}
                          onChange={(idx) => {
                            setSimPlaying(false)
                            setSimLegIdx(idx)
                          }}
                          options={waypoints.map((wp, idx) => ({
                            value: idx,
                            label: `Chặng tới: ${wp.kind === 'site' ? 'Điểm tập kết' : wp.label}`,
                          }))}
                        />
                      </div>
                    )}
                    {gpsNotice && <span className="text-[11px] font-semibold text-rose-600">{gpsNotice}</span>}
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    {waypoints.map((wp, idx) => (
                      <button
                        key={wp.label + idx}
                        type="button"
                        onClick={() => jumpFakeToWaypoint(idx)}
                        className="rounded-lg border border-[#e5e2da] bg-[#f8faf6] px-2 py-1 text-[11px] font-semibold text-[#1c2216] hover:border-[#326318] hover:bg-[#f1f8ec]"
                      >
                        ⚡ Tới {wp.kind === 'site' ? 'Điểm tập kết' : wp.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Sidebar thông tin & các chặng dừng */}
            <aside className="flex flex-col gap-4 overflow-y-auto border-t lg:border-t-0 lg:border-l border-[#e5e2da] bg-white p-4">
              {/* Tài xế & ảnh bốc hàng */}
              <div className="rounded-2xl border border-[#e5e2da] bg-[#f8faf6] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase text-[#5f6b57]">Tài xế phụ trách</p>
                    <p className="text-sm font-extrabold text-[#1c2216]">{data?.driverName || 'Chưa phân công'}</p>
                    {data?.vehicleNumber && (
                      <p className="text-xs font-semibold text-[#5f6b57]">Biển số: {data.vehicleNumber}</p>
                    )}
                  </div>
                  {data?.driverPhone && (
                    <a
                      href={`tel:${data.driverPhone}`}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#326318] px-3 py-2 text-xs font-bold text-white hover:bg-[#254b12]"
                    >
                      <Phone size={13} /> Gọi
                    </a>
                  )}
                </div>
                {data?.loadPhotoUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewPhoto({
                        url: data.loadPhotoUrl!,
                        title: 'Ảnh hàng đã bốc lên xe',
                        subtitle: `${data.boxLoaded}/${data.boxTotal} thùng · Điểm tập kết`,
                      })
                    }
                    className="flex w-full items-center gap-2.5 rounded-xl border border-[#e5e2da] bg-white p-2 text-left transition hover:border-[#326318]"
                  >
                    <img
                      src={data.loadPhotoUrl}
                      alt="Ảnh hàng trên xe"
                      className="h-12 w-12 rounded-lg object-cover"
                    />
                    <div className="min-w-0 flex-1 text-xs">
                      <p className="font-bold text-[#1c2216]">Ảnh hàng đã bốc lên xe</p>
                      <p className="text-[11px] text-[#5f6b57]">
                        {data.boxLoaded}/{data.boxTotal} thùng · Bấm xem lớn
                      </p>
                    </div>
                    <ZoomIn size={15} className="text-[#326318]" />
                  </button>
                )}
              </div>

              {/* Action nhanh cho Hub Admin khi xe vừa tới Hub của mình */}
              {data?.viewerScope === 'HUB_ADMIN' && ownHubStop?.arrivedAt && !ownHubStop.confirmed && onGoToReceive && (
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    onGoToReceive()
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#326318] px-4 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-[#254b12]"
                >
                  <PackageCheck size={17} /> Kiểm nhận hàng tại Hub ngay
                </button>
              )}

              {/* Lộ trình các chặng */}
              <div>
                <h3 className="mb-2.5 text-xs font-black uppercase tracking-wide text-[#5f6b57]">
                  Lộ trình vận chuyển
                </h3>
                <ol className="space-y-3">
                  {/* Điểm tập kết */}
                  <li className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-500 text-xs font-extrabold text-white">
                        K
                      </span>
                      {(data?.stops.length ?? 0) > 0 && <span className="my-1 w-0.5 flex-1 bg-[#e5e2da]" />}
                    </div>
                    <div className="min-w-0 flex-1 pb-2 text-xs">
                      <p className="font-extrabold text-[#1c2216]">{data?.collectionSiteName || 'Điểm tập kết'}</p>
                      {data?.collectionSiteAddress && (
                        <p className="text-[11px] text-[#5f6b57]">{data.collectionSiteAddress}</p>
                      )}
                      {data?.arrivedAtSiteAt && !data?.startedAt && (
                        <p className="mt-1 inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                          <Check size={11} /> Đã tới điểm tập kết lúc{' '}
                          {new Date(data.arrivedAtSiteAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      )}
                      {data?.startedAt && (
                        <p className="mt-1 inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                          <Check size={11} /> Rời điểm tập kết lúc{' '}
                          {new Date(data.startedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      )}
                    </div>
                  </li>

                  {data?.stops.map((s, idx) => {
                    const isActive = idx === activeStopIdx && tripStatus === 'IN_TRANSIT'
                    return (
                      <li key={`${s.stopIndex}-${idx}`} className="flex gap-3">
                        <div className="flex flex-col items-center">
                          <span
                            className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-extrabold text-white ${
                              s.confirmed
                                ? 'bg-emerald-600'
                                : s.masked
                                  ? 'bg-slate-400'
                                  : isActive
                                    ? 'bg-[#EA580C] ring-4 ring-orange-100'
                                    : 'bg-[#326318]'
                            }`}
                          >
                            {s.confirmed ? <Check size={12} /> : idx + 1}
                          </span>
                          {idx < (data?.stops.length ?? 0) - 1 && <span className="my-1 w-0.5 flex-1 bg-[#e5e2da]" />}
                        </div>
                        <div className="min-w-0 flex-1 pb-2 text-xs">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-extrabold text-[#1c2216]">
                              {s.masked ? s.hubName : formatHubName(s.hubName)}
                            </p>
                            {s.ownHub && (
                              <span className="rounded-full bg-[#e3f1da] px-2 py-0.5 text-[10px] font-extrabold text-[#326318]">
                                Hub của bạn
                              </span>
                            )}
                          </div>
                          {!s.masked && s.hubAddress && (
                            <p className="text-[11px] text-[#5f6b57]">{s.hubAddress}</p>
                          )}
                          {!s.masked && s.kg != null && (
                            <p className="mt-0.5 text-[11px] font-semibold text-[#326318] tabular-nums">
                              {formatKg(s.kg)}
                              {s.orderCount ? ` · ${s.orderCount} đơn` : ''}
                            </p>
                          )}
                          {s.arrivedAt ? (
                            <div className="mt-1.5 flex items-center gap-2">
                              {s.photoUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewPhoto({
                                      url: s.photoUrl!,
                                      title: `Ảnh giao tới ${s.masked ? s.hubName : formatHubName(s.hubName)}`,
                                      subtitle: s.arrivedAt
                                        ? `Giao lúc ${new Date(s.arrivedAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}`
                                        : undefined,
                                    })
                                  }
                                  title="Bấm xem ảnh lớn"
                                  className="group relative shrink-0 overflow-hidden rounded-lg border border-[#e5e2da] hover:border-[#326318]"
                                >
                                  <img
                                    src={s.photoUrl}
                                    alt="Ảnh giao tới Hub"
                                    className="h-10 w-10 object-cover transition group-hover:opacity-85"
                                  />
                                </button>
                              )}
                              <span
                                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                                  s.confirmed ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'
                                }`}
                              >
                                {s.confirmed ? <Check size={11} /> : <Clock size={11} />}
                                {s.confirmed
                                  ? 'Đã kiểm nhận xong'
                                  : `Đã tới ${new Date(s.arrivedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} · Chờ kiểm nhận`}
                              </span>
                            </div>
                          ) : (
                            <p className="mt-0.5 text-[11px] font-medium text-[#6b7563]">
                              {isActive ? 'Xe đang di chuyển tới điểm này...' : 'Chờ tới lượt'}
                            </p>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ol>
              </div>
            </aside>
          </div>
        )}
      </div>
      <ImagePreviewModal image={previewPhoto} onClose={() => setPreviewPhoto(null)} />
    </div>,
    document.body,
  )
}
