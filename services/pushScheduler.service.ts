import { prisma } from '@/lib/prisma'
import { userHasAccess } from '@/lib/access'
import { currentPromo, isPromoEligible } from '@/lib/plans'
import { listUserNotifications } from '@/services/notification.service'
import { DEFAULT_PREFERENCES, isPushConfigured, sendToSubscriptions, type PushPayload } from '@/services/push.service'

/**
 * Scheduled Web Push reminders. Called by the cron route; safe to run at any frequency:
 * every push is claimed in `push_logs` (userId + key) before it is sent, so overlapping or
 * repeated runs never notify twice. What gets sent depends on each user's local time:
 *  - morning (07h–11h): "resumo do dia" — agenda + contas num único push. Sempre enviado
 *    quando ao menos uma das categorias está ligada, mesmo vazio ("dia livre"), mais o
 *    aviso de trial no último dia
 *  - evening (19h–22h): pending habits, "did you log your spending today?" (or a "volte" nudge
 *    when the app wasn't opened for 2+ days)
 *  - 09h–21h: first-month offer (trial days 3/5, days 1/5 after expiry), promo month ending
 *  - any time (06h–23h): agenda reminders — per-event offsets (5 min…1 week before);
 *    events without a choice keep the legacy 60-minute default (needs a frequent cron)
 */

const MORNING = [7, 11]
const EVENING = [19, 22]
const EVENT_WINDOW_MIN = 60
// Cadência máxima do cron externo: o lembrete dispara no tick que encerra na hora
// alvo (chega até TICK_MIN antes do pedido, nunca depois). Offsets que colapsam no
// mesmo tick viram um único push — fica o maior offset.
const TICK_MIN = 15
const NO_REMINDERS = -1
const DAY_MS = 24 * 60 * 60 * 1000
const CONCURRENCY = 6

type Local = { day: string; hour: number; minute: number; midnight: Date }

function localTime(timeZone: string, now: Date): Local {
  let parts: Intl.DateTimeFormatPart[]
  try {
    parts = new Intl.DateTimeFormat('en-CA', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(now)
  } catch {
    return localTime(DEFAULT_PREFERENCES.timezone, now)
  }
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00'
  const day = `${get('year')}-${get('month')}-${get('day')}`
  const hour = Number(get('hour'))
  const minute = Number(get('minute'))
  const offset = Date.parse(`${day}T${get('hour')}:${get('minute')}:00Z`) - Math.floor(now.getTime() / 60000) * 60000
  return { day, hour, minute, midnight: new Date(Date.parse(`${day}T00:00:00Z`) - offset) }
}

const inRange = (h: number, [from, to]: number[]) => h >= from && h <= to

function listNames(names: string[], max = 2) {
  const shown = names.slice(0, max).join(', ')
  return names.length > max ? `${shown} e mais ${names.length - max}` : shown
}

function reminderBody(diffMin: number, startTime: string) {
  if (diffMin <= 0) return `Começa agora (${startTime})`
  if (diffMin < 60) return `Começa às ${startTime} — em ${diffMin} min`
  if (diffMin < 1440) {
    const h = Math.floor(diffMin / 60)
    const m = diffMin % 60
    return `Começa às ${startTime} — em ${h}h${m ? ` ${m}min` : ''}`
  }
  const d = Math.round(diffMin / 1440)
  return `Começa em ${d} ${d === 1 ? 'dia' : 'dias'} — ${startTime}`
}

async function mapLimit<T>(items: T[], limit: number, fn: (item: T) => Promise<void>) {
  let i = 0
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) await fn(items[i++])
  }))
}

interface Planned { userId: string; key: string; payload: PushPayload }

const REENGAGE_DAYS = [2, 3, 5, 7, 10, 14]

/**
 * `users.lastSeenAt` only exists since the activity heartbeat shipped. The oldest recorded value
 * marks that moment, so accounts that predate it aren't treated as "away since signup".
 */
export async function activityTrackingStart(): Promise<Date | null> {
  const agg = await prisma.user.aggregate({ _min: { lastSeenAt: true } })
  return agg._min.lastSeenAt
}

/** Last time the user opened the app; accounts never seen count from signup (or tracking start). */
export function lastSeenOrFallback(user: { lastSeenAt: Date | null; createdAt: Date }, trackingStart: Date): Date {
  if (user.lastSeenAt) return user.lastSeenAt
  return user.createdAt > trackingStart ? user.createdAt : trackingStart
}

export async function runScheduledPushes(now = new Date()) {
  if (!isPushConfigured()) return { skipped: 'VAPID keys not configured' }

  const users = await prisma.user.findMany({
    where: { pushSubscriptions: { some: {} } },
    select: {
      id: true, name: true, createdAt: true, role: true, plan: true,
      subscriptionStatus: true, subscriptionEndDate: true, subscriptionExpiresAt: true, subscriptionId: true, lastSeenAt: true,
      canUseFinance: true, canUseHabits: true, canUseAgenda: true,
      notificationPrefs: { select: { bills: true, agenda: true, habits: true, dailyLog: true, timezone: true } },
      pushSubscriptions: { select: { id: true, endpoint: true, p256dh: true, auth: true } },
    },
  })

  const planned: Planned[] = []
  const ctx = users.map((u) => {
    const prefs = u.notificationPrefs ?? DEFAULT_PREFERENCES
    return { user: u, prefs, local: localTime(prefs.timezone, now), hasAccess: userHasAccess(u, now.getTime()) }
  })

  const offer = currentPromo(now.getTime())
  const promoSentence = offer.id === 'holiday'
    ? `seus 2 primeiros meses saem por ${offer.priceLabel} até 31/12`
    : `seu 1º mês sai por ${offer.priceLabel}`

  // Trial ending: the only reminder sent to users still on the free trial's last day, regardless of slot.
  for (const { user, local } of ctx) {
    if (user.plan !== 'FREE_TRIAL' || !user.subscriptionExpiresAt || !inRange(local.hour, [9, 21])) continue
    const msLeft = user.subscriptionExpiresAt.getTime() - now.getTime()
    if (msLeft > 0 && msLeft <= DAY_MS) {
      planned.push({
        userId: user.id,
        key: `trial-ending:${user.subscriptionExpiresAt.toISOString().slice(0, 10)}`,
        payload: {
          title: 'Último dia do seu teste grátis',
          body: `Continue com tudo que você já organizou: ${promoSentence}.`,
          url: '/subscription?offer=promo&source=push',
          tag: 'trial',
        },
      })
    }
  }

  for (const { user, local } of ctx) {
    if (!inRange(local.hour, [9, 21])) continue

    // First-month offer while the trial runs (days 3 and 5) and after it ends (days 1 and 5 after).
    if (user.plan === 'FREE_TRIAL' && user.subscriptionExpiresAt && isPromoEligible(user, false, now.getTime())) {
      const trialDay = Math.floor((now.getTime() - user.createdAt.getTime()) / DAY_MS) + 1
      const daysAfter = Math.floor((now.getTime() - user.subscriptionExpiresAt.getTime()) / DAY_MS) + 1
      const during = now < user.subscriptionExpiresAt
      if ((during && (trialDay === 3 || trialDay === 5)) || (!during && (daysAfter === 1 || daysAfter === 5))) {
        planned.push({
          userId: user.id,
          key: during ? `promo-offer:trial-day-${trialDay}` : `promo-offer:expired-day-${daysAfter}`,
          payload: during
            ? { title: 'Está gostando do Vynta?', body: `Assinando agora, ${promoSentence}.`, url: '/subscription?offer=promo&source=push', tag: 'promo' }
            : { title: 'Seus dados continuam salvos', body: `Volte a usar o Vynta: ${promoSentence}.`, url: '/subscription?offer=promo&source=push', tag: 'promo' },
        })
      }
    }

    // One-time promo month ending (3 days and 1 day before): invite to the recurring plan.
    if (user.subscriptionId?.startsWith('promo_') && user.subscriptionEndDate) {
      const daysLeft = Math.ceil((user.subscriptionEndDate.getTime() - now.getTime()) / DAY_MS)
      if (daysLeft === 3 || daysLeft === 1) {
        planned.push({
          userId: user.id,
          key: `promo-ending:${user.subscriptionEndDate.toISOString().slice(0, 10)}:${daysLeft}`,
          payload: {
            title: daysLeft === 1 ? 'Seu período promocional acaba amanhã' : 'Seu período promocional acaba em 3 dias',
            body: 'Escolha um plano para continuar com lembretes, relatórios e tudo que você organizou.',
            url: '/subscription?source=push',
            tag: 'promo-ending',
          },
        })
      }
    }
  }

  const active = ctx.filter((c) => c.hasAccess)
  const morning = active.filter((c) => inRange(c.local.hour, MORNING))
  const evening = active.filter((c) => inRange(c.local.hour, EVENING))
  const daytime = active.filter((c) => c.user.canUseAgenda !== false && c.prefs.agenda && inRange(c.local.hour, [6, 23]))

  const habitUsers = evening.filter((c) => c.prefs.habits && c.user.canUseHabits)
  const logUsers = evening.filter((c) => c.prefs.dailyLog && c.user.canUseFinance)
  const agendaDays = [...new Set(daytime.map((c) => c.local.day))]

  const [habits, lastTx, events] = await Promise.all([
    habitUsers.length
      ? prisma.habit.findMany({
          where: { userId: { in: habitUsers.map((c) => c.user.id) }, isActive: true },
          orderBy: { order: 'asc' },
          select: {
            userId: true, title: true,
            checkins: { where: { date: { in: [...new Set(habitUsers.map((c) => c.local.day))] }, completed: true }, select: { date: true } },
          },
        })
      : [],
    logUsers.length
      ? prisma.transaction.groupBy({
          by: ['userId'],
          where: { userId: { in: logUsers.map((c) => c.user.id) } },
          _max: { createdAt: true },
        })
      : [],
    daytime.length
      ? prisma.calendarEvent.findMany({
          where: {
            userId: { in: daytime.map((c) => c.user.id) },
            // janela larga: um lembrete de "1 semana antes" precisa enxergar eventos até +7d
            OR: agendaDays.map((day) => ({
              date: { gte: new Date(`${day}T00:00:00Z`), lte: new Date(Date.parse(`${day}T00:00:00Z`) + 7 * DAY_MS - 1) },
            })),
          },
          orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
          select: { id: true, userId: true, title: true, date: true, startTime: true, isAllDay: true, reminders: true },
        })
      : [],
  ])

  // Evening: habits still open today
  for (const { user, local } of habitUsers) {
    const mine = habits.filter((h) => h.userId === user.id)
    const pending = mine.filter((h) => !h.checkins.some((c) => c.date === local.day))
    if (mine.length === 0 || pending.length === 0) continue
    const done = mine.length - pending.length
    planned.push({
      userId: user.id,
      key: `habits:${local.day}`,
      payload: {
        title: pending.length === 1 ? `Falta 1 hábito hoje: ${pending[0].title}` : `Faltam ${pending.length} hábitos hoje`,
        body: done > 0
          ? `Você já fez ${done} de ${mine.length}. ${pending.length === 1 ? 'Marque antes de dormir e mantenha a sequência.' : `Falta: ${listNames(pending.map((h) => h.title))}.`}`
          : `${listNames(pending.map((h) => h.title))}. Marque antes de dormir e mantenha a sequência.`,
        url: '/habits?source=push',
        tag: 'habits',
        ttl: 3 * 3600,
      },
    })
  }

  // Evening: user hasn't opened the app for 2+ days → "volte" nudge (on days 2, 3, 5, 7, 10 and 14 away).
  // Replaces the "gastou algo hoje?" reminder for that user on that evening.
  const trackingStart = await activityTrackingStart()
  const reengaged = new Set<string>()
  if (trackingStart) {
    for (const { user } of evening) {
      const since = lastSeenOrFallback(user, trackingStart)
      const away = Math.floor((now.getTime() - since.getTime()) / DAY_MS)
      if (!REENGAGE_DAYS.includes(away)) continue
      reengaged.add(user.id)
      const name = user.name.trim().split(/\s+/)[0]
      planned.push({
        userId: user.id,
        key: `reengage:${since.toISOString().slice(0, 10)}:${away}`,
        payload: {
          title: away <= 3 ? `Poxa, ${name}, sentimos sua falta` : `Faz ${away} dias que você não aparece`,
          body: away <= 3
            ? 'Vi que você não está usando o Vynta. Bora colocar os gastos em dia? Leva 2 minutos.'
            : 'Seus dados continuam salvos. Volte e veja como está o seu mês.',
          url: '/dashboard?add=expense&source=push-reengage',
          tag: 'reengage',
          ttl: 6 * 3600,
        },
      })
    }
  }

  // Evening: nothing logged today (only for people who use the finance side or just signed up)
  const lastTxByUser = new Map(lastTx.map((t) => [t.userId, t._max.createdAt]))
  for (const { user, local } of logUsers) {
    if (reengaged.has(user.id)) continue
    const last = lastTxByUser.get(user.id)
    if (last && last >= local.midnight) continue
    const engaged = (last && now.getTime() - last.getTime() < 14 * DAY_MS) || now.getTime() - user.createdAt.getTime() < 14 * DAY_MS
    if (!engaged) continue
    planned.push({
      userId: user.id,
      key: `daily-log:${local.day}`,
      payload: {
        title: 'Gastou algo hoje?',
        body: 'Anote em 5 segundos e feche o dia sabendo exatamente pra onde foi o dinheiro.',
        url: '/dashboard?add=expense&source=push',
        tag: 'daily-log',
        ttl: 3 * 3600,
        actions: [
          { action: 'expense', title: 'Anotar gasto', url: '/dashboard?add=expense&source=push' },
          { action: 'income', title: 'Anotar entrada', url: '/dashboard?add=income&source=push' },
        ],
      },
    })
  }

  // Morning: "resumo do dia" — agenda e contas num único push, uma vez ao dia.
  // Enviado até quando não há nada ("dia livre"), para o usuário saber que o Vynta conferiu.
  const billsByUser = new Map<string, { type: string; title: string }[]>()
  const invoiceBillsByUser = new Map<string, Awaited<ReturnType<typeof listUserNotifications>>>()
  await mapLimit(morning.filter((c) => c.prefs.bills && c.user.canUseFinance), CONCURRENCY, async ({ user, local }) => {
    const [y, mo, d] = local.day.split('-').map(Number)
    const all = await listUserNotifications(user.id, new Date(y, mo - 1, d, 12))
    billsByUser.set(user.id, all
      .filter((n) => n.sourceType !== 'card_limit' && (n.type === 'today' || (n.type === 'upcoming' && n.days === 1) || (n.type === 'late' && n.days <= 3))))
    invoiceBillsByUser.set(user.id, all)
  })

  // Invoice reminders 7/3/1 days before due (+ on the due day): dedicated pushes, one per slot.
  for (const { user, local } of morning) {
    for (const n of invoiceBillsByUser.get(user.id) ?? []) {
      if (n.sourceType !== 'card_bill') continue
      const d = n.type === 'today' ? 0 : n.type === 'upcoming' ? n.days : null
      if (d === null || (d !== 0 && d !== 1 && d !== 3 && d !== 7)) continue
      const dueStr = new Date(n.dueDate).toISOString().slice(0, 10)
      planned.push({
        userId: user.id,
        key: `invoice:${n.sourceTxId}:${dueStr}:${d}`,
        payload: {
          title: n.title,
          body: n.description,
          url: '/cards?source=push',
          tag: 'invoice',
          ttl: 10 * 3600,
          localKey: `invoice:${n.sourceTxId}:${dueStr}:${d}`,
        },
      })
    }
  }

  for (const { user, local, prefs } of morning) {
    const parts: string[] = []
    let nEvents = 0
    let nLate = 0
    let nTodayBills = 0

    if (prefs.agenda && user.canUseAgenda !== false) {
      const today = events.filter((e) => e.userId === user.id && e.date.toISOString().slice(0, 10) === local.day)
      nEvents = today.length
      parts.push(nEvents
        ? `${nEvents === 1 ? '1 compromisso' : `${nEvents} compromissos`}: ${
            today.map((e) => (e.startTime && !e.isAllDay ? `${e.startTime} ${e.title}` : e.title)).slice(0, 3).join(', ')
          }${nEvents > 3 ? ` e mais ${nEvents - 3}` : ''}`
        : 'agenda livre')
    }

    if (prefs.bills && user.canUseFinance) {
      const bills = billsByUser.get(user.id) ?? []
      const late = bills.filter((b) => b.type === 'late')
      const todayB = bills.filter((b) => b.type === 'today')
      const tomorrow = bills.filter((b) => b.type === 'upcoming')
      nLate = late.length
      nTodayBills = todayB.length
      if (late.length) parts.push(`${late.length === 1 ? '1 conta atrasada' : `${late.length} contas atrasadas`}: ${listNames(late.map((b) => b.title))}`)
      else if (todayB.length) parts.push(`${todayB.length === 1 ? '1 conta vence hoje' : `${todayB.length} contas vencem hoje`}: ${listNames(todayB.map((b) => b.title))}`)
      else if (tomorrow.length) parts.push(`${tomorrow.length === 1 ? '1 conta vence amanhã' : `${tomorrow.length} contas vencem amanhã`}: ${listNames(tomorrow.map((b) => b.title))}`)
      else parts.push('nenhuma conta vencendo')
    }

    if (!parts.length) continue
    planned.push({
      userId: user.id,
      key: `day-digest:${local.day}`,
      payload: {
        title: nLate ? (nLate === 1 ? '1 conta atrasada' : `${nLate} contas atrasadas`)
          : nEvents ? (nEvents === 1 ? '1 compromisso hoje' : `${nEvents} compromissos hoje`)
          : nTodayBills ? (nTodayBills === 1 ? 'Conta vence hoje' : `${nTodayBills} contas vencem hoje`)
          : 'Dia livre por aqui',
        body: parts.join(' · '),
        url: nLate || nTodayBills ? '/finances?source=push' : nEvents ? '/calendar?source=push' : '/dashboard?source=push',
        tag: 'day-digest',
        ttl: 8 * 3600,
      },
    })
  }

  // Agenda: lembretes por evento. reminders: [] = padrão 60 min, [-1] = desligado,
  // demais = offsets em minutos antes do início. nowMinAbs é "minutos desde a
  // meia-noite local" e startAbs projeta eventos de +0..+7 dias na mesma régua.
  for (const { user, local } of daytime) {
    const nowMinAbs = local.hour * 60 + local.minute
    const todayStart = Date.parse(`${local.day}T00:00:00Z`)
    for (const e of events) {
      if (e.userId !== user.id || e.isAllDay || !e.startTime || e.reminders.includes(NO_REMINDERS)) continue
      const dayOffset = Math.round((Date.parse(`${e.date.toISOString().slice(0, 10)}T00:00:00Z`) - todayStart) / DAY_MS)
      if (dayOffset < 0 || dayOffset > 7) continue
      const [h, m] = e.startTime.split(':').map(Number)
      const startAbs = dayOffset * 1440 + h * 60 + m
      const offsets = e.reminders.length ? e.reminders.filter((r) => r > 0) : [EVENT_WINDOW_MIN]
      const due = offsets.filter((r) => startAbs - r - TICK_MIN < nowMinAbs && nowMinAbs <= startAbs - r)
      if (due.length === 0) continue
      const offset = Math.max(...due)
      const diff = startAbs - nowMinAbs
      planned.push({
        userId: user.id,
        key: `event:${e.id}:${e.startTime}:${offset}:${local.day}`,
        payload: {
          title: e.title,
          body: reminderBody(diff, e.startTime),
          url: '/calendar?source=push',
          tag: `event-${e.id}`,
          ttl: Math.max(diff, 1) * 60,
        },
      })
    }
  }

  if (planned.length === 0) return { users: users.length, planned: 0, sent: 0 }

  // Claim first, send after: a key that already exists (previous run) is silently skipped.
  const claimed = await prisma.pushLog.createManyAndReturn({
    data: planned.map(({ userId, key }) => ({ userId, key })),
    skipDuplicates: true,
    select: { userId: true, key: true },
  })
  const claimedSet = new Set(claimed.map((c) => `${c.userId}|${c.key}`))
  const subsByUser = new Map(users.map((u) => [u.id, u.pushSubscriptions]))

  let sent = 0
  const failed: Planned[] = []
  await mapLimit(planned.filter((p) => claimedSet.has(`${p.userId}|${p.key}`)), CONCURRENCY, async (p) => {
    const delivered = await sendToSubscriptions(subsByUser.get(p.userId) ?? [], p.payload)
    sent += delivered
    if (delivered === 0) failed.push(p)
  })

  // Nothing delivered (push service down, etc.): release the claim so the next run retries.
  if (failed.length) {
    await prisma.pushLog.deleteMany({ where: { OR: failed.map(({ userId, key }) => ({ userId, key })) } })
  }

  await prisma.pushLog.deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - 40 * DAY_MS) } } })

  return { users: users.length, planned: planned.length, claimed: claimed.length, sent, failed: failed.length }
}
