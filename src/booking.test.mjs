import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { formatDate, lessonPrice, localDate, minimumDate, programs, readBookings, remainingSlots, SEASON_START, STORAGE_KEY, writeBookings } from './booking.ts'

const storage = new Map()
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  },
})

const booking = {
  id: 'test-booking',
  createdAt: '2026-11-03T12:00:00.000Z',
  resort: '곤지암 리조트',
  date: '2026-12-19',
  time: '09:00',
  program: 'adult',
  groupSize: 1,
  sport: '스키',
  name: '테스트',
  phone: '01012345678',
  experience: '처음이에요',
  rental: false,
  total: 160000,
}

beforeEach(() => storage.clear())

test('all nine program/group prices match the displayed price table', () => {
  for (const program of programs) {
    for (const size of [1, 2, 3]) {
      assert.equal(lessonPrice(program.id, size, false), program.prices[size - 1])
      assert.equal(lessonPrice(program.id, size, true), program.prices[size - 1] + 30000 * size)
    }
  }
})

test('local date formatting preserves calendar components', () => {
  assert.equal(localDate(new Date(2027, 0, 2, 0, 1)), '2027-01-02')
  assert.equal(minimumDate(), localDate() > SEASON_START ? localDate() : SEASON_START)
  assert.match(formatDate('2026-12-19'), /12월 19일/)
})

test('empty storage returns an empty booking list', () => {
  assert.deepEqual(readBookings(), [])
})

test('bookings survive storage round-trip with all fields', () => {
  writeBookings([booking])
  assert.deepEqual(readBookings(), [booking])
})

test('a cancellation can persist an empty booking list', () => {
  writeBookings([booking])
  writeBookings(readBookings().filter(item => item.id !== booking.id))
  assert.deepEqual(readBookings(), [])
})

test('capacity counts only the same resort, date and time', () => {
  const bookings = [booking, { ...booking, resort: '지산 포레스트' }, { ...booking, date: '2026-12-20' }, { ...booking, time: '11:30' }]
  assert.equal(remainingSlots(bookings, booking.resort, booking.date, booking.time), 5)
})

test('full and over-capacity sessions never report negative availability', () => {
  assert.equal(remainingSlots(Array(6).fill(booking), booking.resort, booking.date, booking.time), 0)
  assert.equal(remainingSlots(Array(7).fill(booking), booking.resort, booking.date, booking.time), 0)
})

test('malformed JSON and invalid shapes report errors instead of overwriting storage', () => {
  for (const raw of ['{broken', '{}', '[null]', JSON.stringify([{ ...booking, groupSize: 4 }]), JSON.stringify([{ ...booking, date: '2027-02-31' }]), JSON.stringify([{ ...booking, program: 'unknown' }])]) {
    storage.set(STORAGE_KEY, raw)
    assert.throws(() => readBookings())
    assert.equal(storage.get(STORAGE_KEY), raw)
  }
})

test('storage write failures propagate to the UI caller', () => {
  const original = localStorage.setItem
  localStorage.setItem = () => { throw new DOMException('Storage unavailable', 'QuotaExceededError') }
  try {
    assert.throws(() => writeBookings([booking]), /Storage unavailable/)
  } finally {
    localStorage.setItem = original
  }
})
