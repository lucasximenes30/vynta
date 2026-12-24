import { NextRequest, NextResponse, after } from 'next/server'
import { getSession } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { createPromoCheckout, createSubscriptionCheckout } from '@/services/abacatepay.service'
import { getPromoEligibility } from '@/services/subscription.service'
import { currentPromo, normalizeTier, PLANS } from '@/lib/plans'
import { notifyAdminsPendingSale } from '@/services/push.service'
import { FacebookService } from '@/services/facebook.service'
import { enforceRateLimits } from '@/lib/rateLimit'

export async function POST(req: NextRequest) {
  try {
    const session = await getSession()

    if (!session) {
      console.log('[Payments/Create] 401 - No session found in cookies')
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const limited = await enforceRateLimits([{ key: `checkout:${session.userId}`, limit: 6, windowSec: 600 }])
    if (limited) return limited

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        billingCustomerId: true,
        metaFbp: true,
        metaFbc: true,
        signupIp: true,
        signupUserAgent: true,
      },
    })

    if (!user) {
      console.log('[Payments/Create] 404 - User not found:', session.userId)
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    let rawTier: unknown = 'pro'
    let sessionId: string | null = req.cookies.get('vynta_session_id')?.value ?? null

    try {
      const body = await req.json()
      if (body) {
        if (body.planTier) rawTier = body.planTier
        if (body.sessionId) sessionId = body.sessionId
      }
    } catch {
      // Body can be empty, default to 'pro'
    }

    const isPromo = rawTier === 'promo'
    const tier = normalizeTier(rawTier)
    const offer = currentPromo()
    const appUrl = req.nextUrl.origin

    if (isPromo && !(await getPromoEligibility(user.id))) {
      return NextResponse.json({ error: 'Esta oferta não está mais disponível para a sua conta.' }, { status: 400 })
    }

    // Refresh real-browser attribution from the user's checkout request so the subsequent
    // AbacatePay webhook always has the user's true IP, UA, fbp and fbc for Purchase CAPI.
    const checkoutIp = req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim()
      ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
      ?? req.headers.get('x-real-ip')?.trim()
      ?? undefined
    const checkoutUa = req.headers.get('user-agent')?.slice(0, 512) ?? undefined
    const checkoutFbp = req.cookies.get('_fbp')?.value?.slice(0, 255) || undefined
    const checkoutFbc = req.cookies.get('_fbc')?.value?.slice(0, 255) || undefined

    const effectiveIp = checkoutIp || user.signupIp || undefined
    const effectiveUa = checkoutUa || user.signupUserAgent || undefined
    const effectiveFbp = checkoutFbp || user.metaFbp || undefined
    const effectiveFbc = checkoutFbc || user.metaFbc || undefined

    const attributionUpdate: Record<string, string> = {}
    if (checkoutIp && checkoutIp !== user.signupIp) attributionUpdate.signupIp = checkoutIp
    if (checkoutUa && checkoutUa !== user.signupUserAgent) attributionUpdate.signupUserAgent = checkoutUa
    if (checkoutFbp && checkoutFbp !== user.metaFbp) attributionUpdate.metaFbp = checkoutFbp
    if (checkoutFbc && checkoutFbc !== user.metaFbc) attributionUpdate.metaFbc = checkoutFbc

    console.log(`[Payments/Create] Creating ${isPromo ? 'promo' : 'subscription'} checkout for ${user.email} (tier: ${tier})...`)

    const [checkout] = await Promise.all([
      isPromo
        ? createPromoCheckout({ userId: user.id, appUrl, sessionId, offer })
        : createSubscriptionCheckout({ userId: user.id, tier, appUrl, sessionId }),
      Object.keys(attributionUpdate).length > 0
        ? prisma.user.update({ where: { id: user.id }, data: attributionUpdate }).catch(() => {})
        : Promise.resolve(),
    ])

    const amountCents = isPromo ? offer.priceCents : PLANS[tier].priceCents
    const contentName = isPromo ? (offer.id === 'holiday' ? 'promo_holiday' : 'promo') : tier
    const eventId = `ic_${checkout.id}`

    console.log('[Payments/Create] ✓ Subscription checkout created:', checkout.id)

    after(async () => {
      await Promise.all([
        notifyAdminsPendingSale({
          checkoutId: checkout.id,
          name: user.name,
          email: user.email,
          tier,
          amountCents,
        }).catch((e) => {
          console.error('[Payments/Create] Falha ao enviar push admin:', e)
        }),
        FacebookService.sendEvent('InitiateCheckout', {
          email: user.email,
          name: user.name,
          phone: user.phone ?? undefined,
          externalId: user.id,
          value: amountCents / 100,
          currency: 'BRL',
          contentName,
          contentIds: [contentName],
          contentType: 'product',
          eventId,
          clientIpAddress: effectiveIp,
          clientUserAgent: effectiveUa,
          fbp: effectiveFbp,
          fbc: effectiveFbc,
        }, req.headers.get('referer') || 'https://www.vynta.digital/subscription').catch((e) => {
          console.error('[Payments/Create] Falha ao enviar InitiateCheckout pro Meta CAPI:', e)
        }),
      ])
    })

    return NextResponse.json({
      ok: true,
      provider: 'abacatepay',
      status: 'pending',
      redirectUrl: checkout.url,
      checkoutId: checkout.id,
      eventId,
    }, { status: 200 })
  } catch (err: any) {
    console.error('[Payments/Create] Error creating checkout:', err)
    return NextResponse.json({
      error: 'Não foi possível gerar o checkout de pagamento agora. Tente novamente em instantes.',
      details: process.env.NODE_ENV !== 'production' ? err?.message : undefined,
    }, { status: 500 })
  }
}
