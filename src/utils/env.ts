/** Nơi DUY NHẤT đọc import.meta.env. Code khác import ENV thay vì đọc env trực tiếp. */
const API_URL =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  'http://localhost:8080/api'

const PUBLIC_WEB_URL = (import.meta.env.VITE_PUBLIC_WEB_URL || '')
  .trim()
  .replace(/\/+$/, '')

export const ENV = {
  API_URL,
  /** Gốc server (không có /api), dùng cho file tĩnh như ảnh KYC. */
  API_ORIGIN: new URL(API_URL).origin,
  /** Domain web công khai dùng cho link chia sẻ / tiếp thị liên kết (vd https://capnong.com) */
  PUBLIC_WEB_URL,
} as const
