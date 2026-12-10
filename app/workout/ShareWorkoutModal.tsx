'use client'

import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Download, FileText, Loader2, Share2, X } from 'lucide-react'
import type { WorkoutPdfDay } from '@/lib/workoutPdfExport'

interface ShareWorkoutModalProps {
  open: boolean
  onClose: () => void
  planName: string
  userName: string
  days: WorkoutPdfDay[]
  initialSelectedDayId?: string | null
  updatedAt?: string
  locale: 'pt-BR' | 'en'
}

const WEEK_DAY_LABELS_PT = [
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
  'Domingo',
]

const WEEK_DAY_LABELS_EN = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
]

export default function ShareWorkoutModal({
  open,
  onClose,
  planName,
  userName,
  days,
  initialSelectedDayId = null,
  updatedAt,
  locale,
}: ShareWorkoutModalProps) {
  const isPt = locale === 'pt-BR'
  const [scope, setScope] = useState<'full' | string>(initialSelectedDayId ?? 'full')
  const [exportingAction, setExportingAction] = useState<'share' | 'download' | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [supportsNativeShare, setSupportsNativeShare] = useState(false)

  useEffect(() => {
    if (!open) return
    setScope(initialSelectedDayId ?? 'full')
    setFeedback(null)
    setExportingAction(null)

    let active = true
    import('@/lib/workoutPdfExport')
      .then((mod) => {
        if (active) setSupportsNativeShare(mod.canNativeSharePdfFile())
      })
      .catch(() => {
        if (active) setSupportsNativeShare(false)
      })
    return () => {
      active = false
    }
  }, [open, initialSelectedDayId])

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !exportingAction) {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, exportingAction, onClose])

  const selectedDays = useMemo(() => {
    if (scope === 'full') return days
    const match = days.find((d) => d.id === scope)
    return match ? [match] : days
  }, [days, scope])

  const stats = useMemo(() => {
    const dayCount = selectedDays.length
    const exerciseCount = selectedDays.reduce((sum, d) => sum + d.exercises.length, 0)
    const setCount = selectedDays.reduce(
      (sum, d) => sum + d.exercises.reduce((s, e) => s + Math.max(0, Number(e.sets) || 0), 0),
      0
    )
    return { dayCount, exerciseCount, setCount }
  }, [selectedDays])

  if (!open) return null

  const getWeekDayLabel = (weekDay: number | null) => {
    if (weekDay === null || weekDay < 0 || weekDay > 6) return null
    return isPt ? WEEK_DAY_LABELS_PT[weekDay] : WEEK_DAY_LABELS_EN[weekDay]
  }

  const handleExport = async (action: 'share' | 'download') => {
    if (exportingAction || selectedDays.length === 0) return
    setExportingAction(action)
    setFeedback(null)

    try {
      const { shareOrDownloadWorkoutPdf } = await import('@/lib/workoutPdfExport')
      const result = await shareOrDownloadWorkoutPdf(
        {
          planName,
          userName,
          days: selectedDays,
          updatedAt,
          locale,
          mode: scope === 'full' ? 'full' : 'single',
        },
        action
      )

      if (result.method === 'share') {
        setFeedback({
          type: 'success',
          message: isPt ? 'Ficha compartilhada em PDF!' : 'Workout PDF shared!',
        })
      } else if (result.method === 'download') {
        setFeedback({
          type: 'success',
          message: isPt
            ? `PDF salvo (${result.fileName})`
            : `PDF saved (${result.fileName})`,
        })
      }
    } catch {
      setFeedback({
        type: 'error',
        message: isPt
          ? 'Não foi possível gerar o PDF agora. Tente novamente.'
          : 'Could not generate the PDF right now. Please try again.',
      })
    } finally {
      setExportingAction(null)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-workout-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 animate-in fade-in duration-150 sm:items-center sm:p-4"
      onClick={(e) => e.target === e.currentTarget && !exportingAction && onClose()}
    >
      <div
        className="flex max-h-[92dvh] w-full flex-col rounded-t-3xl border border-surface-200/80 bg-white shadow-2xl animate-in slide-in-from-bottom-4 duration-200 dark:border-surface-700/60 dark:bg-surface-900 sm:max-h-[calc(100vh-2rem)] sm:max-w-lg sm:rounded-2xl sm:zoom-in-95"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-surface-200/80 p-5 dark:border-surface-800">
          <div>
            <h3
              id="share-workout-modal-title"
              className="text-lg font-semibold text-surface-900 dark:text-surface-100"
            >
              {isPt ? 'Compartilhar treino em PDF' : 'Share workout PDF'}
            </h3>
            <p className="mt-1 text-sm text-surface-500 dark:text-surface-400">
              {isPt
                ? 'Gera sua ficha temática do Vynta pronta para enviar no WhatsApp ou salvar.'
                : 'Generates your Vynta branded workout sheet ready to share or save.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={!!exportingAction}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-surface-400 transition-colors hover:bg-surface-100 hover:text-surface-700 disabled:opacity-40 dark:hover:bg-surface-800 dark:hover:text-surface-200"
            aria-label={isPt ? 'Fechar' : 'Close'}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Mini themed Vynta preview card with Brotô apontando */}
          <div className="relative overflow-hidden rounded-2xl border border-[#393244] bg-[#14121C] p-4 text-[#F5F2FA]">
            <div className="absolute inset-y-0 left-0 w-1.5 bg-[#C8E88B]" />
            <div className="flex items-center gap-3.5 pl-1.5">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-[#2F293B] bg-[#181522] p-1">
                <img
                  src="/assets/mascot/guide-pointing-v1.webp"
                  alt="Brotô"
                  width={56}
                  height={56}
                  className="h-14 w-auto object-contain"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center rounded-full border border-[#32685B] bg-[#294E48] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#C8E88B]">
                    {scope === 'full'
                      ? isPt
                        ? 'Ficha completa'
                        : 'Full sheet'
                      : isPt
                        ? 'Treino único'
                        : 'Single day'}
                  </span>
                  <span className="truncate text-xs text-[#C8C1D5]">{userName}</span>
                </div>
                <p className="mt-1 truncate text-base font-bold text-[#F5F2FA]">{planName}</p>
                <p className="mt-0.5 text-xs text-[#ADA6CE]">
                  {stats.dayCount}{' '}
                  {isPt ? (stats.dayCount === 1 ? 'treino' : 'treinos') : stats.dayCount === 1 ? 'workout' : 'workouts'}
                  {' · '}
                  {stats.exerciseCount}{' '}
                  {isPt
                    ? stats.exerciseCount === 1
                      ? 'exercício'
                      : 'exercícios'
                    : stats.exerciseCount === 1
                      ? 'exercise'
                      : 'exercises'}
                  {' · '}
                  {stats.setCount}{' '}
                  {isPt ? (stats.setCount === 1 ? 'série' : 'séries') : stats.setCount === 1 ? 'set' : 'sets'}
                </p>
              </div>
            </div>
          </div>

          {/* Scope selector when plan has multiple days */}
          {days.length > 1 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-surface-500 dark:text-surface-400">
                {isPt ? 'O que exportar' : 'What to export'}
              </p>

              <button
                type="button"
                onClick={() => setScope('full')}
                disabled={!!exportingAction}
                className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                  scope === 'full'
                    ? 'border-brand-500 bg-brand-50/70 dark:border-brand-400 dark:bg-brand-950/30'
                    : 'border-surface-200 bg-white hover:bg-surface-50 dark:border-surface-700/70 dark:bg-surface-800/40 dark:hover:bg-surface-800'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-surface-900 dark:text-surface-100">
                    {isPt ? 'Ficha completa' : 'Full workout sheet'}
                  </p>
                  <p className="mt-0.5 text-xs text-surface-500 dark:text-surface-400">
                    {isPt
                      ? `Todos os ${days.length} treinos + visão da semana e volume muscular`
                      : `All ${days.length} workouts + weekly overview and muscle volume`}
                  </p>
                </div>
                {scope === 'full' && <CheckCircle2 className="h-5 w-5 shrink-0 text-brand-600 dark:text-brand-400" />}
              </button>

              <div className="space-y-1.5">
                {days.map((day) => {
                  const selected = scope === day.id
                  const weekDayLabel = getWeekDayLabel(day.weekDay)
                  const exCount = day.exercises.length
                  return (
                    <button
                      key={day.id}
                      type="button"
                      onClick={() => setScope(day.id)}
                      disabled={!!exportingAction}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${
                        selected
                          ? 'border-brand-500 bg-brand-50/70 dark:border-brand-400 dark:bg-brand-950/30'
                          : 'border-surface-200 bg-white hover:bg-surface-50 dark:border-surface-700/70 dark:bg-surface-800/40 dark:hover:bg-surface-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-surface-900 dark:text-surface-100">
                          {day.name}
                        </p>
                        <p className="mt-0.5 text-xs text-surface-500 dark:text-surface-400">
                          {weekDayLabel ? `${weekDayLabel} · ` : ''}
                          {exCount}{' '}
                          {isPt
                            ? exCount === 1
                              ? 'exercício'
                              : 'exercícios'
                            : exCount === 1
                              ? 'exercise'
                              : 'exercises'}
                        </p>
                      </div>
                      {selected && <CheckCircle2 className="h-5 w-5 shrink-0 text-brand-600 dark:text-brand-400" />}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {feedback && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                feedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300'
              }`}
            >
              {feedback.type === 'success' ? (
                <FileText className="h-4 w-4 shrink-0" />
              ) : (
                <X className="h-4 w-4 shrink-0" />
              )}
              <span className="truncate">{feedback.message}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-surface-200/80 p-4 dark:border-surface-800 sm:p-5">
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            {supportsNativeShare ? (
              <>
                <button
                  type="button"
                  onClick={() => handleExport('download')}
                  disabled={!!exportingAction || selectedDays.length === 0}
                  className="btn-secondary w-full disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                >
                  {exportingAction === 'download' ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="mr-1.5 h-4 w-4" />
                  )}
                  {isPt ? 'Baixar PDF' : 'Download PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('share')}
                  disabled={!!exportingAction || selectedDays.length === 0}
                  className="btn-primary w-full disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                >
                  {exportingAction === 'share' ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  ) : (
                    <Share2 className="mr-1.5 h-4 w-4" />
                  )}
                  {exportingAction === 'share'
                    ? isPt
                      ? 'Gerando PDF...'
                      : 'Generating PDF...'
                    : isPt
                      ? 'Compartilhar PDF'
                      : 'Share PDF'}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={!!exportingAction}
                  className="btn-secondary w-full sm:w-auto"
                >
                  {isPt ? 'Fechar' : 'Close'}
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('download')}
                  disabled={!!exportingAction || selectedDays.length === 0}
                  className="btn-primary w-full disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                >
                  {exportingAction ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  ) : (
                    <Share2 className="mr-1.5 h-4 w-4" />
                  )}
                  {exportingAction
                    ? isPt
                      ? 'Gerando PDF...'
                      : 'Generating PDF...'
                    : isPt
                      ? 'Exportar PDF'
                      : 'Export PDF'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
