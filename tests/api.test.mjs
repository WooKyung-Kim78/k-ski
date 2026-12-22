import assert from 'node:assert/strict'
import { execFile, execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { promisify } from 'node:util'
import { allowedStarts, clothingCounts, disciplines, equipmentCounts, experiences, helmetCounts, holidays, isLessonFields, lessonHours, lessonPrices, liftHourOptions, reservationStatuses, SEASON_END, SEASON_START, startTimes, studentCounts, WEEKEND_SURCHARGE } from '../src/booking.ts'

const root = new URL('..', import.meta.url)
const phpAvailable = (() => { try { execFileSync('php', ['-v']); return true } catch { return false } })()
// Asynchronous, so the event loop stays free to serve the fake SMTP server the script talks to.
const runPhp = (script, ...args) => promisify(execFile)('php', ['-r', script, ...args], { cwd: root, encoding: 'utf8' })
const SETUP_KEY = 'test-setup-key-1234'

describe('PHP API', { skip: !phpAvailable && 'php is not installed' }, () => {
  const port = 18000 + Math.floor(Math.random() * 2000)
  const base = `http://127.0.0.1:${port}/api`
  let server
  let tempDir
  let databaseFile
  let notifyDir

  before(async () => {
    tempDir = mkdtempSync(join(tmpdir(), 'k-ski-api-'))
    databaseFile = join(tempDir, 'test.sqlite')
    notifyDir = join(tempDir, 'notify')
    server = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', 'public', 'db/dev-router.php'], {
      cwd: root,
      env: { ...process.env, KSKI_DB_DSN: `sqlite:${databaseFile}`, KSKI_NOTIFY_DIR: notifyDir, KSKI_TODAY: '2027-01-05', KSKI_ADMIN_SETUP_KEY: SETUP_KEY },
      stdio: 'ignore',
    })
    for (let attempt = 0; attempt < 50; attempt++) {
      try { await fetch(`${base}/admin.php`); return } catch { await new Promise(resolve => setTimeout(resolve, 100)) }
    }
    throw new Error('PHP server did not start')
  })

  after(() => {
    server?.kill()
    rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  })

  // A tiny browser: keeps one cookie per name so staff sessions persist between calls.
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

  // 2027-01-12 is a Tuesday, so the lesson fee is the weekday price.
  const lesson = {
    date: '2027-01-12', startTime: '11:00', hours: 2, students: 2, studentKids: true, studentAdults: false, discipline: 'ski', experience: 'basic',
    liftHours: 3, equipment: 1, clothing: 0, helmet: 2, inquiry: '  주차장 위치가 궁금해요  ', name: '김스키', phone: '010-1234-5678', email: ' Applicant@Example.com ', privacyAgreed: true,
  }
  const quote = (who, fields = {}) => who.call('reservations.php', { action: 'create', ...lesson, ...fields })
  const files = (prefix) => existsSync(notifyDir) ? readdirSync(notifyDir).filter(name => name.startsWith(prefix)).sort() : []
  const read = (name) => readFileSync(join(notifyDir, name), 'utf8')
  async function waitForFiles(prefix, count) {
    for (let attempt = 0; attempt < 40 && files(prefix).length < count; attempt++) await new Promise(resolve => setTimeout(resolve, 100))
    return files(prefix)
  }
  const sql = (statement, ...params) => execFileSync('php', ['-r', '$pdo = new PDO("sqlite:" . $argv[1]); $pdo->prepare($argv[2])->execute(array_slice($argv, 3));', '--', databaseFile, statement, ...params])

  test('PHP rules match the TypeScript catalog', () => {
    const php = JSON.parse(execFileSync('php', ['-r', "require 'public/api/_lib/rules.php'; echo json_encode([SEASON_START, SEASON_END, STUDENT_COUNTS, LESSON_HOURS, START_TIMES, ALLOWED_STARTS, LIFT_HOURS, EQUIPMENT_COUNTS, CLOTHING_COUNTS, HELMET_COUNTS, DISCIPLINES, EXPERIENCES, LESSON_PRICES, WEEKEND_SURCHARGE, HOLIDAYS, RESERVATION_STATUSES], JSON_UNESCAPED_UNICODE);"], { cwd: root, encoding: 'utf8' }))
    assert.deepEqual(php, [SEASON_START, SEASON_END, [...studentCounts], [...lessonHours], [...startTimes], allowedStarts, [...liftHourOptions], [...equipmentCounts], [...clothingCounts], [...helmetCounts], disciplines, experiences, Object.fromEntries(Object.entries(lessonPrices)), WEEKEND_SURCHARGE, holidays, [...reservationStatuses]])
  })

  test('unexpected failures get a non-sensitive code that tells config and database problems apart', () => {
    const script = `require 'public/api/_lib/bootstrap.php';
      $table = new PDOException('missing'); (new ReflectionProperty($table, 'code'))->setValue($table, '42S02');
      $login = new PDOException('denied'); (new ReflectionProperty($login, 'code'))->setValue($login, 1045);
      echo json_encode([failure_code(new RuntimeException('api/_lib/config.php is missing. Copy it.')), failure_code($table), failure_code($login), failure_code(new PDOException('other')), failure_code(new LogicException('x'))]);`
    assert.deepEqual(JSON.parse(execFileSync('php', ['-r', script], { cwd: root, encoding: 'utf8' })), ['config_missing', 'db_table_missing', 'db_connect', 'db_error', 'server_error'])
  })

  test('a quote request needs no account and is priced by the server', async () => {
    const created = await quote(client(), { lessonPrice: 1 })
    assert.equal(created.status, 200, JSON.stringify(created.body))
    const item = created.body.reservation
    assert.equal(item.lessonPrice, 200000)
    assert.equal(item.phone, '01012345678')
    assert.equal(item.status, 'received')
    assert.deepEqual([item.studentKids, item.studentAdults, item.discipline, item.experience, item.liftHours, item.helmet, item.inquiry], [true, false, 'ski', 'basic', 3, 2, '주차장 위치가 궁금해요'])
    assert.equal(isLessonFields(item), true)
    assert.equal(Object.keys(item).some(key => /email|password|adminNote|amount|deposit|fee/i.test(key)), false)
  })

  test('a six-hour lift ticket can be requested', async () => {
    const created = await quote(client(), { liftHours: 6 })
    assert.equal(created.status, 200, JSON.stringify(created.body))
    assert.equal(created.body.reservation.liftHours, 6)
    assert.equal(isLessonFields(created.body.reservation), true)
  })

  test('weekends and public holidays cost 10,000 won more per student', async () => {
    const cases = [
      [{ date: '2027-01-16', name: '토요일' }, 220000],
      [{ date: '2027-01-17', students: 1, name: '일요일' }, 170000],
      [{ date: '2027-02-09', students: 3, hours: 4, startTime: '13:00', name: '대체공휴일' }, 420000],
      [{ date: '2027-03-01', name: '삼일절' }, 220000],
    ]
    for (const [fields, price] of cases) {
      const result = await quote(client(), { startTime: '13:00', ...fields })
      assert.equal(result.status, 200, JSON.stringify(result.body))
      assert.equal(result.body.reservation.lessonPrice, price, fields.name)
    }
  })

  test('the old customer login and reservation list are gone', async () => {
    assert.equal((await fetch(`${base}/auth.php`)).status, 404)
    const calendar = await client().call('reservations.php')
    assert.equal(calendar.status, 200)
    assert.deepEqual(calendar.body.holidays, holidays, 'the public endpoint exposes only the holiday calendar')
    assert.equal((await client().call('reservations.php', { action: 'cancel', id: 'x' })).status, 400)
    assert.equal((await client().call('reservations.php', { action: 'login', email: 'a@b.co', password: 'password1' })).status, 400)
  })

  test('no start time is ever full, even for the same slot or earlier today', async () => {
    for (let i = 0; i < 3; i++) {
      assert.equal((await quote(client(), { date: '2027-02-02', startTime: '09:00', name: `팀${i}` })).status, 200, `request ${i + 1}`)
    }
    assert.equal((await quote(client(), { date: '2027-01-05', startTime: '09:00', name: '오늘' })).status, 200)
  })

  test('invalid input and unsafe requests are rejected', async () => {
    const guest = client()
    const cases = [
      { hours: 3, startTime: '09:00' },
      { hours: 3, startTime: '11:00' },
      { hours: 3, startTime: '15:00' },
      { hours: 4, startTime: '18:30' },
      { startTime: '10:00' },
      { startTime: '12:00' },
      { startTime: '14:00' },
      { startTime: '16:00' },
      { startTime: 1100 },
      { date: '2027-01-04' },
      { date: '2027-04-01' },
      { date: '2027-02-30' },
      { students: 4 },
      { students: '2' },
      { hours: 5 },
      { liftHours: 1 },
      { liftHours: 2 },
      { liftHours: 5 },
      { equipment: 4 },
      { clothing: -1 },
      { helmet: 4 },
      { studentKids: false, studentAdults: false },
      { studentKids: 'true' },
      { studentKids: undefined },
      { discipline: 'snow' },
      { discipline: '' },
      { discipline: undefined },
      { experience: 'expert' },
      { experience: undefined },
      { inquiry: 'x'.repeat(1001) },
      { inquiry: 5 },
      { name: '   ' },
      { phone: '02-123-4567' },
      { email: 'not-an-email' },
      { email: '' },
      { email: 5 },
      { email: undefined },
      { privacyAgreed: false },
      { privacyAgreed: 'true' },
      { privacyAgreed: undefined },
    ]
    for (const input of cases) {
      assert.equal((await quote(guest, input)).status, 422, JSON.stringify(input))
    }
    for (const input of [{ hours: 3, startTime: '13:00' }, { hours: 3, startTime: '18:30' }, { hours: 4, startTime: '15:00' }, { liftHours: 0, studentKids: false, studentAdults: true, discipline: 'board', experience: 'advanced', inquiry: '' }]) {
      const accepted = await quote(guest, { name: '허용', ...input })
      assert.equal(accepted.status, 200, JSON.stringify(input) + JSON.stringify(accepted.body))
    }
    assert.equal((await guest.call('reservations.php', { action: 'create', ...lesson }, { 'X-Requested-With': '' })).status, 403)
    assert.equal((await guest.call('reservations.php', { action: 'drop' })).status, 400)
    assert.equal((await fetch(`${base}/_lib/config.sample.php`)).status, 404)
  })

  describe('admin and instructors', () => {
    const admin = client()
    const instructor = client()
    let reservationId
    let instructorId

    const staffCall = (who, action, body = {}) => who.call('admin.php', { action, ...body })

    test('staff data requires a login and the first admin needs the setup key', async () => {
      const anonymous = await client().call('admin.php')
      assert.deepEqual(anonymous.body, { staff: null, setupNeeded: true, reservations: [], staffList: [], settings: null })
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

    test('the admin sees every quote request with contact details and the new fields', async () => {
      const state = (await admin.call('admin.php')).body
      const first = state.reservations.find(item => item.name === '김스키' && item.startTime === '11:00')
      assert.ok(first)
      assert.equal(first.adminNote, '')
      assert.equal(first.staffId, null)
      assert.equal(first.email, 'applicant@example.com')
      assert.equal(first.inquiry, '주차장 위치가 궁금해요')
      assert.equal(state.reservations.every(isLessonFields), true)
      reservationId = first.id
    })

    test('requests saved before the timetable change stay readable and editable', async () => {
      sql("INSERT INTO reservations (id, lesson_date, start_time, hours, students, lift_hours, equipment, clothing, name, phone, lesson_price, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        'legacy-1', '2027-01-16', '10:00', '2', '1', '2', '0', '0', '옛날신청', '01055556666', '160000', 'received', '2026-12-10 10:00:00', '2026-12-10 10:00:00')
      const legacy = (await admin.call('admin.php')).body.reservations.find(item => item.id === 'legacy-1')
      assert.equal(isLessonFields(legacy), true)
      assert.deepEqual([legacy.startTime, legacy.discipline, legacy.experience, legacy.studentKids, legacy.helmet, legacy.inquiry, legacy.email], ['10:00', '', '', false, 0, '', ''])

      const confirmed = await staffCall(admin, 'update_reservation', { ...legacy, status: 'confirmed' })
      assert.equal(confirmed.status, 200, JSON.stringify(confirmed.body))
      const saved = confirmed.body.reservations.find(item => item.id === 'legacy-1')
      assert.deepEqual([saved.status, saved.startTime, saved.lessonPrice], ['confirmed', '10:00', 160000], 'the price that was quoted does not change')
      assert.equal(saved.liftHours, 2, 'the removed lift choice is preserved for an unchanged legacy request')
      assert.equal((await staffCall(admin, 'update_reservation', { ...legacy, startTime: '12:00' })).status, 422, 'a changed start time must follow the new timetable')
      const moved = await staffCall(admin, 'update_reservation', { ...legacy, startTime: '09:00', discipline: 'ski', experience: 'beginner', studentKids: true })
      assert.equal(moved.body.reservations.find(item => item.id === 'legacy-1').lessonPrice, 160000)
      sql('DELETE FROM reservations WHERE id = ?', 'legacy-1')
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
      assert.equal(login.body.settings, null, 'instructors never receive the notification settings')

      assert.equal((await staffCall(admin, 'assign', { id: reservationId, staffId: 99999 })).status, 422)
      assert.equal((await staffCall(admin, 'assign', { id: reservationId, staffId: instructorId })).status, 200)
      const mine = (await instructor.call('admin.php')).body.reservations
      assert.equal(mine.length, 1)
      assert.equal(mine[0].id, reservationId)
      assert.equal(mine[0].phone, '01012345678')
      assert.deepEqual([mine[0].studentKids, mine[0].discipline, mine[0].experience, mine[0].helmet, mine[0].inquiry], [true, 'ski', 'basic', 2, '주차장 위치가 궁금해요'], 'instructors see who they will teach')
      assert.equal('email' in mine[0] || 'lessonPrice' in mine[0], false, 'instructors do not receive the price')
    })

    test('instructors cannot use admin actions', async () => {
      for (const [action, body] of [['assign', { id: reservationId, staffId: null }], ['update_reservation', { id: reservationId }], ['create_staff', {}], ['update_staff', { id: instructorId }], ['save_settings', { emailEnabled: false }], ['test_notify', {}]]) {
        assert.equal((await staffCall(instructor, action, body)).status, 403, action)
      }
    })

    test('the admin edits a reservation and adds extra content the instructor can read', async () => {
      const state = (await admin.call('admin.php')).body
      const current = state.reservations.find(item => item.id === reservationId)
      const edit = {
        id: reservationId, date: '2027-01-12', startTime: '13:00', hours: 3, students: 3, studentKids: false, studentAdults: true, discipline: 'board', experience: 'advanced',
        liftHours: 6, equipment: 2, clothing: 1, helmet: 1, inquiry: '수정한 문의', name: '김스키(수정)', phone: '010-9999-8888', status: 'confirmed', adminNote: '  주차장에서 만나기  ',
      }
      const saved = await staffCall(admin, 'update_reservation', edit)
      assert.equal(saved.status, 200, JSON.stringify(saved.body))
      const updated = saved.body.reservations.find(item => item.id === reservationId)
      assert.deepEqual({ ...updated, updatedAt: null }, { ...current, ...edit, id: reservationId, phone: '01099998888', lessonPrice: 330000, totalAmount: 330000, instructorFeeAmount: 264000, adminNote: '주차장에서 만나기', updatedAt: null })

      const mine = (await instructor.call('admin.php')).body.reservations[0]
      assert.equal(mine.adminNote, '주차장에서 만나기')
      assert.equal(mine.startTime, '13:00')

      assert.equal((await staffCall(admin, 'update_reservation', { ...edit, hours: 3, startTime: '11:00' })).status, 422)
      assert.equal((await staffCall(admin, 'update_reservation', { ...edit, discipline: 'snow' })).status, 422)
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
      assert.deepEqual([row.discipline, row.experience, row.studentAdults, row.helmet, row.inquiry], ['board', 'advanced', true, 1, '수정한 문의'], 'quote fields left out of a request keep their values')

      const mine = (await instructor.call('admin.php')).body.reservations[0]
      assert.deepEqual([mine.progress, mine.age, mine.neededEquipment], ['중급', '9세', '스키 120cm'])
      assert.equal(Object.keys(mine).some(key => /amount|deposit|balance|paid|fee|price/i.test(key)), false, 'instructors never receive money fields')

      for (const bad of [{ liftAmount: -1 }, { liftAmount: '1000' }, { deposit: 1.5 }, { discountAmount: 9999999 }, { instructorFee: 'x' }, { progress: 'x'.repeat(201) }, { age: 7 }]) {
        assert.equal((await staffCall(admin, 'update_reservation', { ...base, ...bad })).status, 422, JSON.stringify(bad))
      }
    })

    test('notification settings are admin-only, validated and never reveal the sheet secret', async () => {
      const initial = (await admin.call('admin.php')).body.settings
      assert.deepEqual(initial, { emailEnabled: false, emailTo: '', smtpHost: '', smtpPort: 465, smtpSecure: 'ssl', smtpUser: '', smtpPasswordSet: false, sheetEnabled: false, sheetUrl: '', sheetSecretSet: false, emailLast: '', sheetLast: '', customHolidays: [] })
      assert.equal((await staffCall(admin, 'test_notify')).status, 422, 'nothing is switched on yet')

      const customHoliday = { date: '2027-01-12', name: '임시공휴일' }
      const holidaySaved = await staffCall(admin, 'save_settings', { customHolidays: [customHoliday] })
      assert.equal(holidaySaved.status, 200, JSON.stringify(holidaySaved.body))
      assert.deepEqual(holidaySaved.body.settings.customHolidays, [customHoliday])
      assert.equal((await client().call('reservations.php')).body.holidays[customHoliday.date], customHoliday.name)
      const holidayQuote = await quote(client(), { date: customHoliday.date })
      assert.equal(holidayQuote.status, 200, JSON.stringify(holidayQuote.body))
      assert.equal(holidayQuote.body.reservation.lessonPrice, 220000, 'a saved weekday holiday receives the surcharge')
      const settingsWithHoliday = (await admin.call('admin.php')).body.settings

      const sheetUrl = 'https://script.google.com/macros/s/AKfycbxTEST/exec'
      for (const bad of [
        { customHolidays: [{ date: '2027-02-30', name: '잘못된 날짜' }] },
        { customHolidays: [{ date: '2027-04-01', name: '시즌 외 날짜' }] },
        { customHolidays: [{ date: '2027-01-13', name: '' }] },
        { customHolidays: [{ date: '2027-01-13', name: '중복1' }, { date: '2027-01-13', name: '중복2' }] },
        { emailEnabled: true },
        { emailEnabled: 'yes' },
        { emailTo: 'not-an-email' },
        { emailTo: 'a@example.com, b@example.com, c@example.com, d@example.com, e@example.com, f@example.com' },
        { sheetEnabled: true },
        { sheetUrl: 'http://script.google.com/macros/s/x/exec' },
        { sheetUrl: 'https://example.com/macros/s/x/exec' },
        { sheetUrl: 'https://script.google.com@evil.example/exec' },
        { sheetSecret: 'x'.repeat(101) },
        { smtpHost: 'smtp.gmail.com/evil' },
        { smtpHost: 'bad host' },
        { smtpPort: 0 },
        { smtpPort: '465' },
        { smtpSecure: 'plain' },
        { smtpHost: 'smtp.example.com', smtpSecure: 'none' },
        { smtpUser: 'a\r\nBcc: x@example.com' },
        { smtpPassword: 'x'.repeat(201) },
      ]) {
        assert.equal((await staffCall(admin, 'save_settings', bad)).status, 422, JSON.stringify(bad))
      }
      assert.deepEqual((await admin.call('admin.php')).body.settings, settingsWithHoliday, 'rejected requests change nothing')

      const saved = await staffCall(admin, 'save_settings', { emailEnabled: true, emailTo: ' Owner@Example.com; staff@example.com ', smtpHost: ' SMTP.Gmail.com ', smtpPort: 587, smtpSecure: 'tls', smtpUser: 'shop@gmail.com', smtpPassword: 'app-password-1', sheetEnabled: true, sheetUrl, sheetSecret: 'sheet-secret-1' })
      assert.equal(saved.status, 200, JSON.stringify(saved.body))
      assert.deepEqual(saved.body.settings, { emailEnabled: true, emailTo: 'owner@example.com, staff@example.com', smtpHost: 'smtp.gmail.com', smtpPort: 587, smtpSecure: 'tls', smtpUser: 'shop@gmail.com', smtpPasswordSet: true, sheetEnabled: true, sheetUrl, sheetSecretSet: true, emailLast: '', sheetLast: '', customHolidays: [customHoliday] })
      assert.equal(JSON.stringify(saved.body).includes('sheet-secret-1') || JSON.stringify(saved.body).includes('app-password-1'), false)

      const kept = await staffCall(admin, 'save_settings', { emailTo: 'owner@example.com', sheetSecret: '', smtpPassword: '' })
      assert.deepEqual([kept.body.settings.emailTo, kept.body.settings.sheetSecretSet, kept.body.settings.smtpPasswordSet, kept.body.settings.sheetEnabled], ['owner@example.com', true, true, true], 'omitted fields and empty secrets keep their values')
      // The rest of the suite sends mail through the notification folder, not through a real SMTP server.
      assert.equal((await staffCall(admin, 'save_settings', { smtpHost: '' })).body.settings.smtpHost, '')
      assert.deepEqual((await staffCall(admin, 'save_settings', { customHolidays: [] })).body.settings.customHolidays, [])
    })

    test('mail is delivered through an SMTP server with login', async () => {
      const received = []
      const smtp = createServer(socket => {
        let data = false
        let buffer = ''
        let step = 0
        const reply = text => socket.write(text + '\r\n')
        reply('220 fake.local ESMTP')
        socket.on('error', () => {})
        socket.on('data', chunk => {
          buffer += chunk.toString('utf8')
          if (data) {
            if (!buffer.endsWith('\r\n.\r\n')) return
            received.push(buffer)
            buffer = ''
            data = false
            reply('250 queued')
            return
          }
          for (const line of buffer.split('\r\n').slice(0, -1)) {
            received.push(line)
            if (line.startsWith('EHLO')) reply('250-fake.local\r\n250 AUTH LOGIN')
            else if (line === 'AUTH LOGIN') reply('334 VXNlcm5hbWU6')
            else if (line.startsWith('MAIL FROM') || line.startsWith('RCPT TO')) reply('250 ok')
            else if (line === 'DATA') { reply('354 go'); data = true }
            else if (line === 'QUIT') socket.end('221 bye')
            else if (step === 0) { step = 1; reply('334 UGFzc3dvcmQ6') }
            else { step = 2; reply(Buffer.from(line, 'base64').toString() === 'app-password-1' ? '235 ok' : '535 bad credentials') }
          }
          buffer = data ? buffer.slice(buffer.lastIndexOf('\r\n') + 2) : ''
        })
      })
      await new Promise(resolve => smtp.listen(0, '127.0.0.1', resolve))
      try {
        const script = `require 'public/api/_lib/bootstrap.php';
          $settings = ['smtp_host' => '127.0.0.1', 'smtp_port' => '${smtp.address().port}', 'smtp_secure' => 'none', 'smtp_user' => 'shop@gmail.com', 'smtp_password' => $argv[1]];
          try { smtp_send($settings, 'shop@gmail.com', ['a@example.com', 'b@example.com'], '제목 테스트', "본문\\n.점으로 시작하는 줄", 'applicant@example.com'); echo 'sent'; } catch (RuntimeException $e) { echo $e->getMessage(); }`
        const { stdout: sentOutput } = await runPhp(script, 'app-password-1')
        assert.equal(sentOutput, 'sent')
        const log = received.join('\n')
        assert.ok(log.includes('MAIL FROM:<shop@gmail.com>') && log.includes('RCPT TO:<a@example.com>') && log.includes('RCPT TO:<b@example.com>'))
        const message = received.find(item => item.includes('Subject:'))
        assert.match(message, /Subject: =\?UTF-8\?B\?/)
        assert.match(message, /\r\nReply-To: applicant@example\.com\r\n/)
        assert.equal(Buffer.from(message.split('\r\n\r\n')[1].replace(/\r\n/g, '').replace(/\.$/, ''), 'base64').toString(), '본문\n.점으로 시작하는 줄')

        received.length = 0
        assert.match((await runPhp(script, 'wrong-password')).stdout, /^SMTP 오류: 535/)
      } finally {
        smtp.close()
      }
    })

    test('a test message goes to every channel that is switched on and the result is remembered', async () => {
      const tested = await staffCall(admin, 'test_notify')
      assert.equal(tested.status, 200, JSON.stringify(tested.body))
      assert.match(tested.body.settings.emailLast, /성공 \(실제 발송 없이 notify 폴더에 파일로 저장\)$/)
      assert.match(tested.body.settings.sheetLast, /성공 \(실제 발송 없이 notify 폴더에 파일로 저장\)$/)
      const [mail] = files('mail')
      assert.match(read(mail), /^To: owner@example.com\nFrom: shop@gmail.com\nReply-To: owner@example.com\nSubject: \[테스트\]/, 'the test mail goes to the receiving address; the sender is the SMTP account')
      assert.match(read(files('sheet')[0]), /\[테스트\]/)
    })

    test('a new quote request is sent by mail and added to the sheet', async () => {
      const mailsBefore = files('mail').length
      const sheetsBefore = files('sheet').length
      const created = await quote(client(), { date: '2027-01-16', startTime: '15:00', name: '알림손님', inquiry: '=HYPERLINK("http://evil.example")', studentAdults: true })
      assert.equal(created.status, 200, JSON.stringify(created.body))

      const mails = await waitForFiles('mail', mailsBefore + 1)
      const sheets = await waitForFiles('sheet', sheetsBefore + 1)
      assert.equal(mails.length, mailsBefore + 1)
      assert.equal(sheets.length, sheetsBefore + 1)
      const mail = read(mails.at(-1))
      assert.match(mail, /Subject: \[K-SKI\] 견적 신청 · 01-16 15:00 · 알림손님 2명/)
      assert.match(mail, /^To: owner@example\.com\nFrom: shop@gmail\.com\nReply-To: applicant@example\.com\nSubject:/, 'replies go to the applicant')
      for (const expected of ['수강일자: 2027-01-16 (토) · 주말', '강습시간: 15:00 ~ 17:00 (2시간)', '강습생: 유아/초등생, 중/고등/성인', '종목: 스키강습', '경험: 유(초급과정)', '리프트권: 3시간권', '헬멧: 2개', '예상 강습비: 220,000원 (주말·공휴일 +20,000원 포함)', '연락처: 010-1234-5678', '이메일: applicant@example.com']) {
        assert.ok(mail.includes(expected), expected)
      }

      const sheet = JSON.parse(read(sheets.at(-1)))
      assert.equal(sheet.token, 'sheet-secret-1')
      assert.equal(sheet.headers.length, sheet.values.length)
      assert.equal(sheet.values[sheet.headers.indexOf('이름')], '알림손님')
      assert.equal(sheet.values[sheet.headers.indexOf('추가 문의사항')], `'=HYPERLINK("http://evil.example")`, 'text that looks like a formula is stored as text')
      assert.equal((await admin.call('admin.php')).body.settings.sheetLast.includes(' 성공'), true)
    })

    test('switching a channel off stops its notifications', async () => {
      await staffCall(admin, 'save_settings', { sheetEnabled: false })
      const mailsBefore = files('mail').length
      const sheetsBefore = files('sheet').length
      assert.equal((await quote(client(), { date: '2027-01-19', name: '끄기확인' })).status, 200)
      assert.equal((await waitForFiles('mail', mailsBefore + 1)).length, mailsBefore + 1)
      assert.equal(files('sheet').length, sheetsBefore)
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

  test('one address can only send so many quote requests per hour, without locking staff logins', async () => {
    let limited = 0
    for (let i = 0; i < 25 && limited === 0; i++) {
      const result = await quote(client(), { date: '2027-03-02', name: `반복${i}` })
      if (result.status === 429) limited = i
      else assert.equal(result.status, 200)
    }
    assert.ok(limited > 0, 'a 429 response is returned once the hourly limit is reached')
    assert.equal((await quote(client(), { startTime: '10:00' })).status, 422, 'invalid requests are still rejected with a validation error')
    const staff = await client().call('admin.php', { action: 'login', username: 'coach.kim', password: 'new-teacher-pass' })
    assert.equal(staff.status, 200, 'quote requests do not count toward the staff login lockout')
  })
})
