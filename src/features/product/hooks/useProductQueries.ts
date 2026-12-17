import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  productService,
  uploadService,
  type AiDescriptionSuggestionRequest,
  type GetMyProductsParams,
  type ProductCreationRequest,
  type ProductImageCreationRequest,
  type ProductImageResponse,
  type ProductResponse,
  type ProductUpdateRequest,
} from '@/services'

/** Query key của sản phẩm; invalidate `productKeys.all` sau khi duyệt/từ chối/cập nhật. */
export const productKeys = {
  all: ['products'] as const,
  list: () => [...productKeys.all, 'list'] as const,
  home: (size: number) => [...productKeys.all, 'home', size] as const,
  forBuyer: () => [...productKeys.all, 'for-buyer'] as const,
  myShop: (params?: GetMyProductsParams) => [...productKeys.all, 'my-shop', params ?? {}] as const,
  detail: (idOrSlug: string) => [...productKeys.all, 'detail', idOrSlug] as const,
  pending: () => [...productKeys.all, 'pending'] as const,
  images: (productId: number) => [...productKeys.all, 'images', productId] as const,
}

const byDisplayOrder = (a: ProductImageResponse, b: ProductImageResponse) => {
  if (a.isPrimary) return -1
  if (b.isPrimary) return 1
  return (a.displayOrder ?? 0) - (b.displayOrder ?? 0)
}

export function useAllProducts() {
  return useQuery({
    queryKey: productKeys.list(),
    queryFn: async () => (await productService.getAll()).result ?? [],
  })
}

/** Trang chủ: chỉ lấy {size} sản phẩm mới nhất (BE phân trang: GET /products?page=1&size=) */
export function useHomeProducts(size = 8) {
  return useQuery({
    queryKey: productKeys.home(size),
    queryFn: async () => ((await productService.getAll({ page: 1, size })).result ?? []).slice(0, size),
  })
}

const fetchForBuyer = async () => (await productService.getForBuyer()).result ?? []

/** Sản phẩm đang bán của một shop. */
export function useShopProducts(shopId: number) {
  return useQuery({
    queryKey: ['products', 'shop', shopId],
    queryFn: async () => {
      // 1. Thử gọi API có param shopId
      try {
        const res = await productService.getAll({ shopId, size: 100 } as any)
        const directList = (res.result ?? []).filter((p) => {
          const sId = Number(p.shopId ?? p.shopOwnerId ?? (p as any).shop?.id)
          return sId === shopId
        })
        if (directList.length > 0) return directList
      } catch (e) {
        console.warn('Failed to fetch products with shopId filter:', e)
      }

      // 2. Fallback: Lấy toàn bộ sản phẩm và lọc theo shopId
      const all = (await productService.getAll({ size: 100 })).result ?? []
      return all.filter((p) => {
        const sId = Number(p.shopId ?? p.shopOwnerId ?? (p as any).shop?.id)
        return sId === shopId
      })
    },
    enabled: Boolean(shopId) && !isNaN(shopId),
  })
}

// Slug catalog -> id trang chi tiết (giữ nguyên bảng của ProductDetail cũ).
const SLUG_TO_ID: Record<string, number> = {
  carrot: 702,
  tomato: 704,
  pomelo: 707,
  potato: 708,
  beetroot: 706,
  cabbage: 702,
  spinach: 702,
  pumpkin: 705,
}

export type ProductDetailData = { product: ProductResponse | null; related: ProductResponse[] }

/**
 * Chi tiết sản phẩm theo id số hoặc slug catalog, kèm gallery ảnh và tối đa 4 sản phẩm liên quan
 * (ưu tiên cùng shop). Trả về product = null nếu không tìm thấy hoặc không khả dụng.
 */
export function useProductDetail(idOrSlug: string) {
  return useQuery({
    queryKey: productKeys.detail(idOrSlug),
    enabled: idOrSlug !== '',
    queryFn: async (): Promise<ProductDetailData> => {
      const idNum = Number(idOrSlug)
      const isNumericId = !isNaN(idNum) && idNum > 0
      let found: ProductResponse | null = null

      if (isNumericId) {
        try {
          const res = await productService.getById(idNum)
          if (res.result) found = res.result
        } catch {
          return { product: null, related: [] }
        }
      }

      const products = await fetchForBuyer()
      if (!found) {
        const mappedId = !isNumericId ? SLUG_TO_ID[idOrSlug.toLowerCase()] : undefined
        const targetId = isNumericId ? idNum : mappedId
        if (targetId != null) {
          found = products.find((p) => p.id === targetId || String(p.id) === idOrSlug) ?? null
        }
      }
      if (!found) return { product: null, related: [] }

      let product = found
      try {
        if (!product.images || product.images.length === 0) {
          const images = (await productService.getImages(found.id)).result
          if (images && images.length > 0) product = { ...found, images }
        }
      } catch {
        /* không có gallery thì dùng ảnh chính */
      }

      const shopId = found.shopOwnerId || found.shopId
      const sameShop = products.filter(
        (p) => p.id !== idNum && (p.shopOwnerId === shopId || p.shopId === shopId),
      )
      const pool = sameShop.length >= 2 ? sameShop : products.filter((p) => p.id !== idNum)
      return { product, related: pool.slice(0, 4) }
    },
  })
}

export function usePendingProducts() {
  return useQuery({
    queryKey: productKeys.pending(),
    queryFn: async () => (await productService.getPendingProducts()).result ?? [],
  })
}

/** Lấy danh sách sản phẩm thuộc shop của nông dân đang đăng nhập */
export function useMyProducts(params: GetMyProductsParams = {}, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: productKeys.myShop(params),
    queryFn: async () => {
      const res = await productService.getMyProducts(params)
      return res.result
    },
    enabled: options?.enabled ?? true,
  })
}

/** Tạo sản phẩm mới */
export function useCreateProduct() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (request: ProductCreationRequest) => productService.createProduct(request),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: productKeys.all })
      queryClient.invalidateQueries({ queryKey: ['combos'] })
      queryClient.invalidateQueries({ queryKey: ['mystery-boxes'] })
    },
  })
}

/** Cập nhật sản phẩm */
export function useUpdateProduct() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, request }: { id: number; request: ProductUpdateRequest }) =>
      productService.updateProduct(id, request),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: productKeys.all })
      queryClient.invalidateQueries({ queryKey: productKeys.detail(String(variables.id)) })
      queryClient.invalidateQueries({ queryKey: ['combos'] })
      queryClient.invalidateQueries({ queryKey: ['mystery-boxes'] })
    },
  })
}

/** Xóa sản phẩm */
export function useDeleteProduct() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => productService.deleteProduct(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: productKeys.all })
      queryClient.invalidateQueries({ queryKey: ['combos'] })
      queryClient.invalidateQueries({ queryKey: ['mystery-boxes'] })
    },
  })
}

/** Ảnh của sản phẩm, ảnh chính lên đầu. Không gọi khi chưa chọn sản phẩm. */
export function useProductImages(productId: number | undefined) {
  return useQuery({
    queryKey: productKeys.images(productId ?? 0),
    queryFn: async () => (await productService.getImages(productId!)).result ?? [],
    enabled: productId != null && productId > 0,
    select: (images) => images.slice().sort(byDisplayOrder),
  })
}

/** Upload ảnh lên Cloudinary (hoặc dùng URL đã pre-upload) và gắn vào gallery của sản phẩm */
export function useUploadProductImage() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      productId,
      file,
      uploadedUrl,
      isPrimary = false,
      displayOrder = 0,
    }: {
      productId: number
      file?: File
      uploadedUrl?: string
      isPrimary?: boolean
      displayOrder?: number
    }) => {
      // 1. Dùng URL đã pre-upload hoặc tải ảnh mới lên Cloudinary qua Backend
      let imageUrl = uploadedUrl
      if (!imageUrl) {
        if (!file) throw new Error('Thiếu file hoặc URL ảnh để tải lên')
        const uploadRes = await uploadService.uploadImage(file, 'products')
        imageUrl = uploadRes.result?.url
      }
      if (!imageUrl) throw new Error('Không nhận được URL ảnh từ server')

      // 2. Gắn URL vào sản phẩm và kích hoạt kiểm duyệt AI ngầm tại backend
      const imagePayload: ProductImageCreationRequest = {
        imageUrl,
        isPrimary,
        displayOrder,
      }
      return await productService.addImage(productId, imagePayload)
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: productKeys.images(variables.productId) })
      queryClient.invalidateQueries({ queryKey: productKeys.all })
      queryClient.invalidateQueries({ queryKey: ['combos'] })
      queryClient.invalidateQueries({ queryKey: ['mystery-boxes'] })
    },
  })
}

/** Đặt ảnh làm ảnh đại diện chính */
export function useSetPrimaryProductImage() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ productId, imageId }: { productId: number; imageId: number }) =>
      productService.setPrimaryImage(productId, imageId),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: productKeys.images(variables.productId) })
      queryClient.invalidateQueries({ queryKey: productKeys.all })
      queryClient.invalidateQueries({ queryKey: ['combos'] })
      queryClient.invalidateQueries({ queryKey: ['mystery-boxes'] })
    },
  })
}

/** Xóa ảnh khỏi gallery của sản phẩm */
export function useDeleteProductImage() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ productId, imageId }: { productId: number; imageId: number }) =>
      productService.deleteImage(productId, imageId),
    onSuccess: (_data, variables) => {
      // Cập nhật cache tức thời để ảnh biến mất ngay khỏi giao diện
      queryClient.setQueryData<ProductImageResponse[]>(
        productKeys.images(variables.productId),
        (old) => (old ? old.filter((img) => img.id !== variables.imageId) : [])
      )
      queryClient.invalidateQueries({ queryKey: productKeys.images(variables.productId) })
      queryClient.invalidateQueries({ queryKey: productKeys.all })
      queryClient.invalidateQueries({ queryKey: ['combos'] })
      queryClient.invalidateQueries({ queryKey: ['mystery-boxes'] })
    },
  })
}

export function useApproveProduct() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (productId: number) => productService.approveProduct(productId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: productKeys.all })
      queryClient.invalidateQueries({ queryKey: ['combos'] })
      queryClient.invalidateQueries({ queryKey: ['mystery-boxes'] })
    },
  })
}

export function useRejectProduct() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ productId, reason }: { productId: number; reason: string }) =>
      productService.rejectProduct(productId, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: productKeys.all })
      queryClient.invalidateQueries({ queryKey: ['combos'] })
      queryClient.invalidateQueries({ queryKey: ['mystery-boxes'] })
    },
  })
}


/** Admin phê duyệt riêng lẻ 1 ảnh phụ */
export function useApproveProductImage() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ productId, imageId }: { productId: number; imageId: number }) =>
      productService.approveImage(productId, imageId),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: productKeys.images(variables.productId) })
      queryClient.invalidateQueries({ queryKey: productKeys.all })
      queryClient.invalidateQueries({ queryKey: ['combos'] })
      queryClient.invalidateQueries({ queryKey: ['mystery-boxes'] })
    },
  })
}

/** Trợ lý AI gợi ý mô tả nông sản */
export function useAiSuggestDescription() {
  return useMutation({
    mutationFn: (request: AiDescriptionSuggestionRequest) =>
      productService.suggestDescription(request),
  })
}
