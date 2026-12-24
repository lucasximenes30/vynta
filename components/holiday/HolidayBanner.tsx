'use client'

import Image from 'next/image'
import { ArrowRight } from 'lucide-react'
import TrackedCTA from '@/components/landing/TrackedCTA'
import { HOLIDAY_OFFER, PLANS, currentPromo, formatBRL } from '@/lib/plans'
import { useHolidaySeason } from './useHolidaySeason'

/** Year-end special highlighted above the plans on the landing page. */
export default function HolidayBanner({ initial }: { initial: boolean }) {
  const active = useHolidaySeason(initial)
  const offer = currentPromo()
  if (!active || offer.id !== 'holiday') return null

  return (
    <div className="relative mt-12 grid items-center gap-6 overflow-hidden rounded-3xl border border-sprout-lime/40 bg-gradient-to-br from-[#294e48] to-[#211d2c] p-7 text-center md:grid-cols-[180px_1fr] md:p-9 md:text-left">
      <Image src="/assets/mascot/holiday-v1.webp" alt="Brotô de braços cruzados e sorrindo, com chapéu de Natal" width={640} height={640} sizes="180px" className="mx-auto h-auto w-40 md:w-full" />
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sprout-lime">Especial de fim de ano · até {HOLIDAY_OFFER.endsLabel}</p>
        <h3 className="mt-3 text-balance font-display text-3xl font-semibold tracking-tight text-[#f5f2fa] md:text-4xl">
          {offer.periodLabel} por {offer.priceLabel}
        </h3>
        <p className="mt-3 text-sm leading-relaxed text-[#d8d3e4]">
          {offer.chargeLabel} via Pix ou cartão, em vez de {formatBRL(offer.regularCents)}. Sem renovação automática: depois, se quiser continuar, o plano mensal é {formatBRL(PLANS.pro.priceCents)}. Para contas novas ou em teste.
        </p>
        <TrackedCTA href="/register?offer=fim-de-ano" location="holiday_offer" className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-sprout-lime px-7 py-4 font-semibold text-[#294e48] transition hover:bg-brand-200 active:scale-[0.98] sm:w-auto">
          Aproveitar a promoção <ArrowRight className="h-4 w-4" />
        </TrackedCTA>
      </div>
    </div>
  )
}
