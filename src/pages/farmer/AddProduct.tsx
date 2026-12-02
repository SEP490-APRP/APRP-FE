import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  X,
  Sparkles,
  Loader2,
  ImagePlus,
  Star,
  CheckCircle2,
  AlertCircle,
  UploadCloud,
  HelpCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import {
  productFormSchema,
  type ProductFormInput,
  type ProductFormValues,
} from '@/features/product'
import { useCategories, filterFreshCategories } from '@/features/product/hooks/useCategoryQueries'
import { useCreateProduct, useUploadProductImage, useDeleteProduct, useAiSuggestDescription } from '@/features/product/hooks/useProductQueries'
import { uploadService } from '@/services'
import type { FarmerProduct } from './types'
import { getErrorMessage } from '@/utils'
import { globalShowAlert } from '@/components/common/Popup'
import { CustomSelect } from '@/components/common/CustomSelect'

const PRESET_REGIONS = [
  'Đà Lạt (Lâm Đồng)',
  'Gia Lai',
  'Bến Tre',
  'Đắk Lắk',
  'Mộc Châu (Sơn La)',
  'Tiền Giang',
  'Đồng Nai',
  'Bình Thuận',
  'Miền Tây',
]

const REGION_OPTIONS = [
  ...PRESET_REGIONS.map((r) => ({ value: r, label: r })),
  { value: 'KHAC', label: 'Vùng khác (Tự nhập...)' },
]

interface AddProductProps {
  onAddProduct?: (prod: FarmerProduct) => void
  onClose: () => void
  onInfo?: (msg: string) => void
}

const MAX_PRODUCT_IMAGES = 8
const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024

type AddProductGuideKey = 'images' | 'identity' | 'pricing' | 'description' | 'submit'

const ADD_PRODUCT_GUIDE_STEPS: { key: AddProductGuideKey; title: string; tip: string }[] = [
  {
    key: 'images',
    title: 'Bước 1: Chụp & tải ảnh nông sản thật (tối đa 8 ảnh)',
    tip: 'Chọn ảnh chụp thật tại vườn (mỗi ảnh ≤ 10MB). AI Google Vision tự kiểm duyệt ngay khi tải lên: ảnh nông sản tươi sẽ báo xanh "Đạt", ảnh đồ vật/món nấu chín/đồ uống có cồn sẽ bị chặn. Nhấn vào ảnh nhỏ để đổi Ảnh đại diện chính.',
  },
  {
    key: 'identity',
    title: 'Bước 2: Điền tên nông sản & chọn đúng danh mục',
    tip: 'Ghi rõ tên nông sản kèm đặc điểm (VD: "Bưởi da xanh Bến Tre", "Cà chua bi Đà Lạt") để AI đối khớp đúng loại và khách dễ tìm. Chọn đúng nhóm nông sản tươi; đơn vị bán chuẩn hóa mặc định theo kg.',
  },
  {
    key: 'pricing',
    title: 'Bước 3: Nhập giá bán, tồn kho & hạn sử dụng',
    tip: 'Nhập giá bán mỗi kg (đồng) và số kg hiện có trong vườn. Chọn Hạn sử dụng ước tính từ hôm nay trở đi; có thể thêm % Giảm giá (0–100%) nếu muốn chạy ưu đãi giải cứu nhanh.',
  },
  {
    key: 'description',
    title: 'Bước 4: Chọn vùng trồng & dùng Trợ lý AI viết mô tả',
    tip: 'Chọn Vùng trồng / Xuất xứ (hoặc chọn "Vùng khác" để tự gõ). Bấm "Trợ lý AI gợi ý mô tả" để AI viết sẵn lời giới thiệu mộc mạc, bác chỉ cần đọc lại và chỉnh cho đúng tình trạng hàng thực tế.',
  },
  {
    key: 'submit',
    title: 'Bước 5: Kiểm tra ảnh đạt chuẩn & bấm Đăng Bán',
    tip: 'Nếu có ảnh báo đỏ "Từ chối", bấm "Xóa ảnh lỗi" trước rồi mới gửi. Sau khi bấm "Đăng Bán Nông Sản", sản phẩm sẽ vào trạng thái Chờ duyệt để Admin phê duyệt mở bán công khai trên sàn.',
  },
]

interface SelectedProductImage {
  id: string
  file: File
  previewUrl: string
  uploadedUrl?: string
  errorReason?: string
}

type ImageCheckStatus = 'pending' | 'checking' | 'passed' | 'rejected'

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const INPUT_CLASS =
  'w-full px-4 py-2.5 rounded-2xl bg-[#f4f7f1] border border-transparent focus:border-[#326318] focus:bg-white text-xs text-[#1e2319] outline-none transition-colors'

function FieldError({ message }: { message?: string }) {
  return message ? (
    <p role="alert" className="mt-1 text-[11px] font-semibold text-[#c5221f]">
      {message}
    </p>
  ) : null
}

export default function AddProduct({ onAddProduct, onClose, onInfo }: AddProductProps) {
  const { data: rawCategories = [] } = useCategories()
  const categories = filterFreshCategories(rawCategories)
  const createMutation = useCreateProduct()
  const deleteMutation = useDeleteProduct()
  const uploadImageMutation = useUploadProductImage()
  const aiSuggestMutation = useAiSuggestDescription()

  const fileInputRef = useRef<HTMLInputElement>(null)
  const [selectedImages, setSelectedImages] = useState<SelectedProductImage[]>([])
  const [primaryIndex, setPrimaryIndex] = useState(0)
  const [dragActive, setDragActive] = useState(false)
  const [imageStatuses, setImageStatuses] = useState<Record<string, ImageCheckStatus>>({})
  const selectedImagesRef = useRef<SelectedProductImage[]>([])
  const mountedRef = useRef(true)
  const [aiError, setAiError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<string | null>(null)
  const [isAiGenerated, setIsAiGenerated] = useState(false)
  const [showFormGuide, setShowFormGuide] = useState(false)
  const [guideStepIdx, setGuideStepIdx] = useState(0)

  const activeGuideKey: AddProductGuideKey | null = showFormGuide
    ? ADD_PRODUCT_GUIDE_STEPS[guideStepIdx]?.key ?? null
    : null

  const guideFocusClass = (key: AddProductGuideKey) =>
    activeGuideKey === key
      ? 'ring-2 ring-[#326318] bg-[#f4f9ef]/80 rounded-2xl p-2.5 -m-2.5 transition-all duration-200'
      : 'transition-all duration-200'

  useEffect(() => {
    if (!activeGuideKey) return
    const el = document.getElementById(`add-product-guide-${activeGuideKey}`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [activeGuideKey])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showFormGuide) {
          setShowFormGuide(false)
        } else if (!submitting && !createMutation.isPending) {
          onClose()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, submitting, createMutation.isPending, showFormGuide])

  useEffect(() => {
    selectedImagesRef.current = selectedImages
  }, [selectedImages])

  useEffect(() => {
    return () => {
      selectedImagesRef.current.forEach((img) => URL.revokeObjectURL(img.previewUrl))
    }
  }, [])

  const defaultExpiry = (() => {
    const d = new Date()
    d.setDate(d.getDate() + 10)
    return d.toISOString().split('T')[0]
  })()

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    watch,
    formState: { errors },
  } = useForm<ProductFormInput, unknown, ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: {
      name: '',
      categoryId: categories[0]?.categoryId || 1,
      unit: 'kg',
      price: 18000,
      stock: 50,
      expiryDate: defaultExpiry,
      description: '',
      discountPercent: 0,
      region: 'Đà Lạt (Lâm Đồng)',
      farmingType: 'Hữu cơ Organic',
    },
  })

  const currentRegion = watch('region') || 'Đà Lạt (Lâm Đồng)'
  const descriptionValue = watch('description') || ''
  const descriptionRef = useRef<HTMLTextAreaElement | null>(null)
  const { ref: descRegisterRef, ...descField } = register('description')
  const [isCustomRegion, setIsCustomRegion] = useState(() => !PRESET_REGIONS.includes(currentRegion))

  useEffect(() => {
    const el = descriptionRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(240, Math.max(124, el.scrollHeight))}px`
  }, [descriptionValue])

  const handleAiSuggestDescription = async () => {
    const currentName = getValues('name')?.trim()
    if (!currentName) {
      setAiError('Vui lòng nhập Tên nông sản trước để AI có thể phân tích và viết mô tả gợi ý!')
      return
    }
    setAiError(null)
    const catId = getValues('categoryId')
    const catName = categories.find((c) => c.categoryId === catId)?.name || 'Nông sản'
    const reg = getValues('region') || 'Đà Lạt & Lâm Đồng'

    try {
      const res = await aiSuggestMutation.mutateAsync({
        productName: currentName,
        categoryId: catId,
        categoryName: catName,
        origin: reg,
      })
      if (res.result?.suggestedDescription) {
        setValue('description', res.result.suggestedDescription, { shouldDirty: true })
        setIsAiGenerated(true)
        onInfo?.('AI đã gợi ý mô tả! Vui lòng kiểm tra và xác minh lại thông tin trước khi đăng bán.')
      }
    } catch (err: any) {
      setAiError(getErrorMessage(err) || 'Không thể tạo mô tả AI lúc này. Vui lòng thử lại.')
    }
  }

  const buildRejectedErrorMessage = (rejectedItems: { name: string; reason: string }[]) => {
    if (rejectedItems.length === 0) return null
    return rejectedItems.length > 1
      ? `Có ${rejectedItems.length} ảnh không đạt kiểm duyệt AI. Vui lòng xóa hoặc thay các ảnh viền đỏ bên dưới để tiếp tục.`
      : `Có 1 ảnh không đạt kiểm duyệt AI (${rejectedItems[0].reason}). Vui lòng xóa ảnh viền đỏ bên dưới để tiếp tục.`
  }

  const syncRejectedBanner = (
    images: SelectedProductImage[],
    statuses: Record<string, ImageCheckStatus>,
  ) => {
    const rejectedItems = images
      .filter((img) => statuses[img.id] === 'rejected')
      .map((img) => ({
        name: img.file.name,
        reason: img.errorReason || 'Ảnh không hợp lệ',
      }))
    setAiError(buildRejectedErrorMessage(rejectedItems))
  }

  const moderateAndUploadItem = async (
    item: SelectedProductImage,
  ): Promise<{ ok: boolean; url?: string; reason?: string }> => {
    if (!mountedRef.current) return { ok: false }
    setImageStatuses((prev) => ({ ...prev, [item.id]: 'checking' }))

    try {
      const currentName = getValues('name')?.trim() || undefined
      const currentCategoryId = getValues('categoryId')
      const res = await uploadService.uploadImage(item.file, 'products', {
        moderate: true,
        productName: currentName,
        categoryId: currentCategoryId,
      })
      const url = res.result?.url
      if (!url) throw new Error('Không nhận được URL ảnh từ server')

      if (!mountedRef.current || !selectedImagesRef.current.some((x) => x.id === item.id)) {
        return { ok: false }
      }

      setSelectedImages((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, uploadedUrl: url, errorReason: undefined } : x)),
      )
      setImageStatuses((prev) => {
        const next: Record<string, ImageCheckStatus> = { ...prev, [item.id]: 'passed' }
        syncRejectedBanner(selectedImagesRef.current, next)
        return next
      })
      return { ok: true, url }
    } catch (imgErr: any) {
      const reason = mapUploadError(imgErr)
      if (!mountedRef.current || !selectedImagesRef.current.some((x) => x.id === item.id)) {
        return { ok: false, reason }
      }
      setSelectedImages((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, uploadedUrl: undefined, errorReason: reason } : x)),
      )
      setImageStatuses((prev) => {
        const next: Record<string, ImageCheckStatus> = { ...prev, [item.id]: 'rejected' }
        const updatedList = selectedImagesRef.current.map((x) =>
          x.id === item.id ? { ...x, errorReason: reason } : x,
        )
        syncRejectedBanner(updatedList, next)
        return next
      })
      return { ok: false, reason }
    }
  }

  const runPrecheckBatch = async (items: SelectedProductImage[]) => {
    const CONCURRENCY = 3
    let cursor = 0
    const worker = async () => {
      while (cursor < items.length) {
        const current = items[cursor++]
        if (!current || !mountedRef.current) return
        if (!selectedImagesRef.current.some((x) => x.id === current.id)) continue
        await moderateAndUploadItem(current)
      }
    }
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, () => worker()))
  }

  const addImageFiles = (fileList: FileList | File[]) => {
    setAiError(null)
    const files = Array.from(fileList || [])
    if (files.length === 0) return

    const remainingSlots = MAX_PRODUCT_IMAGES - selectedImages.length
    if (remainingSlots <= 0) {
      setAiError(`Mỗi sản phẩm chỉ được tải lên tối đa ${MAX_PRODUCT_IMAGES} ảnh.`)
      return
    }

    const errorsList: string[] = []
    const accepted: SelectedProductImage[] = []

    for (const file of files) {
      if (!file.type.startsWith('image/')) {
        errorsList.push(`"${file.name}" không phải tệp hình ảnh hợp lệ`)
        continue
      }
      if (file.size > MAX_IMAGE_SIZE_BYTES) {
        errorsList.push(`"${file.name}" vượt quá 10MB`)
        continue
      }
      if (accepted.length >= remainingSlots) {
        errorsList.push(`chỉ nhận tối đa ${MAX_PRODUCT_IMAGES} ảnh cho mỗi sản phẩm`)
        break
      }
      accepted.push({
        id: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      })
    }

    if (accepted.length > 0) {
      const nextImages = [...selectedImagesRef.current, ...accepted]
      selectedImagesRef.current = nextImages
      setSelectedImages(nextImages)
      setImageStatuses((prev) => {
        const next = { ...prev }
        accepted.forEach((item) => {
          next[item.id] = 'pending'
        })
        return next
      })
      void runPrecheckBatch(accepted)
    }
    if (errorsList.length > 0) {
      setAiError(`Một số ảnh chưa được thêm: ${errorsList.join('; ')}.`)
    }
  }

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      addImageFiles(e.target.files)
    }
    e.target.value = ''
  }

  const handleRemoveImage = (index: number) => {
    setSelectedImages((prev) => {
      const target = prev[index]
      const next = prev.filter((_, idx) => idx !== index)
      selectedImagesRef.current = next
      if (target) {
        URL.revokeObjectURL(target.previewUrl)
        setImageStatuses((s) => {
          const copy = { ...s }
          delete copy[target.id]
          syncRejectedBanner(next, copy)
          return copy
        })
      }
      if (index === primaryIndex || primaryIndex >= next.length) {
        setPrimaryIndex(0)
      } else if (index < primaryIndex) {
        setPrimaryIndex((curr) => Math.max(0, curr - 1))
      }
      return next
    })
  }

  const handleRemoveRejectedImages = () => {
    setSelectedImages((prev) => {
      const currentPrimaryId = prev[primaryIndex]?.id
      const removedIds = new Set<string>()
      const next = prev.filter((img) => {
        if (imageStatuses[img.id] === 'rejected') {
          URL.revokeObjectURL(img.previewUrl)
          removedIds.add(img.id)
          return false
        }
        return true
      })
      selectedImagesRef.current = next
      setImageStatuses((s) => {
        const copy = { ...s }
        removedIds.forEach((id) => delete copy[id])
        syncRejectedBanner(next, copy)
        return copy
      })
      const nextPrimaryIdx = currentPrimaryId
        ? next.findIndex((img) => img.id === currentPrimaryId)
        : -1
      setPrimaryIndex(nextPrimaryIdx >= 0 ? nextPrimaryIdx : 0)
      return next
    })
  }

  const mapUploadError = (imgErr: any) => {
    const code = imgErr?.response?.data?.code ?? imgErr?.data?.code
    const rawMsg = getErrorMessage(imgErr)
    const isNotAgri =
      code === 3022 ||
      rawMsg.includes('3022') ||
      rawMsg.toLowerCase().includes('nông sản') ||
      rawMsg.toLowerCase().includes('agricultural') ||
      rawMsg.toLowerCase().includes('inappropriate')

    if (isNotAgri) {
      return 'Google Cloud Vision không nhận diện được nông sản thực tế trong ảnh'
    }
    if (code === 3024 || rawMsg.toLowerCase().includes('tối đa 8') || rawMsg.toLowerCase().includes('maximum of 8')) {
      return 'Mỗi sản phẩm chỉ được tối đa 8 hình ảnh'
    }
    if (code === 4002 || rawMsg.toLowerCase().includes('size') || rawMsg.toLowerCase().includes('dung lượng')) {
      return 'Dung lượng ảnh vượt quá 10MB'
    }
    return rawMsg || 'Tải ảnh thất bại'
  }

  const onSubmit = async (values: ProductFormValues) => {
    if (selectedImages.length === 0) {
      setAiError('Vui lòng chọn ít nhất 1 hình ảnh nông sản trước khi đăng bán!')
      return
    }

    if (selectedImages.some((img) => imageStatuses[img.id] === 'checking')) {
      setAiError('AI đang kiểm tra hình ảnh vừa chọn. Vui lòng đợi vài giây rồi thử lại.')
      return
    }

    const preRejected = selectedImages
      .filter((img) => imageStatuses[img.id] === 'rejected')
      .map((img) => ({
        name: img.file.name,
        reason: img.errorReason || 'Ảnh không hợp lệ',
      }))
    if (preRejected.length > 0) {
      setAiError(buildRejectedErrorMessage(preRejected))
      return
    }

    setSubmitting(true)
    setAiError(null)
    setUploadProgress(null)

    try {
      // 1. Sắp xếp ảnh chính lên đầu; chỉ tải & kiểm duyệt những ảnh chưa có uploadedUrl
      const orderedImages = [
        selectedImages[primaryIndex] || selectedImages[0],
        ...selectedImages.filter((_, idx) => idx !== primaryIndex),
      ].filter(Boolean)

      const resolvedUrls = new Map<string, string>()
      for (const item of orderedImages) {
        if (item.uploadedUrl) {
          resolvedUrls.set(item.id, item.uploadedUrl)
        }
      }

      const unverifiedImages = orderedImages.filter((item) => !resolvedUrls.has(item.id))
      if (unverifiedImages.length > 0) {
        const failedItems: { name: string; reason: string }[] = []
        for (let i = 0; i < unverifiedImages.length; i++) {
          const item = unverifiedImages[i]
          setUploadProgress(`Đang tải & thẩm định AI ảnh ${i + 1}/${unverifiedImages.length}...`)
          const checkRes = await moderateAndUploadItem(item)
          if (checkRes.ok && checkRes.url) {
            resolvedUrls.set(item.id, checkRes.url)
          } else {
            failedItems.push({
              name: item.file.name,
              reason: checkRes.reason || 'Ảnh không hợp lệ',
            })
          }
        }
        if (failedItems.length > 0) {
          setAiError(buildRejectedErrorMessage(failedItems))
          return
        }
      }

      // 2. Tất cả ảnh đã qua kiểm duyệt -> mới tạo bản ghi sản phẩm ở Backend (tránh tạo/xóa rác)
      setUploadProgress('Đang khởi tạo nông sản...')
      const res = await createMutation.mutateAsync({
        productName: values.name,
        categoryId: values.categoryId,
        unit: 'kg',
        sellingPrice: values.price,
        stockQuantity: values.stock,
        expiryDate: values.expiryDate,
        description: values.description,
        discountPercent: values.discountPercent,
        origin: values.region,
      })

      const newProductId = res.result?.productId ?? res.result?.id

      let uploadedCount = 0
      let primarySucceeded = false
      const failedImages: string[] = []

      if (newProductId) {
        for (let i = 0; i < orderedImages.length; i++) {
          const item = orderedImages[i]
          const cachedUrl = resolvedUrls.get(item.id)
          setUploadProgress(`Đang lưu ảnh nông sản ${i + 1}/${orderedImages.length}...`)
          try {
            await uploadImageMutation.mutateAsync({
              productId: newProductId,
              file: item.file,
              uploadedUrl: cachedUrl,
              isPrimary: i === 0,
              displayOrder: i,
            })
            uploadedCount += 1
            if (i === 0) primarySucceeded = true
            setImageStatuses((prev) => ({ ...prev, [item.id]: 'passed' }))
          } catch (imgErr: any) {
            setImageStatuses((prev) => ({ ...prev, [item.id]: 'rejected' }))
            const reason = mapUploadError(imgErr)
            failedImages.push(`${item.file.name} (${reason})`)
            if (i === 0) {
              break
            }
          }
        }

        if (!primarySucceeded || uploadedCount === 0 || failedImages.length > 0) {
          try {
            await deleteMutation.mutateAsync(newProductId)
          } catch (deleteErr) {
            console.error('Lỗi khi rollback sản phẩm chưa có ảnh hợp lệ:', deleteErr)
          }
          setAiError(
            failedImages.length > 1
              ? `Có ${failedImages.length} ảnh không đạt kiểm duyệt AI. Vui lòng xóa hoặc thay các ảnh viền đỏ bên dưới rồi thử lại.`
              : `Có 1 ảnh không đạt kiểm duyệt AI. Vui lòng xóa hoặc thay bằng ảnh nông sản rõ nét hơn.`,
          )
          return
        }
      }

      // 3. Fallback callback cho component cha
      if (onAddProduct && res.result) {
        onAddProduct({
          id: String(newProductId),
          name: values.name,
          category: (categories.find((c) => c.categoryId === values.categoryId)?.name ||
            'Nông sản') as any,
          price: values.price,
          originalPrice: values.price,
          discount: null,
          status: 'Chờ duyệt' as any,
          stock: values.stock,
          unit: 'kg',
          region: values.region || 'Đà Lạt',
          farmingType: values.farmingType || 'Hữu cơ',
          image:
            orderedImages[0]?.previewUrl ||
            'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=200&q=80',
        })
      }

      onInfo?.(`Đã gửi yêu cầu đăng bán: ${values.name}. Sản phẩm đang chờ Admin duyệt!`)
      void globalShowAlert(
        `Đăng bán nông sản "${values.name}" thành công với ${uploadedCount} ảnh! Sản phẩm đã được gửi và đang chờ Admin duyệt.`,
        'Thành công',
        'success',
      )
      onClose()
    } catch (err) {
      setAiError(getErrorMessage(err) || 'Không thể tạo sản phẩm. Vui lòng thử lại.')
    } finally {
      setUploadProgress(null)
      setSubmitting(false)
    }
  }

  const hasCheckingImages = selectedImages.some((img) => imageStatuses[img.id] === 'checking')
  const rejectedCount = selectedImages.filter((img) => imageStatuses[img.id] === 'rejected').length
  const hasRejectedImages = rejectedCount > 0
  const isBusy = submitting || createMutation.isPending
  const heroImage = selectedImages[primaryIndex] || selectedImages[0]

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-product-modal-title"
      onClick={() => !isBusy && onClose()}
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-sm animate-fadeIn"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-[28px] max-w-4xl w-full shadow-2xl border border-[#e2dcce] max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* Fixed Header */}
        <div className="px-6 py-4 border-b border-[#f1f4ed] bg-[#fafcf9] flex items-center justify-between gap-4 shrink-0">
          <div>
            <h3 id="add-product-modal-title" className="text-xl font-black text-[#1c2216] tracking-tight">
              Đăng Bán Nông Sản Mới
            </h3>
            <p className="text-xs text-[#737c6e] font-medium mt-0.5">
              Tải tối đa {MAX_PRODUCT_IMAGES} ảnh thực tế tại vườn và điền thông tin để niêm yết lên sàn CapNong
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowFormGuide((prev) => {
                  if (!prev) setGuideStepIdx(0)
                  return !prev
                })
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer border whitespace-nowrap ${
                showFormGuide
                  ? 'bg-[#326318] text-white border-[#326318]'
                  : 'bg-[#f4f7f1] hover:bg-[#e4ede0] text-[#326318] border-[#d6dcce]'
              }`}
              title="Hướng dẫn điền thông tin đăng bán nông sản"
            >
              <HelpCircle size={14} />
              <span>{showFormGuide ? 'Ẩn hướng dẫn' : 'Hướng dẫn'}</span>
            </button>
            <button
              type="button"
              onClick={() => !isBusy && onClose()}
              disabled={isBusy}
              aria-label="Đóng"
              className="p-2 rounded-full hover:bg-stone-100 text-stone-400 hover:text-stone-700 transition-colors cursor-pointer disabled:opacity-50"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Interactive Farmer Step-by-Step Guide Banner */}
        {showFormGuide && (
          <div className="px-6 py-3.5 bg-gradient-to-r from-[#eef7e7] via-[#f6fbf1] to-[#fafcf7] border-b border-[#d7e8ca] shrink-0 animate-fadeIn">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#326318] text-white text-[10px] font-black uppercase tracking-wider">
                    <Sparkles size={10} />
                    Hướng dẫn {guideStepIdx + 1}/{ADD_PRODUCT_GUIDE_STEPS.length}
                  </span>
                  <h4 className="text-xs font-black text-[#1c2216]">
                    {ADD_PRODUCT_GUIDE_STEPS[guideStepIdx].title}
                  </h4>
                </div>
                <p className="text-xs text-[#424d3b] leading-relaxed">
                  {ADD_PRODUCT_GUIDE_STEPS[guideStepIdx].tip}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                <button
                  type="button"
                  disabled={guideStepIdx === 0}
                  onClick={() => setGuideStepIdx((i) => Math.max(0, i - 1))}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-[#d6e2cc] text-[11px] font-bold text-[#35402e] hover:bg-[#f4f7f1] disabled:opacity-40 inline-flex items-center gap-0.5 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft size={13} /> Trước
                </button>
                {guideStepIdx < ADD_PRODUCT_GUIDE_STEPS.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setGuideStepIdx((i) => Math.min(ADD_PRODUCT_GUIDE_STEPS.length - 1, i + 1))}
                    className="px-3 py-1.5 rounded-lg bg-[#326318] hover:bg-[#254b12] text-white text-[11px] font-black inline-flex items-center gap-0.5 whitespace-nowrap cursor-pointer shadow-xs"
                  >
                    Tiếp <ChevronRight size={13} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowFormGuide(false)}
                    className="px-3 py-1.5 rounded-lg bg-[#326318] hover:bg-[#254b12] text-white text-[11px] font-black whitespace-nowrap cursor-pointer shadow-xs"
                  >
                    Đã hiểu
                  </button>
                )}
              </div>
            </div>

            <div className="mt-2.5 flex items-center gap-1.5">
              {ADD_PRODUCT_GUIDE_STEPS.map((step, idx) => (
                <button
                  key={step.key}
                  type="button"
                  onClick={() => setGuideStepIdx(idx)}
                  title={step.title}
                  aria-label={step.title}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === guideStepIdx
                      ? 'bg-[#326318] flex-[2]'
                      : idx < guideStepIdx
                        ? 'bg-[#326318]/45 flex-1 hover:bg-[#326318]/70'
                        : 'bg-[#d5e1cb] flex-1 hover:bg-[#bdd0ae]'
                  }`}
                />
              ))}
            </div>
          </div>
        )}

        {/* Form Body + Fixed Footer */}
        <form onSubmit={handleSubmit(onSubmit)} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 overflow-y-auto p-6 custom-scrollbar space-y-4">
            {/* AI Error Alert */}
            {aiError && (
              <div className="px-3.5 py-2.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-center justify-between gap-3">
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle size={16} className="text-rose-600 shrink-0 mt-0.5" />
                  <span className="leading-relaxed break-words">{aiError}</span>
                </div>
                {hasRejectedImages && !isBusy && (
                  <button
                    type="button"
                    onClick={handleRemoveRejectedImages}
                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold shrink-0 whitespace-nowrap transition-colors cursor-pointer"
                  >
                    {rejectedCount > 1 ? `Xóa ${rejectedCount} ảnh lỗi` : 'Xóa ảnh lỗi'}
                  </button>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column (5 cols): Multi-Image Cover Preview + 8-Slot Grid */}
              <div
                id="add-product-guide-images"
                className={`lg:col-span-5 space-y-3 lg:sticky lg:top-0 ${guideFocusClass('images')}`}
              >
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[#353d2f]">
                    Hình ảnh nông sản ({selectedImages.length}/{MAX_PRODUCT_IMAGES}) *
                  </label>
                  <span className="text-[10px] text-[#326318] flex items-center gap-1 font-extrabold bg-[#eef6e8] px-2 py-0.5 rounded-full border border-[#cde2be]">
                    <Sparkles size={11} /> AI Moderation
                  </span>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleImageSelect}
                />

                {/* Hero Cover Preview / Drag & Drop Box */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault()
                    if (selectedImages.length < MAX_PRODUCT_IMAGES) setDragActive(true)
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault()
                    setDragActive(false)
                    addImageFiles(e.dataTransfer.files)
                  }}
                  onClick={() => {
                    if (!heroImage && selectedImages.length < MAX_PRODUCT_IMAGES) {
                      fileInputRef.current?.click()
                    }
                  }}
                  className={`relative aspect-[4/3] w-full rounded-2xl overflow-hidden border-2 border-dashed transition-all flex items-center justify-center ${
                    dragActive
                      ? 'border-[#326318] bg-[#eef6e8]/80 ring-4 ring-[#326318]/15'
                      : heroImage
                        ? 'border-[#d8e3cf] bg-[#f4f7f1]'
                        : 'border-[#cfd8c6] hover:border-[#326318] bg-[#fbfdfa] cursor-pointer'
                  }`}
                >
                  {heroImage ? (
                    <>
                      <img
                        src={heroImage.previewUrl}
                        alt={heroImage.file.name}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 flex-wrap">
                        <span className="px-2.5 py-1 rounded-full bg-[#326318]/90 text-white text-[10px] font-black flex items-center gap-1 shadow">
                          <Star size={10} className="fill-amber-300 text-amber-300" />
                          <span>Ảnh đại diện chính</span>
                        </span>
                        <span className="px-2 py-1 rounded-full bg-black/60 text-white text-[10px] font-bold backdrop-blur-xs">
                          {formatFileSize(heroImage.file.size)}
                        </span>
                      </div>
                      {selectedImages.length < MAX_PRODUCT_IMAGES && !isBusy && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            fileInputRef.current?.click()
                          }}
                          className="absolute bottom-2.5 right-2.5 px-3 py-1.5 rounded-full bg-white/95 hover:bg-white text-[#1c2216] text-[11px] font-bold shadow flex items-center gap-1.5 cursor-pointer border border-[#dce4d5]"
                        >
                          <ImagePlus size={13} className="text-[#326318]" />
                          <span>Thêm ảnh</span>
                        </button>
                      )}
                      {dragActive && (
                        <div className="absolute inset-0 bg-[#326318]/75 text-white flex flex-col items-center justify-center gap-1.5 backdrop-blur-xs">
                          <UploadCloud size={28} />
                          <span className="text-xs font-black">Thả ảnh vào đây để thêm</span>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="px-5 text-center space-y-2">
                      <div className="w-12 h-12 rounded-2xl bg-[#eef6e8] text-[#326318] flex items-center justify-center mx-auto">
                        {dragActive ? <UploadCloud size={24} /> : <ImagePlus size={24} />}
                      </div>
                      <div>
                        <p className="text-xs font-extrabold text-[#1c2216]">
                          Kéo thả hoặc nhấn để chọn nhiều ảnh
                        </p>
                        <p className="text-[11px] text-[#737c6e] mt-1 leading-relaxed">
                          JPG, PNG, WEBP · Tối đa 10MB/ảnh · Tối đa {MAX_PRODUCT_IMAGES} ảnh.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* 4x2 Thumbnail Grid */}
                {selectedImages.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-4 gap-2">
                      {selectedImages.map((item, idx) => {
                        const isPrimary = idx === primaryIndex
                        const status = imageStatuses[item.id]
                        return (
                          <div
                            key={item.id}
                            onClick={() => !isBusy && setPrimaryIndex(idx)}
                            title={
                              item.errorReason
                                ? `${item.file.name} — ${item.errorReason}`
                                : isPrimary
                                  ? 'Đang là ảnh chính'
                                  : 'Nhấn để đặt làm ảnh chính'
                            }
                            className={`relative aspect-square rounded-xl overflow-hidden border-2 bg-[#f4f7f1] transition-all ${
                              !isBusy ? 'cursor-pointer' : ''
                            } ${
                              status === 'rejected'
                                ? 'border-rose-500 ring-2 ring-rose-500/20'
                                : isPrimary
                                  ? 'border-[#326318] ring-2 ring-[#326318]/25'
                                  : 'border-[#e2e8dc] hover:border-[#326318]/60'
                            }`}
                          >
                            <img
                              src={item.previewUrl}
                              alt={item.file.name}
                              className="w-full h-full object-cover"
                            />
                            {isPrimary && (
                              <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded-full bg-[#326318] text-white text-[9px] font-black flex items-center gap-0.5 shadow">
                                <Star size={8} className="fill-amber-300 text-amber-300" />
                                <span>Chính</span>
                              </span>
                            )}
                            {!isBusy && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleRemoveImage(idx)
                                }}
                                aria-label={`Xóa ${item.file.name}`}
                                title="Xóa ảnh"
                                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/65 hover:bg-rose-600 text-white flex items-center justify-center transition-colors cursor-pointer shadow"
                              >
                                <X size={11} />
                              </button>
                            )}
                            {status && status !== 'pending' && (
                              <div
                                className={`absolute inset-x-0 bottom-0 py-0.5 px-1 text-[9px] font-black text-white flex items-center justify-center gap-1 ${
                                  status === 'checking'
                                    ? 'bg-black/65'
                                    : status === 'passed'
                                      ? 'bg-emerald-600/90'
                                      : 'bg-rose-600/90'
                                }`}
                              >
                                {status === 'checking' && <Loader2 size={9} className="animate-spin" />}
                                {status === 'passed' && <CheckCircle2 size={9} />}
                                {status === 'rejected' && <AlertCircle size={9} />}
                                <span>
                                  {status === 'checking' ? 'AI xem' : status === 'passed' ? 'Đạt' : 'Từ chối'}
                                </span>
                              </div>
                            )}
                          </div>
                        )
                      })}

                      {selectedImages.length < MAX_PRODUCT_IMAGES && !isBusy && (
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="aspect-square rounded-xl border-2 border-dashed border-[#cfd8c6] hover:border-[#326318] bg-[#fbfdfa] hover:bg-[#f4f7f1] text-[#326318] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer"
                        >
                          <ImagePlus size={18} />
                          <span className="text-[10px] font-bold">Thêm</span>
                        </button>
                      )}
                    </div>
                    <p className="text-[10.5px] text-[#737c6e]">
                      Nhấn vào ảnh nhỏ để đặt làm <strong>ảnh đại diện chính</strong>.
                    </p>
                  </div>
                )}
              </div>

              {/* Right Column (7 cols): Product Info Fields */}
              <div className="lg:col-span-7 space-y-3.5">

          <div id="add-product-guide-identity" className={`space-y-3.5 ${guideFocusClass('identity')}`}>
          <div>
            <label htmlFor="product-name" className="block text-xs font-bold text-[#353d2f] mb-1">
              Tên nông sản *
            </label>
            <input
              id="product-name"
              type="text"
              required
              {...register('name')}
              aria-invalid={!!errors.name}
              placeholder="VD: Cà chua bi hữu cơ Đà Lạt"
              className={INPUT_CLASS}
            />
            <FieldError message={errors.name?.message} />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="product-category" className="block text-xs font-bold text-[#353d2f] mb-1">
                Danh mục *
              </label>
              <CustomSelect
                id="product-category"
                value={watch('categoryId') ?? (categories[0]?.categoryId || 1)}
                onChange={(val) => setValue('categoryId', Number(val), { shouldValidate: true })}
                options={categories.map((c) => ({
                  value: c.categoryId,
                  label: c.name,
                }))}
                placeholder="Chọn danh mục"
                error={!!errors.categoryId}
              />
              <FieldError message={errors.categoryId?.message} />
            </div>

            <div>
              <label htmlFor="product-unit" className="block text-xs font-bold text-[#353d2f] mb-1">
                Đơn vị tính *
              </label>
              <input
                id="product-unit"
                type="text"
                value="kg (Kilogram)"
                readOnly
                disabled
                className="w-full px-4 py-2.5 rounded-2xl bg-[#eef2e9] border border-[#dce4d5] text-xs font-bold text-[#326318] outline-none cursor-not-allowed"
              />
            </div>
          </div>
          </div>

          <div id="add-product-guide-pricing" className={`space-y-3.5 ${guideFocusClass('pricing')}`}>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="product-price" className="block text-xs font-bold text-[#353d2f] mb-1">
                Giá bán (đồng / kg) *
              </label>
              <input
                id="product-price"
                type="number"
                required
                {...register('price', { valueAsNumber: true })}
                aria-invalid={!!errors.price}
                placeholder="18000"
                className={INPUT_CLASS}
              />
              <FieldError message={errors.price?.message} />
            </div>

            <div>
              <label htmlFor="product-stock" className="block text-xs font-bold text-[#353d2f] mb-1">
                Số lượng tồn kho (kg) *
              </label>
              <input
                id="product-stock"
                type="number"
                required
                {...register('stock', { valueAsNumber: true })}
                aria-invalid={!!errors.stock}
                placeholder="100"
                className={INPUT_CLASS}
              />
              <FieldError message={errors.stock?.message} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="product-expiry" className="block text-xs font-bold text-[#353d2f] mb-1">
                Hạn sử dụng ước tính *
              </label>
              <input
                id="product-expiry"
                type="date"
                required
                {...register('expiryDate')}
                aria-invalid={!!errors.expiryDate}
                className={INPUT_CLASS}
              />
              <FieldError message={errors.expiryDate?.message} />
            </div>

            <div>
              <label htmlFor="product-discount" className="block text-xs font-bold text-[#353d2f] mb-1">
                Giảm giá (%)
              </label>
              <input
                id="product-discount"
                type="number"
                min={0}
                max={100}
                {...register('discountPercent', { valueAsNumber: true })}
                placeholder="0"
                className={INPUT_CLASS}
              />
            </div>
          </div>
          </div>

          <div id="add-product-guide-description" className={`space-y-3.5 ${guideFocusClass('description')}`}>
          <div>
            <label htmlFor="product-region" className="block text-xs font-bold text-[#353d2f] mb-1">
              Vùng trồng / Xuất xứ *
            </label>
            <CustomSelect
              id="product-region"
              value={isCustomRegion ? 'KHAC' : currentRegion}
              onChange={(val) => {
                if (val === 'KHAC') {
                  setIsCustomRegion(true)
                  setValue('region', '', { shouldValidate: true })
                } else {
                  setIsCustomRegion(false)
                  setValue('region', String(val), { shouldValidate: true })
                }
              }}
              options={REGION_OPTIONS}
              placeholder="Chọn vùng trồng"
              error={!!errors.region}
            />
            {isCustomRegion && (
              <input
                type="text"
                value={watch('region') || ''}
                onChange={(e) => setValue('region', e.target.value, { shouldValidate: true })}
                placeholder="Nhập tên vùng trồng / tỉnh thành cụ thể (VD: Đức Trọng, Lâm Đồng)"
                className={`${INPUT_CLASS} mt-2`}
                autoFocus
              />
            )}
            <FieldError message={errors.region?.message} />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-2">
                <label htmlFor="product-desc" className="text-xs font-bold text-[#353d2f]">
                  Mô tả nguồn gốc &amp; chất lượng
                </label>
                {descriptionValue.length > 0 && (
                  <span className="text-[11px] font-medium text-[#737c6e] tabular-nums">
                    {descriptionValue.length} ký tự
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleAiSuggestDescription}
                disabled={aiSuggestMutation.isPending}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#f4f7f1] hover:bg-[#e8eee3] text-[#326318] text-[11px] font-semibold transition-colors border border-[#e2e8dc] cursor-pointer disabled:opacity-50"
              >
                {aiSuggestMutation.isPending ? (
                  <Loader2 size={12} className="animate-spin text-[#326318]" />
                ) : (
                  <Sparkles size={12} className="text-amber-500" />
                )}
                <span>{aiSuggestMutation.isPending ? 'Đang viết mô tả...' : 'Trợ lý AI gợi ý mô tả'}</span>
              </button>
            </div>
            <textarea
              id="product-desc"
              rows={5}
              {...descField}
              ref={(el) => {
                descRegisterRef(el)
                descriptionRef.current = el
              }}
              placeholder="VD: Nông sản thu hoạch sáng nay tại vườn hữu cơ, vỏ hơi đốm nhẹ nhưng ruột giòn ngọt..."
              className={`${INPUT_CLASS} min-h-[124px] max-h-[240px] resize-y leading-relaxed`}
            />
            {isAiGenerated && (
              <div className="mt-1.5 px-3 py-1.5 rounded-xl bg-amber-50/90 border border-amber-200/80 text-amber-800 text-[11px] flex items-center justify-between gap-2 animate-fadeIn">
                <p className="flex-1 truncate" title="Nội dung do AI gợi ý. Vui lòng kiểm tra lại cho đúng thực tế trước khi đăng.">
                  <span className="font-bold text-amber-900">Gợi ý bởi AI</span> — Vui lòng kiểm tra lại thông tin cho đúng thực tế trước khi đăng.
                </p>
                <button
                  type="button"
                  onClick={() => setIsAiGenerated(false)}
                  aria-label="Đóng thông báo"
                  className="text-amber-500 hover:text-amber-800 font-bold px-1 cursor-pointer transition-colors shrink-0"
                  title="Đóng thông báo"
                >
                  ✕
                </button>
              </div>
            )}
          </div>
          </div>

              </div>
            </div>
          </div>

          {/* Fixed Footer */}
          <div
            id="add-product-guide-submit"
            className={`px-6 py-4 border-t border-[#f1f4ed] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0 transition-colors ${
              activeGuideKey === 'submit'
                ? 'bg-[#eef7e7] ring-2 ring-inset ring-[#326318]'
                : 'bg-[#fafcf9]'
            }`}
          >
            <p
              className={`text-[11px] font-medium ${
                hasRejectedImages ? 'text-rose-600 font-semibold' : 'text-[#737c6e]'
              }`}
            >
              {uploadProgress ||
                (hasCheckingImages
                  ? 'Đang kiểm duyệt AI cho các ảnh vừa chọn...'
                  : hasRejectedImages
                    ? `Còn ${rejectedCount} ảnh không đạt. Hãy xóa ảnh bị từ chối để tiếp tục đăng bán.`
                    : 'Ảnh chính đạt kiểm duyệt AI sẽ đưa nông sản vào hàng Chờ duyệt.')}
            </p>
            <div className="flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onClose}
                disabled={isBusy}
                className="px-4 py-2.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs font-bold text-stone-600 transition-colors cursor-pointer disabled:opacity-50"
              >
                Hủy bỏ
              </button>
              <button
                type="submit"
                disabled={isBusy || hasCheckingImages || hasRejectedImages}
                className="px-5 py-2.5 rounded-xl bg-[#326318] hover:bg-[#254b12] text-white font-black text-xs uppercase tracking-wider transition-all shadow-md cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-[#326318]"
              >
                {(isBusy || hasCheckingImages) && <Loader2 size={15} className="animate-spin" />}
                <span>
                  {uploadProgress || (hasCheckingImages ? 'Đang kiểm tra ảnh...' : 'Đăng Bán Nông Sản')}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  )
}
