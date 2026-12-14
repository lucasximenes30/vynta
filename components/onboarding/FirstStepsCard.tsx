'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import * as Lucide from 'lucide-react'
import { openQuickAdd } from '@/lib/quickAdd'
import { enablePush, getPushState, getPushSupport, PUSH_CHANGED_EVENT } from '@/lib/push'
import { trackFunnelEvent } from '@/lib/funnel'

// Activation checklist for trial accounts. Every trial that never paid left on day 1 after
// logging 0–5 entries, so the card pushes the three actions that make the app useful on day 2:
// see what is left in the month (income + expenses), get reminders on the phone, and start a habit.

const DISMISS_KEY = 'vynta_first_steps_dismissed'

interface FirstStepsCardProps {
  income: number
  expense: number
  balance: number
  habitCount: number
}

export default function FirstStepsCard({ income, expense, balance, habitCount }: FirstStepsCardProps) {
  const [dismissed, setDismissed] = useState(true)
  const [pushDone, setPushDone] = useState(false)
  const [pushSupported, setPushSupported] = useState(true)
  const [pushBusy, setPushBusy] = useState(false)

  useEffect(() => {
    setDismissed(localStorage.getItem(DISMISS_KEY) === '1')
    const refresh = () => {
      setPushSupported(getPushSupport() !== 'unsupported')
      getPushState().then((s) => setPushDone(s.subscribed)).catch(() => {})
    }
    refresh()
    window.addEventListener(PUSH_CHANGED_EVENT, refresh)
    return () => window.removeEventListener(PUSH_CHANGED_EVENT, refresh)
  }, [])

  const steps = [
    {
      key: 'income',
      done: income > 0,
      title: 'Lance sua renda do mês',
      hint: 'Salário, freela ou qualquer entrada.',
      action: () => openQuickAdd('INCOME'),
      cta: 'Lançar renda',
    },
    {
      key: 'expense',
      done: expense > 0,
      title: 'Lance os gastos de hoje',
      hint: 'Mercado, Uber, iFood… leva segundos.',
      action: () => openQuickAdd('EXPENSE'),
      cta: 'Lançar gasto',
    },
    ...(pushSupported
      ? [{
          key: 'push',
          done: pushDone,
          title: 'Ative os lembretes no celular',
          hint: 'Aviso de contas, fatura e hábitos na hora certa.',
          action: async () => {
            setPushBusy(true)
            try {
              const s = await enablePush()
              setPushDone(s.subscribed)
            } catch {
              // PushPrompt/settings already explain failures; keep the step open.
            } finally {
              setPushBusy(false)
            }
          },
          cta: pushBusy ? 'Ativando…' : 'Ativar',
        }]
      : []),
    {
      key: 'habit',
      done: habitCount > 0,
      title: 'Crie 1 hábito para acompanhar',
      hint: 'Beber água, ler 10 min, treinar…',
      href: '/habits',
      cta: 'Criar hábito',
    },
  ]

  const doneCount = steps.filter((s) => s.done).length
  const allDone = doneCount === steps.length

  useEffect(() => {
    if (allDone && !dismissed) {
      const key = 'vynta_funnel_activation_completed'
      if (!localStorage.getItem(key)) {
        localStorage.setItem(key, '1')
        trackFunnelEvent('activation_completed')
      }
    }
  }, [allDone, dismissed])

  if (dismissed) return null

  const formatBRL = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)

  return (
    <section className="rounded-3xl border border-brand-500/20 bg-white p-5 shadow-sm dark:bg-surface-900 dark:border-brand-400/20 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-brand-600 dark:text-brand-300">
            Primeiros passos · {doneCount}/{steps.length}
          </p>
          <h3 className="mt-1 font-display text-lg font-bold text-surface-900 dark:text-white">
            {allDone ? 'Pronto! O Vynta já trabalha por você.' : 'Descubra quanto sobra no seu mês'}
          </h3>
          {income > 0 && expense > 0 && (
            <p className="mt-1 text-sm text-surface-600 dark:text-surface-300">
              Pelo que você lançou, sobram <strong className="text-surface-900 dark:text-white">{formatBRL(balance)}</strong> neste mês.
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            localStorage.setItem(DISMISS_KEY, '1')
            setDismissed(true)
          }}
          aria-label="Ocultar primeiros passos"
          className="rounded-lg p-1.5 text-surface-400 hover:bg-surface-100 hover:text-surface-600 dark:hover:bg-surface-800"
        >
          <Lucide.X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-surface-100 dark:bg-surface-800">
        <div className="h-full rounded-full bg-brand-500 transition-all" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
      </div>

      <ul className="mt-4 space-y-2">
        {steps.map((s) => (
          <li
            key={s.key}
            className="flex items-center gap-3 rounded-2xl border border-surface-200/70 px-3 py-2.5 dark:border-surface-800"
          >
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                s.done ? 'bg-emerald-500 text-white' : 'border-2 border-surface-300 dark:border-surface-700'
              }`}
            >
              {s.done && <Lucide.Check className="h-4 w-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-semibold ${s.done ? 'text-surface-400 line-through' : 'text-surface-900 dark:text-white'}`}>{s.title}</p>
              {!s.done && <p className="text-xs text-surface-500 dark:text-surface-400">{s.hint}</p>}
            </div>
            {!s.done && ('href' in s && s.href ? (
              <Link href={s.href} className="shrink-0 rounded-xl bg-brand-600 px-3 py-2 text-xs font-bold text-white active:scale-95">
                {s.cta}
              </Link>
            ) : (
              <button
                type="button"
                onClick={'action' in s ? s.action : undefined}
                disabled={s.key === 'push' && pushBusy}
                className="shrink-0 rounded-xl bg-brand-600 px-3 py-2 text-xs font-bold text-white active:scale-95 disabled:opacity-60"
              >
                {s.cta}
              </button>
            ))}
          </li>
        ))}
      </ul>
    </section>
  )
}
