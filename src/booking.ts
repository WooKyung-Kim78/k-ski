// Season, options, prices and holidays must match public/api/_lib/rules.php (checked by tests/api.test.mjs).
export const SEASON_START = '2026-12-01'
export const SEASON_END = '2027-03-31'
export const studentCounts = [1, 2, 3] as const
export const lessonHours = [2, 3, 4] as const
export const startTimes = ['09:00', '11:00', '13:00', '15:00', '18:30'] as const
export const NIGHT_START = '18:30'
// Which start times each lesson length may use (the daytime slope closes at 17:00).
export const allowedStarts: Record<LessonHours, readonly StartTime[]> = {
  2: ['09:00', '11:00', '13:00', '15:00', '18:30'],
  3: ['13:00', '18:30'],
  4: ['09:00', '11:00', '13:00', '15:00'],
}
// 0 means no lift ticket is needed.
export const liftHourOptions = [0, 3, 4, 6] as const
export const equipmentCounts = [0, 1, 2, 3] as const
export const clothingCounts = [0, 1, 2, 3] as const
export const helmetCounts = [0, 1, 2, 3] as const
export const disciplines = { ski: '스키강습', board: '보드강습' } as const
export const experiences = { beginner: '무(입문과정)', basic: '유(초급과정)', advanced: '유(중상급)' } as const
export const INQUIRY_MAX = 1000
export const reservationStatuses = ['received', 'confirmed', 'completed', 'cancelled'] as const
export const WEEKEND_SURCHARGE = 10000
export const holidays: Record<string, string> = {
  '2026-12-25': '성탄절',
  '2027-01-01': '신정',
  '2027-02-06': '설날 연휴',
  '2027-02-07': '설날',
  '2027-02-08': '설날 연휴',
  '2027-02-09': '대체공휴일',
  '2027-03-01': '삼일절',
}

export type StudentCount = typeof studentCounts[number]
export type LessonHours = typeof lessonHours[number]
export type StartTime = typeof startTimes[number]
export type LiftHours = typeof liftHourOptions[number]
export type StoredLiftHours = LiftHours | 2
export type ItemCount = typeof equipmentCounts[number]
export type Discipline = keyof typeof disciplines
export type Experience = keyof typeof experiences
export type ReservationStatus = typeof reservationStatuses[number]
export type DayKind = 'weekday' | 'weekend' | 'holiday'

// Weekday prices; weekends and public holidays add WEEKEND_SURCHARGE per student.
export const lessonPrices: Record<StudentCount, Record<LessonHours, number>> = {
  1: { 2: 160000, 3: 240000, 4: 300000 },
  2: { 2: 200000, 3: 280000, 4: 360000 },
  3: { 2: 240000, 3: 330000, 4: 390000 },
}
export const statusLabels: Record<ReservationStatus, string> = { received: '접수', confirmed: '확정', completed: '완료', cancelled: '취소' }

export interface LessonFields {
  date: string
  // Requests saved before the timetable changed may carry a start time that is no longer offered.
  startTime: string
  hours: LessonHours
  students: StudentCount
  studentKids: boolean
  studentAdults: boolean
  // Empty for requests saved before these questions existed.
  discipline: Discipline | ''
  experience: Experience | ''
  liftHours: StoredLiftHours
  equipment: ItemCount
  clothing: ItemCount
  helmet: ItemCount
  inquiry: string
  name: string
  phone: string
}
export interface Reservation extends LessonFields {
  id: string
  createdAt: string
  lessonPrice: number
  status: ReservationStatus
}
export type QuoteRequest = Omit<LessonFields, 'discipline' | 'experience' | 'liftHours'> & { discipline: Discipline; experience: Experience; liftHours: LiftHours; email: string; privacyAgreed: true }

export function money(value: number) {
  return new Intl.NumberFormat('ko-KR').format(value)
}

export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function minimumDate() {
  return localDate() > SEASON_START ? localDate() : SEASON_START
}

export function formatDate(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' })
}

export function formatPhone(phone: string) {
  return phone.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3')
}

export function dayKind(date: string, holidayCalendar: Readonly<Record<string, string>> = holidays): DayKind {
  if (date in holidayCalendar) return 'holiday'
  const weekday = new Date(`${date}T12:00:00`).getDay()
  return weekday === 0 || weekday === 6 ? 'weekend' : 'weekday'
}

export function dayKindLabel(date: string, holidayCalendar: Readonly<Record<string, string>> = holidays) {
  const kind = dayKind(date, holidayCalendar)
  return kind === 'holiday' ? `공휴일(${holidayCalendar[date]})` : kind === 'weekend' ? '주말' : '주중'
}

export function surcharge(date: string, students: StudentCount, holidayCalendar: Readonly<Record<string, string>> = holidays) {
  return dayKind(date, holidayCalendar) === 'weekday' ? 0 : WEEKEND_SURCHARGE * students
}

export function lessonPrice(date: string, students: StudentCount, hours: LessonHours, holidayCalendar: Readonly<Record<string, string>> = holidays) {
  return lessonPrices[students][hours] + surcharge(date, students, holidayCalendar)
}

export function isStartAllowed(start: string, hours: LessonHours) {
  return allowedStarts[hours].some(time => time === start)
}

export function endTime(start: string, hours: number) {
  const [hour, minute] = start.split(':').map(Number)
  const total = hour * 60 + minute + hours * 60
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

export const isStudentCount = (value: unknown): value is StudentCount => studentCounts.some(count => count === value)
export const isLessonHours = (value: unknown): value is LessonHours => lessonHours.some(hours => hours === value)
export const isLiftHours = (value: unknown): value is LiftHours => liftHourOptions.some(hours => hours === value)
export const isItemCount = (value: unknown): value is ItemCount => equipmentCounts.some(count => count === value)
export const isStatus = (value: unknown): value is ReservationStatus => reservationStatuses.some(status => status === value)

export function isDateInSeason(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= SEASON_START && value <= SEASON_END
    && localDate(new Date(`${value}T12:00:00`)) === value
}

export function isLessonFields(value: unknown): value is LessonFields {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return isDateInSeason(item.date) && typeof item.startTime === 'string' && /^\d{2}:\d{2}$/.test(item.startTime)
    && isLessonHours(item.hours) && isStudentCount(item.students)
    && typeof item.studentKids === 'boolean' && typeof item.studentAdults === 'boolean'
    && typeof item.discipline === 'string' && (item.discipline === '' || item.discipline in disciplines)
    && typeof item.experience === 'string' && (item.experience === '' || item.experience in experiences)
    && (isLiftHours(item.liftHours) || item.liftHours === 2) && isItemCount(item.equipment) && isItemCount(item.clothing) && isItemCount(item.helmet)
    && typeof item.inquiry === 'string' && typeof item.name === 'string' && typeof item.phone === 'string'
}

export function isReservation(value: unknown): value is Reservation {
  if (!isLessonFields(value)) return false
  const item = value as unknown as Record<string, unknown>
  return typeof item.id === 'string' && typeof item.createdAt === 'string'
    && typeof item.lessonPrice === 'number' && Number.isFinite(item.lessonPrice) && isStatus(item.status)
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export const invalidResponse = () => new ApiError('서버 응답 형식이 올바르지 않습니다. 잠시 후 다시 시도해 주세요.', 0)

export async function request(path: string, body?: Record<string, unknown>): Promise<Record<string, unknown>> {
  let response: Response
  try {
    response = await fetch(`api/${path}`, body === undefined
      ? { credentials: 'same-origin', headers: { Accept: 'application/json' } }
      : { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Requested-With': 'k-ski' }, body: JSON.stringify(body) })
  } catch {
    throw new ApiError('서버에 연결하지 못했습니다. 네트워크 상태를 확인한 후 다시 시도해 주세요.', 0)
  }
  const data: unknown = await response.json().catch(() => null)
  const record = typeof data === 'object' && data !== null && !Array.isArray(data) ? data as Record<string, unknown> : null
  if (!response.ok) {
    const base = typeof record?.error === 'string' ? record.error : `요청을 처리하지 못했습니다. (오류 ${response.status})`
    throw new ApiError(typeof record?.code === 'string' ? `${base} (오류 코드: ${record.code})` : base, response.status)
  }
  if (record === null) throw invalidResponse()
  return record
}

export async function fetchHolidayCalendar(): Promise<Record<string, string>> {
  const { holidays: calendar } = await request('reservations.php')
  if (typeof calendar !== 'object' || calendar === null || Array.isArray(calendar)) throw invalidResponse()
  const entries = Object.entries(calendar)
  const validated: Record<string, string> = {}
  for (const [date, name] of entries) {
    if (!isDateInSeason(date) || typeof name !== 'string' || name.trim() === '') throw invalidResponse()
    validated[date] = name
  }
  return validated
}

export async function submitQuote(input: QuoteRequest): Promise<Reservation> {
  const { reservation } = await request('reservations.php', { action: 'create', ...input })
  if (!isReservation(reservation)) throw invalidResponse()
  return reservation
}
