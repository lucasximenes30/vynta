'use client'

import { HOLIDAY_OFFER, currentPromo } from '@/lib/plans'
import { useHolidaySeason } from './useHolidaySeason'

/** Thin strip at the top of the landing page pointing at the plans. */
export default function HolidayRibbon({ initial }: { initial: boolean }) {
  const active = useHolidaySeason(initial)
  const offer = currentPromo()
  if (!active || offer.id !== 'holiday') return null

  return (
    <a href="#planos" className="relative z-20 block bg-[#294e48] px-4 pb-2.5 pt-6 text-center text-[13px] font-semibold leading-snug text-[#f5f2fa] sm:text-sm">
      Especial de fim de ano: {offer.periodLabel} por {offer.priceLabel}, até {HOLIDAY_OFFER.endsLabel}. <span className="text-sprout-lime underline underline-offset-2">Ver oferta</span>
    </a>
  )
}
