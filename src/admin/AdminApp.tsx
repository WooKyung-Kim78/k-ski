import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Form, InputGroup } from 'react-bootstrap'
import 'bootstrap/dist/css/bootstrap.min.css'
import { ApiError, clothingCounts, dayKindLabel, disciplines, endTime, equipmentCounts, experiences, formatDate, formatPhone, helmetCounts, holidays as officialHolidays, INQUIRY_MAX, lessonHours, lessonPrice, liftHourOptions, localDate, money, reservationStatuses, SEASON_END, SEASON_START, startTimes, statusLabels, studentCounts } from '../booking'
import type { Discipline, Experience, ItemCount, LessonHours, ReservationStatus, StoredLiftHours, StudentCount } from '../booking'
import { assignReservation, changePassword, createInstructor, fetchAdminState, saveNotifySettings, sendTestNotification, setupAdmin, staffLogin, staffLogout, updateInstructor, updateReservation } from './adminApi'
import type { AdminState, CustomHoliday, NotifySettings, ReservationEdit, SmtpSecure, StaffAccount, StaffReservation } from './adminApi'
import './admin.css'

type Run = (task: () => Promise<AdminState>) => Promise<boolean>

function messageOf(error: unknown) {
  return error instanceof ApiError ? error.message : '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.'
}

// Bootstrap form controls sit inside this label so a field is one click target with its caption.
function Field({ label, hint, className, children }: { label: ReactNode; hint?: ReactNode; className?: string; children: ReactNode }) {
  return <Form.Label className={`ad-field${className ? ` ${className}` : ''}`}>
    <span className="ad-lab">{label}{hint && <small>{hint}</small>}</span>
    {children}
  </Form.Label>
}

function Shell({ title, children, actions, nav }: { title: string; children: ReactNode; actions?: ReactNode; nav?: ReactNode }) {
  return <div className="ad-shell">
    <header className="ad-top">
      <div className="ad-brand"><a href="#/">더케이 스키스쿨</a><span>{title}</span></div>
      {nav}
      {actions}
    </header>
    <main className="ad-main">{children}</main>
  </div>
}

function AuthCard({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return <Shell title="관리자">
    <section className="ad-auth">
      <h1>{title}</h1>
      {hint && <p>{hint}</p>}
      {children}
    </section>
  </Shell>
}

function useForm(task: () => Promise<void>) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      await task()
      setError('')
    } catch (cause) {
      setError(messageOf(cause))
      setBusy(false)
    }
  }
  return { busy, error, submit }
}

function LoginForm({ onState }: { onState: (state: AdminState) => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const { busy, error, submit } = useForm(async () => { onState(await staffLogin(username.trim(), password)) })
  return <AuthCard title="로그인" hint="관리자 또는 강사 계정으로 로그인해 주세요.">
    <form onSubmit={submit}>
      <Field label="아이디"><Form.Control value={username} onChange={event => setUsername(event.target.value)} autoComplete="username" autoCapitalize="none" required /></Field>
      <Field label="비밀번호"><Form.Control type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" required /></Field>
      {error && <p role="alert" className="ad-error">{error}</p>}
      <button className="ad-btn primary" disabled={busy}>{busy ? '확인 중...' : '로그인'}</button>
    </form>
  </AuthCard>
}

function SetupForm({ onState }: { onState: (state: AdminState) => void }) {
  const [setupKey, setSetupKey] = useState('')
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const { busy, error, submit } = useForm(async () => { onState(await setupAdmin({ setupKey, username: username.trim(), displayName: displayName.trim(), password })) })
  return <AuthCard title="관리자 계정 만들기" hint="처음 한 번만 사용합니다. 서버 설정(config.php)의 admin_setup_key 값을 입력해 주세요.">
    <form onSubmit={submit}>
      <Field label="설정 키"><Form.Control type="password" value={setupKey} onChange={event => setSetupKey(event.target.value)} autoComplete="off" required /></Field>
      <Field label="아이디" hint="영문 소문자·숫자·._- 3~30자"><Form.Control value={username} onChange={event => setUsername(event.target.value)} autoComplete="username" autoCapitalize="none" required /></Field>
      <Field label="이름"><Form.Control value={displayName} onChange={event => setDisplayName(event.target.value)} maxLength={30} required /></Field>
      <Field label="비밀번호" hint="8자 이상"><Form.Control type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="new-password" required /></Field>
      {error && <p role="alert" className="ad-error">{error}</p>}
      <button className="ad-btn primary" disabled={busy}>{busy ? '만드는 중...' : '관리자 계정 만들기'}</button>
    </form>
  </AuthCard>
}

function PasswordForm({ run }: { run: Run }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [message, setMessage] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    setMessage('')
    if (await run(() => changePassword(current, next))) { setCurrent(''); setNext(''); setMessage('비밀번호를 바꿨습니다.') }
  }
  return <form className="ad-pass" onSubmit={submit}>
    <Form.Control size="sm" type="password" placeholder="현재 비밀번호" aria-label="현재 비밀번호" value={current} onChange={event => setCurrent(event.target.value)} autoComplete="current-password" required />
    <Form.Control size="sm" type="password" placeholder="새 비밀번호 (8자 이상)" aria-label="새 비밀번호" value={next} onChange={event => setNext(event.target.value)} autoComplete="new-password" required />
    <button className="ad-btn small">변경</button>
    {message && <span className="ad-ok">{message}</span>}
  </form>
}

const students = (item: StaffReservation) => [item.studentKids && '유아/초등생', item.studentAdults && '중/고등/성인'].filter(Boolean).join('·') || '-'
const summary = (item: StaffReservation) => `${item.students}명(${students(item)}) · ${item.hours}시간 · ${item.discipline ? disciplines[item.discipline] : '종목 -'} · ${item.experience ? experiences[item.experience] : '경험 -'} · 리프트 ${item.liftHours === 0 ? '필요 없음' : item.liftHours === 2 ? '기존 기록' : `${item.liftHours}시간권`} · 장비 ${item.equipment} · 의류 ${item.clothing} · 헬멧 ${item.helmet}`

function Select<T extends number | string>({ value, options, onChange, label, text }: { value: T; options: readonly T[]; onChange: (value: T) => void; label: string; text?: (value: T) => string }) {
  return <Field label={label}>
    <Form.Select size="sm" value={value} onChange={event => onChange((typeof value === 'number' ? Number(event.target.value) : event.target.value) as T)}>
      {options.map(option => <option key={option} value={option}>{text ? text(option) : option}</option>)}
    </Form.Select>
  </Field>
}

const amountOf = (text: string) => Number(text.replace(/\D/g, '')) || 0

function MoneyField({ label, hint, value, onChange, placeholder }: { label: string; hint?: string; value: string; onChange: (value: string) => void; placeholder?: string }) {
  return <Field label={label} hint={hint}>
    <InputGroup size="sm">
      <Form.Control value={value} onChange={event => onChange(event.target.value.replace(/[^\d]/g, ''))} inputMode="numeric" placeholder={placeholder} maxLength={9} />
      <InputGroup.Text>원</InputGroup.Text>
    </InputGroup>
  </Field>
}

const minutesOf = (time: string) => { const [hour, minute] = time.split(':').map(Number); return hour * 60 + minute }
const overlaps = (start: string, lessonHours: number, other: StaffReservation) => {
  const from = minutesOf(start)
  const otherFrom = minutesOf(other.startTime)
  return from < otherFrom + other.hours * 60 && otherFrom < from + lessonHours * 60
}
const shortTime = (time: string) => time.endsWith(':00') ? String(Number(time.slice(0, 2))) : time
const weekdayNames = ['일', '월', '화', '수', '목', '금', '토']

// Sunday-to-Saturday week containing the date.
function weekOf(date: string) {
  const first = new Date(`${date}T12:00:00`)
  first.setDate(first.getDate() - first.getDay())
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(first)
    day.setDate(first.getDate() + index)
    return localDate(day)
  })
}

/** Lists each instructor's week around the lesson date so a free instructor can be picked. */
function InstructorPicker({ instructors, all, item, date, startTime, hours, value, onChange }: {
  instructors: StaffAccount[]
  all: StaffReservation[]
  item: StaffReservation
  date: string
  startTime: string
  hours: LessonHours
  value: number | ''
  onChange: (value: number | '') => void
}) {
  const days = /^\d{4}-\d{2}-\d{2}$/.test(date) ? weekOf(date) : weekOf(item.date)
  const busy = (instructorId: number) => all.filter(other => other.staffId === instructorId && other.id !== item.id && other.status !== 'cancelled')

  return <div className="ad-picker" role="radiogroup" aria-label="담당 강사 선택">
    <div className="ad-pk-row ad-pk-head">
      <span>담당 강사 <small>{days[0].slice(5).replace('-', '/')} ~ {days[6].slice(5).replace('-', '/')}</small></span>
      {days.map((day, index) => <span key={day} className={`ad-pk-day${day === date ? ' sel' : ''}`}>{weekdayNames[index]} {Number(day.slice(8))}</span>)}
    </div>
    <label className={`ad-pk-row${value === '' ? ' on' : ''}`}>
      <span className="ad-pk-name"><Form.Check.Input type="radio" name="handler" checked={value === ''} onChange={() => onChange('')} />미전달</span>
    </label>
    {instructors.length === 0 && <p className="ad-muted">강사 계정이 없습니다. 상단 "강사 계정"에서 먼저 만들어 주세요.</p>}
    {instructors.map(instructor => {
      const mine = busy(instructor.id)
      const clash = mine.filter(other => other.date === date && overlaps(startTime, hours, other))
      return <label key={instructor.id} className={`ad-pk-row${value === instructor.id ? ' on' : ''}${clash.length ? ' clash' : ''}`}>
        <span className="ad-pk-name">
          <Form.Check.Input type="radio" name="handler" checked={value === instructor.id} onChange={() => onChange(instructor.id)} />
          {instructor.displayName}{!instructor.active && ' (중지)'}
          <em className={clash.length ? 'bad' : 'ok'}>{clash.length ? '겹침' : '가능'}</em>
        </span>
        {days.map(day => <span key={day} className={`ad-pk-cell${day === date ? ' sel' : ''}`}>
          {mine.filter(other => other.date === day).sort((a, b) => a.startTime.localeCompare(b.startTime)).map(other => <i key={other.id} className={clash.includes(other) ? 'bad' : undefined} title={`${other.name} ${other.startTime}–${endTime(other.startTime, other.hours)}`}>{shortTime(other.startTime)}–{shortTime(endTime(other.startTime, other.hours))}</i>)}
        </span>)}
      </label>
    })}
  </div>
}

function Editor({ item, instructors, all, holidayCalendar, run, onClose }: { item: StaffReservation; instructors: StaffAccount[]; all: StaffReservation[]; holidayCalendar: Record<string, string>; run: Run; onClose?: () => void }) {
  const [date, setDate] = useState(item.date)
  const [startTime, setStartTime] = useState(item.startTime)
  const [hours, setHours] = useState<LessonHours>(item.hours)
  const [students, setStudents] = useState<StudentCount>(item.students)
  const [kids, setKids] = useState(item.studentKids)
  const [adults, setAdults] = useState(item.studentAdults)
  const [discipline, setDiscipline] = useState<Discipline | ''>(item.discipline)
  const [experience, setExperience] = useState<Experience | ''>(item.experience)
  const [liftHours, setLiftHours] = useState<StoredLiftHours>(item.liftHours)
  const [equipment, setEquipment] = useState<ItemCount>(item.equipment)
  const [clothing, setClothing] = useState<ItemCount>(item.clothing)
  const [helmet, setHelmet] = useState<ItemCount>(item.helmet)
  const [inquiry, setInquiry] = useState(item.inquiry)
  const [name, setName] = useState(item.name)
  const [phone, setPhone] = useState(item.phone)
  const [email, setEmail] = useState(item.email ?? '')
  const [note, setNote] = useState(item.adminNote)
  const [staffId, setStaffId] = useState<number | ''>(item.staffId ?? '')
  const [progress, setProgress] = useState(item.progress ?? '')
  const [age, setAge] = useState(item.age ?? '')
  const [neededEquipment, setNeededEquipment] = useState(item.neededEquipment ?? '')
  const [lift, setLift] = useState(String(item.liftAmount ?? 0))
  const [equipmentFee, setEquipmentFee] = useState(String(item.equipmentAmount ?? 0))
  const [clothingFee, setClothingFee] = useState(String(item.clothingAmount ?? 0))
  const [discount, setDiscount] = useState(String(item.discountAmount ?? 0))
  const [instructorFee, setInstructorFee] = useState(item.instructorFee == null ? '' : String(item.instructorFee))
  const [deposit, setDeposit] = useState(String(item.deposit ?? 0))
  const [balance, setBalance] = useState(String(item.balance ?? 0))

  // Mirrors the server: a price that was already quoted stays as it is until the date, headcount or length changes.
  const priceUnchanged = item.lessonPrice !== undefined && date === item.date && students === item.students && hours === item.hours
  const lessonFee = priceUnchanged ? item.lessonPrice ?? 0 : /^\d{4}-\d{2}-\d{2}$/.test(date) ? lessonPrice(date, students, hours, holidayCalendar) : 0
  const total = lessonFee + amountOf(lift) + amountOf(equipmentFee) + amountOf(clothingFee) - amountOf(discount)
  const paid = amountOf(deposit) + amountOf(balance)

  async function save(event: FormEvent) {
    event.preventDefault()
    if (total < 0) return
    if (await run(() => updateReservation({
      id: item.id, date, startTime, hours, students, studentKids: kids, studentAdults: adults, discipline, experience, liftHours, equipment, clothing, helmet, inquiry,
      name: name.trim(), phone, email: email.trim(), status: item.status, adminNote: note,
      progress, age, neededEquipment,
      liftAmount: amountOf(lift), equipmentAmount: amountOf(equipmentFee), clothingAmount: amountOf(clothingFee), discountAmount: amountOf(discount),
      instructorFee: instructorFee.trim() === '' ? null : amountOf(instructorFee), deposit: amountOf(deposit), balance: amountOf(balance),
    }))) onClose?.()
  }

  return <form className="ad-editor" onSubmit={save}>
    <div className="ad-grid ad-a-lesson">
      <Field label="수강 일자" hint={/^\d{4}-\d{2}-\d{2}$/.test(date) ? dayKindLabel(date, holidayCalendar) : undefined}><Form.Control size="sm" type="date" value={date} min={SEASON_START} max={SEASON_END} onChange={event => setDate(event.target.value)} required /></Field>
      <Select label="시작 시간" value={startTime} options={startTimes.some(time => time === startTime) ? startTimes : [startTime, ...startTimes]} onChange={setStartTime} />
      <Select label="강습 시간" value={hours} options={lessonHours} onChange={setHours} text={value => `${value}시간`} />
      <Select label="수강 인원" value={students} options={studentCounts} onChange={setStudents} text={value => `${value}명`} />
      <Select label="종목" value={discipline} options={['', ...Object.keys(disciplines)] as Array<Discipline | ''>} onChange={setDiscipline} text={value => value === '' ? '미선택' : disciplines[value]} />
      <Select label="경험" value={experience} options={['', ...Object.keys(experiences)] as Array<Experience | ''>} onChange={setExperience} text={value => value === '' ? '미선택' : experiences[value]} />
      <Field label="강습생">
        <div className="ad-checks">
          <Form.Check id={`kids-${item.id}`} type="checkbox" label="유아/초등생" checked={kids} onChange={event => setKids(event.target.checked)} />
          <Form.Check id={`adults-${item.id}`} type="checkbox" label="중/고등/성인" checked={adults} onChange={event => setAdults(event.target.checked)} />
        </div>
      </Field>
      <Field label="리프트권">
        <Form.Select size="sm" value={liftHours} onChange={event => {
          const value = Number(event.target.value)
          if (value === 0 || value === 3 || value === 4) setLiftHours(value)
        }}>
          {liftHours === 2 && <option value={2} disabled>기존 기록 (선택 불가)</option>}
          {liftHourOptions.map(value => <option key={value} value={value}>{value === 0 ? '필요 없음' : `${value}시간권`}</option>)}
        </Form.Select>
      </Field>
      <Select label="장비" value={equipment} options={equipmentCounts} onChange={setEquipment} />
      <Select label="의류" value={clothing} options={clothingCounts} onChange={setClothing} />
      <Select label="헬멧" value={helmet} options={helmetCounts} onChange={setHelmet} />
      <Field label="이름"><Form.Control size="sm" value={name} onChange={event => setName(event.target.value)} maxLength={30} required /></Field>
      <Field label="전화번호"><Form.Control size="sm" value={phone} onChange={event => setPhone(event.target.value)} inputMode="tel" required /></Field>
      <Field label="이메일"><Form.Control size="sm" type="email" value={email} onChange={event => setEmail(event.target.value)} maxLength={254} /></Field>
    </div>
    <Field className="ad-a-inquiry" label="추가 문의사항" hint="고객이 적은 내용">
      <Form.Control size="sm" as="textarea" value={inquiry} onChange={event => setInquiry(event.target.value)} rows={2} maxLength={INQUIRY_MAX} />
    </Field>
    <fieldset className="ad-box ad-a-info">
      <legend>수업 정보 <small>강사에게도 보입니다</small></legend>
      <div className="ad-grid">
        <Field label="진도"><Form.Control size="sm" value={progress} onChange={event => setProgress(event.target.value)} maxLength={200} /></Field>
        <Field label="나이"><Form.Control size="sm" value={age} onChange={event => setAge(event.target.value)} maxLength={200} /></Field>
        <Field label="필요장비"><Form.Control size="sm" value={neededEquipment} onChange={event => setNeededEquipment(event.target.value)} maxLength={200} /></Field>
      </div>
    </fieldset>
    <fieldset className="ad-box ad-a-cost">
      <legend>비용 <small>관리자에게만 보입니다 · 단위: 원</small></legend>
      <div className="ad-grid">
        <Field label="강습비" hint="자동"><output className="ad-calc">{money(lessonFee)}</output></Field>
        <MoneyField label="리프트" value={lift} onChange={setLift} />
        <MoneyField label="장비" value={equipmentFee} onChange={setEquipmentFee} />
        <MoneyField label="의류" value={clothingFee} onChange={setClothingFee} />
        <MoneyField label="할인" value={discount} onChange={setDiscount} />
        <Field label="총 금액" hint="자동"><output className={`ad-calc strong${total < 0 ? ' bad' : ''}`}>{money(total)}</output></Field>
        <MoneyField label="강사 금액" hint="비우면 80%" value={instructorFee} onChange={setInstructorFee} placeholder={String(Math.floor(lessonFee * 0.8))} />
        <MoneyField label="예약금" value={deposit} onChange={setDeposit} />
        <MoneyField label="잔금" value={balance} onChange={setBalance} />
        <Field label="총 결제액" hint="자동"><output className="ad-calc strong">{money(paid)}</output></Field>
      </div>
      {total < 0 && <p className="ad-error">할인 금액이 총 금액보다 클 수 없습니다.</p>}
      {total >= 0 && paid !== total && <p className="ad-muted">총 결제액이 총 금액과 {money(Math.abs(total - paid))}원 {paid < total ? '부족' : '초과'}합니다.</p>}
    </fieldset>
    <Field className="ad-a-note" label="추가 내용" hint="강사에게는 보이고 고객에게는 보이지 않습니다">
      <Form.Control size="sm" as="textarea" value={note} onChange={event => setNote(event.target.value)} rows={2} maxLength={2000} />
    </Field>
    <div className="ad-actions ad-a-actions">
      <button className="ad-btn primary">수정 내용 저장</button>
      {onClose && <button type="button" className="ad-btn" onClick={onClose}>닫기</button>}
    </div>
    <div className="ad-handover ad-a-handover">
      <InstructorPicker instructors={instructors.filter(instructor => instructor.active || instructor.id === item.staffId)} all={all} item={item} date={date} startTime={startTime} hours={hours} value={staffId} onChange={setStaffId} />
      <div className="ad-handover-actions">
        <button type="button" className="ad-btn accent" disabled={staffId === '' || item.status === 'cancelled'} onClick={() => staffId !== '' && void run(() => assignReservation(item.id, staffId))}>강사에게 전달</button>
        {item.staffId != null && <button type="button" className="ad-btn" onClick={() => void run(() => assignReservation(item.id, null))}>전달 취소</button>}
        <small>전달은 수정 내용과 별도로 처리됩니다. 수정한 내용은 먼저 저장해 주세요.</small>
      </div>
    </div>
  </form>
}

interface ListContext {
  isAdmin: boolean
  instructors: StaffAccount[]
  all: StaffReservation[]
  holidayCalendar: Record<string, string>
  run: Run
  // On wide screens the list sits on the left and the selected reservation's details on the right.
  split: boolean
  selectedId: string | null
  onSelect: (id: string) => void
}

function ReservationInfo({ item, isAdmin }: { item: StaffReservation; isAdmin: boolean }) {
  return <>
    <p className="ad-who">{item.name} · <a href={`tel:${item.phone}`}>{formatPhone(item.phone)}</a>{item.email && <> · <a href={`mailto:${item.email}`}>{item.email}</a></>}</p>
    <p className="ad-what">{summary(item)}{item.lessonPrice !== undefined && <> · 강습비 {money(item.lessonPrice)}원</>}</p>
    {item.inquiry && <p className="ad-note"><b>고객 문의</b>{item.inquiry}</p>}
    {(item.progress || item.age || item.neededEquipment) && <p className="ad-what">진도 {item.progress || '-'} · 나이 {item.age || '-'} · 필요장비 {item.neededEquipment || '-'}</p>}
    {isAdmin && item.totalAmount !== undefined && <p className="ad-what">총 금액 <b>{money(item.totalAmount)}원</b> · 총 결제액 <b>{money(item.paidTotal ?? 0)}원</b>{item.totalAmount !== item.paidTotal && <> · 미결제 {money(item.totalAmount - (item.paidTotal ?? 0))}원</>}</p>}
    {isAdmin
      ? <p className="ad-handed">{item.staffName ? <>담당 <b>{item.staffName}</b> · 전달 {item.deliveredAt?.slice(0, 16)}</> : '강사 미전달'}</p>
      : item.deliveredAt && <p className="ad-handed">전달 {item.deliveredAt.slice(0, 16)}</p>}
    {item.adminNote && <p className="ad-note"><b>추가 내용</b>{item.adminNote}</p>}
  </>
}

function ReservationItem({ item, ctx }: { item: StaffReservation; ctx: ListContext }) {
  const [editing, setEditing] = useState(false)
  const { isAdmin, instructors, run, split, selectedId, onSelect } = ctx
  const when = <b>{formatDate(item.date)} {item.startTime}–{endTime(item.startTime, item.hours)}</b>

  if (split) {
    return <button type="button" className={`ad-row ${item.status}`} aria-pressed={selectedId === item.id} onClick={() => onSelect(item.id)}>
      <span className="ad-row-top"><span className={`ad-status ${item.status}`}>{statusLabels[item.status]}</span>{when}</span>
      <span className="ad-row-who">{item.name} · {formatPhone(item.phone)}</span>
      <span className="ad-row-what">{summary(item)}</span>
      {isAdmin && <span className="ad-row-what">{item.staffName ? `담당 ${item.staffName}` : '강사 미전달'}</span>}
      {(item.progress || item.age || item.neededEquipment) && <span className="ad-row-what"><b>수업</b> 진도 {item.progress || '-'} · 나이 {item.age || '-'} · 필요장비 {item.neededEquipment || '-'}</span>}
      {item.adminNote && <span className="ad-row-note"><b>추가</b> {item.adminNote}</span>}
      {item.inquiry && <span className="ad-row-note"><b>문의</b> {item.inquiry}</span>}
      {isAdmin && item.totalAmount !== undefined && <span className="ad-row-money"><span>총 금액 <b>{money(item.totalAmount)}</b></span><span>예약금 <b>{money(item.deposit ?? 0)}</b></span><span>잔금 <b>{money(item.balance ?? 0)}</b></span>{(() => { const due = item.totalAmount - (item.paidTotal ?? 0); return <span className={`ad-due${due > 0 ? ' owe' : ''}`}>{due > 0 ? '받을 금액' : due < 0 ? '초과 결제' : '완납'} {due !== 0 && <b>{money(Math.abs(due))}</b>}</span> })()}</span>}
    </button>
  }

  return <article className={`ad-item ${item.status}`}>
    <header>
      {isAdmin && editing ? <StatusSwitch item={item} run={run} /> : <span className={`ad-status ${item.status}`}>{statusLabels[item.status]}</span>}
      {when}
      {isAdmin && <button type="button" className="ad-btn small" onClick={() => setEditing(open => !open)}>{editing ? '닫기' : '수정 · 전달'}</button>}
    </header>
    <ReservationInfo item={item} isAdmin={isAdmin} />
    {editing && <Editor item={item} instructors={instructors} all={ctx.all} holidayCalendar={ctx.holidayCalendar} run={run} onClose={() => setEditing(false)} />}
  </article>
}

const editOf = (item: StaffReservation, status: ReservationStatus): ReservationEdit => ({
  id: item.id, date: item.date, startTime: item.startTime, hours: item.hours, students: item.students, studentKids: item.studentKids, studentAdults: item.studentAdults,
  discipline: item.discipline, experience: item.experience, liftHours: item.liftHours, equipment: item.equipment, clothing: item.clothing, helmet: item.helmet, inquiry: item.inquiry,
  name: item.name, phone: item.phone, email: item.email ?? '', status, adminNote: item.adminNote,
  progress: item.progress ?? '', age: item.age ?? '', neededEquipment: item.neededEquipment ?? '',
  liftAmount: item.liftAmount ?? 0, equipmentAmount: item.equipmentAmount ?? 0, clothingAmount: item.clothingAmount ?? 0, discountAmount: item.discountAmount ?? 0,
  instructorFee: item.instructorFee ?? null, deposit: item.deposit ?? 0, balance: item.balance ?? 0,
})

/** The four status badges; clicking one saves that status for the reservation right away. */
function StatusSwitch({ item, run }: { item: StaffReservation; run: Run }) {
  async function change(status: ReservationStatus) {
    if (status === item.status) return
    if (status === 'cancelled' && !window.confirm('이 예약을 취소 처리할까요?')) return
    await run(() => updateReservation(editOf(item, status)))
  }
  return <div className="ad-statusbar" role="group" aria-label="예약 상태 변경">
    {reservationStatuses.map(key => <button key={key} type="button" className={`ad-status ${key}`} aria-pressed={item.status === key} title={`${statusLabels[key]}(으)로 변경`} onClick={() => void change(key)}>{statusLabels[key]}</button>)}
  </div>
}

function ReservationDetail({ item, ctx }: { item: StaffReservation; ctx: ListContext }) {
  return <article className={`ad-item ad-detail ${item.status}`}>
    <header>
      {ctx.isAdmin ? <StatusSwitch item={item} run={ctx.run} /> : <span className={`ad-status ${item.status}`}>{statusLabels[item.status]}</span>}
      <b>{formatDate(item.date)} {item.startTime}–{endTime(item.startTime, item.hours)}</b>
    </header>
    {ctx.isAdmin
      // The form below already shows every field, so only the contact line is repeated here.
      ? <p className="ad-who"><a href={`tel:${item.phone}`}>{formatPhone(item.phone)}</a>{item.email && <> · <a href={`mailto:${item.email}`}>{item.email}</a></>}{item.staffName && <> · 담당 <b>{item.staffName}</b> (전달 {item.deliveredAt?.slice(0, 16)})</>}</p>
      : <ReservationInfo item={item} isAdmin={false} />}
    {ctx.isAdmin && <Editor key={item.id} item={item} instructors={ctx.instructors} all={ctx.all} holidayCalendar={ctx.holidayCalendar} run={ctx.run} />}
  </article>
}

function useWideScreen() {
  return useSyncExternalStore(
    onChange => {
      const query = window.matchMedia('(min-width: 1024px)')
      query.addEventListener('change', onChange)
      return () => query.removeEventListener('change', onChange)
    },
    () => window.matchMedia('(min-width: 1024px)').matches,
  )
}

function monthLabel(month: string) {
  const [year, mon] = month.split('-')
  return `${year}년 ${Number(mon)}월`
}

const weekdays = ['일', '월', '화', '수', '목', '금', '토']

function CalendarView({ reservations, ctx }: { reservations: StaffReservation[]; ctx: ListContext }) {
  const today = localDate()
  const start = today < SEASON_START ? SEASON_START : today > SEASON_END ? SEASON_END : today
  const [month, setMonth] = useState(start.slice(0, 7))
  const [selected, setSelected] = useState<string | null>(today >= SEASON_START && today <= SEASON_END ? today : null)

  const byDate = useMemo(() => {
    const map = new Map<string, StaffReservation[]>()
    for (const item of reservations) map.set(item.date, [...(map.get(item.date) ?? []), item])
    for (const items of map.values()) items.sort((a, b) => a.startTime.localeCompare(b.startTime))
    return map
  }, [reservations])

  const [year, mon] = month.split('-').map(Number)
  const lead = new Date(year, mon - 1, 1).getDay()
  const dayCount = new Date(year, mon, 0).getDate()
  const cells = [...Array<null>(lead).fill(null), ...Array.from({ length: dayCount }, (_, index) => index + 1)]
  const move = (step: number) => setMonth(localDate(new Date(year, mon - 1 + step, 1)).slice(0, 7))
  const dayItems = selected ? byDate.get(selected) ?? [] : []
  const activeOf = (items: StaffReservation[] | undefined) => (items ?? []).filter(item => item.status !== 'cancelled')

  return <div className="ad-calwrap">
    <div className="ad-calnav">
      <button type="button" className="ad-btn small" disabled={month <= SEASON_START.slice(0, 7)} onClick={() => move(-1)} aria-label="이전 달">‹</button>
      <b>{monthLabel(month)}</b>
      <button type="button" className="ad-btn small" disabled={month >= SEASON_END.slice(0, 7)} onClick={() => move(1)} aria-label="다음 달">›</button>
    </div>
    <div className="ad-cal" role="grid" aria-label={`${monthLabel(month)} 강습 일정`}>
      {weekdays.map((day, index) => <span key={day} className={`ad-wd${index === 0 ? ' sun' : ''}`}>{day}</span>)}
      {cells.map((day, index) => {
        if (day === null) return <span key={`blank-${index}`} className="ad-cell blank" />
        const date = `${month}-${String(day).padStart(2, '0')}`
        const active = activeOf(byDate.get(date))
        const people = active.reduce((sum, item) => sum + item.students, 0)
        return <button key={date} type="button" aria-pressed={selected === date} className={`ad-cell${date === today ? ' today' : ''}${active.length ? ' has' : ''}`} onClick={() => { setSelected(date); const first = byDate.get(date)?.[0]; if (first) ctx.onSelect(first.id) }}>
          <span className="ad-day">{day}</span>
          {active.length > 0 && <span className="ad-dots"><b>{active.length}건</b><small>{people}명</small></span>}
        </button>
      })}
    </div>
    {selected && <div className="ad-daylist">
      <h2>{formatDate(selected)} <small>{activeOf(byDate.get(selected)).length}건 · 수강생 {activeOf(byDate.get(selected)).reduce((sum, item) => sum + item.students, 0)}명</small></h2>
      {dayItems.length === 0
        ? <p className="ad-empty">이 날은 예약이 없습니다.</p>
        : <div className="ad-list">{dayItems.map(item => <ReservationItem key={item.id} item={item} ctx={ctx} />)}</div>}
    </div>}
  </div>
}

function ReservationsPanel({ state, isAdmin, run, initialId }: { state: AdminState; isAdmin: boolean; run: Run; initialId?: string | null }) {
  const [view, setView] = useState<'list' | 'calendar'>('list')
  const [status, setStatus] = useState<ReservationStatus | ''>('')
  const [handler, setHandler] = useState('')
  const [query, setQuery] = useState('')
  const [upcomingOnly, setUpcomingOnly] = useState(true)
  const instructors = useMemo(() => state.staffList.filter(account => account.role === 'instructor'), [state.staffList])
  const today = localDate()

  const matching = state.reservations.filter(item => {
    if (status && item.status !== status) return false
    if (handler === 'none' ? item.staffId != null : handler !== '' && String(item.staffId) !== handler) return false
    const needle = query.trim().toLowerCase()
    return !needle || [item.name, item.phone, item.email ?? '', item.adminNote, item.inquiry].some(text => text.toLowerCase().includes(needle))
  })
  const visible = upcomingOnly ? matching.filter(item => item.date >= today) : matching
  const counts = reservationStatuses.map(key => [key, state.reservations.filter(item => item.status === key).length] as const)

  const split = useWideScreen()
  const [selectedId, setSelectedId] = useState<string | null>(initialId ?? null)
  const selected = state.reservations.find(item => item.id === selectedId) ?? (view === 'list' ? visible[0] : undefined)
  const holidayCalendar = { ...officialHolidays }
  for (const holiday of state.settings?.customHolidays ?? []) holidayCalendar[holiday.date] = holiday.name
  const ctx: ListContext = { isAdmin, instructors, all: state.reservations, holidayCalendar, run, split, selectedId: selected?.id ?? null, onSelect: setSelectedId }

  const body = view === 'calendar'
    ? <CalendarView reservations={matching} ctx={ctx} />
    : visible.length === 0
      ? <p className="ad-empty">{isAdmin ? '조건에 맞는 예약이 없습니다.' : '전달받은 예약이 없습니다.'}</p>
      : <div className="ad-list">{visible.map(item => <ReservationItem key={item.id} item={item} ctx={ctx} />)}</div>

  return <section>
    <div className="ad-toolbar">
      <div className="ad-toolbar-left">
        <div className="ad-viewtabs" role="tablist" aria-label="보기 방식">
          <button type="button" role="tab" aria-selected={view === 'list'} onClick={() => setView('list')}>목록</button>
          <button type="button" role="tab" aria-selected={view === 'calendar'} onClick={() => setView('calendar')}>달력</button>
        </div>
        <div className="ad-counts" role="group" aria-label="상태별 보기">{counts.map(([key, count]) => <button key={key} type="button" className={`ad-status ${key}`} aria-pressed={status === key} title={status === key ? '필터 해제' : `${statusLabels[key]}만 보기`} onClick={() => setStatus(current => current === key ? '' : key)}>{statusLabels[key]} {count}</button>)}</div>
      </div>
      <div className="ad-toolbar-right">
        {isAdmin && <Form.Select size="sm" aria-label="담당 강사" value={handler} onChange={event => setHandler(event.target.value)}><option value="">강사 전체</option><option value="none">미전달</option>{instructors.map(account => <option key={account.id} value={account.id}>{account.displayName}</option>)}</Form.Select>}
        <Form.Control size="sm" type="search" aria-label="검색" value={query} onChange={event => setQuery(event.target.value)} placeholder="이름 · 전화 · 이메일 · 문의 · 추가 내용" />
        {view === 'list' && <Form.Check className="ad-check" id="upcoming-only" type="checkbox" label="지난 날짜 숨기기" checked={upcomingOnly} onChange={event => setUpcomingOnly(event.target.checked)} />}
      </div>
    </div>
    {split
      ? <div className="ad-split">
        <div className="ad-split-list">{body}</div>
        <aside className="ad-split-detail" aria-label="예약 상세">
          {selected ? <ReservationDetail item={selected} ctx={ctx} /> : <p className="ad-empty">왼쪽에서 예약을 선택해 주세요.</p>}
        </aside>
      </div>
      : body}
  </section>
}

const addDays = (date: string, days: number) => {
  const day = new Date(`${date}T12:00:00`)
  day.setDate(day.getDate() + days)
  return localDate(day)
}

/** Week view of the reservations handed to each instructor (plus the ones not handed over yet). */
function SchedulePanel({ state, onOpen }: { state: AdminState; onOpen: (id: string) => void }) {
  const today = localDate()
  const clamp = (date: string) => date < SEASON_START ? SEASON_START : date > SEASON_END ? SEASON_END : date
  const [anchor, setAnchor] = useState(clamp(today))
  const [who, setWho] = useState('')
  const days = weekOf(anchor)
  const instructors = state.staffList.filter(account => account.role === 'instructor')
  const inWeek = state.reservations.filter(item => item.status !== 'cancelled' && item.date >= days[0] && item.date <= days[6])

  const rows = [
    ...instructors
      .filter(account => account.active || inWeek.some(item => item.staffId === account.id))
      .map(account => ({ key: String(account.id), label: account.displayName, note: account.active ? '' : '사용 중지', items: inWeek.filter(item => item.staffId === account.id) })),
    { key: 'none', label: '미전달', note: '강사 미지정', items: inWeek.filter(item => item.staffId == null) },
  ].filter(row => !who || row.key === who)
  const people = (items: StaffReservation[]) => items.reduce((sum, item) => sum + item.students, 0)

  return <section className="ad-sch">
    <div className="ad-toolbar">
      <div className="ad-toolbar-left">
        <div className="ad-weeknav">
          <button type="button" className="ad-btn small" disabled={days[0] <= weekOf(SEASON_START)[0]} onClick={() => setAnchor(addDays(days[0], -7))} aria-label="이전 주">‹</button>
          <b>{days[0].slice(5).replace('-', '/')} ~ {days[6].slice(5).replace('-', '/')}</b>
          <button type="button" className="ad-btn small" disabled={days[0] >= weekOf(SEASON_END)[0]} onClick={() => setAnchor(addDays(days[0], 7))} aria-label="다음 주">›</button>
          <button type="button" className="ad-btn small" onClick={() => setAnchor(clamp(today))}>이번 주</button>
        </div>
        <span className="ad-muted">이 주 {inWeek.length}건 · 수강생 {people(inWeek)}명 · 미전달 {inWeek.filter(item => item.staffId == null).length}건</span>
      </div>
      <div className="ad-toolbar-right">
        <Form.Select size="sm" aria-label="강사" value={who} onChange={event => setWho(event.target.value)}>
          <option value="">전체 강사</option>
          {instructors.map(account => <option key={account.id} value={account.id}>{account.displayName}</option>)}
          <option value="none">미전달</option>
        </Form.Select>
      </div>
    </div>
    <div className="ad-sch-scroll">
      <div className="ad-sch-grid" role="table" aria-label="강사별 주간 스케줄">
        <div className="ad-sch-row ad-sch-head" role="row">
          <span role="columnheader">강사</span>
          {days.map((day, index) => <span key={day} role="columnheader" className={`ad-sch-day${day === today ? ' today' : ''}${index === 0 ? ' sun' : ''}`}>{weekdayNames[index]} <b>{Number(day.slice(8))}</b></span>)}
        </div>
        {rows.length === 0 && <p className="ad-empty">강사 계정이 없습니다. "강사 계정"에서 먼저 만들어 주세요.</p>}
        {rows.map(row => <div key={row.key} className={`ad-sch-row${row.key === 'none' ? ' none' : ''}`} role="row">
          <span className="ad-sch-name" role="rowheader"><b>{row.label}</b><small>{row.note || `${row.items.length}건 · ${people(row.items)}명`}</small></span>
          {days.map(day => {
            const items = row.items.filter(item => item.date === day).sort((a, b) => a.startTime.localeCompare(b.startTime))
            return <span key={day} role="cell" className={`ad-sch-cell${day === today ? ' today' : ''}${day < today ? ' past' : ''}`}>
              {items.map(item => {
                const clash = row.key !== 'none' && items.some(other => other !== item && overlaps(item.startTime, item.hours, other))
                return <button key={item.id} type="button" className={`ad-chip ${item.status}${clash ? ' clash' : ''}`} onClick={() => onOpen(item.id)} title={`${item.name} · ${formatPhone(item.phone)}${clash ? ' (시간 겹침)' : ''}`}>
                  <b>{shortTime(item.startTime)}–{shortTime(endTime(item.startTime, item.hours))}</b>
                  <span>{item.name} · {item.students}명</span>
                </button>
              })}
            </span>
          })}
        </div>)}
      </div>
    </div>
    <p className="ad-muted ad-sch-hint">칩을 누르면 예약 화면에서 해당 예약이 열립니다. 빨간 칩은 같은 강사의 시간이 겹치는 예약입니다.</p>
  </section>
}

function InstructorRow({ account, count, run }: { account: StaffAccount; count: number; run: Run }) {
  const [password, setPassword] = useState('')
  const [name, setName] = useState(account.displayName)
  return <li className={`ad-staff${account.active ? '' : ' off'}`}>
    <div className="ad-staff-main">
      <b>{account.username}</b>
      <Form.Control size="sm" aria-label={`${account.username} 이름`} value={name} onChange={event => setName(event.target.value)} maxLength={30} />
      <span className="ad-muted">전달된 예약 {count}건{account.active ? '' : ' · 사용 중지'}</span>
    </div>
    <div className="ad-staff-actions">
      <button type="button" className="ad-btn small" disabled={name.trim() === account.displayName || !name.trim()} onClick={() => void run(() => updateInstructor(account.id, { displayName: name.trim() }))}>이름 저장</button>
      <Form.Control size="sm" type="password" aria-label={`${account.username} 새 비밀번호`} placeholder="새 비밀번호" value={password} onChange={event => setPassword(event.target.value)} autoComplete="new-password" />
      <button type="button" className="ad-btn small" disabled={password.length < 8} onClick={async () => { if (await run(() => updateInstructor(account.id, { password }))) setPassword('') }}>비밀번호 변경</button>
      <button type="button" className={`ad-btn small${account.active ? '' : ' accent'}`} onClick={() => void run(() => updateInstructor(account.id, { active: !account.active }))}>{account.active ? '사용 중지' : '다시 사용'}</button>
    </div>
  </li>
}

function StaffPanel({ state, run }: { state: AdminState; run: Run }) {
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const instructors = state.staffList.filter(account => account.role === 'instructor')

  async function create(event: FormEvent) {
    event.preventDefault()
    if (await run(() => createInstructor({ username: username.trim(), displayName: displayName.trim(), password }))) {
      setUsername(''); setDisplayName(''); setPassword('')
    }
  }

  return <section>
    <form className="ad-create" onSubmit={create}>
      <h2>강사 계정 만들기</h2>
      <div className="ad-grid">
        <Field label="아이디"><Form.Control value={username} onChange={event => setUsername(event.target.value)} autoCapitalize="none" autoComplete="off" placeholder="coach.kim" required /></Field>
        <Field label="이름"><Form.Control value={displayName} onChange={event => setDisplayName(event.target.value)} maxLength={30} required /></Field>
        <Field label="비밀번호"><Form.Control type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="new-password" placeholder="8자 이상" required /></Field>
      </div>
      <button className="ad-btn primary">계정 만들기</button>
    </form>
    <h2>강사 계정</h2>
    {instructors.length === 0
      ? <p className="ad-empty">아직 강사 계정이 없습니다.</p>
      : <ul className="ad-stafflist">{instructors.map(account => <InstructorRow key={account.id} account={account} count={state.reservations.filter(item => item.staffId === account.id && item.status !== 'cancelled').length} run={run} />)}</ul>}
  </section>
}

const appsScript = `const TOKEN = '여기에 시트 비밀 키를 입력'

function doPost(e) {
  const data = JSON.parse(e.postData.contents)
  if (data.token !== TOKEN) return reply({ ok: false, error: '비밀 키가 일치하지 않습니다' })
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0]
  if (sheet.getLastRow() === 0) sheet.appendRow(data.headers)
  sheet.appendRow(data.values)
  return reply({ ok: true })
}

function reply(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON)
}`

function NotifyPanel({ settings, run }: { settings: NotifySettings; run: Run }) {
  const [emailEnabled, setEmailEnabled] = useState(settings.emailEnabled)
  const [emailTo, setEmailTo] = useState(settings.emailTo)
  const [smtpHost, setSmtpHost] = useState(settings.smtpHost)
  const [smtpPort, setSmtpPort] = useState(String(settings.smtpPort))
  const [smtpSecure, setSmtpSecure] = useState<SmtpSecure>(settings.smtpSecure)
  const [smtpUser, setSmtpUser] = useState(settings.smtpUser)
  const [smtpPassword, setSmtpPassword] = useState('')
  const [sheetEnabled, setSheetEnabled] = useState(settings.sheetEnabled)
  const [sheetUrl, setSheetUrl] = useState(settings.sheetUrl)
  const [sheetSecret, setSheetSecret] = useState('')
  const [customHolidays, setCustomHolidays] = useState(settings.customHolidays)
  const [holidayDate, setHolidayDate] = useState('')
  const [holidayName, setHolidayName] = useState('')
  const [holidayError, setHolidayError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setEmailEnabled(settings.emailEnabled); setEmailTo(settings.emailTo)
    setSmtpHost(settings.smtpHost); setSmtpPort(String(settings.smtpPort)); setSmtpSecure(settings.smtpSecure); setSmtpUser(settings.smtpUser)
    setSheetEnabled(settings.sheetEnabled); setSheetUrl(settings.sheetUrl)
    setCustomHolidays(settings.customHolidays)
  }, [settings.emailEnabled, settings.emailTo, settings.smtpHost, settings.smtpPort, settings.smtpSecure, settings.smtpUser, settings.sheetEnabled, settings.sheetUrl, settings.customHolidays])

  const sortHolidays = (items: CustomHoliday[]) => [...items].sort((a, b) => a.date.localeCompare(b.date))
  const dirty = emailEnabled !== settings.emailEnabled || emailTo.trim() !== settings.emailTo
    || smtpHost.trim() !== settings.smtpHost || smtpPort.trim() !== String(settings.smtpPort) || smtpSecure !== settings.smtpSecure || smtpUser.trim() !== settings.smtpUser || smtpPassword !== ''
    || sheetEnabled !== settings.sheetEnabled || sheetUrl.trim() !== settings.sheetUrl || sheetSecret !== ''
    || JSON.stringify(sortHolidays(customHolidays)) !== JSON.stringify(sortHolidays(settings.customHolidays))

  function addHoliday() {
    const name = holidayName.trim()
    setHolidayError('')
    if (!holidayDate || !name) {
      setHolidayError('공휴일 날짜와 이름을 입력해 주세요.')
      return
    }
    if (customHolidays.some(holiday => holiday.date === holidayDate)) {
      setHolidayError('이미 추가한 날짜입니다.')
      return
    }
    setCustomHolidays(sortHolidays([...customHolidays, { date: holidayDate, name }]))
    setHolidayDate('')
    setHolidayName('')
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    setMessage('')
    setBusy(true)
    const saved = await run(() => saveNotifySettings({ emailEnabled, emailTo, smtpHost, smtpPort: Number(smtpPort), smtpSecure, smtpUser, smtpPassword, sheetEnabled, sheetUrl, sheetSecret, customHolidays }))
    setBusy(false)
    if (saved) { setSheetSecret(''); setSmtpPassword(''); setMessage('저장했습니다.') }
  }

  async function test() {
    setMessage('')
    setBusy(true)
    const sent = await run(sendTestNotification)
    setBusy(false)
    if (sent) setMessage('테스트를 보냈습니다. 아래 "최근 발송 결과"를 확인해 주세요.')
  }

  const last = (text: string) => text
    ? <p className={`ad-last${text.includes('실패') ? ' fail' : ''}`}>최근 발송 결과: {text}</p>
    : <p className="ad-last">아직 발송 기록이 없습니다.</p>

  return <form className="ad-notify" onSubmit={save}>
    <p className="ad-muted">새 견적 신청이 들어오면 아래에서 켠 방법으로 내용을 전달합니다. 전달에 실패해도 고객의 신청은 그대로 접수됩니다.</p>
    <fieldset>
      <legend>추가 공휴일</legend>
      <p className="ad-muted">26/27 시즌 날짜를 추가하면 해당 날짜를 공휴일로 표시하고 강습비에 주말·공휴일 추가 요금을 적용합니다. 아래 목록은 "설정 저장"을 눌러야 반영됩니다.</p>
      <div className="ad-grid">
        <Field label="날짜"><Form.Control type="date" min={SEASON_START} max={SEASON_END} value={holidayDate} onChange={event => setHolidayDate(event.target.value)} /></Field>
        <Field label="공휴일 이름"><Form.Control value={holidayName} onChange={event => setHolidayName(event.target.value)} maxLength={40} placeholder="예: 임시공휴일" /></Field>
        <button type="button" className="ad-btn small" onClick={addHoliday}>추가</button>
      </div>
      {holidayError && <p role="alert" className="ad-error">{holidayError}</p>}
      {customHolidays.length > 0
        ? <ul className="ad-holiday-list">{customHolidays.map(holiday => <li key={holiday.date}>
          <span>{holiday.date} · {holiday.name}</span>
          <button type="button" className="ad-btn small" onClick={() => setCustomHolidays(current => current.filter(item => item.date !== holiday.date))}>삭제</button>
        </li>)}</ul>
        : <p className="ad-muted">추가한 공휴일이 없습니다.</p>}
    </fieldset>
    <fieldset>
      <legend>메일로 받기</legend>
      <Form.Check id="email-enabled" type="switch" label="새 신청을 메일로 보내기" checked={emailEnabled} onChange={event => setEmailEnabled(event.target.checked)} />
      <Field label="받는 메일 주소" hint="여러 개는 쉼표로 구분 · 최대 5개"><Form.Control value={emailTo} onChange={event => setEmailTo(event.target.value)} placeholder="owner@example.com, staff@example.com" maxLength={400} autoComplete="off" /></Field>
      <p className="ad-muted">받은 메일의 "답장"은 견적을 신청한 사람의 이메일 주소로 바로 연결됩니다. 보내는 주소는 SMTP 계정(없으면 사이트 도메인의 no-reply)이며, 테스트 메일은 받는 메일 주소로 발송됩니다.</p>
      <h3 className="ad-sub">SMTP 서버 <small>비워 두면 호스팅 기본 메일 기능(mail())으로 보냅니다</small></h3>
      <div className="ad-grid">
        <Field label="SMTP 서버"><Form.Control value={smtpHost} onChange={event => setSmtpHost(event.target.value)} placeholder="smtp.gmail.com" maxLength={253} autoComplete="off" /></Field>
        <Field label="포트"><Form.Control value={smtpPort} onChange={event => setSmtpPort(event.target.value.replace(/\D/g, ''))} inputMode="numeric" maxLength={5} /></Field>
        <Field label="암호화">
          <Form.Select value={smtpSecure} onChange={event => { const next = event.target.value as SmtpSecure; setSmtpSecure(next); setSmtpPort(next === 'tls' ? '587' : next === 'ssl' ? '465' : '25') }}>
            <option value="ssl">SSL (465)</option>
            <option value="tls">STARTTLS (587)</option>
            <option value="none">없음 (localhost만)</option>
          </Form.Select>
        </Field>
        <Field label="SMTP 계정"><Form.Control value={smtpUser} onChange={event => setSmtpUser(event.target.value)} placeholder="you@gmail.com" maxLength={254} autoComplete="off" /></Field>
        <Field label="SMTP 비밀번호" hint={settings.smtpPasswordSet ? '저장되어 있습니다 · 바꿀 때만 입력' : undefined}><Form.Control type="password" value={smtpPassword} onChange={event => setSmtpPassword(event.target.value)} maxLength={200} autoComplete="new-password" /></Field>
      </div>
      <details>
        <summary>Gmail로 보내는 방법</summary>
        <ol>
          <li>보내는 용도로 쓸 Gmail 계정에서 <b>2단계 인증</b>을 켭니다.</li>
          <li>Google 계정 → 보안 → <b>앱 비밀번호</b>에서 16자리 비밀번호를 만듭니다. 평소 로그인 비밀번호는 사용할 수 없습니다.</li>
          <li>SMTP 서버 <b>smtp.gmail.com</b>, 암호화 <b>SSL (465)</b>(또는 STARTTLS 587), 계정 <b>Gmail 전체 주소</b>, 비밀번호 <b>앱 비밀번호</b>를 입력합니다.</li>
          <li>저장한 뒤 "테스트 보내기"로 확인합니다.</li>
        </ol>
      </details>
      {last(settings.emailLast)}
    </fieldset>
    <fieldset>
      <legend>구글 시트에 추가하기</legend>
      <Form.Check id="sheet-enabled" type="switch" label="새 신청을 구글 시트에 한 줄씩 추가" checked={sheetEnabled} onChange={event => setSheetEnabled(event.target.checked)} />
      <Field label="Apps Script 웹 앱 URL" hint="https://script.google.com/macros/s/…/exec"><Form.Control value={sheetUrl} onChange={event => setSheetUrl(event.target.value)} placeholder="https://script.google.com/macros/s/.../exec" maxLength={500} autoComplete="off" /></Field>
      <Field label="시트 비밀 키" hint={settings.sheetSecretSet ? '저장되어 있습니다 · 바꿀 때만 입력' : '아래 스크립트의 TOKEN과 같은 값'}><Form.Control type="password" value={sheetSecret} onChange={event => setSheetSecret(event.target.value)} maxLength={100} autoComplete="new-password" /></Field>
      {last(settings.sheetLast)}
      <details>
        <summary>구글 시트 연결 방법</summary>
        <ol>
          <li>구글 시트를 만들고 <b>확장 프로그램 → Apps Script</b>를 엽니다.</li>
          <li>아래 코드를 붙여 넣고 TOKEN을 위의 "시트 비밀 키"와 같은 값으로 바꿉니다.</li>
          <li><b>배포 → 새 배포 → 웹 앱</b>에서 실행 계정은 "나", 액세스 권한은 "모든 사용자"로 배포합니다.</li>
          <li>배포 후 나오는 웹 앱 URL(…/exec)을 위 칸에 붙여 넣고 저장한 뒤 "테스트 보내기"를 눌러 시트에 줄이 추가되는지 확인합니다.</li>
        </ol>
        <pre className="ad-code">{appsScript}</pre>
      </details>
    </fieldset>
    {message && <p role="status" className="ad-ok">{message}</p>}
    <div className="ad-actions">
      <button className="ad-btn primary" disabled={busy || !dirty}>{busy ? '처리 중...' : '설정 저장'}</button>
      <button type="button" className="ad-btn" disabled={busy || dirty || (!settings.emailEnabled && !settings.sheetEnabled)} onClick={() => void test()}>테스트 보내기</button>
    </div>
    {dirty && <p className="ad-muted">저장하지 않은 변경이 있습니다. 테스트는 저장된 설정으로 보냅니다.</p>}
  </form>
}

function Dashboard({ state, staff, onState }: { state: AdminState; staff: StaffAccount; onState: (state: AdminState) => void }) {
  const isAdmin = staff.role === 'admin'
  const [tab, setTab] = useState<'reservations' | 'schedule' | 'staff' | 'notify'>('reservations')
  const [openId, setOpenId] = useState<string | null>(null)
  const [error, setError] = useState('')

  const run: Run = useCallback(async task => {
    try {
      onState(await task())
      setError('')
      return true
    } catch (cause) {
      setError(messageOf(cause))
      if (cause instanceof ApiError && cause.status === 401) onState(await fetchAdminState().catch(() => ({ staff: null, setupNeeded: false, reservations: [], staffList: [], settings: null })))
      return false
    }
  }, [onState])

  return <Shell title={isAdmin ? '관리자' : '강사'} nav={isAdmin
    ? <nav className="ad-tabs" aria-label="관리 메뉴">
      <button type="button" aria-current={tab === 'reservations'} onClick={() => { setOpenId(null); setTab('reservations') }}>예약 ({state.reservations.length})</button>
      <button type="button" aria-current={tab === 'schedule'} onClick={() => setTab('schedule')}>강사 스케줄</button>
      <button type="button" aria-current={tab === 'staff'} onClick={() => setTab('staff')}>강사 계정</button>
      <button type="button" aria-current={tab === 'notify'} onClick={() => setTab('notify')}>알림 설정</button>
    </nav>
    : <h1 className="ad-title">내게 전달된 예약</h1>} actions={<div className="ad-user">
    <span>{staff.displayName}<small>{isAdmin ? '관리자' : '강사'}</small></span>
    <details><summary>비밀번호 변경</summary><PasswordForm run={run} /></details>
    <button type="button" className="ad-btn small" onClick={() => void run(staffLogout)}>로그아웃</button>
  </div>}>
    {error && <p role="alert" className="ad-error">{error}</p>}
    {tab === 'staff' && isAdmin
      ? <StaffPanel state={state} run={run} />
      : tab === 'notify' && isAdmin && state.settings
        ? <NotifyPanel settings={state.settings} run={run} />
        : tab === 'schedule' && isAdmin
        ? <SchedulePanel state={state} onOpen={id => { setOpenId(id); setTab('reservations') }} />
        : <ReservationsPanel key={openId ?? 'all'} state={state} isAdmin={isAdmin} run={run} initialId={openId} />}
  </Shell>
}

export function AdminApp() {
  const [state, setState] = useState<AdminState | null>(null)
  const [loadError, setLoadError] = useState('')

  const load = useCallback(async () => {
    try {
      setState(await fetchAdminState())
      setLoadError('')
    } catch (cause) {
      setLoadError(messageOf(cause))
    }
  }, [])
  useEffect(() => { void load() }, [load])

  if (state === null) {
    return <Shell title="관리자"><p className="ad-empty">{loadError || '불러오는 중...'} {loadError && <button type="button" className="ad-btn small" onClick={() => void load()}>다시 시도</button>}</p></Shell>
  }
  if (state.staff === null) return state.setupNeeded ? <SetupForm onState={setState} /> : <LoginForm onState={setState} />
  return <Dashboard state={state} staff={state.staff} onState={setState} />
}
