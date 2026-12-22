import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { allowedStarts, ApiError, dayKind, dayKindLabel, endTime, formatDate, formatPhone, holidays, isLessonFields, isReservation, isStartAllowed, lessonHours, lessonPrice, lessonPrices, localDate, minimumDate, SEASON_START, startTimes, studentCounts, submitQuote, surcharge } from './booking.ts'

const reservation = {
  id: 'test-reservation',
  createdAt: '2026-11-03 12:00:00',
  date: '2026-12-21',
  startTime: '09:00',
  hours: 2,
  students: 1,
  studentKids: true,
  studentAdults: false,
  discipline: 'ski',
  experience: 'beginner',
  liftHours: 3,
  equipment: 0,
  clothing: 1,
  helmet: 1,
  inquiry: '',
  name: '테스트',
  phone: '01012345678',
  lessonPrice: 160000,
  status: 'received',
}

const originalFetch = globalThis.fetch
const calls = []
function respondWith(status, body) {
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url, init })
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  }
}
afterEach(() => { globalThis.fetch = originalFetch; calls.length = 0 })

test('weekday lesson prices match the price table for every student count and duration', () => {
  const table = { 1: [160000, 240000, 300000], 2: [200000, 280000, 360000], 3: [240000, 330000, 390000] }
  for (const students of studentCounts) {
    lessonHours.forEach((hours, index) => {
      assert.equal(lessonPrices[students][hours], table[students][index])
      assert.equal(lessonPrice('2026-12-21', students, hours), table[students][index])
    })
  }
})

test('weekends and public holidays add 10,000 won per student', () => {
  assert.deepEqual(['2026-12-21', '2026-12-19', '2026-12-20', '2026-12-25', '2027-02-09'].map(date => dayKind(date)), ['weekday', 'weekend', 'weekend', 'holiday', 'holiday'])
  const additionalHoliday = { '2027-01-12': '임시공휴일' }
  assert.equal(dayKind('2027-01-12', additionalHoliday), 'holiday')
  assert.equal(dayKindLabel('2027-01-12', additionalHoliday), '공휴일(임시공휴일)')
  assert.equal(surcharge('2027-01-12', 2, additionalHoliday), 20000)
  assert.equal(lessonPrice('2026-12-19', 1, 2), 170000)
  assert.equal(lessonPrice('2026-12-25', 3, 4), 390000 + 30000)
  assert.equal(lessonPrice('2027-02-09', 2, 3), 280000 + 20000)
  assert.equal(surcharge('2026-12-21', 3), 0)
  assert.equal(surcharge('2027-01-02', 2), 20000)
  for (const date of Object.keys(holidays)) assert.notEqual(dayKind(date), 'weekday', date)
})

test('start times depend on the lesson length', () => {
  assert.deepEqual(startTimes, ['09:00', '11:00', '13:00', '15:00', '18:30'])
  assert.deepEqual(startTimes.filter(start => isStartAllowed(start, 2)), [...startTimes])
  assert.deepEqual(startTimes.filter(start => isStartAllowed(start, 3)), ['13:00', '18:30'])
  assert.deepEqual(startTimes.filter(start => isStartAllowed(start, 4)), ['09:00', '11:00', '13:00', '15:00'])
  assert.equal(isStartAllowed('10:00', 2), false)
  assert.deepEqual(allowedStarts[4], ['09:00', '11:00', '13:00', '15:00'])
  assert.equal(endTime('09:00', 2), '11:00')
  assert.equal(endTime('18:30', 3), '21:30')
})

test('local date formatting preserves calendar components', () => {
  assert.equal(localDate(new Date(2027, 0, 2, 0, 1)), '2027-01-02')
  assert.equal(minimumDate(), localDate() > SEASON_START ? localDate() : SEASON_START)
  assert.match(formatDate('2026-12-19'), /12월 19일/)
  assert.equal(formatPhone('01012345678'), '010-1234-5678')
  assert.equal(formatPhone('0111234567'), '011-123-4567')
})

test('reservation shape validation rejects out-of-catalog values but keeps older requests readable', () => {
  assert.equal(isReservation(reservation), true)
  assert.equal(isReservation({ ...reservation, liftHours: 0 }), true, 'no lift ticket is a valid choice')
  assert.equal(isReservation({ ...reservation, liftHours: 6 }), true, 'a six-hour lift ticket is a valid choice')
  assert.equal(isReservation({ ...reservation, liftHours: 2 }), true, 'legacy records with the removed lift ticket remain readable')
  assert.equal(isReservation({ ...reservation, startTime: '10:00', discipline: '', experience: '' }), true, 'requests saved before the change stay readable')
  for (const invalid of [null, {}, { ...reservation, students: 4 }, { ...reservation, hours: 5 }, { ...reservation, startTime: '9:00' }, { ...reservation, liftHours: 1 }, { ...reservation, equipment: 4 }, { ...reservation, helmet: 4 }, { ...reservation, discipline: 'snow' }, { ...reservation, studentKids: 'yes' }, { ...reservation, date: '2027-02-31' }, { ...reservation, status: 'unknown' }, { ...reservation, lessonPrice: '160000' }]) {
    assert.equal(isReservation(invalid), false)
  }
})

test('a quote request is a JSON POST with the anti-CSRF header and an action', async () => {
  respondWith(200, { reservation })
  const { id, createdAt, lessonPrice: price, status, ...fields } = reservation
  const input = { ...fields, discipline: 'ski', experience: 'beginner', privacyAgreed: true }
  assert.deepEqual(await submitQuote(input), reservation)
  const { init } = calls[0]
  assert.equal(calls[0].url, 'api/reservations.php')
  assert.equal(init.method, 'POST')
  assert.equal(init.headers['X-Requested-With'], 'k-ski')
  assert.equal(init.headers['Content-Type'], 'application/json')
  assert.deepEqual(JSON.parse(init.body), { action: 'create', ...input })
})

test('server error messages and status codes reach the UI', async () => {
  const { id, createdAt, lessonPrice: price, status, ...fields } = reservation
  const input = { ...fields, privacyAgreed: true }
  respondWith(422, { error: '시즌 내 강습 날짜를 선택해 주세요.' })
  await assert.rejects(submitQuote(input), error => error instanceof ApiError && error.status === 422 && error.message === '시즌 내 강습 날짜를 선택해 주세요.')
  respondWith(502, '<html>Bad Gateway</html>')
  await assert.rejects(submitQuote(input), error => error instanceof ApiError && error.status === 502 && /502/.test(error.message))
  respondWith(500, { error: '서버 오류가 발생했습니다.', code: 'db_table_missing' })
  await assert.rejects(submitQuote(input), error => error instanceof ApiError && error.status === 500 && /서버 오류가 발생했습니다\. \(오류 코드: db_table_missing\)/.test(error.message))
})

test('malformed success responses are rejected instead of rendered', async () => {
  respondWith(200, { reservation: { ...reservation, students: 9 } })
  await assert.rejects(submitQuote({ ...reservation, privacyAgreed: true }), ApiError)
})

test('network failures surface as a Korean connection error', async () => {
  globalThis.fetch = async () => { throw new TypeError('fetch failed') }
  await assert.rejects(submitQuote({ ...reservation, privacyAgreed: true }), error => error instanceof ApiError && error.status === 0 && /서버에 연결하지 못했습니다/.test(error.message))
})
