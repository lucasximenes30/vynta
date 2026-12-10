'use client'

import { useState } from 'react'
import { Check, Crown, Dumbbell, Flame, Lock, Sparkles, Sprout, Trophy, Zap } from 'lucide-react'
import {
  BROTO_WORKOUT_LEVELS,
  type BrotoLevelNumber,
  type WorkoutAchievementDTO,
  type WorkoutEvolutionDTO,
} from '@/lib/workoutEvolution'

interface WorkoutEvolutionSectionProps {
  evolution: WorkoutEvolutionDTO | null
  loading: boolean
  locale: 'pt-BR' | 'en-US'
}

const WEEKDAY_SHORT_PT = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']
const WEEKDAY_FULL_PT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
const WEEKDAY_SHORT_EN = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const WEEKDAY_FULL_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function AchievementIcon({
  icon,
  unlocked,
}: {
  icon: WorkoutAchievementDTO['icon']
  unlocked: boolean
}) {
  const className = `h-4 w-4 ${
    unlocked
      ? 'text-brand-700 dark:text-sprout-lime'
      : 'text-surface-400 dark:text-surface-500'
  }`

  switch (icon) {
    case 'sprout':
      return <Sprout className={className} />
    case 'flame':
      return <Flame className={className} />
    case 'dumbbell':
      return <Dumbbell className={className} />
    case 'trophy':
      return <Trophy className={className} />
    case 'zap':
      return <Zap className={className} />
    case 'crown':
      return <Crown className={className} />
  }
}

export default function WorkoutEvolutionSection({
  evolution,
  loading,
  locale,
}: WorkoutEvolutionSectionProps) {
  const [selectedLevel, setSelectedLevel] = useState<BrotoLevelNumber | null>(null)
  const isPt = locale === 'pt-BR'

  if (loading && !evolution) {
    return (
      <section className="space-y-4 animate-dashboard-fade" aria-busy="true">
        <div className="card space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div className="h-5 w-40 rounded-full bg-surface-200/80 dark:bg-surface-800 animate-pulse" />
            <div className="h-6 w-24 rounded-full bg-surface-200/80 dark:bg-surface-800 animate-pulse" />
          </div>
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-6">
            <div className="h-36 w-36 shrink-0 rounded-3xl bg-surface-200/70 dark:bg-surface-800 animate-pulse" />
            <div className="w-full space-y-3">
              <div className="mx-auto h-7 w-44 rounded-lg bg-surface-200/80 dark:bg-surface-800 sm:mx-0 animate-pulse" />
              <div className="mx-auto h-4 w-64 max-w-full rounded-lg bg-surface-200/70 dark:bg-surface-800 sm:mx-0 animate-pulse" />
              <div className="h-3 w-full rounded-full bg-surface-200/80 dark:bg-surface-800 animate-pulse" />
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[1, 2, 3, 4].map((slot) => (
              <div
                key={slot}
                className="h-24 rounded-xl bg-surface-200/60 dark:bg-surface-800/80 animate-pulse"
              />
            ))}
          </div>
        </div>
      </section>
    )
  }

  if (!evolution) return null

  const activeLevelDef =
    BROTO_WORKOUT_LEVELS.find((item) => item.level === evolution.level) ?? BROTO_WORKOUT_LEVELS[0]
  const inspectedLevelDef =
    selectedLevel && selectedLevel !== evolution.level
      ? BROTO_WORKOUT_LEVELS.find((item) => item.level === selectedLevel) ?? activeLevelDef
      : activeLevelDef
  const isInspectingOther = inspectedLevelDef.level !== activeLevelDef.level
  const isInspectedLocked = inspectedLevelDef.level > evolution.level

  const nextLevelDef = evolution.nextLevel
    ? BROTO_WORKOUT_LEVELS.find((item) => item.level === evolution.nextLevel) ?? null
    : null

  const weekdayShort = isPt ? WEEKDAY_SHORT_PT : WEEKDAY_SHORT_EN
  const weekdayFull = isPt ? WEEKDAY_FULL_PT : WEEKDAY_FULL_EN

  return (
    <section className="space-y-4 animate-dashboard-fade" aria-label={isPt ? 'Status do Brotô e conquistas' : 'Brotô status and achievements'}>
      {/* Card 1: Status evolutivo do Brotô */}
      <article className="card relative overflow-hidden border-brand-200/70 dark:border-brand-800/50">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-sprout-lime/20 via-brand-400/5 to-transparent dark:from-sprout-lime/10 dark:via-brand-500/5"
        />

        <div className="relative space-y-5">
          {/* Header pills */}
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-brand-300/60 bg-brand-50/90 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-brand-700 dark:border-sprout-lime/30 dark:bg-brand-950/70 dark:text-sprout-lime sm:px-3 sm:text-[11px] sm:tracking-[0.12em]">
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                <span className="sm:hidden">
                  {isPt ? `Brotô · Nível ${evolution.level}/4` : `Brotô · Lv.${evolution.level}/4`}
                </span>
                <span className="hidden sm:inline">
                  {isPt
                    ? `Status do Brotô · Nível ${evolution.level}/4`
                    : `Brotô Status · Level ${evolution.level}/4`}
                </span>
              </span>
            </div>

            <span className="inline-flex shrink-0 items-center rounded-full border border-surface-200/90 bg-surface-50/90 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-surface-700 dark:border-surface-700/80 dark:bg-surface-800/90 dark:text-surface-200 sm:text-xs">
              {isPt
                ? `${evolution.activeDaysLast30d} ${evolution.activeDaysLast30d === 1 ? 'treino' : 'treinos'} · 30d`
                : `${evolution.activeDaysLast30d} ${evolution.activeDaysLast30d === 1 ? 'workout' : 'workouts'} · 30d`}
            </span>
          </div>

          {/* Hero body: Mascot + Info + Progress bar */}
          <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:items-center sm:gap-6 sm:text-left">
            <div className="relative flex h-40 w-40 shrink-0 items-center justify-center sm:h-44 sm:w-44">
              <div
                aria-hidden="true"
                className={`absolute inset-2 rounded-full blur-2xl transition-opacity duration-300 ${
                  isInspectedLocked
                    ? 'bg-surface-400/20 dark:bg-surface-700/25'
                    : 'bg-sprout-lime/35 dark:bg-sprout-lime/20'
                }`}
              />
              <div
                aria-hidden="true"
                className="absolute inset-3 rounded-3xl border border-brand-200/60 bg-gradient-to-b from-white/80 to-brand-50/50 dark:border-surface-700/70 dark:from-surface-800/70 dark:to-surface-900/80"
              />
              <img
                src={inspectedLevelDef.imageSrc}
                alt={
                  isInspectedLocked
                    ? isPt
                      ? `Silhueta do nível ${inspectedLevelDef.level}: ${inspectedLevelDef.titlePt}`
                      : `Locked silhouette for level ${inspectedLevelDef.level}: ${inspectedLevelDef.titleEn}`
                    : isPt
                      ? `${inspectedLevelDef.titlePt} — nível ${inspectedLevelDef.level}`
                      : `${inspectedLevelDef.titleEn} — level ${inspectedLevelDef.level}`
                }
                width={176}
                height={176}
                decoding="async"
                className={`relative z-10 h-32 w-32 object-contain transition-all duration-300 motion-reduce:transition-none sm:h-36 sm:w-36 ${
                  isInspectedLocked
                    ? 'opacity-25 [filter:brightness(0)] dark:opacity-30 dark:[filter:brightness(0)_invert(1)]'
                    : 'drop-shadow-[0_10px_18px_rgba(20,18,28,0.18)] dark:drop-shadow-[0_12px_22px_rgba(0,0,0,0.5)]'
                }`}
              />
              {isInspectedLocked && (
                <span className="absolute bottom-3 right-3 z-20 inline-flex h-8 w-8 items-center justify-center rounded-full border border-surface-300 bg-white/95 text-surface-600 shadow-sm dark:border-surface-600 dark:bg-surface-900 dark:text-surface-300">
                  <Lock className="h-4 w-4" />
                </span>
              )}
            </div>

            <div className="w-full min-w-0 flex-1 space-y-3">
              <div>
                <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                  <h2 className="text-2xl font-bold tracking-tight text-surface-900 dark:text-surface-100">
                    {isPt ? inspectedLevelDef.titlePt : inspectedLevelDef.titleEn}
                  </h2>
                  {isInspectingOther && (
                    <button
                      type="button"
                      onClick={() => setSelectedLevel(null)}
                      className="inline-flex min-h-7 items-center rounded-full border border-brand-300/80 bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand-700 transition-colors hover:bg-brand-100 dark:border-sprout-lime/40 dark:bg-brand-950/60 dark:text-sprout-lime"
                    >
                      {isPt ? 'Voltar ao seu nível' : 'Back to your level'}
                    </button>
                  )}
                </div>

                <p className="mt-1 text-sm leading-relaxed text-surface-600 dark:text-surface-300">
                  {isInspectedLocked
                    ? isPt
                      ? `Alcance ${inspectedLevelDef.minDays} treinos nos últimos 30 dias para liberar este shape.`
                      : `Reach ${inspectedLevelDef.minDays} workouts in the last 30 days to unlock this form.`
                    : isPt
                      ? inspectedLevelDef.taglinePt
                      : inspectedLevelDef.taglineEn}
                </p>
              </div>

              {/* Progress bar to next level */}
              <div className="rounded-xl border border-surface-200/80 bg-surface-50/80 p-3 text-left dark:border-surface-800 dark:bg-surface-950/60">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-surface-700 dark:text-surface-200">
                    {nextLevelDef && evolution.nextLevelTarget !== null
                      ? isPt
                        ? `Faltam ${evolution.remainingForNextLevel} ${
                            evolution.remainingForNextLevel === 1 ? 'treino' : 'treinos'
                          } para ${nextLevelDef.titlePt}`
                        : `${evolution.remainingForNextLevel} more ${
                            evolution.remainingForNextLevel === 1 ? 'workout' : 'workouts'
                          } for ${nextLevelDef.titleEn}`
                      : isPt
                        ? 'Shape máximo ativo nos últimos 30 dias'
                        : 'Max form active over the last 30 days'}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums text-brand-700 dark:text-sprout-lime">
                    {evolution.nextLevelTarget !== null
                      ? `${evolution.activeDaysLast30d}/${evolution.nextLevelTarget}`
                      : '20+'}
                  </span>
                </div>

                <div
                  className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-surface-200/90 dark:bg-surface-800"
                  role="progressbar"
                  aria-valuenow={evolution.progressPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={isPt ? 'Progresso para o próximo nível do Brotô' : 'Progress to next Brotô level'}
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-brand-600 via-brand-400 to-sprout-lime transition-all duration-500 motion-reduce:transition-none"
                    style={{ width: `${Math.max(evolution.progressPercent, evolution.activeDaysLast30d > 0 ? 6 : 0)}%` }}
                  />
                </div>

                <p className="mt-2 text-[11px] leading-snug text-surface-500 dark:text-surface-400">
                  {evolution.highestLevelReached > evolution.level
                    ? isPt
                      ? `Seu recorde já chegou ao Nível ${evolution.highestLevelReached}. Mantenha o ritmo nos últimos 30 dias para subir de novo.`
                      : `Your record reached Level ${evolution.highestLevelReached}. Keep training over 30 days to climb back up.`
                    : isPt
                      ? 'A forma do Brotô acompanha sua constância real nos últimos 30 dias.'
                      : 'Your Brotô form reflects your real consistency over the last 30 days.'}
                </p>
              </div>
            </div>
          </div>

          {/* Trilha dos 4 níveis */}
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-surface-500 dark:text-surface-400 sm:text-xs">
                {isPt ? 'Evolução do Brotô' : 'Brotô Evolution'}
              </p>
              <p className="shrink-0 text-[11px] text-surface-500 dark:text-surface-400">
                <span className="sm:hidden">{isPt ? 'Toque para ver' : 'Tap to inspect'}</span>
                <span className="hidden sm:inline">{isPt ? 'Toque em um nível para ver' : 'Tap a level to inspect'}</span>
              </p>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {BROTO_WORKOUT_LEVELS.map((stage) => {
                const unlocked = stage.level <= evolution.level
                const isCurrent = stage.level === evolution.level
                const isSelected = inspectedLevelDef.level === stage.level

                return (
                  <button
                    key={stage.level}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() =>
                      setSelectedLevel(stage.level === evolution.level ? null : stage.level)
                    }
                    className={`group relative flex min-h-[92px] flex-col items-center justify-between rounded-xl border p-2 text-center transition-all motion-reduce:transition-none ${
                      isSelected
                        ? 'border-brand-500 bg-brand-50/90 ring-2 ring-brand-500/20 dark:border-sprout-lime/80 dark:bg-brand-950/60 dark:ring-sprout-lime/20'
                        : unlocked
                          ? 'border-brand-200/80 bg-surface-50/80 hover:border-brand-300 dark:border-brand-900/60 dark:bg-surface-800/50 dark:hover:border-brand-700'
                          : 'border-dashed border-surface-300/90 bg-surface-50/40 hover:border-surface-400 dark:border-surface-700/80 dark:bg-surface-950/40 dark:hover:border-surface-600'
                    }`}
                  >
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider ${
                        isCurrent
                          ? 'text-brand-700 dark:text-sprout-lime'
                          : unlocked
                            ? 'text-surface-600 dark:text-surface-300'
                            : 'text-surface-400 dark:text-surface-500'
                      }`}
                    >
                      {isCurrent
                        ? isPt
                          ? 'Atual'
                          : 'Now'
                        : `Nv.${stage.level}`}
                    </span>

                    <div className="relative my-0.5 flex h-11 w-11 items-center justify-center">
                      <img
                        src={stage.imageSrc}
                        alt=""
                        aria-hidden="true"
                        width={44}
                        height={44}
                        loading="lazy"
                        decoding="async"
                        className={`h-11 w-11 object-contain transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none ${
                          unlocked
                            ? ''
                            : 'opacity-25 [filter:brightness(0)] dark:opacity-30 dark:[filter:brightness(0)_invert(1)]'
                        }`}
                      />
                      {!unlocked && (
                        <span className="absolute -right-1 -top-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-surface-200 text-surface-600 dark:bg-surface-800 dark:text-surface-400">
                          <Lock className="h-2.5 w-2.5" />
                        </span>
                      )}
                    </div>

                    <div className="w-full">
                      <p
                        className={`truncate text-[11px] font-semibold leading-tight ${
                          unlocked
                            ? 'text-surface-900 dark:text-surface-100'
                            : 'text-surface-500 dark:text-surface-400'
                        }`}
                      >
                        {isPt ? stage.shortLabelPt : stage.shortLabelEn}
                      </p>
                      <p className="mt-0.5 text-[10px] tabular-nums text-surface-500 dark:text-surface-400">
                        {stage.minDays === 0 ? '0–3d' : `${stage.minDays}+`}
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Ritmo desta semana (Seg..Dom em America/Sao_Paulo) */}
          <div className="rounded-xl border border-surface-200/80 bg-surface-50/70 p-3 dark:border-surface-800 dark:bg-surface-950/50">
            <div className="mb-2.5 flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-surface-700 dark:text-surface-200">
                {isPt ? 'Ritmo desta semana' : 'This week'}
              </span>
              <span className="tabular-nums text-surface-500 dark:text-surface-400">
                {isPt
                  ? `${evolution.activeDaysThisWeek}/7 dias · ${evolution.totalWorkoutDays} no total`
                  : `${evolution.activeDaysThisWeek}/7 days · ${evolution.totalWorkoutDays} total`}
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {evolution.weekDays.map((day) => (
                <div
                  key={day.dateKey}
                  className={`flex flex-col items-center gap-1 rounded-lg py-1.5 ${
                    day.isToday
                      ? 'bg-brand-50/80 ring-1 ring-brand-300/70 dark:bg-brand-950/50 dark:ring-sprout-lime/30'
                      : ''
                  }`}
                >
                  <span
                    className={`text-[10px] font-semibold uppercase ${
                      day.isToday
                        ? 'text-brand-700 dark:text-sprout-lime'
                        : 'text-surface-500 dark:text-surface-400'
                    }`}
                  >
                    <span className="sm:hidden">{weekdayShort[day.weekdayIndex]}</span>
                    <span className="hidden sm:inline">{weekdayFull[day.weekdayIndex]}</span>
                  </span>
                  <span
                    aria-label={`${weekdayFull[day.weekdayIndex]}: ${
                      day.trained
                        ? isPt
                          ? 'treinado'
                          : 'trained'
                        : isPt
                          ? 'sem treino'
                          : 'no workout'
                    }`}
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full border transition-colors ${
                      day.trained
                        ? 'border-brand-600 bg-brand-600 text-white dark:border-sprout-lime dark:bg-sprout-lime dark:text-surface-950'
                        : day.isToday
                          ? 'border-dashed border-brand-400 bg-transparent dark:border-sprout-lime/60'
                          : day.isFuture
                            ? 'border-surface-200 bg-transparent dark:border-surface-800'
                            : 'border-surface-300/70 bg-surface-200/50 dark:border-surface-700 dark:bg-surface-800/70'
                    }`}
                  >
                    {day.trained && <Check className="h-3.5 w-3.5 stroke-[2.75]" />}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </article>

      {/* Card 2: Conquistas permanentes */}
      <article className="card relative overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-sprout-lavender/15 to-transparent dark:from-sprout-lavender/10" />

        <div className="relative">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-semibold text-surface-900 dark:text-surface-100">
                {isPt ? 'Conquistas' : 'Achievements'}
              </h3>

              <span className="shrink-0 rounded-full border border-brand-200/80 bg-brand-50/80 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-brand-700 dark:border-sprout-lime/30 dark:bg-brand-950/60 dark:text-sprout-lime">
                {evolution.unlockedAchievementsCount}/{evolution.achievements.length}
              </span>
            </div>

            <p className="text-xs leading-relaxed text-surface-500 dark:text-surface-400">
              {isPt
                ? 'Selos permanentes do seu histórico real — ficam salvos mesmo nas pausas.'
                : 'Permanent milestones from your real history — never lost on rest weeks.'}
            </p>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
            {evolution.achievements.map((badge) => {
              const pct = Math.min(100, Math.round((badge.current / Math.max(1, badge.target)) * 100))

              return (
                <div
                  key={badge.id}
                  className={`flex flex-col justify-between rounded-xl border p-3 transition-colors ${
                    badge.unlocked
                      ? 'border-brand-300/70 bg-brand-50/65 dark:border-sprout-lime/35 dark:bg-brand-950/45'
                      : 'border-surface-200/80 bg-surface-50/60 dark:border-surface-800 dark:bg-surface-900/60'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
                          badge.unlocked
                            ? 'border-brand-300/70 bg-white dark:border-sprout-lime/30 dark:bg-brand-900/70'
                            : 'border-surface-200 bg-white/80 dark:border-surface-700 dark:bg-surface-800/80'
                        }`}
                      >
                        <AchievementIcon icon={badge.icon} unlocked={badge.unlocked} />
                      </span>

                      {badge.unlocked ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-brand-600/12 px-2 py-0.5 text-[10px] font-semibold text-brand-700 dark:bg-sprout-lime/15 dark:text-sprout-lime">
                          <Check className="h-3 w-3" />
                          {isPt ? 'Ativo' : 'Done'}
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold tabular-nums text-surface-500 dark:text-surface-400">
                          {badge.current}/{badge.target}
                        </span>
                      )}
                    </div>

                    <p
                      className={`mt-2.5 text-sm font-semibold leading-snug ${
                        badge.unlocked
                          ? 'text-surface-900 dark:text-surface-100'
                          : 'text-surface-700 dark:text-surface-300'
                      }`}
                    >
                      {isPt ? badge.titlePt : badge.titleEn}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-surface-500 dark:text-surface-400">
                      {isPt ? badge.descriptionPt : badge.descriptionEn}
                    </p>
                  </div>

                  {!badge.unlocked && (
                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-200/90 dark:bg-surface-800">
                      <div
                        className="h-full rounded-full bg-brand-500/75 dark:bg-sprout-lime/70 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </article>
    </section>
  )
}
