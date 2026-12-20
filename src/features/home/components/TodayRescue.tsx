import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Flame, ShieldCheck, Sparkles, Zap } from 'lucide-react'
import promoImg from '@/assets/fresh-veg-promo.png'
import { ProductGrid, useHomeProducts } from '@/features/product'
import { buttonClasses } from '@/components/ui/Button'
import { formatCurrency } from '@/utils'

type StorefrontProduct = Parameters<typeof ProductGrid>[0]['products'][number]

const BENEFITS = [
  { icon: CheckCircle2, text: 'Không chất bảo quản' },
  { icon: Zap, text: 'Giao nhanh 2–4 giờ' },
  { icon: ShieldCheck, text: 'Đổi trả 1-1 nhanh chóng' },
] as const

export default function TodayRescue({ onAdd, cart }: { onAdd: (id: string) => void; cart?: Record<string, number> }) {
  // Trang chủ chỉ hiện 8 sản phẩm (4 trên, 4 dưới); xem thêm ở trang Nông sản tươi
  const { data: apiProducts, isLoading } = useHomeProducts(8)

  const displayProducts = useMemo<StorefrontProduct[]>(() => {
    if (apiProducts && apiProducts.length > 0) {
      return apiProducts.map((p) => {
        const original = p.sellingPrice ?? p.price ?? 0
        const discount = p.discountPercent ?? 0
        const price =
          p.salePrice != null && p.salePrice > 0
            ? p.salePrice
            : discount > 0
              ? Math.round(original * (1 - discount / 100))
              : original
        const image = p.primaryImageUrl || p.imageUrl || p.image || ''
        const rawAddress = p.shop?.address || p.origin || ''
        const region = rawAddress ? rawAddress.split(',').pop()?.trim() || rawAddress : ''
        const stock = p.stockQuantity ?? p.stock ?? 0
        return {
          id: String(p.productId || p.id),
          name: p.productName || p.name || '',
          price,
          original,
          image,
          category: (typeof p.category === 'object' && p.category ? p.category.name : typeof p.category === 'string' ? p.category : ''),
          farm: p.shop?.shopName || p.shopName || '',
          region,
          flaw: p.defectReason || '',
          score: 0,
          stock,
          rescued: 0,
          unit: p.unit || 'kg',
        }
      })
    }
    return []
  }, [apiProducts])

  const lowestPrice = useMemo(() => {
    if (displayProducts.length === 0) return 10000
    return Math.min(...displayProducts.map((p) => p.price))
  }, [displayProducts])
  return (
    <section
      id="giai-cuu-hom-nay"
      aria-labelledby="today-rescue-title"
      className="bg-paper-warm py-12 md:py-16 lg:py-20"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-caption font-bold uppercase tracking-wider text-leaf-700">
              <Flame size={16} className="text-soil-600" aria-hidden />
              Tươi ngon mỗi ngày
            </p>
            <h2
              id="today-rescue-title"
              className="mt-1 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl lg:text-4xl"
            >
              Giải cứu hôm nay
            </h2>
          </div>
          <Link
            to="/nong-san-tuoi"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-leaf-700 hover:text-leaf-800"
          >
            Xem tất cả nông sản <ArrowRight size={17} aria-hidden />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
          {/* Banner: bo góc rounded-2xl, dàn đều nội dung và ảnh để lấp đầy chiều cao bằng 2 hàng sản phẩm */}
          <aside className="relative flex flex-col justify-between gap-4 overflow-hidden rounded-2xl bg-gradient-to-b from-leaf-700 via-leaf-800 to-leaf-900 p-6 text-white shadow-card sm:flex-row lg:col-span-4 lg:flex-col xl:col-span-3">
            {/* Ambient subtle glow background */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-10 -right-10 h-56 w-56 rounded-full bg-sun-300/10 blur-3xl"
            />

            <div className="relative z-10 flex flex-col gap-3.5">
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-white/20 bg-white/15 px-3 py-1 text-caption font-bold uppercase tracking-wider backdrop-blur-xs">
                <Sparkles size={13} className="text-sun-300" aria-hidden /> Tiết kiệm đến 50%
              </span>

              <h3 className="text-2xl font-extrabold leading-snug tracking-tight">
                Rau củ tươi sạch cho gian bếp gia đình
              </h3>

              <p className="text-xs sm:text-sm leading-relaxed text-white/85">
                Nông sản thu hoạch sáng sớm từ nhà vườn liên kết, tươi ngon mỗi ngày với giá giải cứu tốt nhất.
              </p>

              <div className="rounded-xl border border-white/20 bg-black/20 p-3 backdrop-blur-xs flex flex-col gap-1.5 shadow-inner">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="whitespace-nowrap text-[10px] uppercase tracking-wide text-white/80 font-semibold">
                    Ưu đãi hôm nay
                  </span>
                  <span className="whitespace-nowrap text-sun-300 text-[10px] font-bold uppercase tracking-normal px-2 py-0.5 rounded-full bg-sun-300/20 border border-sun-300/30">
                    Tươi chuẩn 100%
                  </span>
                </div>
                <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                  <span className="whitespace-nowrap text-2xl font-black text-sun-300 tracking-tight">
                    Chỉ từ {formatCurrency(lowestPrice)}
                  </span>
                  <span className="whitespace-nowrap text-caption text-white/80">/kg</span>
                </div>
              </div>

              <ul className="flex flex-col gap-2 text-xs sm:text-sm text-white/95">
                {BENEFITS.map(({ icon: Icon, text }) => (
                  <li key={text} className="flex items-center gap-2.5 py-1.5 px-3 rounded-lg bg-white/10 border border-white/10">
                    <Icon size={15} className="shrink-0 text-sun-300" aria-hidden />
                    <span className="font-medium">{text}</span>
                  </li>
                ))}
              </ul>

              <Link
                to="/nong-san-tuoi"
                className={buttonClasses({
                  variant: 'secondary',
                  size: 'md',
                  className: 'w-full justify-center border-0 font-bold shadow-md hover:shadow-lg transition-transform hover:-translate-y-0.5 mt-1 text-center',
                })}
              >
                Khám phá ngay <ArrowRight size={15} aria-hidden />
              </Link>
            </div>

            <div className="relative z-10 flex flex-1 items-center justify-center pt-2">
              <img
                src={promoImg}
                alt="Nông sản tươi ngon giải cứu"
                loading="lazy"
                decoding="async"
                className="mx-auto hidden max-h-56 sm:max-h-60 lg:max-h-64 w-full object-contain drop-shadow-2xl transition-transform duration-500 hover:scale-105 sm:block sm:max-w-[45%] lg:max-w-full"
              />
            </div>
          </aside>

          {/* Dùng lại ProductGrid/ProductCard; mobile chỉ hiện 4 sản phẩm đầu, phần còn lại ở trang Nông sản tươi */}
          <div className="lg:col-span-8 xl:col-span-9">
            <ProductGrid
              products={displayProducts}
              status={isLoading ? 'loading' : 'success'}
              onAdd={onAdd}
              cart={cart}
              columns="wide"
              className="xl:grid-cols-4 max-md:[&>li:nth-child(n+5)]:hidden"
            />
          </div>
        </div>
      </div>
    </section>
  )
}
