import type { jsPDF as JsPDFType } from 'jspdf'

export interface WorkoutPdfExercise {
  name: string
  muscleGroup: string
  equipment: string | null
  sets: number
  reps: string
  targetWeight: string | null
  notes: string | null
}

export interface WorkoutPdfDay {
  id: string
  name: string
  weekDay: number | null
  exercises: WorkoutPdfExercise[]
}

export interface WorkoutPdfInput {
  planName: string
  userName: string
  days: WorkoutPdfDay[]
  updatedAt?: Date | string
  locale?: 'pt-BR' | 'en'
  mode?: 'full' | 'single'
}

export interface WorkoutPdfAssets {
  fonts: {
    soraSemiBold?: string
    soraBold?: string
    manropeMedium?: string
    manropeSemiBold?: string
    manropeBold?: string
    manropeExtraBold?: string
  }
  brotoMarkDataUrl?: string | null
  brotoPointingDataUrl?: string | null
  brotoPointingAspect?: number
}

export interface ShareWorkoutPdfResult {
  method: 'share' | 'download' | 'cancelled'
  fileName: string
}

type Rgb = readonly [number, number, number]

const PAGE_W = 210
const PAGE_H = 297
const MARGIN_X = 14
const CONTENT_W = PAGE_W - MARGIN_X * 2 // 182
const MARGIN_TOP = 13
const SAFE_BOTTOM_Y = 274
const FOOTER_Y = 279

const COLORS = {
  bgPage: [20, 18, 28] as Rgb,
  surfaceCard: [33, 29, 44] as Rgb,
  surfaceCardHeader: [38, 33, 51] as Rgb,
  surfaceTableHead: [27, 23, 37] as Rgb,
  surfaceSub: [24, 21, 34] as Rgb,
  borderCard: [57, 50, 68] as Rgb,
  borderRow: [47, 41, 59] as Rgb,
  accentLime: [200, 232, 139] as Rgb,
  brandDeepGreen: [41, 78, 72] as Rgb,
  brandActionGreen: [50, 104, 91] as Rgb,
  surfaceLoadPill: [26, 43, 39] as Rgb,
  textPrimary: [245, 242, 250] as Rgb,
  textSecondary: [200, 193, 213] as Rgb,
  textSupportLavender: [173, 166, 206] as Rgb,
  textInkDark: [16, 35, 31] as Rgb,
  textMuted: [110, 103, 130] as Rgb,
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

const WEEK_DAY_SHORT_PT = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB', 'DOM']
const WEEK_DAY_SHORT_EN = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']

type FontKey =
  | 'sora-semibold'
  | 'sora-bold'
  | 'manrope-medium'
  | 'manrope-semibold'
  | 'manrope-bold'
  | 'manrope-extrabold'

const FONT_REG: Record<FontKey, { family: string; style: string; vfs: string }> = {
  'sora-semibold': { family: 'Sora', style: 'normal', vfs: 'Sora-SemiBold.ttf' },
  'sora-bold': { family: 'Sora', style: 'bold', vfs: 'Sora-Bold.ttf' },
  'manrope-medium': { family: 'Manrope', style: 'normal', vfs: 'Manrope-Medium.ttf' },
  'manrope-semibold': { family: 'ManropeSemi', style: 'normal', vfs: 'Manrope-SemiBold.ttf' },
  'manrope-bold': { family: 'Manrope', style: 'bold', vfs: 'Manrope-Bold.ttf' },
  'manrope-extrabold': { family: 'ManropeExtra', style: 'bold', vfs: 'Manrope-ExtraBold.ttf' },
}

let cachedBrowserAssetsPromise: Promise<WorkoutPdfAssets> | null = null

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  const chunkSize = 0x8000
  let binary = ''
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

async function fetchAsBase64(url: string): Promise<string | undefined> {
  try {
    const res = await fetch(url, { cache: 'force-cache' })
    if (!res.ok) return undefined
    const buf = await res.arrayBuffer()
    return arrayBufferToBase64(buf)
  } catch {
    return undefined
  }
}

function loadImageElement(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = url
  })
}

async function renderRoundedImageDataUrl(url: string, sizePx: number, radiusRatio: number): Promise<string | null> {
  if (typeof document === 'undefined') return null
  const img = await loadImageElement(url)
  if (!img) return null

  const canvas = document.createElement('canvas')
  canvas.width = sizePx
  canvas.height = sizePx
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  const r = sizePx * radiusRatio
  ctx.beginPath()
  ctx.moveTo(r, 0)
  ctx.lineTo(sizePx - r, 0)
  ctx.quadraticCurveTo(sizePx, 0, sizePx, r)
  ctx.lineTo(sizePx, sizePx - r)
  ctx.quadraticCurveTo(sizePx, sizePx, sizePx - r, sizePx)
  ctx.lineTo(r, sizePx)
  ctx.quadraticCurveTo(0, sizePx, 0, sizePx - r)
  ctx.lineTo(0, r)
  ctx.quadraticCurveTo(0, 0, r, 0)
  ctx.closePath()
  ctx.clip()

  ctx.drawImage(img, 0, 0, sizePx, sizePx)
  return canvas.toDataURL('image/png')
}

async function renderResizedTransparentPng(
  url: string,
  maxWidthPx: number
): Promise<{ dataUrl: string; aspect: number } | null> {
  if (typeof document === 'undefined') return null
  const img = await loadImageElement(url)
  if (!img || !img.naturalWidth || !img.naturalHeight) return null

  const aspect = img.naturalWidth / img.naturalHeight
  const targetW = Math.min(maxWidthPx, img.naturalWidth)
  const targetH = Math.round(targetW / aspect)

  const canvas = document.createElement('canvas')
  canvas.width = targetW
  canvas.height = targetH
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, targetW, targetH)
  return { dataUrl: canvas.toDataURL('image/png'), aspect }
}

export async function loadBrowserWorkoutPdfAssets(): Promise<WorkoutPdfAssets> {
  if (cachedBrowserAssetsPromise) return cachedBrowserAssetsPromise

  cachedBrowserAssetsPromise = (async () => {
    const [
      soraSemiBold,
      soraBold,
      manropeMedium,
      manropeSemiBold,
      manropeBold,
      manropeExtraBold,
      brotoMarkDataUrl,
      brotoPointing,
    ] = await Promise.all([
      fetchAsBase64('/fonts/pdf/Sora-SemiBold.ttf'),
      fetchAsBase64('/fonts/pdf/Sora-Bold.ttf'),
      fetchAsBase64('/fonts/pdf/Manrope-Medium.ttf'),
      fetchAsBase64('/fonts/pdf/Manrope-SemiBold.ttf'),
      fetchAsBase64('/fonts/pdf/Manrope-Bold.ttf'),
      fetchAsBase64('/fonts/pdf/Manrope-ExtraBold.ttf'),
      renderRoundedImageDataUrl('/assets/logo/broto-mark.png', 256, 0.26),
      renderResizedTransparentPng('/assets/mascot/guide-pointing-v1.png', 560),
    ])

    return {
      fonts: {
        soraSemiBold,
        soraBold,
        manropeMedium,
        manropeSemiBold,
        manropeBold,
        manropeExtraBold,
      },
      brotoMarkDataUrl,
      brotoPointingDataUrl: brotoPointing?.dataUrl ?? null,
      brotoPointingAspect: brotoPointing?.aspect ?? 1218 / 1292,
    }
  })()

  return cachedBrowserAssetsPromise
}

function registerFonts(doc: JsPDFType, fonts: WorkoutPdfAssets['fonts']): Set<FontKey> {
  const registered = new Set<FontKey>()

  const entries: Array<[FontKey, string | undefined]> = [
    ['sora-semibold', fonts.soraSemiBold],
    ['sora-bold', fonts.soraBold],
    ['manrope-medium', fonts.manropeMedium],
    ['manrope-semibold', fonts.manropeSemiBold],
    ['manrope-bold', fonts.manropeBold],
    ['manrope-extrabold', fonts.manropeExtraBold],
  ]

  for (const [key, b64] of entries) {
    if (!b64) continue
    const def = FONT_REG[key]
    doc.addFileToVFS(def.vfs, b64)
    doc.addFont(def.vfs, def.family, def.style)
    registered.add(key)
  }

  return registered
}

function formatPtDate(input?: Date | string): string {
  const date = input ? new Date(input) : new Date()
  if (Number.isNaN(date.getTime())) {
    const now = new Date()
    return now.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
  }
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export function extractDayBadgeAndTitle(dayName: string, index: number, locale: 'pt-BR' | 'en'): {
  badge: string
  title: string
  shortFocus: string
} {
  const trimmed = dayName.trim()
  const fallbackLetter = index < 26 ? String.fromCharCode(65 + index) : String(index + 1)

  // Match "Treino A — Peito e Tríceps", "Treino A - Peito", "Workout B: Back", "A — Peito", "A"
  const treinoPrefix = trimmed.match(/^(?:treino|workout)\s+([A-Za-z0-9]{1,2})(?:\s*[-—–:|]\s*(.+))?$/i)
  if (treinoPrefix) {
    const badge = treinoPrefix[1].toUpperCase()
    const focus = treinoPrefix[2]?.trim()
    return {
      badge,
      title: focus ? `${locale === 'pt-BR' ? 'Treino' : 'Workout'} ${badge} — ${focus}` : trimmed,
      shortFocus: focus || `${locale === 'pt-BR' ? 'Treino' : 'Workout'} ${badge}`,
    }
  }

  const singleLetter = trimmed.match(/^([A-Za-z])(?:\s*[-—–:|]\s*(.+))?$/)
  if (singleLetter) {
    const badge = singleLetter[1].toUpperCase()
    const focus = singleLetter[2]?.trim()
    return {
      badge,
      title: focus
        ? `${locale === 'pt-BR' ? 'Treino' : 'Workout'} ${badge} — ${focus}`
        : `${locale === 'pt-BR' ? 'Treino' : 'Workout'} ${badge}`,
      shortFocus: focus || `${locale === 'pt-BR' ? 'Treino' : 'Workout'} ${badge}`,
    }
  }

  return {
    badge: fallbackLetter,
    title: trimmed || `${locale === 'pt-BR' ? 'Treino' : 'Workout'} ${fallbackLetter}`,
    shortFocus: trimmed || `${locale === 'pt-BR' ? 'Treino' : 'Workout'} ${fallbackLetter}`,
  }
}

export function sanitizePdfFileName(name: string, prefix = 'ficha-vynta'): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return `${prefix}${slug ? `-${slug}` : ''}.pdf`
}

function getWeekDayName(weekDay: number | null, locale: 'pt-BR' | 'en'): string | null {
  if (weekDay === null || weekDay < 0 || weekDay > 6) return null
  return locale === 'pt-BR' ? WEEK_DAY_LABELS_PT[weekDay] : WEEK_DAY_LABELS_EN[weekDay]
}

interface MeasuredExerciseRow {
  ex: WorkoutPdfExercise
  orderNum: number
  nameLines: string[]
  subText: string
  notesLines: string[]
  rowH: number
}

export function buildWorkoutPdfDocument(
  doc: JsPDFType,
  input: WorkoutPdfInput,
  assets: WorkoutPdfAssets
): JsPDFType {
  const locale = input.locale ?? 'pt-BR'
  const isPt = locale === 'pt-BR'
  const registeredFonts = registerFonts(doc, assets.fonts)
  const dateStr = formatPtDate(input.updatedAt)

  const setFont = (key: FontKey, sizePt: number, color: Rgb) => {
    if (registeredFonts.has(key)) {
      const def = FONT_REG[key]
      doc.setFont(def.family, def.style)
    } else {
      const fallbackStyle = key.includes('bold') || key.includes('semibold') ? 'bold' : 'normal'
      doc.setFont('helvetica', fallbackStyle)
    }
    doc.setFontSize(sizePt)
    doc.setTextColor(color[0], color[1], color[2])
  }

  const fillColor = (c: Rgb) => doc.setFillColor(c[0], c[1], c[2])
  const drawColor = (c: Rgb) => doc.setDrawColor(c[0], c[1], c[2])

  const paintPageBackground = () => {
    fillColor(COLORS.bgPage)
    doc.rect(0, 0, PAGE_W, PAGE_H, 'F')
  }

  const drawBrotoMark = (x: number, y: number, size: number, radius: number) => {
    if (assets.brotoMarkDataUrl) {
      doc.saveGraphicsState()
      doc.roundedRect(x, y, size, size, radius, radius, null as unknown as string)
      doc.clip()
      doc.discardPath()
      doc.addImage(assets.brotoMarkDataUrl, 'PNG', x, y, size, size, 'broto-mark', 'FAST')
      doc.restoreGraphicsState()
    } else {
      fillColor(COLORS.accentLime)
      doc.roundedRect(x, y, size, size, radius, radius, 'F')
    }
  }

  const drawClippedAccentBar = (
    cardX: number,
    cardY: number,
    cardW: number,
    cardH: number,
    radius: number,
    barColor: Rgb
  ) => {
    doc.saveGraphicsState()
    doc.roundedRect(cardX, cardY, cardW, cardH, radius, radius, null as unknown as string)
    doc.clip()
    doc.discardPath()
    fillColor(barColor)
    doc.rect(cardX, cardY, 1.4, cardH, 'F')
    doc.restoreGraphicsState()
  }

  const drawTopHeaderPage1 = () => {
    const y = MARGIN_TOP
    drawBrotoMark(MARGIN_X, y + 0.75, 8.5, 2.2)

    setFont('sora-semibold', 13.5, COLORS.textPrimary)
    doc.text('Vynta', MARGIN_X + 11.3, y + 6.5)

    fillColor(COLORS.borderCard)
    doc.rect(MARGIN_X + 27.2, y + 2.75, 0.35, 4.5, 'F')

    setFont('manrope-extrabold', 7.5, COLORS.textSupportLavender)
    doc.text(isPt ? 'FICHA DE TREINO' : 'WORKOUT SHEET', MARGIN_X + 30.3, y + 6.1, {
      charSpace: 0.45,
    })

    const dateLabel = isPt ? `Atualizado em ${dateStr}` : `Updated ${dateStr}`
    setFont('manrope-semibold', 8.0, COLORS.textSecondary)
    const pillTextW = doc.getTextWidth(dateLabel)
    const pillW = pillTextW + 7.2
    const pillH = 6.2
    const pillX = MARGIN_X + CONTENT_W - pillW
    const pillY = y + 1.9

    fillColor(COLORS.surfaceCard)
    drawColor(COLORS.borderCard)
    doc.setLineWidth(0.3)
    doc.roundedRect(pillX, pillY, pillW, pillH, pillH / 2, pillH / 2, 'FD')
    doc.text(dateLabel, pillX + 3.6, pillY + 4.15)
  }

  const drawContinuationHeader = () => {
    const y = MARGIN_TOP
    drawBrotoMark(MARGIN_X, y + 1.1, 7.0, 1.8)

    setFont('sora-semibold', 11.0, COLORS.textPrimary)
    doc.text('Vynta', MARGIN_X + 9.4, y + 5.9)
    const vyntaW = doc.getTextWidth('Vynta')

    const sepX = MARGIN_X + 9.4 + vyntaW + 2.8
    fillColor(COLORS.borderCard)
    doc.rect(sepX, y + 2.4, 0.35, 4.4, 'F')

    const maxPlanW = 72
    setFont('sora-semibold', 10.5, COLORS.accentLime)
    let planDisplay = input.planName.trim() || (isPt ? 'Minha Ficha' : 'My Plan')
    while (planDisplay.length > 6 && doc.getTextWidth(planDisplay) > maxPlanW) {
      planDisplay = `${planDisplay.slice(0, -2)}…`
    }
    const planX = sepX + 3.2
    doc.text(planDisplay, planX, y + 5.9)
    const planW = doc.getTextWidth(planDisplay)

    const userText = input.userName.trim()
    if (userText) {
      setFont('manrope-medium', 9.0, COLORS.textSecondary)
      const userLabel = `·  ${userText}`
      const maxUserW = MARGIN_X + CONTENT_W - (planX + planW + 2.8) - 40
      if (maxUserW > 14) {
        let userDisplay = userLabel
        while (userDisplay.length > 5 && doc.getTextWidth(userDisplay) > maxUserW) {
          userDisplay = `${userDisplay.slice(0, -2)}…`
        }
        doc.text(userDisplay, planX + planW + 2.5, y + 5.85)
      }
    }

    const dateLabel = isPt ? `Atualizado em ${dateStr}` : `Updated ${dateStr}`
    setFont('manrope-semibold', 8.0, COLORS.textSupportLavender)
    doc.text(dateLabel, MARGIN_X + CONTENT_W, y + 5.85, { align: 'right' })

    drawColor(COLORS.borderRow)
    doc.setLineWidth(0.3)
    doc.line(MARGIN_X, y + 11.0, MARGIN_X + CONTENT_W, y + 11.0)
  }

  const startNewContinuationPage = (): number => {
    doc.addPage()
    paintPageBackground()
    drawContinuationHeader()
    return 30.0
  }

  const measureExerciseRow = (ex: WorkoutPdfExercise, orderNum: number): MeasuredExerciseRow => {
    setFont('manrope-bold', 9.6, COLORS.textPrimary)
    const nameLines = doc.splitTextToSize(ex.name.trim() || '—', 106) as string[]
    const extraNameLines = Math.max(0, nameLines.length - 1)

    const subParts = [ex.muscleGroup.trim(), ex.equipment?.trim()].filter(Boolean)
    const subText = subParts.join(' · ')

    let notesLines: string[] = []
    if (ex.notes && ex.notes.trim()) {
      setFont('manrope-medium', 7.5, COLORS.textSecondary)
      // First line shares width with "Obs: "
      const rawNote = ex.notes.trim()
      const wrapped = doc.splitTextToSize(`Obs: ${rawNote}`, 102) as string[]
      notesLines = wrapped.slice(0, 3)
    }

    const baseH = 13.0 + extraNameLines * 4.2
    const notesH = notesLines.length > 0 ? 1.4 + notesLines.length * 3.55 : 0

    return {
      ex,
      orderNum,
      nameLines,
      subText,
      notesLines,
      rowH: baseH + notesH,
    }
  }

  // Totals across selected days
  const totalDays = input.days.length
  const totalExercises = input.days.reduce((sum, d) => sum + d.exercises.length, 0)
  const totalSets = input.days.reduce(
    (sum, d) => sum + d.exercises.reduce((s, e) => s + Math.max(0, Number(e.sets) || 0), 0),
    0
  )

  // --- PAGE 1 SETUP ---
  paintPageBackground()
  drawTopHeaderPage1()

  // --- HERO CARD + BROTÔ APONTANDO ---
  const heroY = 28.0
  const heroH = 46.0
  const heroR = 4.5

  fillColor(COLORS.surfaceCard)
  doc.roundedRect(MARGIN_X, heroY, CONTENT_W, heroH, heroR, heroR, 'F')
  drawClippedAccentBar(MARGIN_X, heroY, CONTENT_W, heroH, heroR, COLORS.accentLime)
  drawColor(COLORS.borderCard)
  doc.setLineWidth(0.35)
  doc.roundedRect(MARGIN_X, heroY, CONTENT_W, heroH, heroR, heroR, 'S')

  // Brotô box (left)
  const brotoBoxX = MARGIN_X + 5.8
  const brotoBoxY = heroY + 4.0
  const brotoBoxW = 40.0
  const brotoBoxH = 38.0
  fillColor(COLORS.surfaceSub)
  drawColor(COLORS.borderRow)
  doc.setLineWidth(0.3)
  doc.roundedRect(brotoBoxX, brotoBoxY, brotoBoxW, brotoBoxH, 3.5, 3.5, 'FD')

  if (assets.brotoPointingDataUrl) {
    const aspect = assets.brotoPointingAspect ?? 1218 / 1292
    const maxImgH = 35.0
    const maxImgW = 35.0
    let imgH = maxImgH
    let imgW = imgH * aspect
    if (imgW > maxImgW) {
      imgW = maxImgW
      imgH = imgW / aspect
    }
    const imgX = brotoBoxX + (brotoBoxW - imgW) / 2
    const imgY = brotoBoxY + (brotoBoxH - imgH) / 2
    doc.addImage(assets.brotoPointingDataUrl, 'PNG', imgX, imgY, imgW, imgH, 'broto-pointing', 'FAST')
  }

  // Right column in Hero
  const heroTextX = MARGIN_X + 50.3 // 64.3
  const heroRightW = CONTENT_W - 50.3 - 5.5 // 126.2

  // Pill "PLANO DE TREINO" + user name
  const pillLabel =
    input.mode === 'single'
      ? isPt
        ? 'TREINO DO DIA'
        : 'SINGLE WORKOUT'
      : isPt
        ? 'PLANO DE TREINO'
        : 'WORKOUT PLAN'
  setFont('manrope-extrabold', 7.0, COLORS.accentLime)
  const planPillTextW = doc.getTextWidth(pillLabel) + pillLabel.length * 0.35
  const planPillW = planPillTextW + 5.8
  const planPillH = 5.4
  const planPillY = heroY + 4.6

  fillColor(COLORS.brandDeepGreen)
  drawColor(COLORS.brandActionGreen)
  doc.setLineWidth(0.3)
  doc.roundedRect(heroTextX, planPillY, planPillW, planPillH, planPillH / 2, planPillH / 2, 'FD')
  doc.text(pillLabel, heroTextX + 2.9, planPillY + 3.65, { charSpace: 0.35 })

  if (input.userName.trim()) {
    setFont('manrope-semibold', 9.5, COLORS.textSecondary)
    const maxUserNameW = heroRightW - planPillW - 4.0
    let displayUser = input.userName.trim()
    while (displayUser.length > 4 && doc.getTextWidth(displayUser) > maxUserNameW) {
      displayUser = `${displayUser.slice(0, -2)}…`
    }
    doc.text(displayUser, heroTextX + planPillW + 3.5, planPillY + 3.9)
  }

  // Plan Title (dynamic font size to avoid overflow on long plan names)
  const rawPlanTitle = input.planName.trim() || (isPt ? 'Minha Ficha de Treino' : 'My Workout Plan')
  let titleFontSize = 21.5
  setFont('sora-bold', titleFontSize, COLORS.textPrimary)
  while (titleFontSize > 13.5 && doc.getTextWidth(rawPlanTitle) > heroRightW) {
    titleFontSize -= 1.0
    setFont('sora-bold', titleFontSize, COLORS.textPrimary)
  }
  let displayPlanTitle = rawPlanTitle
  while (displayPlanTitle.length > 8 && doc.getTextWidth(displayPlanTitle) > heroRightW) {
    displayPlanTitle = `${displayPlanTitle.slice(0, -2)}…`
  }
  doc.text(displayPlanTitle, heroTextX, heroY + 19.2)

  // 3 KPI Mini-cards
  const kpiY = heroY + 25.5
  const kpiH = 13.5
  const kpiGap = 3.0
  const kpiW = (heroRightW - kpiGap * 2) / 3
  const kpis = [
    {
      num: String(totalDays),
      label: isPt ? (totalDays === 1 ? 'treino' : 'treinos') : totalDays === 1 ? 'workout' : 'workouts',
    },
    {
      num: String(totalExercises),
      label: isPt
        ? totalExercises === 1
          ? 'exercício'
          : 'exercícios'
        : totalExercises === 1
          ? 'exercise'
          : 'exercises',
    },
    {
      num: String(totalSets),
      label: isPt ? (totalSets === 1 ? 'série' : 'séries') : totalSets === 1 ? 'set' : 'sets',
    },
  ]

  kpis.forEach((kpi, idx) => {
    const x = heroTextX + idx * (kpiW + kpiGap)
    fillColor(COLORS.surfaceSub)
    drawColor(COLORS.borderCard)
    doc.setLineWidth(0.3)
    doc.roundedRect(x, kpiY, kpiW, kpiH, 2.8, 2.8, 'FD')

    setFont('sora-bold', 14.5, COLORS.accentLime)
    doc.text(kpi.num, x + 3.6, kpiY + 8.9)
    const numW = doc.getTextWidth(kpi.num)

    setFont('manrope-semibold', 8.2, COLORS.textSecondary)
    doc.text(kpi.label, x + 3.6 + numW + 2.0, kpiY + 8.6)
  })

  // --- WORKOUT DAY CARDS ---
  let cursorY = heroY + heroH + 5.0 // 79.0

  const drawDayCardChunk = (
    day: WorkoutPdfDay,
    dayIndex: number,
    rows: MeasuredExerciseRow[],
    isContinuation: boolean,
    totalDayExercises: number,
    totalDaySets: number
  ) => {
    const headerH = 14.0
    const tableHeadH = 6.8
    const rowsH = rows.length > 0 ? rows.reduce((s, r) => s + r.rowH, 0) : 14.0
    const cardH = headerH + tableHeadH + rowsH
    const cardR = 4.0

    const { badge, title } = extractDayBadgeAndTitle(day.name, dayIndex, locale)
    const fullTitle = isContinuation
      ? `${title} ${isPt ? '(continuação)' : '(cont.)'}`
      : title

    // Card shell background + clipped header & table head strips
    doc.saveGraphicsState()
    doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, cardH, cardR, cardR, null as unknown as string)
    doc.clip()
    doc.discardPath()

    // Base card fill
    fillColor(COLORS.surfaceCard)
    doc.rect(MARGIN_X, cursorY, CONTENT_W, cardH, 'F')

    // Card header fill
    fillColor(COLORS.surfaceCardHeader)
    doc.rect(MARGIN_X, cursorY, CONTENT_W, headerH, 'F')

    // Table head fill
    fillColor(COLORS.surfaceTableHead)
    doc.rect(MARGIN_X, cursorY + headerH, CONTENT_W, tableHeadH, 'F')

    // Left lime bar
    fillColor(COLORS.accentLime)
    doc.rect(MARGIN_X, cursorY, 1.4, cardH, 'F')

    doc.restoreGraphicsState()

    // Header separator & table head separator
    drawColor(COLORS.borderCard)
    doc.setLineWidth(0.3)
    doc.line(MARGIN_X + 1.4, cursorY + headerH, MARGIN_X + CONTENT_W, cursorY + headerH)
    doc.line(
      MARGIN_X + 1.4,
      cursorY + headerH + tableHeadH,
      MARGIN_X + CONTENT_W,
      cursorY + headerH + tableHeadH
    )

    // Badge square
    const badgeSize = 7.4
    const badgeX = MARGIN_X + 5.5
    const badgeY = cursorY + (headerH - badgeSize) / 2
    fillColor(COLORS.accentLime)
    doc.roundedRect(badgeX, badgeY, badgeSize, badgeSize, 2.0, 2.0, 'F')
    setFont('sora-bold', badge.length > 1 ? 9.2 : 11.0, COLORS.textInkDark)
    doc.text(badge, badgeX + badgeSize / 2, badgeY + 5.15, { align: 'center' })

    // Right side metadata (meta + optional weekday pill)
    const metaLabel = isPt
      ? `${totalDayExercises} ${totalDayExercises === 1 ? 'exercício' : 'exercícios'} · ${totalDaySets} ${totalDaySets === 1 ? 'série' : 'séries'}`
      : `${totalDayExercises} ${totalDayExercises === 1 ? 'exercise' : 'exercises'} · ${totalDaySets} ${totalDaySets === 1 ? 'set' : 'sets'}`
    setFont('manrope-semibold', 8.0, COLORS.textSupportLavender)
    const metaW = doc.getTextWidth(metaLabel)
    const rightEdgeX = MARGIN_X + CONTENT_W - 4.8
    doc.text(metaLabel, rightEdgeX, cursorY + 8.3, { align: 'right' })

    let rightBlockLeftX = rightEdgeX - metaW - 3.5

    const weekDayLabel = getWeekDayName(day.weekDay, locale)
    if (weekDayLabel) {
      setFont('manrope-bold', 7.6, COLORS.accentLime)
      const wdTextW = doc.getTextWidth(weekDayLabel)
      const wdPillW = wdTextW + 6.0
      const wdPillH = 5.4
      const wdPillX = rightBlockLeftX - wdPillW
      const wdPillY = cursorY + (headerH - wdPillH) / 2

      fillColor(COLORS.brandDeepGreen)
      drawColor(COLORS.brandActionGreen)
      doc.setLineWidth(0.3)
      doc.roundedRect(wdPillX, wdPillY, wdPillW, wdPillH, wdPillH / 2, wdPillH / 2, 'FD')
      doc.text(weekDayLabel, wdPillX + wdPillW / 2, wdPillY + 3.7, { align: 'center' })
      rightBlockLeftX = wdPillX - 3.5
    }

    // Day Title
    const titleX = badgeX + badgeSize + 3.0
    const maxTitleW = Math.max(40, rightBlockLeftX - titleX)
    setFont('sora-semibold', 11.8, COLORS.textPrimary)
    let displayDayTitle = fullTitle
    while (displayDayTitle.length > 6 && doc.getTextWidth(displayDayTitle) > maxTitleW) {
      displayDayTitle = `${displayDayTitle.slice(0, -2)}…`
    }
    doc.text(displayDayTitle, titleX, cursorY + 8.65)

    // Table column coordinates (inside card after 1.4mm bar)
    const colStart = MARGIN_X + 1.4
    const colHashW = 11.0
    const colExW = 112.6
    const colSetsW = 31.0
    const colLoadW = 26.0

    const colHashCenter = colStart + colHashW / 2
    const colExX = colStart + colHashW
    const colSetsCenter = colExX + colExW + colSetsW / 2
    const colLoadRight = colStart + colHashW + colExW + colSetsW + colLoadW - 4.8

    // Table header labels
    const thY = cursorY + headerH + 4.4
    setFont('manrope-extrabold', 6.8, COLORS.textSupportLavender)
    doc.text('#', colHashCenter, thY, { align: 'center' })
    doc.text(isPt ? 'EXERCÍCIO' : 'EXERCISE', colExX, thY)
    doc.text(isPt ? 'SÉRIES × REPS' : 'SETS × REPS', colSetsCenter, thY, {
      align: 'center',
    })
    doc.text(isPt ? 'CARGA' : 'LOAD', colLoadRight, thY, {
      align: 'right',
    })

    // Rows
    let rowY = cursorY + headerH + tableHeadH
    if (rows.length === 0) {
      setFont('manrope-medium', 8.5, COLORS.textMuted)
      doc.text(
        isPt ? 'Nenhum exercício cadastrado neste treino.' : 'No exercises configured for this workout.',
        colExX,
        rowY + 8.3
      )
    } else {
      rows.forEach((row, rIdx) => {
        if (rIdx > 0) {
          drawColor(COLORS.borderRow)
          doc.setLineWidth(0.25)
          doc.line(MARGIN_X + 1.4, rowY, MARGIN_X + CONTENT_W, rowY)
        }

        const midY = rowY + row.rowH / 2

        // Index "01"
        const numStr = String(row.orderNum).padStart(2, '0')
        setFont('sora-semibold', 8.8, COLORS.textSupportLavender)
        doc.text(numStr, colHashCenter, midY + 1.0, { align: 'center' })

        // Exercise name
        let textCursorY = rowY + 5.2
        setFont('manrope-bold', 9.6, COLORS.textPrimary)
        row.nameLines.forEach((line, lIdx) => {
          doc.text(line, colExX, textCursorY + lIdx * 4.2)
        })
        textCursorY += (row.nameLines.length - 1) * 4.2 + 3.9

        // Muscle group · Equipment
        if (row.subText) {
          setFont('manrope-medium', 7.7, COLORS.textSupportLavender)
          doc.text(row.subText, colExX, textCursorY)
        }

        // Optional notes with vertical lime bar
        if (row.notesLines.length > 0) {
          const noteTopY = textCursorY + 1.9
          const noteBarH = row.notesLines.length * 3.45
          fillColor(COLORS.accentLime)
          doc.rect(colExX, noteTopY, 0.7, noteBarH, 'F')

          const noteX = colExX + 2.2
          row.notesLines.forEach((line, nIdx) => {
            const lineY = noteTopY + 2.6 + nIdx * 3.55
            if (nIdx === 0 && line.startsWith('Obs: ')) {
              setFont('manrope-extrabold', 7.5, COLORS.accentLime)
              doc.text('Obs: ', noteX, lineY)
              const obsW = doc.getTextWidth('Obs: ')
              setFont('manrope-medium', 7.5, COLORS.textSecondary)
              doc.text(line.slice(5), noteX + obsW, lineY)
            } else {
              setFont('manrope-medium', 7.5, COLORS.textSecondary)
              doc.text(line, noteX, lineY)
            }
          })
        }

        // Sets x Reps
        const setsRepsStr = `${row.ex.sets} × ${row.ex.reps}`
        setFont('sora-semibold', 9.5, COLORS.textPrimary)
        doc.text(setsRepsStr, colSetsCenter, midY + 1.0, { align: 'center' })

        // Target Weight pill (or muted dash)
        const weight = row.ex.targetWeight?.trim()
        if (weight) {
          setFont('sora-semibold', 8.8, COLORS.accentLime)
          let displayWeight = weight
          const maxLoadTextW = 19.0
          while (displayWeight.length > 4 && doc.getTextWidth(displayWeight) > maxLoadTextW) {
            displayWeight = `${displayWeight.slice(0, -2)}…`
          }
          const wTextW = doc.getTextWidth(displayWeight)
          const lPillW = Math.max(13.5, wTextW + 4.8)
          const lPillH = 5.6
          const lPillX = colLoadRight - lPillW
          const lPillY = midY - lPillH / 2

          fillColor(COLORS.surfaceLoadPill)
          drawColor(COLORS.brandDeepGreen)
          doc.setLineWidth(0.3)
          doc.roundedRect(lPillX, lPillY, lPillW, lPillH, 1.8, 1.8, 'FD')
          doc.text(displayWeight, lPillX + lPillW / 2, lPillY + 3.9, { align: 'center' })
        } else {
          setFont('sora-semibold', 9.0, COLORS.textMuted)
          doc.text('—', colLoadRight - 2.0, midY + 1.0, { align: 'right' })
        }

        rowY += row.rowH
      })
    }

    // Outer card border
    drawColor(COLORS.borderCard)
    doc.setLineWidth(0.35)
    doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, cardH, cardR, cardR, 'S')

    cursorY += cardH + (doc.getNumberOfPages() === 1 ? 5.0 : 6.0)
  }

  // Render every workout day cleanly without mid-row cuts
  input.days.forEach((day, dayIndex) => {
    const measuredRows = day.exercises.map((ex, idx) => measureExerciseRow(ex, idx + 1))
    const totalDaySets = day.exercises.reduce((sum, e) => sum + Math.max(0, Number(e.sets) || 0), 0)
    const fullCardH =
      14.0 + 6.8 + (measuredRows.length > 0 ? measuredRows.reduce((s, r) => s + r.rowH, 0) : 14.0)
    const maxSinglePageCardH = SAFE_BOTTOM_Y - 30.0 // 244 mm

    if (fullCardH <= maxSinglePageCardH) {
      if (cursorY + fullCardH > SAFE_BOTTOM_Y) {
        cursorY = startNewContinuationPage()
      }
      drawDayCardChunk(day, dayIndex, measuredRows, false, day.exercises.length, totalDaySets)
    } else {
      // Very long workout day: split cleanly across pages between exercises
      let remaining = [...measuredRows]
      let chunkIndex = 0
      while (remaining.length > 0) {
        const minFirstChunkH = 14.0 + 6.8 + remaining[0].rowH
        if (cursorY + minFirstChunkH > SAFE_BOTTOM_Y) {
          cursorY = startNewContinuationPage()
        }
        const availableH = SAFE_BOTTOM_Y - cursorY - 14.0 - 6.8
        const chunk: MeasuredExerciseRow[] = []
        let usedH = 0
        while (remaining.length > 0) {
          const next = remaining[0]
          if (chunk.length > 0 && usedH + next.rowH > availableH) break
          chunk.push(remaining.shift()!)
          usedH += next.rowH
        }
        drawDayCardChunk(day, dayIndex, chunk, chunkIndex > 0, day.exercises.length, totalDaySets)
        chunkIndex += 1
      }
    }
  })

  // --- SUMMARY CARD: VISÃO DA SEMANA + VOLUME POR GRUPO MUSCULAR ---
  const assignedWeekDays = input.days.filter((d) => d.weekDay !== null && d.weekDay >= 0 && d.weekDay <= 6)
  const showWeekGrid = input.mode !== 'single' && assignedWeekDays.length > 0

  const muscleMap = new Map<string, { group: string; sets: number; exercises: number }>()
  for (const day of input.days) {
    for (const ex of day.exercises) {
      const group = ex.muscleGroup.trim() || (isPt ? 'Outros' : 'Other')
      const current = muscleMap.get(group) ?? { group, sets: 0, exercises: 0 }
      current.sets += Math.max(0, Number(ex.sets) || 0)
      current.exercises += 1
      muscleMap.set(group, current)
    }
  }
  const muscleList = Array.from(muscleMap.values()).sort(
    (a, b) => b.sets - a.sets || b.exercises - a.exercises || a.group.localeCompare(b.group)
  )
  const showVolume = muscleList.length > 0

  if (showWeekGrid || showVolume) {
    const padTop = 5.5
    const padBottom = 5.8
    const padLeft = 5.8
    const padRight = 5.0
    const innerW = CONTENT_W - padLeft - padRight

    const weekSectionH = showWeekGrid ? 7.5 + 22.0 + (showVolume ? 6.5 : 0) : 0
    const volumeRows = Math.ceil(muscleList.length / 2)
    const volumeRowH = 10.6
    const volumeSectionH = showVolume ? 7.2 + volumeRows * volumeRowH : 0
    const summaryH = padTop + weekSectionH + volumeSectionH + padBottom

    if (cursorY + summaryH > SAFE_BOTTOM_Y) {
      cursorY = startNewContinuationPage()
    }

    const cardR = 4.0
    fillColor(COLORS.surfaceCard)
    doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, summaryH, cardR, cardR, 'F')
    drawClippedAccentBar(MARGIN_X, cursorY, CONTENT_W, summaryH, cardR, COLORS.brandActionGreen)
    drawColor(COLORS.borderCard)
    doc.setLineWidth(0.35)
    doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, summaryH, cardR, cardR, 'S')

    let innerY = cursorY + padTop
    const innerX = MARGIN_X + padLeft

    if (showWeekGrid) {
      setFont('sora-semibold', 11.0, COLORS.textPrimary)
      doc.text(isPt ? 'Visão da semana' : 'Weekly overview', innerX, innerY + 3.6)

      setFont('manrope-extrabold', 6.8, COLORS.textSupportLavender)
      doc.text(
        isPt ? 'DISTRIBUIÇÃO E VOLUME DERIVADO' : 'SCHEDULE & DERIVED VOLUME',
        MARGIN_X + CONTENT_W - padRight,
        innerY + 3.4,
        { align: 'right' }
      )

      innerY += 7.5
      const dayGap = 2.4
      const dayBoxW = (innerW - dayGap * 6) / 7
      const dayBoxH = 22.0
      const shortLabels = isPt ? WEEK_DAY_SHORT_PT : WEEK_DAY_SHORT_EN

      for (let wd = 0; wd < 7; wd++) {
        const bx = innerX + wd * (dayBoxW + dayGap)
        const matchingDays = input.days
          .map((d, idx) => ({ d, idx }))
          .filter((item) => item.d.weekDay === wd)
        const active = matchingDays[0]

        if (active) {
          fillColor(COLORS.surfaceLoadPill)
          drawColor(COLORS.brandActionGreen)
          doc.setLineWidth(0.35)
          doc.roundedRect(bx, innerY, dayBoxW, dayBoxH, 2.5, 2.5, 'FD')

          setFont('manrope-extrabold', 6.8, COLORS.accentLime)
          doc.text(shortLabels[wd], bx + 2.4, innerY + 4.8)

          const info = extractDayBadgeAndTitle(active.d.name, active.idx, locale)
          const mbSize = 4.6
          const mbX = bx + dayBoxW - mbSize - 2.1
          const mbY = innerY + 2.0
          fillColor(COLORS.accentLime)
          doc.roundedRect(mbX, mbY, mbSize, mbSize, 1.2, 1.2, 'F')
          setFont('sora-bold', info.badge.length > 1 ? 6.5 : 7.5, COLORS.textInkDark)
          doc.text(info.badge, mbX + mbSize / 2, mbY + 3.35, { align: 'center' })

          setFont('manrope-semibold', 7.3, COLORS.textPrimary)
          const focusLines = (doc.splitTextToSize(info.shortFocus, dayBoxW - 4.6) as string[]).slice(0, 2)
          focusLines.forEach((line, fIdx) => {
            doc.text(line, bx + 2.3, innerY + 13.8 + fIdx * 3.3)
          })
        } else {
          fillColor(COLORS.surfaceSub)
          drawColor(COLORS.borderRow)
          doc.setLineWidth(0.3)
          doc.roundedRect(bx, innerY, dayBoxW, dayBoxH, 2.5, 2.5, 'FD')

          setFont('manrope-extrabold', 6.8, COLORS.textMuted)
          doc.text(shortLabels[wd], bx + 2.4, innerY + 4.8)

          setFont('manrope-semibold', 8.5, COLORS.textMuted)
          doc.text('—', bx + 2.4, innerY + 17.4)
        }
      }

      innerY += dayBoxH + (showVolume ? 6.5 : 0)
    }

    if (showVolume) {
      setFont('sora-semibold', 9.8, COLORS.textPrimary)
      doc.text(isPt ? 'Volume por grupo muscular' : 'Volume by muscle group', innerX, innerY + 3.4)

      setFont('manrope-extrabold', 6.8, COLORS.textSupportLavender)
      const totalLabel = isPt
        ? `TOTAL: ${totalSets} SÉRIES · ${totalExercises} EXERCÍCIOS`
        : `TOTAL: ${totalSets} SETS · ${totalExercises} EXERCISES`
      doc.text(totalLabel, MARGIN_X + CONTENT_W - padRight, innerY + 3.2, {
        align: 'right',
      })

      innerY += 7.2

      const colGap = 7.0
      const colW = (innerW - colGap) / 2
      const maxSets = Math.max(1, ...muscleList.map((m) => m.sets))

      muscleList.forEach((item, idx) => {
        const col = idx % 2
        const row = Math.floor(idx / 2)
        const gx = innerX + col * (colW + colGap)
        const gy = innerY + row * volumeRowH

        setFont('manrope-bold', 8.5, COLORS.textPrimary)
        doc.text(item.group, gx, gy + 3.0)

        const isPeak = item.sets === maxSets
        const countLabel = isPt
          ? `${item.sets} ${item.sets === 1 ? 'série' : 'séries'} · ${item.exercises} ex.`
          : `${item.sets} ${item.sets === 1 ? 'set' : 'sets'} · ${item.exercises} ex.`
        setFont('sora-semibold', 8.2, isPeak ? COLORS.accentLime : COLORS.textSecondary)
        doc.text(countLabel, gx + colW, gy + 3.0, { align: 'right' })

        // Track
        const trackY = gy + 4.8
        const trackH = 2.4
        fillColor(COLORS.surfaceSub)
        drawColor(COLORS.borderRow)
        doc.setLineWidth(0.25)
        doc.roundedRect(gx, trackY, colW, trackH, trackH / 2, trackH / 2, 'FD')

        // Bar fill
        const ratio = Math.max(0.08, Math.min(1, item.sets / maxSets))
        const fillW = Math.max(trackH, colW * ratio)
        fillColor(isPeak ? COLORS.accentLime : COLORS.brandActionGreen)
        doc.roundedRect(gx, trackY, fillW, trackH, trackH / 2, trackH / 2, 'F')
      })
    }

    cursorY += summaryH + 6.5
  }

  // --- SHARE BANNER ("Treino organizado no Vynta") ---
  const bannerH = 24.0
  if (cursorY + bannerH > SAFE_BOTTOM_Y) {
    cursorY = startNewContinuationPage()
  }

  const bannerR = 4.0
  fillColor(COLORS.surfaceCard)
  doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, bannerH, bannerR, bannerR, 'F')
  drawClippedAccentBar(MARGIN_X, cursorY, CONTENT_W, bannerH, bannerR, COLORS.brandActionGreen)
  drawColor(COLORS.borderCard)
  doc.setLineWidth(0.35)
  doc.roundedRect(MARGIN_X, cursorY, CONTENT_W, bannerH, bannerR, bannerR, 'S')

  drawBrotoMark(MARGIN_X + 5.8, cursorY + (bannerH - 9.0) / 2, 9.0, 2.3)

  setFont('sora-semibold', 10.0, COLORS.textPrimary)
  doc.text(
    isPt ? 'Treino organizado no Vynta' : 'Workout organized in Vynta',
    MARGIN_X + 18.2,
    cursorY + 10.4
  )

  setFont('manrope-medium', 8.1, COLORS.textSecondary)
  doc.text(
    isPt
      ? 'Registre séries, acompanhe cargas e compartilhe sua ficha direto do celular.'
      : 'Track sets, monitor loads, and share your workout sheet straight from your phone.',
    MARGIN_X + 18.2,
    cursorY + 15.6
  )

  const ctaLabel = 'vynta.digital'
  setFont('sora-semibold', 8.5, COLORS.accentLime)
  const ctaTextW = doc.getTextWidth(ctaLabel)
  const ctaW = ctaTextW + 9.0
  const ctaH = 7.4
  const ctaX = MARGIN_X + CONTENT_W - 5.2 - ctaW
  const ctaY = cursorY + (bannerH - ctaH) / 2

  fillColor(COLORS.brandDeepGreen)
  drawColor(COLORS.brandActionGreen)
  doc.setLineWidth(0.3)
  doc.roundedRect(ctaX, ctaY, ctaW, ctaH, ctaH / 2, ctaH / 2, 'FD')
  doc.text(ctaLabel, ctaX + ctaW / 2, ctaY + 4.9, { align: 'center' })
  doc.link(ctaX, ctaY, ctaW, ctaH, { url: 'https://vynta.digital' })

  // --- FOOTER ON ALL PAGES ---
  const totalPages = doc.getNumberOfPages()
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p)

    drawColor(COLORS.borderCard)
    doc.setLineWidth(0.25)
    doc.line(MARGIN_X, FOOTER_Y, MARGIN_X + CONTENT_W, FOOTER_Y)

    drawBrotoMark(MARGIN_X, FOOTER_Y + 2.5, 5.0, 1.3)

    setFont('manrope-medium', 7.8, COLORS.textSupportLavender)
    doc.text(
      isPt
        ? 'Montado no Vynta · vynta.digital · @somosvynta'
        : 'Built with Vynta · vynta.digital · @somosvynta',
      MARGIN_X + 6.8,
      FOOTER_Y + 5.9
    )

    setFont('manrope-semibold', 7.8, COLORS.textSecondary)
    doc.text(
      isPt ? `Página ${p} de ${totalPages}` : `Page ${p} of ${totalPages}`,
      MARGIN_X + CONTENT_W,
      FOOTER_Y + 5.9,
      { align: 'right' }
    )
  }

  return doc
}

export async function generateWorkoutPdfBlob(input: WorkoutPdfInput): Promise<{
  blob: Blob
  fileName: string
}> {
  const [{ jsPDF }, assets] = await Promise.all([
    import('jspdf'),
    loadBrowserWorkoutPdfAssets(),
  ])

  const doc = new jsPDF({
    orientation: 'p',
    unit: 'mm',
    format: 'a4',
    compress: true,
  })

  buildWorkoutPdfDocument(doc, input, assets)

  const blob = doc.output('blob')
  const baseName =
    input.mode === 'single' && input.days[0]
      ? sanitizePdfFileName(`${input.planName}-${input.days[0].name}`, 'treino-vynta')
      : sanitizePdfFileName(input.planName, 'ficha-vynta')

  return { blob, fileName: baseName }
}

export function canNativeSharePdfFile(): boolean {
  if (typeof navigator === 'undefined' || typeof File === 'undefined') return false
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
    return false
  }
  try {
    const probe = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'ficha-vynta.pdf', {
      type: 'application/pdf',
    })
    return navigator.canShare({ files: [probe] })
  } catch {
    return false
  }
}

export async function shareOrDownloadWorkoutPdf(
  input: WorkoutPdfInput,
  preferredAction: 'share' | 'download' = 'share'
): Promise<ShareWorkoutPdfResult> {
  const { blob, fileName } = await generateWorkoutPdfBlob(input)
  const isPt = (input.locale ?? 'pt-BR') === 'pt-BR'

  if (preferredAction === 'share' && canNativeSharePdfFile()) {
    const file = new File([blob], fileName, { type: 'application/pdf' })
    const title = isPt
      ? `Ficha de treino — ${input.planName}`
      : `Workout sheet — ${input.planName}`
    const text = isPt
      ? `Minha ficha de treino "${input.planName}" montada no Vynta (vynta.digital)`
      : `My "${input.planName}" workout sheet built with Vynta (vynta.digital)`

    try {
      await navigator.share({ files: [file], title, text })
      return { method: 'share', fileName }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { method: 'cancelled', fileName }
      }
      // Fall through to direct download on unexpected Web Share errors
    }
  }

  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)

  return { method: 'download', fileName }
}
