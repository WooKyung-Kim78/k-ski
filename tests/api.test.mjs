import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { clothingCounts, equipmentCounts, lessonHours, lessonPrices, LONG_LESSON_EARLIEST_START, LONG_LESSON_HOURS, liftHourOptions, reservationStatuses, SEASON_END, SEASON_START, startTimes, studentCounts } from '../src/booking.ts'

const root = new URL('..', import.meta.url)
const phpAvailable = (() => { try { execFileSync('php', ['-v']); return true } catch { return false } })()
const SETUP_KEY = 'test-setup-key-1234'

describe('PHP API', { skip: !phpAvailable && 'php is not installed' }, () => {
  const port = 18000 + Math.floor(Math.random() * 2000)
  const base = `http://127.0.0.1:${port}/api`
  let server
  let tempDir

  before(async () => {
    tempDir = mkdtempSync(join(tmpdir(), 'k-ski-api-'))
    server = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', 'public', 'db/dev-router.php'], {
      cwd: root,
      env: { ...process.env, KSKI_DB_DSN: `sqlite:${join(tempDir, 'test.sqlite')}`, KSKI_TODAY: '2027-01-05', KSKI_ADMIN_SETUP_KEY: SETUP_KEY },
      stdio: 'ignore',
    })
    for (let attempt = 0; attempt < 50; attempt++) {
      try { await fetch(`${base}/reservations.php`); return } catch { await new Promise(resolve => setTimeout(resolve, 100)) }
    }
    throw new Error('PHP server did not start')
  })

  after(() => {
    server?.kill()
    rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  })

  // A tiny browser: keeps one cookie per name so customer and staff sessions can coexist.
  function client() {
    const jar = new Map()
    async function call(path, body, headers = {}) {
      const cookie = [...jar].map(([name, value]) => `${name}=${value}`).join('; ')
      const response = await fetch(`${base}/${path}`, body === undefined
        ? { headers: { Cookie: cookie } }
        : { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json', 'X-Requested-With': 'k-ski', ...headers }, body: JSON.stringify(body) })
      for (const line of response.headers.getSetCookie()) {
        const [pair] = line.split(';')
        const [name, value] = pair.split('=')
        if (value) jar.set(name, value); else jar.delete(name)
      }
      return { status: response.status, body: await response.json() }
    }
    return { call }
  }

  const lesson = { date: '2027-01-10', startTime: '11:00', hours: 2, students: 2, liftHours: 3, equipment: 1, clothing: 0, name: '김스키', phone: '010-1234-5678' }
  const account = { email: ' Ski@Example.com ', password: 'winter2027' }
  const book = (who, fields = {}, credentials = {}) => who.call('reservations.php', { action: 'create', ...lesson, ...fields, ...credentials })

  test('PHP rules match the TypeScript catalog', () => {
    const php = JSON.parse(execFileSync('php', ['-r', "require 'public/api/_lib/rules.php'; echo json_encode([SEASON_START, SEASON_END, STUDENT_COUNTS, LESSON_HOURS, START_TIMES, LONG_LESSON_HOURS, LONG_LESSON_EARLIEST_START, LIFT_HOURS, EQUIPMENT_COUNTS, CLOTHING_COUNTS, LESSON_PRICES, RESERVATION_STATUSES], JSON_UNESCAPED_UNICODE);"], { cwd: root, encoding: 'utf8' }))
    assert.deepEqual(php, [SEASON_START, SEASON_END, [...studentCounts], [...lessonHours], [...startTimes], LONG_LESSON_HOURS, LONG_LESSON_EARLIEST_START, [...liftHourOptions], [...equipmentCounts], [...clothingCounts], Object.fromEntries(Object.entries(lessonPrices)), [...reservationStatuses]])
  })

  test('unexpected failures get a non-sensitive code that tells config and database problems apart', () => {
    const script = `require 'public/api/_lib/bootstrap.php';
      $table = new PDOException('missing'); (new ReflectionProperty($table, 'code'))->setValue($table, '42S02');
      $login = new PDOException('denied'); (new ReflectionProperty($login, 'code'))->setValue($login, 1045);
      echo json_encode([failure_code(new RuntimeException('api/_lib/config.php is missing. Copy it.')), failure_code($table), failure_code($login), failure_code(new PDOException('other')), failure_code(new LogicException('x'))]);`
    assert.deepEqual(JSON.parse(execFileSync('php', ['-r', script], { cwd: root, encoding: 'utf8' })), ['config_missing', 'db_table_missing', 'db_connect', 'db_error', 'server_error'])
  })

  test('a reservation creates an account, signs in and is priced by the server', async () => {
    const guest = client()
    const created = await book(guest, { lessonPrice: 1 }, account)
    assert.equal(created.status, 200, JSON.stringify(created.body))
    assert.equal(created.body.email, 'ski@example.com')
    assert.equal(created.body.reservation.lessonPrice, 200000)
    assert.equal(created.body.reservation.phone, '01012345678')
    assert.equal(created.body.reservation.status, 'received')
    assert.equal('adminNote' in created.body.reservation, false)

    const mine = await guest.call('reservations.php')
    assert.deepEqual(mine.body, { email: 'ski@example.com', reservations: [created.body.reservation] })
  })

  test('an existing email requires its original password', async () => {
    const other = client()
    const wrong = await book(other, { startTime: '14:00' }, { email: 'ski@example.com', password: 'not-the-password' })
    assert.equal(wrong.status, 401)
    assert.equal((await other.call('reservations.php')).body.email, null)

    const right = await book(other, { startTime: '14:00' }, { email: 'ski@example.com', password: 'winter2027' })
    assert.equal(right.status, 200)
    assert.equal((await other.call('reservations.php')).body.reservations.length, 2)
  })

  test('signed-in customers can book without re-entering credentials', async () => {
    const user = client()
    await user.call('auth.php', { action: 'login', email: 'ski@example.com', password: 'winter2027' })
    const booked = await book(user, { startTime: '18:30', hours: 4, liftHours: 4, equipment: 3, clothing: 3 })
    assert.equal(booked.status, 200)
    assert.equal(booked.body.reservation.lessonPrice, 360000)
    assert.equal((await book(client(), { startTime: '18:30' })).status, 401)
  })

  test('login, logout and cancellation are scoped to the account', async () => {
    const owner = client()
    assert.equal((await owner.call('auth.php', { action: 'login', email: 'ski@example.com', password: 'nope-nope' })).status, 401)
    const loggedIn = await owner.call('auth.php', { action: 'login', email: 'SKI@example.com', password: 'winter2027' })
    assert.equal(loggedIn.status, 200)
    assert.equal(loggedIn.body.reservations.length, 3)
    const target = loggedIn.body.reservations.find(item => item.startTime === '18:30').id

    const stranger = client()
    await book(stranger, { date: '2027-01-11' }, { email: 'other@example.com', password: 'another-pass' })
    assert.equal((await stranger.call('reservations.php', { action: 'cancel', id: target })).status, 404)

    const cancelled = await owner.call('reservations.php', { action: 'cancel', id: target })
    assert.equal(cancelled.status, 200)
    assert.equal(cancelled.body.reservations.length, 2)
    assert.equal((await owner.call('reservations.php', { action: 'cancel', id: target })).status, 404)

    await owner.call('auth.php', { action: 'logout' })
    assert.deepEqual((await owner.call('reservations.php')).body, { email: null, reservations: [] })
    assert.equal((await owner.call('reservations.php', { action: 'cancel', id: target })).status, 401)
  })

  test('no start time is ever full, even for the same slot or earlier today', async () => {
    const slot = { date: '2027-02-01', startTime: '09:00', hours: 2 }
    for (let i = 0; i < 10; i++) {
      const result = await book(client(), slot, { email: `team${i}@example.com`, password: 'password1' })
      assert.equal(result.status, 200, `booking ${i + 1}`)
    }
    const today = await book(client(), { date: '2027-01-05', startTime: '09:00' }, { email: 'today@example.com', password: 'password1' })
    assert.equal(today.status, 200)
  })

  test('invalid input and unsafe requests are rejected', async () => {
    const guest = client()
    const credentials = { email: 'valid@example.com', password: 'password1' }
    const cases = [
      { hours: 3, startTime: '12:00' },
      { hours: 4, startTime: '09:00' },
      { date: '2027-01-04' },
      { date: '2027-04-01' },
      { date: '2027-02-30' },
      { startTime: '16:00' },
      { startTime: 1100 },
      { students: 4 },
      { students: '2' },
      { hours: 5 },
      { liftHours: 5 },
      { liftHours: 0 },
      { equipment: 4 },
      { clothing: -1 },
      { name: '   ' },
      { phone: '02-123-4567' },
    ]
    for (const input of cases) {
      assert.equal((await book(guest, input, credentials)).status, 422, JSON.stringify(input))
    }
    assert.equal((await book(guest, { hours: 3, startTime: '13:00' }, credentials)).status, 200)
    assert.equal((await book(guest, {}, { email: 'bad', password: 'password1' })).status, 422)
    assert.equal((await book(guest, {}, { email: 'short@example.com', password: 'short' })).status, 422)
    assert.equal((await guest.call('reservations.php', { action: 'create', ...lesson, ...credentials }, { 'X-Requested-With': '' })).status, 403)
    assert.equal((await guest.call('reservations.php', { action: 'drop' })).status, 400)
    assert.equal((await fetch(`${base}/_lib/config.sample.php`)).status, 404)
  })

  test('repeated wrong passwords lock the email for 15 minutes', async () => {
    const attacker = client()
    await book(client(), { date: '2027-03-01' }, { email: 'target@example.com', password: 'correct-horse' })
    for (let i = 0; i < 5; i++) {
      assert.equal((await attacker.call('auth.php', { action: 'login', email: 'target@example.com', password: `guess-${i}` })).status, 401)
    }
    assert.equal((await attacker.call('auth.php', { action: 'login', email: 'target@example.com', password: 'correct-horse' })).status, 429)
  })

  describe('admin and instructors', () => {
    const admin = client()
    const instructor = client()
    let reservationId
    let instructorId

    const staffCall = (who, action, body = {}) => who.call('admin.php', { action, ...body })

    test('staff data requires a login and the first admin needs the setup key', async () => {
      const anonymous = await client().call('admin.php')
      assert.deepEqual(anonymous.body, { staff: null, setupNeeded: true, reservations: [], staffList: [] })
      assert.equal((await staffCall(client(), 'update_staff', { id: 1 })).status, 401)

      const setup = { username: 'Owner', displayName: '대표', password: 'owner-pass-1' }
      assert.equal((await staffCall(admin, 'setup', { ...setup, setupKey: 'wrong-key' })).status, 401)
      const created = await staffCall(admin, 'setup', { ...setup, setupKey: SETUP_KEY })
      assert.equal(created.status, 200, JSON.stringify(created.body))
      assert.equal(created.body.staff.role, 'admin')
      assert.equal(created.body.staff.username, 'owner')
      assert.equal(created.body.reservations.length > 0, true)
      assert.equal('passwordHash' in created.body.staff || 'password_hash' in created.body.staff, false)
      assert.equal((await staffCall(client(), 'setup', { ...setup, username: 'second', setupKey: SETUP_KEY })).status, 409)
      assert.equal((await client().call('admin.php')).body.setupNeeded, false)
    })

    test('the admin sees every reservation with contact details', async () => {
      const state = (await admin.call('admin.php')).body
      const first = state.reservations.find(item => item.email === 'ski@example.com' && item.startTime === '11:00')
      assert.ok(first)
      assert.equal(first.adminNote, '')
      assert.equal(first.staffId, null)
      reservationId = first.id
    })

    test('the admin creates instructor accounts and hands reservations over', async () => {
      assert.equal((await staffCall(admin, 'create_staff', { username: 'AB', displayName: '강사', password: 'teacher-pass' })).status, 422)
      assert.equal((await staffCall(admin, 'create_staff', { username: 'coach.kim', displayName: '김강사', password: 'short' })).status, 422)
      const created = await staffCall(admin, 'create_staff', { username: 'coach.kim', displayName: '김강사', password: 'teacher-pass' })
      assert.equal(created.status, 200, JSON.stringify(created.body))
      assert.equal((await staffCall(admin, 'create_staff', { username: 'COACH.KIM', displayName: '중복', password: 'teacher-pass' })).status, 409)
      instructorId = created.body.staffList.find(item => item.username === 'coach.kim').id

      const login = await staffCall(instructor, 'login', { username: 'Coach.Kim', password: 'teacher-pass' })
      assert.equal(login.status, 200)
      assert.deepEqual(login.body.reservations, [], 'nothing is visible until reservations are handed over')

      assert.equal((await staffCall(admin, 'assign', { id: reservationId, staffId: 99999 })).status, 422)
      assert.equal((await staffCall(admin, 'assign', { id: reservationId, staffId: instructorId })).status, 200)
      const mine = (await instructor.call('admin.php')).body.reservations
      assert.equal(mine.length, 1)
      assert.equal(mine[0].id, reservationId)
      assert.equal(mine[0].phone, '01012345678')
      assert.equal('email' in mine[0] || 'lessonPrice' in mine[0], false, 'instructors do not receive the email or price')
    })

    test('instructors cannot use admin actions', async () => {
      for (const [action, body] of [['assign', { id: reservationId, staffId: null }], ['update_reservation', { id: reservationId }], ['create_staff', {}], ['update_staff', { id: instructorId }]]) {
        assert.equal((await staffCall(instructor, action, body)).status, 403, action)
      }
      const customerOnly = client()
      await customerOnly.call('auth.php', { action: 'login', email: 'ski@example.com', password: 'winter2027' })
      assert.equal((await customerOnly.call('admin.php')).body.staff, null, 'a customer session is not a staff session')
    })

    test('the admin edits a reservation and adds extra content the instructor can read', async () => {
      const state = (await admin.call('admin.php')).body
      const current = state.reservations.find(item => item.id === reservationId)
      const edit = { id: reservationId, date: '2027-01-12', startTime: '14:00', hours: 3, students: 3, liftHours: 4, equipment: 2, clothing: 1, name: '김스키(수정)', phone: '010-9999-8888', status: 'confirmed', adminNote: '  주차장에서 만나기  ' }
      const saved = await staffCall(admin, 'update_reservation', edit)
      assert.equal(saved.status, 200, JSON.stringify(saved.body))
      const updated = saved.body.reservations.find(item => item.id === reservationId)
      assert.deepEqual({ ...updated, updatedAt: null }, { ...current, ...edit, id: reservationId, phone: '01099998888', lessonPrice: 330000, totalAmount: 330000, instructorFeeAmount: 264000, adminNote: '주차장에서 만나기', updatedAt: null })

      const mine = (await instructor.call('admin.php')).body.reservations[0]
      assert.equal(mine.adminNote, '주차장에서 만나기')
      assert.equal(mine.startTime, '14:00')

      assert.equal((await staffCall(admin, 'update_reservation', { ...edit, hours: 3, startTime: '10:00' })).status, 422)
      assert.equal((await staffCall(admin, 'update_reservation', { ...edit, status: 'done' })).status, 422)
      assert.equal((await staffCall(admin, 'update_reservation', { ...edit, adminNote: 'x'.repeat(2001) })).status, 422)
      assert.equal((await staffCall(admin, 'update_reservation', { ...edit, id: 'missing' })).status, 404)
    })

    test('the admin records lesson details and costs; totals are computed by the server', async () => {
      const current = (await admin.call('admin.php')).body.reservations.find(item => item.id === reservationId)
      assert.deepEqual([current.progress, current.age, current.neededEquipment, current.liftAmount, current.deposit, current.instructorFee, current.instructorFeeAmount], ['', '', '', 0, 0, null, 264000])
      const base = { ...current }
      const details = { progress: ' 초급 ', age: '9세', neededEquipment: '스키 120cm', liftAmount: 60000, equipmentAmount: 40000, clothingAmount: 30000, discountAmount: 20000, deposit: 100000, balance: 340000 }
      const saved = await staffCall(admin, 'update_reservation', { ...base, ...details })
      assert.equal(saved.status, 200, JSON.stringify(saved.body))
      const item = saved.body.reservations.find(row => row.id === reservationId)
      assert.deepEqual([item.progress, item.age, item.neededEquipment], ['초급', '9세', '스키 120cm'])
      assert.equal(item.totalAmount, 330000 + 60000 + 40000 + 30000 - 20000)
      assert.equal(item.paidTotal, 440000)
      assert.equal(item.instructorFeeAmount, 264000, 'the instructor amount defaults to 80% of the lesson fee')

      const custom = await staffCall(admin, 'update_reservation', { ...base, ...details, instructorFee: 250000 })
      assert.equal(custom.body.reservations.find(row => row.id === reservationId).instructorFeeAmount, 250000)
      const bare = Object.fromEntries(['id', 'date', 'startTime', 'hours', 'students', 'liftHours', 'equipment', 'clothing', 'name', 'phone', 'status', 'adminNote'].map(key => [key, base[key]]))
      const kept = await staffCall(admin, 'update_reservation', { ...bare, progress: '중급' })
      const row = kept.body.reservations.find(entry => entry.id === reservationId)
      assert.deepEqual([row.progress, row.liftAmount, row.deposit, row.instructorFee], ['중급', 60000, 100000, 250000], 'fields left out of a request keep their values')

      const mine = (await instructor.call('admin.php')).body.reservations[0]
      assert.deepEqual([mine.progress, mine.age, mine.neededEquipment], ['중급', '9세', '스키 120cm'])
      assert.equal(Object.keys(mine).some(key => /amount|deposit|balance|paid|fee|price/i.test(key)), false, 'instructors never receive money fields')
      const customer = client()
      await customer.call('auth.php', { action: 'login', email: 'ski@example.com', password: 'winter2027' })
      const theirs = (await customer.call('reservations.php')).body.reservations.find(entry => entry.id === reservationId)
      assert.equal(Object.keys(theirs).some(key => /amount|deposit|balance|paid|fee|progress|age|neededEquipment/i.test(key)), false, 'customers never receive staff-only fields')

      for (const bad of [{ liftAmount: -1 }, { liftAmount: '1000' }, { deposit: 1.5 }, { discountAmount: 9999999 }, { instructorFee: 'x' }, { progress: 'x'.repeat(201) }, { age: 7 }]) {
        assert.equal((await staffCall(admin, 'update_reservation', { ...base, ...bad })).status, 422, JSON.stringify(bad))
      }
    })

    test('customers see the new status and cannot cancel completed lessons', async () => {
      const customer = client()
      await customer.call('auth.php', { action: 'login', email: 'ski@example.com', password: 'winter2027' })
      const listed = (await customer.call('reservations.php')).body.reservations.find(item => item.id === reservationId)
      assert.equal(listed.status, 'confirmed')
      assert.equal(listed.date, '2027-01-12')
      assert.equal('adminNote' in listed, false, 'customers never see internal notes')

      const state = (await admin.call('admin.php')).body
      const done = state.reservations.find(item => item.id === reservationId)
      await staffCall(admin, 'update_reservation', { ...done, status: 'completed' })
      assert.equal((await customer.call('reservations.php', { action: 'cancel', id: reservationId })).status, 404)
    })

    test('cancelled reservations cannot be handed over and un-assigning hides them from the instructor', async () => {
      const state = (await admin.call('admin.php')).body
      const target = state.reservations.find(item => item.id === reservationId)
      await staffCall(admin, 'update_reservation', { ...target, status: 'cancelled' })
      assert.equal((await staffCall(admin, 'assign', { id: reservationId, staffId: instructorId })).status, 422)
      assert.equal((await staffCall(admin, 'assign', { id: reservationId, staffId: null })).status, 200)
      assert.deepEqual((await instructor.call('admin.php')).body.reservations, [])
    })

    test('deactivating or resetting an instructor takes effect immediately', async () => {
      assert.equal((await staffCall(admin, 'update_staff', { id: instructorId, active: 'no' })).status, 422)
      assert.equal((await staffCall(admin, 'update_staff', { id: instructorId, active: false })).status, 200)
      assert.equal((await instructor.call('admin.php')).body.staff, null, 'the open session is closed')
      assert.equal((await staffCall(client(), 'login', { username: 'coach.kim', password: 'teacher-pass' })).status, 401)

      assert.equal((await staffCall(admin, 'update_staff', { id: instructorId, active: true, password: 'new-teacher-pass', displayName: '김강사(팀장)' })).status, 200)
      assert.equal((await staffCall(client(), 'login', { username: 'coach.kim', password: 'teacher-pass' })).status, 401)
      const again = await staffCall(client(), 'login', { username: 'coach.kim', password: 'new-teacher-pass' })
      assert.equal(again.status, 200)
      assert.equal(again.body.staff.displayName, '김강사(팀장)')
    })

    test('staff can change their own password and log out', async () => {
      assert.equal((await staffCall(admin, 'change_password', { currentPassword: 'bad', newPassword: 'owner-pass-2' })).status, 401)
      assert.equal((await staffCall(admin, 'change_password', { currentPassword: 'owner-pass-1', newPassword: 'short' })).status, 422)
      assert.equal((await staffCall(admin, 'change_password', { currentPassword: 'owner-pass-1', newPassword: 'owner-pass-2' })).status, 200)
      assert.equal((await staffCall(admin, 'logout')).body.staff, null)
      assert.equal((await admin.call('admin.php')).body.staff, null)
      assert.equal((await staffCall(admin, 'login', { username: 'owner', password: 'owner-pass-1' })).status, 401)
      assert.equal((await staffCall(admin, 'login', { username: 'owner', password: 'owner-pass-2' })).status, 200)
    })

    test('repeated wrong staff passwords lock the username', async () => {
      const attacker = client()
      for (let i = 0; i < 5; i++) {
        assert.equal((await staffCall(attacker, 'login', { username: 'owner', password: `guess-${i}` })).status, 401)
      }
      assert.equal((await staffCall(attacker, 'login', { username: 'owner', password: 'owner-pass-2' })).status, 429)
    })
  })
})
