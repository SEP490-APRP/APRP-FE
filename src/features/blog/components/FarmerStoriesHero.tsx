import React from 'react'
import { Link } from 'react-router-dom'
import farmerForumBanner from '@/assets/farmer-forum-banner.jpg'

export const FarmerStoriesHero: React.FC = () => {
  return (
    <div className="relative flex h-72 w-full items-center justify-center overflow-hidden text-center shadow-lg sm:h-84 md:h-96 lg:h-[380px]">
      <img
        src={farmerForumBanner}
        alt="Bà con nông dân thu hoạch nông sản tươi sạch"
        fetchPriority="high"
        className="absolute inset-0 h-full w-full scale-105 object-cover object-center transition-transform duration-700"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/55 to-black/35" aria-hidden />

      <div className="relative z-10 mx-auto flex max-w-3xl flex-col items-center gap-3 px-4">
        <nav aria-label="Breadcrumb" className="text-caption font-medium text-white/85 sm:text-sm">
          <ol className="flex items-center gap-2">
            <li>
              <Link
                to="/"
                className="rounded hover:text-sun-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sun-300"
              >
                Trang chủ
              </Link>
            </li>
            <li aria-hidden>›</li>
            <li aria-current="page" className="font-bold text-sun-300">
              Chuyện nông dân
            </li>
          </ol>
        </nav>

        <h1 className="text-3xl font-black leading-tight tracking-tight text-white drop-shadow-lg sm:text-4xl md:text-5xl">
          Câu Chuyện Nông Dân
        </h1>

        <p className="max-w-xl text-xs leading-relaxed text-white/85 drop-shadow sm:text-sm md:text-base">
          Nơi sẻ chia những phóng sự mùa vụ chân thật, nhật ký cứu trợ nông sản và
          nhịp cầu tri ân giữa người tiêu dùng với những người nông dân Việt.
        </p>
      </div>
    </div>
  )
}
