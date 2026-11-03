export const STORAGE_KEY = 'k-ski-reservations-v1'
export const SEASON_START = '2026-12-01'
export const SEASON_END = '2027-03-31'
export const SESSION_CAPACITY = 6
export const resorts = [
  { name: '곤지암 리조트', area: '경기 광주', travel: '서울에서 50분', tag: 'MOST POPULAR' },
  { name: '비발디파크', area: '강원 홍천', travel: '서울에서 80분', tag: 'SKI & BOARD' },
  { name: '지산 포레스트', area: '경기 이천', travel: '서울에서 60분', tag: 'CLOSE TO YOU' },
  { name: '웰리힐리파크', area: '강원 횡성', travel: '서울에서 100분', tag: 'REAL MOUNTAIN' },
] as const
export const sessions = ['09:00', '11:30', '14:00', '18:30'] as const
export const experiences = ['처음이에요', '1~3회 경험', '기초 턴 가능', '중급 이상'] as const
export const programs = [
  { id: 'kids', name: '유소년 전용반', english: 'LITTLE RIDERS', subtitle: '첫 눈 위의 자신감, 즐겁게 시작해요.', description: '만 6~13세 · 눈높이 맞춤 · 안전 중심', color: '#00F0FF', prices: [180000, 240000, 300000], icon: 'kids' },
  { id: 'adult', name: '성인 입문반', english: 'FIRST TRACKS', subtitle: '넘어져도 괜찮아. 처음은 누구나!', description: '만 14세 이상 · 장비 적응부터 기초 턴까지', color: '#FFE600', prices: [160000, 220000, 270000], icon: 'adult' },
  { id: 'master', name: '원데이 마스터반', english: 'LEVEL UP DAY', subtitle: '어제보다 더 멋진 나의 라이딩.', description: '기초 턴 가능자 · 자세 교정 · 영상 피드백', color: '#FF4880', prices: [220000, 300000, 360000], icon: 'master' },
] as const

export type ProgramId = typeof programs[number]['id']
export type Sport = '스키' | '보드'
export type GroupSize = 1 | 2 | 3
export interface Booking {
  id: string
  createdAt: string
  resort: string
  date: string
  time: typeof sessions[number]
  program: ProgramId
  groupSize: GroupSize
  sport: Sport
  name: string
  phone: string
  experience: typeof experiences[number]
  rental: boolean
  total: number
}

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

export function lessonPrice(program: ProgramId, groupSize: GroupSize, rental: boolean) {
  const selected = programs.find(item => item.id === program)!
  return selected.prices[groupSize - 1] + (rental ? 30000 * groupSize : 0)
}

export function remainingSlots(bookings: Booking[], resort: string, date: string, time: string) {
  return Math.max(0, SESSION_CAPACITY - bookings.filter(item => item.resort === resort && item.date === date && item.time === time).length)
}

function isBooking(value: unknown): value is Booking {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return typeof item.id === 'string' && typeof item.createdAt === 'string'
    && typeof item.resort === 'string' && resorts.some(resort => resort.name === item.resort)
    && typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date)
    && item.date >= SEASON_START && item.date <= SEASON_END
    && localDate(new Date(`${item.date}T12:00:00`)) === item.date
    && sessions.some(time => time === item.time)
    && programs.some(program => program.id === item.program)
    && (item.groupSize === 1 || item.groupSize === 2 || item.groupSize === 3)
    && (item.sport === '스키' || item.sport === '보드')
    && typeof item.name === 'string' && typeof item.phone === 'string'
    && experiences.some(experience => experience === item.experience)
    && typeof item.rental === 'boolean' && typeof item.total === 'number' && Number.isFinite(item.total)
}

export function readBookings(): Booking[] {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (raw === null) return []
  const parsed: unknown = JSON.parse(raw)
  if (!Array.isArray(parsed) || !parsed.every(isBooking)) {
    throw new Error('저장된 예약 데이터 형식이 올바르지 않습니다. 브라우저 저장 데이터를 확인해 주세요.')
  }
  return parsed
}

export function writeBookings(bookings: Booking[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(bookings))
}
