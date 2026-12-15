import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { ApiError, cancelReservation, createReservation, endTime, fetchMyReservations, formatDate, formatPhone, isReservation, isStartAllowed, lessonHours, lessonPrice, localDate, login, minimumDate, SEASON_START, startTimes, studentCounts } from './booking.ts'

const reservation = {
  id: 'test-reservation',
  createdAt: '2026-11-03 12:00:00',
  date: '2026-12-19',
  startTime: '09:00',
  hours: 2,
  students: 1,
  liftHours: 3,
  equipment: 0,
  clothing: 1,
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

test('lesson prices match the price table for every student count and duration', () => {
  const table = { 1: [160000, 240000, 300000], 2: [200000, 280000, 360000], 3: [240000, 330000, 390000] }
  for (const students of studentCounts) {
    lessonHours.forEach((hours, index) => assert.equal(lessonPrice(students, hours), table[students][index]))
  }
})

test('lessons of three hours or more start at 13:00 or later', () => {
  assert.deepEqual(startTimes.filter(start => isStartAllowed(start, 2)), [...startTimes])
  for (const hours of [3, 4]) {
    assert.deepEqual(startTimes.filter(start => isStartAllowed(start, hours)), ['13:00', '14:00', '15:00', '18:30'])
  }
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

test('reservation shape validation rejects out-of-catalog values', () => {
  assert.equal(isReservation(reservation), true)
  for (const invalid of [null, {}, { ...reservation, students: 4 }, { ...reservation, hours: 5 }, { ...reservation, startTime: '16:00' }, { ...reservation, liftHours: 0 }, { ...reservation, equipment: 4 }, { ...reservation, date: '2027-02-31' }, { ...reservation, status: 'unknown' }, { ...reservation, lessonPrice: '160000' }]) {
    assert.equal(isReservation(invalid), false)
  }
})

test('write requests are JSON POSTs with the anti-CSRF header and an action', async () => {
  respondWith(200, { email: 'a@b.co', reservation })
  const { id, createdAt, lessonPrice: price, status, ...input } = reservation
  assert.deepEqual(await createReservation({ ...input, email: 'a@b.co', password: 'secret123' }), { email: 'a@b.co', reservation })
  const { init } = calls[0]
  assert.equal(calls[0].url, 'api/reservations.php')
  assert.equal(init.method, 'POST')
  assert.equal(init.headers['X-Requested-With'], 'k-ski')
  assert.equal(init.headers['Content-Type'], 'application/json')
  assert.deepEqual(JSON.parse(init.body), { action: 'create', ...input, email: 'a@b.co', password: 'secret123' })
})

test('login, listing and cancel return validated reservation lists', async () => {
  respondWith(200, { email: 'a@b.co', reservations: [reservation] })
  assert.deepEqual(await login('a@b.co', 'secret123'), { email: 'a@b.co', reservations: [reservation] })
  assert.deepEqual(await fetchMyReservations(), { email: 'a@b.co', reservations: [reservation] })
  assert.deepEqual(await cancelReservation('test-reservation'), { email: 'a@b.co', reservations: [reservation] })
  assert.deepEqual(calls.map(call => call.init.body && JSON.parse(call.init.body).action), ['login', undefined, 'cancel'])
})

test('server error messages and status codes reach the UI', async () => {
  respondWith(422, { error: '시즌 내 예약 가능한 날짜를 선택해 주세요.' })
  await assert.rejects(fetchMyReservations(), error => error instanceof ApiError && error.status === 422 && error.message === '시즌 내 예약 가능한 날짜를 선택해 주세요.')
  respondWith(502, '<html>Bad Gateway</html>')
  await assert.rejects(fetchMyReservations(), error => error instanceof ApiError && error.status === 502 && /502/.test(error.message))
  respondWith(500, { error: '서버 오류가 발생했습니다.', code: 'db_table_missing' })
  await assert.rejects(fetchMyReservations(), error => error instanceof ApiError && error.status === 500 && /서버 오류가 발생했습니다\. \(오류 코드: db_table_missing\)/.test(error.message))
})

test('malformed success responses are rejected instead of rendered', async () => {
  respondWith(200, { email: 'a@b.co', reservations: [{ ...reservation, students: 9 }] })
  await assert.rejects(fetchMyReservations(), ApiError)
})

test('network failures surface as a Korean connection error', async () => {
  globalThis.fetch = async () => { throw new TypeError('fetch failed') }
  await assert.rejects(fetchMyReservations(), error => error instanceof ApiError && error.status === 0 && /서버에 연결하지 못했습니다/.test(error.message))
})
