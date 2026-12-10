import { workoutDateKey } from '@/lib/workoutTime'

const DAY_MS = 86_400_000

export type BrotoLevelNumber = 1 | 2 | 3 | 4

export interface BrotoLevelDefinition {
  level: BrotoLevelNumber
  minDays: number
  maxDays: number | null
  nextThreshold: number | null
  imageSrc: string
  titlePt: string
  titleEn: string
  shortLabelPt: string
  shortLabelEn: string
  taglinePt: string
  taglineEn: string
  rangeLabelPt: string
  rangeLabelEn: string
}

export const BROTO_WORKOUT_LEVELS: readonly BrotoLevelDefinition[] = [
  {
    level: 1,
    minDays: 0,
    maxDays: 3,
    nextThreshold: 4,
    imageSrc: '/assets/mascot/workout-level-1.webp',
    titlePt: 'Brotô Semente',
    titleEn: 'Seed Brotô',
    shortLabelPt: 'Semente',
    shortLabelEn: 'Seed',
    taglinePt: 'Todo shape começa no primeiro passo.',
    taglineEn: 'Every transformation starts with day one.',
    rangeLabelPt: '0–3 treinos em 30d',
    rangeLabelEn: '0–3 workouts in 30d',
  },
  {
    level: 2,
    minDays: 4,
    maxDays: 11,
    nextThreshold: 12,
    imageSrc: '/assets/mascot/workout-level-2.webp',
    titlePt: 'Brotô no Ritmo',
    titleEn: 'In-Rhythm Brotô',
    shortLabelPt: 'Ritmo',
    shortLabelEn: 'Rhythm',
    taglinePt: 'O hábito começou a pegar embalo.',
    taglineEn: 'The habit is gaining real momentum.',
    rangeLabelPt: '4–11 treinos em 30d',
    rangeLabelEn: '4–11 workouts in 30d',
  },
  {
    level: 3,
    minDays: 12,
    maxDays: 19,
    nextThreshold: 20,
    imageSrc: '/assets/mascot/workout-level-3.webp',
    titlePt: 'Brotô Forte',
    titleEn: 'Strong Brotô',
    shortLabelPt: 'Forte',
    shortLabelEn: 'Strong',
    taglinePt: 'Constância sólida que aparece no resultado.',
    taglineEn: 'Solid consistency showing real strength.',
    rangeLabelPt: '12–19 treinos em 30d',
    rangeLabelEn: '12–19 workouts in 30d',
  },
  {
    level: 4,
    minDays: 20,
    maxDays: null,
    nextThreshold: null,
    imageSrc: '/assets/mascot/workout-level-4.webp',
    titlePt: 'Brotô Lendário',
    titleEn: 'Legendary Brotô',
    shortLabelPt: 'Lendário',
    shortLabelEn: 'Legend',
    taglinePt: 'Shape máximo com ritmo de elite nos últimos 30 dias.',
    taglineEn: 'Peak form with elite consistency over 30 days.',
    rangeLabelPt: '20+ treinos em 30d',
    rangeLabelEn: '20+ workouts in 30d',
  },
] as const

export type WorkoutAchievementId =
  | 'first_workout'
  | 'five_workouts'
  | 'fifteen_workouts'
  | 'thirty_workouts'
  | 'streak_7'
  | 'month_constant'

export interface WorkoutAchievementDTO {
  id: WorkoutAchievementId
  icon: 'sprout' | 'flame' | 'dumbbell' | 'trophy' | 'zap' | 'crown'
  titlePt: string
  titleEn: string
  descriptionPt: string
  descriptionEn: string
  current: number
  target: number
  unlocked: boolean
}

export interface WorkoutWeekDayStatusDTO {
  dateKey: string
  weekdayIndex: number // 0 = Monday .. 6 = Sunday
  trained: boolean
  isToday: boolean
  isFuture: boolean
}

export interface WorkoutEvolutionDTO {
  level: BrotoLevelNumber
  highestLevelReached: BrotoLevelNumber
  activeDaysLast30d: number
  activeDaysThisWeek: number
  totalWorkoutDays: number
  best30dWindow: number
  nextLevel: BrotoLevelNumber | null
  nextLevelTarget: number | null
  remainingForNextLevel: number
  progressPercent: number
  weekDays: WorkoutWeekDayStatusDTO[]
  achievements: WorkoutAchievementDTO[]
  unlockedAchievementsCount: number
}

export interface ComputeWorkoutEvolutionInput {
  sessionDates: Date[]
  legacyLogDates: Date[]
  longestStreak?: number
  now?: Date
}

function parseDayNumber(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number)
  return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS)
}

function formatDayNumber(dayNum: number): string {
  return new Date(dayNum * DAY_MS).toISOString().slice(0, 10)
}

/**
 * Legacy WorkoutLog rows stored midnight UTC (00:00:00.000Z) as a calendar date label.
 * Preserve that calendar date instead of shifting it backward in America/Sao_Paulo.
 */
export function normalizeLegacyLogDateKey(date: Date): string {
  if (
    date.getUTCHours() === 0 &&
    date.getUTCMinutes() === 0 &&
    date.getUTCSeconds() === 0 &&
    date.getUTCMilliseconds() === 0
  ) {
    return date.toISOString().slice(0, 10)
  }
  return workoutDateKey(date)
}

export function getBrotoLevelFor30dCount(activeDaysLast30d: number): BrotoLevelDefinition {
  if (activeDaysLast30d >= 20) return BROTO_WORKOUT_LEVELS[3]
  if (activeDaysLast30d >= 12) return BROTO_WORKOUT_LEVELS[2]
  if (activeDaysLast30d >= 4) return BROTO_WORKOUT_LEVELS[1]
  return BROTO_WORKOUT_LEVELS[0]
}

export function computeWorkoutEvolution(input: ComputeWorkoutEvolutionInput): WorkoutEvolutionDTO {
  const now = input.now ?? new Date()
  const todayKey = workoutDateKey(now)
  const todayDayNum = parseDayNumber(todayKey)

  // Deduplicate by calendar day in America/Sao_Paulo so legacy check-ins and
  // Treinos 2.0 sessions on the same day never double-count.
  const uniqueDays = new Set<string>()
  for (const date of input.sessionDates) {
    const key = workoutDateKey(date)
    if (parseDayNumber(key) <= todayDayNum) {
      uniqueDays.add(key)
    }
  }
  for (const date of input.legacyLogDates) {
    const key = normalizeLegacyLogDateKey(date)
    if (parseDayNumber(key) <= todayDayNum) {
      uniqueDays.add(key)
    }
  }

  const sortedDayNums = Array.from(uniqueDays, parseDayNumber).sort((a, b) => a - b)
  const totalWorkoutDays = sortedDayNums.length

  // Rolling 30-day window inclusive of today: [todayDayNum - 29, todayDayNum]
  let activeDaysLast30d = 0
  for (let i = sortedDayNums.length - 1; i >= 0; i--) {
    const diff = todayDayNum - sortedDayNums[i]
    if (diff >= 0 && diff < 30) {
      activeDaysLast30d++
    } else if (diff >= 30) {
      break
    }
  }

  // Best historical 30-day window (two-pointer sliding window) and max consecutive days
  let best30dWindow = 0
  let left = 0
  let maxConsecutiveDays = 0
  let run = 0
  for (let right = 0; right < sortedDayNums.length; right++) {
    while (sortedDayNums[right] - sortedDayNums[left] >= 30) {
      left++
    }
    const windowSize = right - left + 1
    if (windowSize > best30dWindow) best30dWindow = windowSize

    if (right === 0 || sortedDayNums[right] - sortedDayNums[right - 1] === 1) {
      run++
    } else {
      run = 1
    }
    if (run > maxConsecutiveDays) maxConsecutiveDays = run
  }

  const bestStreak = Math.max(input.longestStreak ?? 0, maxConsecutiveDays)
  const currentDef = getBrotoLevelFor30dCount(activeDaysLast30d)
  const highestDef = getBrotoLevelFor30dCount(best30dWindow)

  let progressPercent = 100
  let remainingForNextLevel = 0
  let nextLevel: BrotoLevelNumber | null = null
  const nextLevelTarget = currentDef.nextThreshold

  if (nextLevelTarget !== null) {
    nextLevel = (currentDef.level + 1) as BrotoLevelNumber
    remainingForNextLevel = Math.max(0, nextLevelTarget - activeDaysLast30d)
    const span = Math.max(1, nextLevelTarget - currentDef.minDays)
    progressPercent = Math.max(
      0,
      Math.min(100, Math.round(((activeDaysLast30d - currentDef.minDays) / span) * 100))
    )
  }

  // Current week strip: Monday = 0 .. Sunday = 6 in America/Sao_Paulo
  const todayUtcDate = new Date(todayDayNum * DAY_MS)
  const todayWeekdayIndex = (todayUtcDate.getUTCDay() + 6) % 7
  const mondayDayNum = todayDayNum - todayWeekdayIndex

  const weekDays: WorkoutWeekDayStatusDTO[] = []
  let activeDaysThisWeek = 0
  for (let i = 0; i < 7; i++) {
    const dayNum = mondayDayNum + i
    const dateKey = formatDayNumber(dayNum)
    const trained = uniqueDays.has(dateKey)
    if (trained) activeDaysThisWeek++
    weekDays.push({
      dateKey,
      weekdayIndex: i,
      trained,
      isToday: dayNum === todayDayNum,
      isFuture: dayNum > todayDayNum,
    })
  }

  const achievements: WorkoutAchievementDTO[] = [
    {
      id: 'first_workout',
      icon: 'sprout',
      titlePt: 'Primeiro passo',
      titleEn: 'First step',
      descriptionPt: 'Conclua seu primeiro treino',
      descriptionEn: 'Complete your first workout',
      current: Math.min(totalWorkoutDays, 1),
      target: 1,
      unlocked: totalWorkoutDays >= 1,
    },
    {
      id: 'five_workouts',
      icon: 'zap',
      titlePt: 'Pegando ritmo',
      titleEn: 'Building momentum',
      descriptionPt: 'Acumule 5 dias de treino',
      descriptionEn: 'Reach 5 workout days',
      current: Math.min(totalWorkoutDays, 5),
      target: 5,
      unlocked: totalWorkoutDays >= 5,
    },
    {
      id: 'fifteen_workouts',
      icon: 'dumbbell',
      titlePt: 'Rotina firme',
      titleEn: 'Solid routine',
      descriptionPt: 'Acumule 15 dias de treino',
      descriptionEn: 'Reach 15 workout days',
      current: Math.min(totalWorkoutDays, 15),
      target: 15,
      unlocked: totalWorkoutDays >= 15,
    },
    {
      id: 'thirty_workouts',
      icon: 'crown',
      titlePt: 'Veterano de ferro',
      titleEn: 'Iron veteran',
      descriptionPt: 'Acumule 30 dias de treino',
      descriptionEn: 'Reach 30 workout days',
      current: Math.min(totalWorkoutDays, 30),
      target: 30,
      unlocked: totalWorkoutDays >= 30,
    },
    {
      id: 'streak_7',
      icon: 'flame',
      titlePt: 'Semana invicta',
      titleEn: '7-day streak',
      descriptionPt: 'Chegue a 7 dias seguidos',
      descriptionEn: 'Reach a 7-day streak',
      current: Math.min(bestStreak, 7),
      target: 7,
      unlocked: bestStreak >= 7,
    },
    {
      id: 'month_constant',
      icon: 'trophy',
      titlePt: 'Mês constante',
      titleEn: 'Steady month',
      descriptionPt: '12+ treinos em 30 dias',
      descriptionEn: '12+ workouts in 30 days',
      current: Math.min(best30dWindow, 12),
      target: 12,
      unlocked: best30dWindow >= 12,
    },
  ]

  const unlockedAchievementsCount = achievements.filter((item) => item.unlocked).length

  return {
    level: currentDef.level,
    highestLevelReached: highestDef.level,
    activeDaysLast30d,
    activeDaysThisWeek,
    totalWorkoutDays,
    best30dWindow,
    nextLevel,
    nextLevelTarget,
    remainingForNextLevel,
    progressPercent,
    weekDays,
    achievements,
    unlockedAchievementsCount,
  }
}
