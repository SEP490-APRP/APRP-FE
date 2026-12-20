import { useState, useEffect, useRef, type FormEvent } from 'react'
import {
  Leaf,
  Lock,
  Mail,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Store,
  Phone,
  User,
  MapPin,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Hourglass,
  Home,
  Upload,
  CreditCard,
  FileText,
  Sparkles,
  Truck,
  X,
  Check,
  Loader2,
} from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { useNavigate, useLocation } from 'react-router-dom'
import authBannerImg from '@/assets/auth-shelf-banner.jpg'
import logoIcon from '@/assets/logo-icon.png'
import {
  loginSchema,
  memberRegisterSchema,
  buyerRegisterSchema,
  shipperRegisterSchema,
  REGISTER_DEFAULTS,
  shopAccountSchema,
  shopKycSchema,
  type AuthUser,
  type LoginValues,
  type RegisterValues,
} from '@/features/auth'
import { ruleOf } from '@/features/auth/vehicleRules'
import { authService, uploadService, type UserResponse } from '@/services'
import { useAuth } from '@/stores'
import { validate, STORAGE_KEYS } from '@/utils'
import { AuthInput, AuthAddressInput } from '@/components/ui/Input'
import { CustomSelect } from '@/components/common/CustomSelect'

interface AuthPageProps {
  initialMode?: 'login' | 'register' | 'kyc_pending'
  initialRole?: 'buyer' | 'shop' | 'shipper'
  onLoginSuccess?: (user: AuthUser) => void
  onInfo?: (msg: string) => void
}

export default function AuthPage({
  initialMode = 'login',
  initialRole = 'buyer',
  onLoginSuccess,
  onInfo,
}: AuthPageProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const { login } = useAuth()
  const [mode, setMode] = useState<'login' | 'register' | 'kyc_pending'>(initialMode)
  const [selectedRole, setSelectedRole] = useState<'buyer' | 'shop' | 'shipper'>(initialRole)
  const [shopRegisterStep, setShopRegisterStep] = useState<1 | 2>(1)
  const [showReviewKycModal, setShowReviewKycModal] = useState(false)

  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [error, setError] = useState('')
  const [successNotice, setSuccessNotice] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Form đăng nhập / đăng ký: React Hook Form giữ giá trị, schema Zod (features/auth) kiểm tra.
  // Một form đăng ký chung cho mọi vai trò để không mất dữ liệu khi đổi vai trò hoặc bước.
  const loginForm = useForm<LoginValues>({ defaultValues: { identifier: '', password: '' } })
  const registerForm = useForm<RegisterValues>({ defaultValues: REGISTER_DEFAULTS })
  const {
    fullName: regFullName,
    phone: regPhone,
    email: regEmail,
    buyerAddress,
    shipperArea,
    shopName,
    shopAddress,
    shopRegion,
    shopFarmingType,
    shopBankName,
    shopBankAccount,
    shopBankHolder,
    dietPreference,
    shipperVehicle,
    licenseClass,
  } = useWatch({ control: registerForm.control })
  const [isCustomRegion, setIsCustomRegion] = useState(false)
  const [customRegionText, setCustomRegionText] = useState('')
  const [isCustomFarming, setIsCustomFarming] = useState(false)
  const [customFarmingText, setCustomFarmingText] = useState('')
  const [shopLogoPreview, setShopLogoPreview] = useState<string>('')
  const [shopCertPreview, setShopCertPreview] = useState<string>('')
  const [isUploadingLogo, setIsUploadingLogo] = useState(false)
  const [isUploadingCert, setIsUploadingCert] = useState(false)
  const logoInputRef = useRef<HTMLInputElement>(null)
  const certInputRef = useRef<HTMLInputElement>(null)

  // Sync with URL Hash changes
  useEffect(() => {
    const hash = window.location.hash.toLowerCase()
    if (hash.includes('dang-ky') || hash.includes('register')) {
      setMode('register')
    } else if (hash.includes('dang-nhap') || hash.includes('login')) {
      setMode('login')
    } else if (hash.includes('kyc') || hash.includes('cho-duyet')) {
      setMode('kyc_pending')
    }

    if (hash.includes('role=shop') || hash.includes('ban-nong-san') || hash.includes('nha-vuon')) {
      setSelectedRole('shop')
    } else if (hash.includes('role=shipper') || hash.includes('giao-hang')) {
      setSelectedRole('shipper')
    } else if (hash.includes('role=buyer')) {
      setSelectedRole('buyer')
    }

    const stateEmail = (location.state as { email?: string })?.email
    if (stateEmail) {
      loginForm.setValue('identifier', stateEmail)
      registerForm.setValue('email', stateEmail)
    }
  }, [location.state, loginForm, registerForm])

  // Standard Login Submit tích hợp API Backend Spring Boot
  const handleLoginSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError('')
    setSuccessNotice('')

    const formData = new FormData(e.currentTarget)
    const rawValues = loginForm.getValues()
    const mergedValues = {
      identifier: String(formData.get('identifier') ?? rawValues.identifier ?? ''),
      password: String(formData.get('password') ?? rawValues.password ?? ''),
    }

    const result = validate(loginSchema, mergedValues)
    if (!result.ok) {
      setError(result.error)
      return
    }
    const { identifier, password } = result.data
    const loginEmail = identifier.trim()

    setIsSubmitting(true)
    try {
      const response = await authService.login({
        email: loginEmail,
        password: password,
      })

      const token = response.result?.token
      if (!token) {
        throw new Error('Không nhận được token xác thực từ máy chủ.')
      }

      await processAuthToken(token, loginEmail)
    } catch (err: any) {
      console.error('Đăng nhập thất bại:', err)
      const errorCode = err?.data?.code || err?.response?.data?.code
      const msg = err?.data?.message || err?.response?.data?.message || err?.message

      // ErrorCode 1022: Account is not verified yet. Please verify your OTP
      if (
        errorCode === 1022 ||
        msg?.toLowerCase().includes('otp') ||
        msg?.toLowerCase().includes('not active') ||
        msg?.toLowerCase().includes('verify')
      ) {
        setError('Tài khoản chưa được kích hoạt OTP. Đang chuyển đến trang xác thực OTP...')
        setTimeout(() => {
          navigate('/xac-thuc-otp', { state: { email: loginEmail } })
        }, 1200)
        return
      }
      if (errorCode === 1025) {
        setError('Tài khoản đang chờ Ban Quản Trị phê duyệt trước khi có thể đăng nhập.')
        return
      }
      if (errorCode === 1026) {
        setError('Tài khoản đã bị khóa. Vui lòng liên hệ hỗ trợ.')
        return
      }
      if (errorCode === 1003) {
        setError('Email hoặc mật khẩu không chính xác.')
        return
      }
      setError(msg || 'Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.')
    } finally {
      setIsSubmitting(false)
    }
  }



  // Xử lý sau khi nhận được token JWT từ Backend (cả login thường và login Google)
  const processAuthToken = async (token: string, fallbackEmail?: string) => {
    localStorage.setItem(STORAGE_KEYS.TOKEN, token)
    localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, token)

    // 1. Giải mã token JWT lấy roles, sub (userId), email
    const payload = authService.parseJwt(token)

    // 2. Gọi API /users/me để lấy profile đầy đủ
    let profileUser: UserResponse | null = null
    try {
      const meRes = await authService.getMyInfo()
      if (meRes.result) {
        profileUser = meRes.result
      }
    } catch (meErr) {
      console.warn('Không thể tải profile /users/me:', meErr)
    }

    const mappedRole = authService.mapBackendRoleToFrontend([
      payload?.roles,
      profileUser?.role?.name,
      profileUser?.roleName,
    ])

    if (mappedRole === 'shipper') {
      localStorage.removeItem(STORAGE_KEYS.TOKEN)
      localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN)
      localStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN)
      setError('Tài khoản Tài xế (Shipper) không hỗ trợ đăng nhập trên web. Vui lòng tải ứng dụng CapNong trên điện thoại để đăng nhập.')
      return
    }

    // 3. Xây dựng SessionUser chuẩn dựa trên Role trích xuất từ JWT
    const sessionUser = profileUser
      ? authService.buildSessionUser(profileUser, mappedRole)
      : {
        id: String(payload?.sub || crypto.randomUUID()),
        name: payload?.email?.split('@')[0] || 'Thành viên CapNong',
        email: payload?.email || fallbackEmail || '',
        role: mappedRole,
        detail:
          mappedRole === 'shop'
            ? 'Chủ gian hàng nông sản'
            : mappedRole === 'admin'
              ? 'Quản trị viên hệ thống'
              : 'Thành viên CapNong',
      }

    // 4. Lưu vào Zustand Auth Store
    login(sessionUser, token)

    // Nếu là shop mới đăng ký đăng nhập lần đầu tiên -> kích hoạt tour
    if (mappedRole === 'shop') {
      const isNewShop = localStorage.getItem('capnong_new_registered_shop_flag') === 'true'
      const newShopEmail = localStorage.getItem('capnong_new_registered_shop_email')
      const currentEmail = (profileUser?.email || payload?.email || fallbackEmail || '').toLowerCase()

      if (isNewShop && (!newShopEmail || newShopEmail === currentEmail)) {
        sessionStorage.setItem('capnong_trigger_new_shop_tour', 'true')
        localStorage.removeItem('capnong_new_registered_shop_flag')
        localStorage.removeItem('capnong_new_registered_shop_email')
      }
    }

    setSuccessNotice(
      mappedRole === 'shop'
        ? 'Đăng nhập Gian Hàng thành công! Đang chuyển đến bảng quản lý...'
        : mappedRole === 'admin'
          ? 'Đăng nhập Quản Trị Viên thành công! Đang chuyển đến Admin Portal...'
          : 'Đăng nhập thành công! Đang chuyển hướng...',
    )

    if (onLoginSuccess) {
      onLoginSuccess(sessionUser)
    } else {
      if (mappedRole === 'admin') navigate('/admin', { replace: true })
      else if (mappedRole === 'shop') navigate('/shop', { replace: true })
      else navigate('/', { replace: true })
    }
  }

  // Google OAuth2 Login
  const handleGoogleLogin = () => {
    setError('')
    const googleClientId =
      import.meta.env.VITE_GOOGLE_CLIENT_ID ||
      '786286983607-nig82j6e4bpf41dj7edltsrbp4r5g35b.apps.googleusercontent.com'

    const google = (window as any).google
    if (google && google.accounts && google.accounts.oauth2) {
      setIsSubmitting(true)
      const client = google.accounts.oauth2.initTokenClient({
        client_id: googleClientId,
        scope: 'email profile openid',
        callback: async (tokenResponse: any) => {
          if (tokenResponse && tokenResponse.access_token) {
            try {
              const res = await authService.loginGoogle(tokenResponse.access_token)
              if (res.result?.token) {
                await processAuthToken(res.result.token)
              } else {
                setError('Không nhận được token xác thực từ máy chủ.')
              }
            } catch (err: any) {
              console.error('Đăng nhập Google thất bại:', err)
              const errorCode = err?.data?.code || err?.response?.data?.code
              const msg = err?.data?.message || err?.response?.data?.message || err?.message

              if (
                errorCode === 1022 ||
                msg?.toLowerCase().includes('otp') ||
                msg?.toLowerCase().includes('not active') ||
                msg?.toLowerCase().includes('verify')
              ) {
                setError('Tài khoản chưa được kích hoạt OTP. Đang chuyển đến trang xác thực OTP...')
                setTimeout(() => {
                  navigate('/xac-thuc-otp')
                }, 1200)
                return
              }

              if (errorCode === 1025) {
                setError('Tài khoản của bạn đang chờ Ban Quản Trị phê duyệt trước khi có thể đăng nhập.')
                return
              }

              if (errorCode === 1026) {
                setError('Tài khoản đã bị khóa. Vui lòng liên hệ hỗ trợ.')
                return
              }

              setError(msg || 'Đăng nhập Google thất bại. Vui lòng thử lại.')
            } finally {
              setIsSubmitting(false)
            }
          } else {
            setIsSubmitting(false)
            if (tokenResponse?.error) {
              console.warn('Google OAuth error:', tokenResponse.error)
            }
          }
        },
        error_callback: (err: any) => {
          setIsSubmitting(false)
          console.error('Google login error:', err)
        },
      })
      client.requestAccessToken()
      return
    }

    // Backend không cấu hình Spring OAuth2 redirect (/oauth2/authorization/google) nên báo lỗi rõ ràng nếu GIS script chưa sẵn sàng
    setError('Dịch vụ đăng nhập Google chưa sẵn sàng hoặc bị trình duyệt chặn. Vui lòng tải lại trang và thử lại.')
  }

  // Step 1 to Step 2 validation for Shop
  const handleProceedShopStep2 = (e: FormEvent) => {
    e.preventDefault()
    setError('')

    const values = registerForm.getValues()
    const result = validate(shopAccountSchema, values)
    if (!result.ok) {
      setError(result.error)
      return
    }

    if (!values.email || !values.email.includes('@')) {
      setError('Vui lòng nhập email hợp lệ để nhận mã xác thực OTP cho gian hàng')
      return
    }

    setShopRegisterStep(2)
  }

  const formatRegisterError = (err: any, defaultMsg: string): string => {
    const errorCode = err?.data?.code || err?.response?.data?.code
    const msg = err?.data?.message || err?.response?.data?.message || err?.message
    if (errorCode === 1001) {
      return 'Email này đã được sử dụng. Vui lòng đăng nhập hoặc sử dụng tính năng Đăng nhập với Google.'
    }
    if (errorCode === 1017) {
      return 'Số điện thoại này đã được đăng ký trong hệ thống.'
    }
    if (errorCode === 1032) {
      return 'Số Căn cước công dân (CCCD) này đã được đăng ký trong hệ thống.'
    }
    return msg || defaultMsg
  }

  // Final Register Submit
  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setSuccessNotice('')

    const values = registerForm.getValues()

    if (selectedRole === 'shop') {
      const result = validate(shopKycSchema, values)
      if (!result.ok) {
        setError(result.error)
        return
      }

      if (!values.email || !values.email.includes('@')) {
        setError('Vui lòng cung cấp email hợp lệ để nhận mã xác thực OTP')
        return
      }

      setIsSubmitting(true)
      try {
        await authService.registerShop({
          email: values.email.trim(),
          password: values.password,
          fullName: values.fullName.trim(),
          phoneNumber: values.phone.trim(),
          address: values.shopAddress?.trim() || 'Lâm Đồng, Việt Nam',
          cccd: values.cccd.trim(),
          shopName: values.shopName.trim(),
          logoUrl: shopLogoPreview || undefined,
          licenseImageUrl: shopCertPreview || undefined,
          description:
            values.shopDescription?.trim() ||
            `Khu vực: ${values.shopRegion}. Canh tác: ${values.shopFarmingType}`,
        })

        localStorage.setItem('capnong_new_registered_shop_flag', 'true')
        localStorage.setItem('capnong_new_registered_shop_email', values.email.trim().toLowerCase())

        setSuccessNotice('Đăng ký gian hàng thành công! Mã OTP đã được gửi đến email của bạn.')
        setTimeout(() => {
          navigate('/xac-thuc-otp', { state: { email: values.email.trim(), isShop: true } })
        }, 1000)
      } catch (err: any) {
        console.error('Đăng ký shop thất bại:', err)
        setError(formatRegisterError(err, 'Đăng ký gian hàng thất bại. Vui lòng kiểm tra lại thông tin.'))
      } finally {
        setIsSubmitting(false)
      }
      return
    }

    if (selectedRole === 'shipper') {
      const result = validate(shipperRegisterSchema, values)
      if (!result.ok) {
        setError(result.error)
        return
      }

      setIsSubmitting(true)
      try {
        await authService.registerShipper({
          email: values.email.trim(),
          password: values.password,
          fullName: values.fullName.trim(),
          phoneNumber: values.phone.trim(),
          address: values.shipperArea.trim(),
          cccd: values.cccd.trim(),
          vehicleNumber: values.vehicleNumber.trim(),
          vehicleType: values.shipperVehicle || 'MOTORBIKE',
          licenseClass: values.licenseClass.trim().toUpperCase(),
          license: values.licenseNumber.trim(),
        })
        setSuccessNotice('Đăng ký tài xế thành công! Mã OTP đã được gửi đến email của bạn.')
        setTimeout(() => {
          navigate('/xac-thuc-otp', { state: { email: values.email.trim(), isShipper: true } })
        }, 1000)
      } catch (err: any) {
        console.error('Đăng ký tài xế thất bại:', err)
        setError(formatRegisterError(err, 'Đăng ký tài xế thất bại. Vui lòng kiểm tra lại thông tin.'))
      } finally {
        setIsSubmitting(false)
      }
      return
    }

    // Buyer
    const result = validate(buyerRegisterSchema, values)
    if (!result.ok) {
      setError(result.error)
      return
    }

    setIsSubmitting(true)
    try {
      await authService.registerBuyer({
        email: values.email.trim(),
        password: values.password,
        fullName: values.fullName.trim(),
        phoneNumber: values.phone.trim(),
        address: values.buyerAddress.trim(),
        dietPreference: values.dietPreference || 'NON_VEGETARIAN',
      })
      setSuccessNotice('Đăng ký tài khoản thành công! Mã OTP đã được gửi đến email của bạn.')
      setTimeout(() => {
        navigate('/xac-thuc-otp', { state: { email: values.email.trim(), isBuyer: true } })
      }, 1000)
    } catch (err: any) {
      console.error('Đăng ký thất bại:', err)
      setError(formatRegisterError(err, 'Đăng ký thất bại. Vui lòng kiểm tra lại thông tin.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  function getRoleLabel(role: 'buyer' | 'shop' | 'shipper'): string {
    switch (role) {
      case 'buyer':
        return 'Khách Mua'
      case 'shop':
        return 'Nhà Vườn'
      case 'shipper':
        return 'Tài Xế'
    }
  }

  // Real Upload Handlers
  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setIsUploadingLogo(true)
    setError('')
    try {
      const res = await uploadService.uploadImage(file, 'shops')
      const uploadedUrl = res.result?.url || URL.createObjectURL(file)
      setShopLogoPreview(uploadedUrl)
    } catch (err: any) {
      console.warn('Lỗi upload logo lên BE, fallback URL preview:', err)
      setShopLogoPreview(URL.createObjectURL(file))
    } finally {
      setIsUploadingLogo(false)
      if (e.target) e.target.value = ''
    }
  }

  const handleCertChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setIsUploadingCert(true)
    setError('')
    try {
      const res = await uploadService.uploadImage(file, 'certificates')
      const uploadedUrl = res.result?.url || URL.createObjectURL(file)
      setShopCertPreview(uploadedUrl)
    } catch (err: any) {
      console.warn('Lỗi upload chứng nhận lên BE, fallback URL preview:', err)
      setShopCertPreview(URL.createObjectURL(file))
    } finally {
      setIsUploadingCert(false)
      if (e.target) e.target.value = ''
    }
  }

  return (
    <div className="relative min-h-[calc(100vh-80px)] w-full overflow-hidden flex items-center justify-center p-4 sm:p-6 lg:p-10 font-sans">
      {/* Background Image with Dark/Warm Gradient Overlay */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <img
          src={authBannerImg}
          alt="CapNong Farm Produce Background"
          className="w-full h-full object-cover object-center filter brightness-[0.92]"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 to-black/35 sm:to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/30" />
      </div>

      {/* Main Container */}
      <div className="relative z-10 w-full max-w-7xl mx-auto flex flex-col lg:flex-row items-center lg:items-start justify-between gap-8 sm:gap-12 py-2 sm:py-6">
        {/* ========================================================================= */}
        {/* LEFT SIDE: INSPIRATIONAL CALLOUT & BRAND MESSAGE                         */}
        {/* ========================================================================= */}
        <div className="w-full lg:w-1/2 flex flex-col justify-center text-white lg:pt-3">
          <div className="max-w-xl">
            {/* Tagline Badge */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-black/40 backdrop-blur-md border border-white/20 text-[#ffea79] text-xs font-bold uppercase tracking-wider mb-5 shadow-sm">
              <Sparkles size={14} className="text-[#ffea79]" />
              <span>Nền tảng kết nối Nông sản &amp; Người dùng</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl xl:text-6xl font-black text-white leading-[1.12] tracking-tight drop-shadow-md">
              Ngon lành
              <br />
              <span className="font-serif italic font-normal text-[#ffea79] text-[1.15em] mr-2">
                &amp;
              </span>
              Tiết kiệm
            </h1>

            <p className="mt-5 text-white/95 text-sm sm:text-base font-normal leading-relaxed max-w-lg drop-shadow">
              Giải cứu nông sản "kém sắc" nhưng vẹn nguyên dinh dưỡng, đồng hành cùng hàng nghìn nhà
              vườn và nông dân Việt kết nối trực tiếp với người tiêu dùng.
            </p>

            {/* Quick Benefits Pills */}
            <div className="mt-8 flex flex-wrap gap-2.5 text-xs sm:text-[13px]">
              <span className="px-3.5 py-2 rounded-2xl bg-black/45 backdrop-blur-md border border-white/25 text-white font-medium shadow-sm hover:bg-black/60 transition-colors">
                🌿 Tiết kiệm tới 60%
              </span>
              <span className="px-3.5 py-2 rounded-2xl bg-black/45 backdrop-blur-md border border-white/25 text-white font-medium shadow-sm hover:bg-black/60 transition-colors">
                🏡 Quyết toán 24h cho nhà vườn
              </span>
              <span className="px-3.5 py-2 rounded-2xl bg-black/45 backdrop-blur-md border border-white/25 text-white font-medium shadow-sm hover:bg-black/60 transition-colors">
                ⚡ Camera AI kiểm định 0.5s
              </span>
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* RIGHT SIDE: FLOATING AUTH CARD                                            */}
        {/* ========================================================================= */}
        <div className="w-full lg:w-[500px] shrink-0">
          <div className="bg-white/95 backdrop-blur-md rounded-[32px] sm:rounded-[36px] p-6 sm:p-8 shadow-2xl border border-white/60 text-[#1f241a] transition-all">
            {/* Feedback Alerts */}
            {successNotice && (
              <div className="mb-4 p-3.5 rounded-2xl bg-[#eaf5e1] border border-[#326318] text-[#2c5f11] flex items-center gap-2.5 text-xs sm:text-sm font-medium animate-fadeIn">
                <CheckCircle2 size={18} className="shrink-0 text-[#326318]" />
                <span>{successNotice}</span>
              </div>
            )}

            {error && (
              <div className="mb-4 p-3.5 rounded-2xl bg-[#fdeeed] border border-[#ea4335] text-[#c5221f] flex items-center gap-2.5 text-xs sm:text-sm font-medium animate-fadeIn">
                <AlertCircle size={18} className="shrink-0 text-[#c5221f]" />
                <span>{error}</span>
              </div>
            )}

            {/* =================================================================== */}
            {/* VIEW A: ĐĂNG NHẬP (LOGIN)                                          */}
            {/* =================================================================== */}
            {mode === 'login' && (
              <div>
                <div className="text-center mb-6">
                  <h2 className="text-2xl sm:text-3xl font-black text-[#1c2216] tracking-tight">
                    Chào mừng!
                  </h2>
                  <p className="text-xs sm:text-sm text-[#757d70] mt-1">
                    Đăng nhập để tiếp tục cùng CapNong
                  </p>
                </div>

                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  {/* Email / Username Input */}
                  <AuthInput
                    type="text"
                    required
                    icon={<Mail size={18} />}
                    {...loginForm.register('identifier')}
                    placeholder="Email hoặc Số điện thoại (VD: lienhe@capnong.vn)"
                    accentColor="green"
                  />

                  {/* Password Input */}
                  <AuthInput
                    type={showPassword ? 'text' : 'password'}
                    required
                    icon={<Lock size={18} />}
                    {...loginForm.register('password')}
                    placeholder="Mật khẩu"
                    accentColor="green"
                    rightElement={
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="hover:text-[#2c3325] p-1 cursor-pointer transition-colors"
                        tabIndex={-1}
                        title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    }
                  />

                  {/* Remember Me & Forgot Password */}
                  <div className="flex items-center justify-between text-xs pt-1">
                    <label className="flex items-center gap-2 text-[#636c5f] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="rounded w-4 h-4 text-[#326318] focus:ring-[#326318] accent-[#326318]"
                      />
                      <span>Ghi nhớ tôi</span>
                    </label>

                    <button
                      type="button"
                      onClick={() => navigate('/quen-mat-khau')}
                      className="font-bold text-[#326318] hover:underline"
                    >
                      Quên mật khẩu?
                    </button>
                  </div>

                  {/* Primary Login Button */}
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-3.5 sm:py-4 rounded-2xl bg-[#326318] hover:bg-[#254b12] text-white font-extrabold text-sm uppercase tracking-wide shadow-md hover:shadow-lg transition-all active:scale-[0.99] mt-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {isSubmitting ? 'ĐANG ĐĂNG NHẬP...' : 'ĐĂNG NHẬP NGAY'}
                  </button>


                  {/* Divider */}
                  <div className="relative my-4 flex items-center justify-center">
                    <div className="border-t border-[#e8ece3] w-full" />
                    <span className="bg-white px-3 text-[11px] text-[#8c9486] uppercase font-bold absolute">
                      Hoặc
                    </span>
                  </div>

                  {/* Google Login Button */}
                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    className="w-full py-3 rounded-2xl bg-white border border-[#dce0d8] hover:bg-[#f9faf8] text-xs font-bold text-[#343b2f] flex items-center justify-center gap-2.5 shadow-sm transition-all hover:border-[#b8c2b0] cursor-pointer"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      />
                    </svg>
                    <span>Đăng nhập với Google</span>
                  </button>
                </form>

                {/* Switch to Register */}
                <div className="mt-6 pt-4 border-t border-[#f0f3ec] flex items-center justify-between text-xs text-[#6e7769]">
                  <span>Mới biết đến CapNong?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register')
                      setError('')
                    }}
                    className="font-extrabold text-[#326318] hover:underline cursor-pointer"
                  >
                    Đăng ký tài khoản ngay
                  </button>
                </div>
              </div>
            )}

            {/* =================================================================== */}
            {/* VIEW B: ĐĂNG KÝ (REGISTER)                                         */}
            {/* =================================================================== */}
            {mode === 'register' && (
              <div>
                <div className="text-center mb-4">
                  <h2 className="text-2xl sm:text-3xl font-black text-[#1c2216] tracking-tight">
                    Tạo tài khoản mới
                  </h2>
                  <p className="text-xs sm:text-sm text-[#757d70] mt-0.5">
                    {selectedRole === 'shop'
                      ? `Đăng ký Nhà Vườn (Bước ${shopRegisterStep}/2)`
                      : 'Chọn vai trò tham gia cùng hệ sinh thái CapNong'}
                  </p>
                </div>

                {/* Role Selector: 1. Buyer, 2. Shop, 3. Shipper */}
                <div className="mb-4">
                  <label className="block text-xs font-extrabold text-[#31392c] mb-1.5">
                    Chọn vai trò của bạn: <span className="text-red-500">*</span>
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {/* 1. Buyer */}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRole('buyer')
                        setShopRegisterStep(1)
                      }}
                      className={`py-3 px-2 rounded-2xl border-2 text-center transition-all flex flex-col items-center justify-center gap-1.5 cursor-pointer ${selectedRole === 'buyer'
                        ? 'border-[#326318] bg-[#f1faea] shadow-sm'
                        : 'border-[#e4e7e0] bg-[#f8faf6] hover:border-[#ccd4c6]'
                        }`}
                    >
                      <span className="text-lg">🛒</span>
                      <div className="font-extrabold text-xs text-[#21291d]">1. Khách Mua</div>
                    </button>

                    {/* 2. Shop */}
                    <button
                      type="button"
                      onClick={() => setSelectedRole('shop')}
                      className={`py-3 px-2 rounded-2xl border-2 text-center transition-all flex flex-col items-center justify-center gap-1.5 cursor-pointer ${selectedRole === 'shop'
                        ? 'border-[#8a4e1d] bg-[#fdf5eb] shadow-sm'
                        : 'border-[#e4e7e0] bg-[#f8faf6] hover:border-[#ccd4c6]'
                        }`}
                    >
                      <span className="text-lg">🌾</span>
                      <div className="font-extrabold text-xs text-[#21291d]">2. Nhà Vườn</div>
                    </button>

                    {/* 3. Shipper */}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRole('shipper')
                        setShopRegisterStep(1)
                      }}
                      className={`py-3 px-2 rounded-2xl border-2 text-center transition-all flex flex-col items-center justify-center gap-1.5 cursor-pointer ${selectedRole === 'shipper'
                        ? 'border-[#2d6f78] bg-[#eef7f8] shadow-sm'
                        : 'border-[#e4e7e0] bg-[#f8faf6] hover:border-[#ccd4c6]'
                        }`}
                    >
                      <span className="text-lg">🚚</span>
                      <div className="font-extrabold text-xs text-[#21291d]">3. Tài Xế</div>
                    </button>
                  </div>
                </div>

                {/* ---------------------------------------------------- */}
                {/* SHOP REGISTRATION: STEP 1 (Credentials)             */}
                {/* ---------------------------------------------------- */}
                {selectedRole === 'shop' && shopRegisterStep === 1 && (
                  <form onSubmit={handleProceedShopStep2} className="space-y-3">
                    <div className="p-2.5 rounded-xl bg-[#fdf5eb] border border-[#f5ddbd] text-[11px] text-[#8a4e1d] font-semibold flex items-center gap-2">
                      <User size={15} className="shrink-0" />
                      <span>Bước 1: Thông tin chủ nông trại / người đại diện pháp lý</span>
                    </div>

                    <AuthInput
                      type="text"
                      required
                      icon={<User size={18} />}
                      {...registerForm.register('fullName')}
                      placeholder="Họ và tên chủ vườn / người đại diện *"
                      accentColor="brown"
                    />

                    <div className="grid grid-cols-2 gap-2">
                      <AuthInput
                        type="tel"
                        required
                        icon={<Phone size={16} />}
                        {...registerForm.register('phone')}
                        placeholder="Số điện thoại *"
                        accentColor="brown"
                      />
                      <AuthInput
                        type="email"
                        required
                        icon={<Mail size={16} />}
                        {...registerForm.register('email')}
                        placeholder="Email nhận mã OTP *"
                        accentColor="brown"
                      />
                    </div>

                    {/* CCCD Chủ hộ / Người đại diện */}
                    <AuthInput
                      type="text"
                      required
                      maxLength={12}
                      icon={<CreditCard size={16} />}
                      {...registerForm.register('cccd')}
                      placeholder="Số Căn cước công dân (CCCD 12 số) *"
                      accentColor="brown"
                    />

                    <div className="grid grid-cols-2 gap-2">
                      <AuthInput
                        type={showPassword ? 'text' : 'password'}
                        required
                        icon={<Lock size={16} />}
                        {...registerForm.register('password')}
                        placeholder="Mật khẩu *"
                        accentColor="brown"
                        rightElement={
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="hover:text-[#2c3325] p-1 cursor-pointer transition-colors"
                            tabIndex={-1}
                          >
                            {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                          </button>
                        }
                      />
                      <AuthInput
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        icon={<Lock size={16} />}
                        {...registerForm.register('confirmPassword')}
                        placeholder="Xác nhận MK *"
                        accentColor="brown"
                        rightElement={
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                            className="hover:text-[#2c3325] p-1 cursor-pointer transition-colors"
                            tabIndex={-1}
                          >
                            {showConfirmPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                          </button>
                        }
                      />
                    </div>

                    <button
                      type="submit"
                      className="w-full py-3.5 rounded-2xl bg-[#8a4e1d] hover:bg-[#6c3911] text-white font-extrabold text-xs sm:text-sm uppercase tracking-wide shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer mt-2"
                    >
                      <span>Tiếp Tục: Thiết Lập Gian Hàng &amp; KYC</span>
                      <ArrowRight size={16} />
                    </button>
                  </form>
                )}

                {/* ---------------------------------------------------- */}
                {/* SHOP REGISTRATION: STEP 2 (Shop KYC & Farm Details) */}
                {/* ---------------------------------------------------- */}
                {selectedRole === 'shop' && shopRegisterStep === 2 && (
                  <form onSubmit={handleRegisterSubmit} className="space-y-3">
                    <div className="p-2.5 rounded-xl bg-[#fdf5eb] border border-[#f5ddbd] text-[11px] text-[#8a4e1d] font-semibold flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Store size={15} className="shrink-0" />
                        <span>Bước 2: Xác thực Nông Trại &amp; Hồ Sơ Gian Hàng</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShopRegisterStep(1)}
                        className="text-xs font-bold text-[#8a4e1d] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <ArrowLeft size={13} />
                        <span>Quay lại</span>
                      </button>
                    </div>

                    {/* Shop Name */}
                    <AuthInput
                      type="text"
                      required
                      icon={<Store size={18} />}
                      {...registerForm.register('shopName')}
                      placeholder="Tên Nông Trại / Hợp Tác Xã / Cửa Hàng *"
                      accentColor="brown"
                    />

                    {/* Address & Region */}
                    <div className="grid grid-cols-2 gap-2">
                      <AuthAddressInput
                        type="text"
                        required
                        icon={<MapPin size={16} />}
                        {...registerForm.register('shopAddress')}
                        value={shopAddress}
                        onSelectSuggestion={(val) =>
                          registerForm.setValue('shopAddress', val, { shouldValidate: true })
                        }
                        placeholder="Địa chỉ vườn / Kho *"
                        accentColor="brown"
                      />
                      <CustomSelect
                        ariaLabel="Khu vực / vùng trồng"
                        variant="outline"
                        value={isCustomRegion ? 'Khác' : shopRegion || 'Đà Lạt & Lâm Đồng'}
                        onChange={(v) => {
                          const val = String(v)
                          if (val === 'Khác') {
                            setIsCustomRegion(true)
                            registerForm.setValue('shopRegion', customRegionText || '', { shouldValidate: true })
                          } else {
                            setIsCustomRegion(false)
                            registerForm.setValue('shopRegion', val, { shouldValidate: true })
                          }
                        }}
                        options={[
                          { value: 'Đà Lạt & Lâm Đồng', label: 'Đà Lạt & Lâm Đồng' },
                          { value: 'Miền Tây Nam Bộ', label: 'Miền Tây Nam Bộ' },
                          { value: 'Tây Nguyên', label: 'Tây Nguyên' },
                          { value: 'TP. Hồ Chí Minh', label: 'TP. Hồ Chí Minh' },
                          { value: 'Khác', label: 'Khác' },
                        ]}
                      />
                    </div>

                    {isCustomRegion && (
                      <div className="animate-in fade-in slide-in-from-top-1 duration-150">
                        <AuthInput
                          type="text"
                          required
                          icon={<MapPin size={16} />}
                          value={customRegionText}
                          onChange={(e) => {
                            setCustomRegionText(e.target.value)
                            registerForm.setValue('shopRegion', e.target.value, { shouldValidate: true })
                          }}
                          placeholder="Nhập tên khu vực / vùng trồng khác *"
                          accentColor="brown"
                        />
                      </div>
                    )}

                    {/* Farming Type */}
                    <div className="p-2.5 bg-[#f8faf6] rounded-2xl border border-[#cfd6c7] space-y-2">
                      <label className="block text-[10px] font-bold text-[#697263]">
                        Phương thức canh tác chính:
                      </label>
                      <CustomSelect
                        ariaLabel="Phương thức canh tác chính"
                        size="sm"
                        variant="outline"
                        value={isCustomFarming ? 'Khác' : shopFarmingType || 'Hữu cơ Organic'}
                        onChange={(v) => {
                          const val = String(v)
                          if (val === 'Khác') {
                            setIsCustomFarming(true)
                            registerForm.setValue('shopFarmingType', customFarmingText || '', { shouldValidate: true })
                          } else {
                            setIsCustomFarming(false)
                            registerForm.setValue('shopFarmingType', val, { shouldValidate: true })
                          }
                        }}
                        options={[
                          { value: 'Hữu cơ Organic', label: 'Hữu cơ Organic (Không phân thuốc hóa học)' },
                          { value: 'VietGAP', label: 'Tiêu chuẩn VietGAP / GlobalGAP' },
                          { value: 'Vườn tự nhiên', label: 'Thu hoạch tự nhiên (Rau củ xấu mã lành tính)' },
                          { value: 'Thủy canh', label: 'Thủy canh công nghệ cao' },
                          { value: 'Khác', label: 'Khác' },
                        ]}
                      />
                      {isCustomFarming && (
                        <div className="animate-in fade-in slide-in-from-top-1 duration-150">
                          <AuthInput
                            type="text"
                            required
                            value={customFarmingText}
                            onChange={(e) => {
                              setCustomFarmingText(e.target.value)
                              registerForm.setValue('shopFarmingType', e.target.value, { shouldValidate: true })
                            }}
                            placeholder="Nhập phương thức canh tác khác *"
                            accentColor="brown"
                          />
                        </div>
                      )}
                    </div>

                    {/* Shop Description */}
                    <AuthInput
                      type="text"
                      {...registerForm.register('shopDescription')}
                      placeholder="Mô tả nông sản chính / câu chuyện nhà vườn (Tùy chọn)"
                      accentColor="brown"
                    />

                    {/* Image Upload Previews */}
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleLogoChange}
                    />
                    <input
                      ref={certInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleCertChange}
                    />

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      {/* Logo Upload Box */}
                      {shopLogoPreview ? (
                        <div className="p-2 rounded-2xl border-2 border-[#326318] bg-[#f1faea] flex items-center justify-between gap-1.5 transition-all">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <img
                              src={shopLogoPreview}
                              alt="Logo vườn"
                              className="w-8 h-8 rounded-xl object-cover border border-[#b8dc9f] shrink-0"
                            />
                            <div className="min-w-0 text-left">
                              <span className="block text-[11px] font-bold text-[#326318] truncate">
                                Logo vườn
                              </span>
                              <button
                                type="button"
                                onClick={() => logoInputRef.current?.click()}
                                className="block text-[10px] text-[#55823b] hover:underline cursor-pointer"
                              >
                                Đổi ảnh
                              </button>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShopLogoPreview('')}
                            className="p-1 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                            title="Xóa logo"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isUploadingLogo}
                          onClick={() => logoInputRef.current?.click()}
                          className="p-2.5 rounded-2xl border-2 border-dashed border-[#d0d6c9] hover:border-[#8a4e1d] bg-white text-[#636c5f] text-center flex flex-col items-center gap-1 cursor-pointer transition-all hover:bg-[#fafaf8] disabled:opacity-50"
                        >
                          {isUploadingLogo ? (
                            <Loader2 size={16} className="animate-spin text-[#8a4e1d]" />
                          ) : (
                            <Upload size={16} />
                          )}
                          <span className="text-[11px] font-bold">
                            {isUploadingLogo ? 'Đang tải lên...' : '+ Tải Logo Vườn'}
                          </span>
                        </button>
                      )}

                      {/* Cert Upload Box */}
                      {shopCertPreview ? (
                        <div className="p-2 rounded-2xl border-2 border-[#326318] bg-[#f1faea] flex items-center justify-between gap-1.5 transition-all">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <img
                              src={shopCertPreview}
                              alt="Chứng nhận"
                              className="w-8 h-8 rounded-xl object-cover border border-[#b8dc9f] shrink-0"
                            />
                            <div className="min-w-0 text-left">
                              <span className="block text-[11px] font-bold text-[#326318] truncate">
                                Chứng nhận
                              </span>
                              <button
                                type="button"
                                onClick={() => certInputRef.current?.click()}
                                className="block text-[10px] text-[#55823b] hover:underline cursor-pointer"
                              >
                                Đổi ảnh
                              </button>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShopCertPreview('')}
                            className="p-1 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                            title="Xóa chứng nhận"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isUploadingCert}
                          onClick={() => certInputRef.current?.click()}
                          className="p-2.5 rounded-2xl border-2 border-dashed border-[#d0d6c9] hover:border-[#8a4e1d] bg-white text-[#636c5f] text-center flex flex-col items-center gap-1 cursor-pointer transition-all hover:bg-[#fafaf8] disabled:opacity-50"
                        >
                          {isUploadingCert ? (
                            <Loader2 size={16} className="animate-spin text-[#8a4e1d]" />
                          ) : (
                            <FileText size={16} />
                          )}
                          <span className="text-[11px] font-bold">
                            {isUploadingCert ? 'Đang tải lên...' : '+ Tải Chứng Nhận VietGAP'}
                          </span>
                        </button>
                      )}
                    </div>

                    {/* Final Submit Button */}
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full py-3.5 sm:py-4 rounded-2xl bg-[#8a4e1d] hover:bg-[#6c3911] text-white font-extrabold text-xs sm:text-sm uppercase tracking-wide shadow-md hover:shadow-lg transition-all active:scale-[0.99] mt-2 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      <ShieldCheck size={18} />
                      <span>{isSubmitting ? 'ĐANG NỘP HỒ SƠ...' : 'NỘP HỒ SƠ XÉT DUYỆT GIAN HÀNG'}</span>
                    </button>
                  </form>
                )}

                {/* ---------------------------------------------------- */}
                {/* BUYER / SHIPPER REGISTRATION FORM                   */}
                {/* ---------------------------------------------------- */}
                {selectedRole !== 'shop' && (
                  <form onSubmit={handleRegisterSubmit} className="space-y-3">
                    <AuthInput
                      type="text"
                      required
                      icon={<User size={18} />}
                      {...registerForm.register('fullName')}
                      placeholder={
                        selectedRole === 'shipper'
                          ? 'Họ và tên tài xế *'
                          : 'Họ và tên của bạn *'
                      }
                      accentColor={selectedRole === 'shipper' ? 'teal' : 'green'}
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <AuthInput
                        type="tel"
                        required
                        icon={<Phone size={17} />}
                        {...registerForm.register('phone')}
                        placeholder="Số điện thoại *"
                        accentColor={selectedRole === 'shipper' ? 'teal' : 'green'}
                      />
                      <AuthInput
                        type="email"
                        required
                        icon={<Mail size={17} />}
                        {...registerForm.register('email')}
                        placeholder="Email nhận mã OTP *"
                        accentColor={selectedRole === 'shipper' ? 'teal' : 'green'}
                      />
                    </div>

                    {selectedRole === 'buyer' && (
                      <>
                        <AuthAddressInput
                          type="text"
                          required
                          icon={<MapPin size={17} />}
                          {...registerForm.register('buyerAddress')}
                          value={buyerAddress}
                          onSelectSuggestion={(val) =>
                            registerForm.setValue('buyerAddress', val, { shouldValidate: true })
                          }
                          placeholder="Địa chỉ nhận hàng (Số nhà, Phường/Xã, Tỉnh/TP) *"
                          accentColor="green"
                        />

                        <div className="p-2.5 bg-[#f4f6f1] rounded-2xl border border-[#cfd6c7]">
                          <label className="block text-[11px] font-bold text-[#44503e] mb-1">
                            🥗 Nhu cầu / Phong cách dinh dưỡng:
                          </label>
                          <CustomSelect
                            ariaLabel="Nhu cầu và phong cách dinh dưỡng"
                            size="sm"
                            variant="outline"
                            value={dietPreference || 'NON_VEGETARIAN'}
                            onChange={(val) =>
                              registerForm.setValue('dietPreference', String(val), { shouldValidate: true })
                            }
                            options={[
                              { value: 'NON_VEGETARIAN', label: 'Đa dạng (Ăn uống thông thường)' },
                              { value: 'VEGETARIAN', label: 'Ăn chay (Không thịt cá)' },
                              { value: 'VEGAN', label: 'Thuần chay hoàn toàn (Plant-based)' },
                            ]}
                          />
                        </div>
                      </>
                    )}

                    {selectedRole === 'shipper' && (
                      <>
                        {/* CCCD Tài xế */}
                        <AuthInput
                          type="text"
                          required
                          maxLength={12}
                          icon={<CreditCard size={17} />}
                          {...registerForm.register('cccd')}
                          placeholder="Số Căn cước công dân tài xế (CCCD 12 số) *"
                          accentColor="teal"
                        />

                        <div className="p-3 bg-[#eef7f8] rounded-2xl border border-[#b2d5e0] space-y-2.5">
                          <div className="text-[11px] font-bold text-[#2d6f78] flex items-center gap-1.5">
                            <Truck size={15} />
                            <span>Thông tin phương tiện &amp; Khu vực hoạt động:</span>
                          </div>

                          <AuthInput
                            type="text"
                            required
                            {...registerForm.register('vehicleNumber')}
                            placeholder={`Biển số xe vận chuyển (VD: ${ruleOf(registerForm.watch('shipperVehicle')).plateExample}) *`}
                            accentColor="teal"
                          />
                          <p className="text-[11px] text-[#2d6f78]">
                            Xe này chở tối đa {ruleOf(registerForm.watch('shipperVehicle')).capacityKg.toLocaleString('vi-VN')} kg, cần giấy phép hạng {ruleOf(registerForm.watch('shipperVehicle')).licenses.join(', ')}. Chỉ nhận được đơn và chuyến vừa sức chở.
                          </p>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <CustomSelect
                              ariaLabel="Loại phương tiện vận chuyển"
                              size="sm"
                              variant="outline"
                              value={shipperVehicle || 'MOTORBIKE'}
                              onChange={(val) =>
                                registerForm.setValue('shipperVehicle', String(val), { shouldValidate: true })
                              }
                              options={[
                                { value: 'MOTORBIKE', label: 'Xe máy (Có thùng bảo ôn)' },
                                { value: 'VAN', label: 'Xe ba gác / bán tải (~500 kg)' },
                                { value: 'TRUCK_1T', label: 'Xe tải 1 tấn' },
                                { value: 'TRUCK_2T', label: 'Xe tải 2 tấn' },
                                { value: 'TRUCK_5T', label: 'Xe tải 5 tấn' },
                              ]}
                            />

                            <CustomSelect
                              ariaLabel="Hạng giấy phép lái xe"
                              size="sm"
                              variant="outline"
                              placeholder="Hạng giấy phép lái xe *"
                              value={licenseClass || ''}
                              onChange={(val) =>
                                registerForm.setValue('licenseClass', String(val), { shouldValidate: true })
                              }
                              options={ruleOf(shipperVehicle).licenses.map((l) => ({
                                value: l,
                                label: `Hạng ${l}`,
                              }))}
                            />

                            <AuthInput
                              type="text"
                              required
                              maxLength={12}
                              {...registerForm.register('licenseNumber')}
                              placeholder="Số giấy phép lái xe (12 số) *"
                              accentColor="teal"
                            />

                            <AuthAddressInput
                              type="text"
                              required
                              icon={<MapPin size={16} />}
                              {...registerForm.register('shipperArea')}
                              value={shipperArea}
                              onSelectSuggestion={(val) =>
                                registerForm.setValue('shipperArea', val, { shouldValidate: true })
                              }
                              placeholder="Khu vực hoạt động (VD: Quận 7, TP.HCM) *"
                              accentColor="teal"
                            />
                          </div>
                        </div>
                      </>
                    )}

                    <div className="grid grid-cols-2 gap-2.5">
                      <AuthInput
                        type={showPassword ? 'text' : 'password'}
                        required
                        icon={<Lock size={17} />}
                        {...registerForm.register('password')}
                        placeholder="Mật khẩu (tối thiểu 8 ký tự) *"
                        accentColor={selectedRole === 'shipper' ? 'teal' : 'green'}
                        rightElement={
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="p-1 text-[#8f9689] hover:text-[#2d3b28] transition-colors"
                            tabIndex={-1}
                          >
                            {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                          </button>
                        }
                      />

                      <AuthInput
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        icon={<Lock size={17} />}
                        {...registerForm.register('confirmPassword')}
                        placeholder="Nhập lại mật khẩu *"
                        accentColor={selectedRole === 'shipper' ? 'teal' : 'green'}
                        rightElement={
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                            className="p-1 text-[#8f9689] hover:text-[#2d3b28] transition-colors"
                            tabIndex={-1}
                          >
                            {showConfirmPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                          </button>
                        }
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className={`w-full py-3.5 sm:py-4 rounded-2xl ${selectedRole === 'shipper'
                        ? 'bg-[#2d6f78] hover:bg-[#205158]'
                        : 'bg-[#326318] hover:bg-[#254b12]'
                        } text-white font-extrabold text-sm uppercase tracking-wide shadow-md hover:shadow-lg transition-all active:scale-[0.99] mt-2 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed`}
                    >
                      <span>{isSubmitting ? 'ĐANG TẠO TÀI KHOẢN...' : 'HOÀN TẤT ĐĂNG KÝ'}</span>
                    </button>
                  </form>
                )}

                {/* Switch back to Login */}
                <div className="mt-5 pt-3.5 border-t border-[#f0f3ec] flex items-center justify-between text-xs text-[#6e7769]">
                  <span>Đã có tài khoản?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login')
                      setError('')
                    }}
                    className="font-extrabold text-[#326318] hover:underline cursor-pointer"
                  >
                    Đăng nhập ngay
                  </button>
                </div>
              </div>
            )}

            {/* =================================================================== */}
            {/* VIEW C: TRẠNG THÁI XÉT DUYỆT GIAN HÀNG (SHOP KYC PENDING STATUS)   */}
            {/* =================================================================== */}
            {mode === 'kyc_pending' && (
              <div className="text-center py-3 animate-fadeIn">
                {/* Status Animated Icon */}
                <div className="w-20 h-20 bg-[#fdf3e7] border-4 border-[#fae2c8] rounded-full flex items-center justify-center mx-auto mb-5 relative shadow-inner">
                  <Hourglass className="w-10 h-10 text-[#8a4e1d] animate-pulse" />
                  <div className="absolute -top-1 -right-1 w-6 h-6 bg-[#326318] border-2 border-white rounded-full flex items-center justify-center">
                    <Check size={12} className="text-white" />
                  </div>
                </div>

                <h3 className="text-xl sm:text-2xl font-black text-[#1c2216] mb-2 tracking-tight">
                  Hồ Sơ Gian Hàng Đang Chờ Duyệt!
                </h3>

                <p className="text-xs sm:text-sm text-[#5f6859] max-w-sm mx-auto mb-6 leading-relaxed">
                  Cảm ơn bạn đã nộp hồ sơ năng lực nhà vườn. Đội ngũ thẩm định chất lượng{' '}
                  <strong className="text-[#326318]">CapNong</strong> sẽ kiểm tra và kích hoạt gian
                  hàng trong vòng <strong className="text-[#1c2216]">24h – 48h</strong> làm việc.
                </p>

                {/* Progress Mini Cards */}
                <div className="grid grid-cols-2 gap-3 text-left mb-6">
                  <div className="p-3.5 rounded-2xl bg-[#f4f8f0] border border-[#d6ebd0] flex items-start gap-2.5">
                    <CheckCircle2 size={18} className="text-[#326318] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-bold text-[#1f291a]">Thông tin chủ vườn</div>
                      <div className="text-[10px] text-[#326318] font-bold">Đã tiếp nhận</div>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[#fdf5eb] border border-[#f3ddc0] flex items-start gap-2.5">
                    <Hourglass size={18} className="text-[#8a4e1d] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-bold text-[#1f291a]">Xác thực Gian hàng</div>
                      <div className="text-[10px] text-[#8a4e1d] font-bold">Đang thẩm định</div>
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowReviewKycModal(true)}
                    className="w-full py-3 rounded-2xl bg-white border border-[#d4d9ce] hover:bg-[#f6f8f4] text-xs font-bold text-[#353c2e] transition-all cursor-pointer shadow-sm"
                  >
                    Xem lại hồ sơ đã gửi
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const shopUser: AuthUser = {
                        name: shopName || 'Nhà Vườn Đang Chờ Duyệt',
                        email: regEmail || `${regPhone}@capnong.vn`,
                        phone: regPhone || '0900 000 000',
                        role: 'shop',
                        shopName: shopName || 'Gian Hàng Nhà Vườn',
                        detail: `${shopRegion} · Hồ sơ đang thẩm định`,
                        kycStatus: 'PENDING',
                      }
                      if (onLoginSuccess) onLoginSuccess(shopUser)
                    }}
                    className="w-full py-3.5 rounded-2xl bg-[#326318] hover:bg-[#254b12] text-white font-extrabold text-xs sm:text-sm uppercase tracking-wide shadow-md transition-all cursor-pointer"
                  >
                    Truy cập Gian hàng (Chế độ xem trước)
                  </button>

                  <a
                    href="/"
                    className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#6a7364] hover:text-[#326318] pt-2"
                  >
                    <Home size={14} />
                    <span>Quay về trang chủ</span>
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MODAL: XEM LẠI HỒ SƠ KYC ĐÃ NỘP (REVIEW SUBMITTED SHOP KYC PROFILE)        */}
      {/* ========================================================================= */}
      {showReviewKycModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-[32px] max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-[#e2dcce] relative max-h-[90vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setShowReviewKycModal(false)}
              className="absolute right-5 top-5 p-2 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-700 transition-colors"
            >
              <X size={20} />
            </button>

            <div className="flex items-center gap-3 mb-6">
              <div className="w-12 h-12 rounded-2xl bg-[#fdf5eb] border border-[#f5ddbd] flex items-center justify-center text-[#8a4e1d]">
                <Store size={24} />
              </div>
              <div>
                <h3 className="text-xl font-black text-[#1c2216]">Hồ Sơ Nông Trại Đã Gửi</h3>
                <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#fdf5eb] text-[#8a4e1d] text-[10px] font-bold uppercase mt-0.5">
                  <Hourglass size={11} /> Đang chờ ban quản trị duyệt
                </div>
              </div>
            </div>

            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-2xl bg-[#f8faf6] border border-[#e5ece0] space-y-2">
                <div className="font-extrabold text-[#326318] uppercase tracking-wider text-[10px]">
                  1. Thông tin Chủ Vườn &amp; Liên Hệ
                </div>
                <div className="grid grid-cols-2 gap-2 text-[#3b4334]">
                  <div>
                    <strong>Họ tên:</strong> {regFullName || 'Nguyễn Văn Nông Dân'}
                  </div>
                  <div>
                    <strong>Số điện thoại:</strong> {regPhone || '0988 123 456'}
                  </div>
                  <div className="col-span-2">
                    <strong>Email:</strong> {regEmail || 'caudat.farm@capnong.vn'}
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#fdfaf3] border border-[#eeddc7] space-y-2">
                <div className="font-extrabold text-[#8a4e1d] uppercase tracking-wider text-[10px]">
                  2. Thông tin Gian Hàng &amp; Vùng Canh Tác
                </div>
                <div className="space-y-1 text-[#3b4334]">
                  <div>
                    <strong>Tên gian hàng:</strong> {shopName || 'HTX Nông Sản Sạch Cầu Đất'}
                  </div>
                  <div>
                    <strong>Địa chỉ kho / vườn:</strong>{' '}
                    {shopAddress || 'Cầu Đất, TP. Đà Lạt, Lâm Đồng'}
                  </div>
                  <div>
                    <strong>Khu vực:</strong> {shopRegion}
                  </div>
                  <div>
                    <strong>Phương thức canh tác:</strong> {shopFarmingType}
                  </div>
                  {(shopLogoPreview || shopCertPreview) && (
                    <div className="pt-2 flex items-center gap-3 border-t border-[#eeddc7]/60">
                      {shopLogoPreview && (
                        <div className="flex items-center gap-1.5">
                          <img
                            src={shopLogoPreview}
                            alt="Logo"
                            className="w-7 h-7 rounded-lg object-cover border border-[#eeddc7]"
                          />
                          <span className="text-[10px] text-stone-600 font-semibold">Logo vườn</span>
                        </div>
                      )}
                      {shopCertPreview && (
                        <div className="flex items-center gap-1.5">
                          <img
                            src={shopCertPreview}
                            alt="Chứng nhận"
                            className="w-7 h-7 rounded-lg object-cover border border-[#eeddc7]"
                          />
                          <span className="text-[10px] text-stone-600 font-semibold">Chứng nhận VietGAP</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#f8faf6] border border-[#e5ece0] space-y-2">
                <div className="font-extrabold text-[#2d6f78] uppercase tracking-wider text-[10px]">
                  3. Tài Khoản Quyết Toán
                </div>
                <div className="grid grid-cols-2 gap-2 text-[#3b4334]">
                  <div>
                    <strong>Ngân hàng:</strong> {shopBankName}
                  </div>
                  <div>
                    <strong>Số tài khoản:</strong> {shopBankAccount || '1029384756'}
                  </div>
                  <div className="col-span-2">
                    <strong>Chủ tài khoản:</strong>{' '}
                    {shopBankHolder || regFullName || 'NGUYEN VAN A'}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setShowReviewKycModal(false)}
                className="w-full py-3 rounded-2xl bg-[#326318] hover:bg-[#254b12] text-white font-extrabold text-xs uppercase tracking-wide transition-all shadow-md"
              >
                Đã hiểu &amp; Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
