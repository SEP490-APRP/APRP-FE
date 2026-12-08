import { Phone, MapPin, Mail } from 'lucide-react'
import { Link } from 'react-router-dom'
import logoIcon from '@/assets/logo-icon.png'

export default function Footer({ onInfo: _onInfo }: { onInfo?: (s: string) => void }) {
  const handleProcessClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const el = document.getElementById('quy-trinh')
    if (el) {
      e.preventDefault()
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  return (
    <footer className="site-footer">
      <div className="page-container footer-grid">
        <div>
          <Link to="/" className="flex gap-2.5 items-center text-xl font-bold text-white mb-2">
            <img
              src={logoIcon}
              alt="CapNong"
              className="h-9 w-auto object-contain"
            />
            <span>CapNong</span>
          </Link>
          <p>
            Nền tảng kết nối người tiêu dùng với nông dân Việt Nam, trân trọng từng mùa vụ và giảm
            lãng phí thực phẩm.
          </p>
        </div>
        <div>
          <h3>Dành cho người mua</h3>
          <Link to="/nong-san-tuoi">Khám phá nông sản tươi</Link>
          <Link to="/combo-tui-mu">Combo &amp; Túi mù</Link>
          <Link to="/quy-trinh" onClick={handleProcessClick}>
            Quy trình giải cứu 4 bước
          </Link>
          <Link to="/ke-hoach-an-uong">Kế hoạch ăn uống AI</Link>
          <Link to="/bao-mat-thong-tin">Chính sách bảo mật</Link>
        </div>
        <div>
          <h3>Hỗ trợ &amp; Hợp tác</h3>
          <Link to="/cau-chuyen-nong-dan">Chuyện nhà vườn Việt Nam</Link>
          <Link to="/chien-dich">Chiến dịch cứu trợ mùa vụ</Link>
        </div>
        <div>
          <h3>Liên hệ CapNong</h3>
          <p className="footer-contact-item">
            <MapPin size={16} className="shrink-0" aria-hidden="true" />
            <span>TP. Hồ Chí Minh &amp; Đà Lạt</span>
          </p>
          <p className="footer-contact-item">
            <Phone size={16} className="shrink-0" aria-hidden="true" />
            <span>8:00 – 21:00 mỗi ngày</span>
          </p>
          <a href="mailto:nongsanxaumavn@gmail.com" className="footer-contact-item footer-contact-link">
            <Mail size={16} className="shrink-0" aria-hidden="true" />
            <span>nongsanxaumavn@gmail.com</span>
          </a>
        </div>
      </div>
      <div className="page-container footer-bottom">
        <span>© 2026 CapNong. Vì nông dân, vì môi trường.</span>
        <Link
          to="/bao-mat-thong-tin"
          className="hover:underline text-white font-medium cursor-pointer"
        >
          Bảo mật thông tin
        </Link>
      </div>
    </footer>
  )
}
