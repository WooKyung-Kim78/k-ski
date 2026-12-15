// Season, capacity, options and prices must match public/api/_lib/rules.php (checked by tests/api.test.mjs).
export const SEASON_START = '2026-12-01'
export const SEASON_END = '2027-03-31'
export const studentCounts = [1, 2, 3] as const
export const lessonHours = [2, 3, 4] as const
export const startTimes = ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '18:30'] as const
export const LONG_LESSON_HOURS = 3
export const LONG_LESSON_EARLIEST_START = '13:00'
export const liftHourOptions = [2, 3, 4] as const
export const equipmentCounts = [0, 1, 2, 3] as const
export const clothingCounts = [0, 1, 2, 3] as const
export const reservationStatuses = ['received', 'confirmed', 'completed', 'cancelled'] as const

export type StudentCount = typeof studentCounts[number]
export type LessonHours = typeof lessonHours[number]
export type StartTime = typeof startTimes[number]
export type LiftHours = typeof liftHourOptions[number]
export type ItemCount = typeof equipmentCounts[number]
export type ReservationStatus = typeof reservationStatuses[number]

export const lessonPrices: Record<StudentCount, Record<LessonHours, number>> = {
  1: { 2: 160000, 3: 240000, 4: 300000 },
  2: { 2: 200000, 3: 280000, 4: 360000 },
  3: { 2: 240000, 3: 330000, 4: 390000 },
}
export const statusLabels: Record<ReservationStatus, string> = { received: '접수', confirmed: '확정', completed: '완료', cancelled: '취소' }

export interface LessonFields {
  date: string
  startTime: StartTime
  hours: LessonHours
  students: StudentCount
  liftHours: LiftHours
  equipment: ItemCount
  clothing: ItemCount
  name: string
  phone: string
}
export interface Reservation extends LessonFields {
  id: string
  createdAt: string
  lessonPrice: number
  status: ReservationStatus
}
export type ReservationRequest = LessonFields & { email?: string; password?: string }
export interface MyReservations { email: string | null; reservations: Reservation[] }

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

export function lessonPrice(students: StudentCount, hours: LessonHours) {
  return lessonPrices[students][hours]
}

export function isStartAllowed(start: StartTime, hours: LessonHours) {
  return hours < LONG_LESSON_HOURS || start >= LONG_LESSON_EARLIEST_START
}

export function endTime(start: StartTime, hours: LessonHours) {
  const [hour, minute] = start.split(':').map(Number)
  const total = hour * 60 + minute + hours * 60
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

export const isStudentCount = (value: unknown): value is StudentCount => studentCounts.some(count => count === value)
export const isLessonHours = (value: unknown): value is LessonHours => lessonHours.some(hours => hours === value)
export const isStartTime = (value: unknown): value is StartTime => startTimes.some(time => time === value)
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
  return isDateInSeason(item.date) && isStartTime(item.startTime) && isLessonHours(item.hours) && isStudentCount(item.students)
    && isLiftHours(item.liftHours) && isItemCount(item.equipment) && isItemCount(item.clothing)
    && typeof item.name === 'string' && typeof item.phone === 'string'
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

function toMyReservations(data: Record<string, unknown>): MyReservations {
  if ((data.email !== null && typeof data.email !== 'string') || !Array.isArray(data.reservations) || !data.reservations.every(isReservation)) throw invalidResponse()
  return { email: data.email, reservations: data.reservations }
}

export async function fetchMyReservations() {
  return toMyReservations(await request('reservations.php'))
}

export async function createReservation(input: ReservationRequest): Promise<{ email: string; reservation: Reservation }> {
  const { email, reservation } = await request('reservations.php', { action: 'create', ...input })
  if (typeof email !== 'string' || !isReservation(reservation)) throw invalidResponse()
  return { email, reservation }
}

export async function cancelReservation(id: string) {
  return toMyReservations(await request('reservations.php', { action: 'cancel', id }))
}

export async function login(email: string, password: string) {
  return toMyReservations(await request('auth.php', { action: 'login', email, password }))
}

export async function logout() {
  await request('auth.php', { action: 'logout' })
}
