import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { ApiError, cancelReservation as cancelRequest, clothingCounts, createReservation, endTime, equipmentCounts, fetchMyReservations, formatDate, formatPhone, isStartAllowed, lessonHours, lessonPrice, liftHourOptions, login, logout, minimumDate, money, SEASON_END, startTimes, statusLabels, studentCounts } from '../booking'
import type { ItemCount, LessonHours, LiftHours, Reservation, StartTime, StudentCount } from '../booking'
import './reservation.css'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const phonePattern = /^01[016789]\d{7,8}$/

function messageOf(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback
}

function Choice<T extends number>({ legend, hint, name, options, value, onChange, label }: {
  legend: string
  hint?: string
  name: string
  options: readonly T[]
  value: T | null
  onChange: (value: T) => void
  label: (value: T) => string
}) {
  return <fieldset className="rv-field">
    <legend>{legend}{hint && <small>{hint}</small>}</legend>
    <div className="rv-pills">{options.map(option => <label key={option} className="rv-pill">
      <input type="radio" name={name} checked={value === option} onChange={() => onChange(option)} />
      <span>{label(option)}</span>
    </label>)}</div>
  </fieldset>
}

function Notice({ children, tone = 'error' }: { children: ReactNode; tone?: 'error' | 'ok' }) {
  return <p role={tone === 'error' ? 'alert' : 'status'} className={`rv-notice ${tone}`}>{children}</p>
}

function ReservationCard({ item, cancelling, onCancel }: { item: Reservation; cancelling: boolean; onCancel: (id: string) => void }) {
  const [confirming, setConfirming] = useState(false)
  const canCancel = item.status === 'received' || item.status === 'confirmed'
  return <article className="rv-card">
    <header>
      <span className={`rv-status ${item.status}`}>{statusLabels[item.status]}</span>
      <b>{formatDate(item.date)} {item.startTime}–{endTime(item.startTime, item.hours)}</b>
    </header>
    <dl>
      <div><dt>수강생</dt><dd>{item.students}명 · {item.hours}시간</dd></div>
      <div><dt>리프트권</dt><dd>{item.liftHours}시간권</dd></div>
      <div><dt>장비 · 의류</dt><dd>장비 {item.equipment} · 의류 {item.clothing}</dd></div>
      <div><dt>예약자</dt><dd>{item.name} · {formatPhone(item.phone)}</dd></div>
      <div><dt>강습비</dt><dd>{money(item.lessonPrice)}원</dd></div>
    </dl>
    <footer>
      <span className="rv-id">#{item.id.slice(0, 8).toUpperCase()}</span>
      {canCancel && (confirming
        ? <span className="rv-confirm">취소할까요?
          <button type="button" className="rv-danger" disabled={cancelling} onClick={() => onCancel(item.id)}>{cancelling ? '취소 중...' : '취소 확인'}</button>
          <button type="button" className="rv-link" onClick={() => setConfirming(false)}>유지</button>
        </span>
        : <button type="button" className="rv-link" onClick={() => setConfirming(true)}>예약 취소</button>)}
    </footer>
  </article>
}

function MyLogin({ onSignedIn }: { onSignedIn: (email: string | null, reservations: Reservation[]) => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!emailPattern.test(email.trim()) || !password) { setError('예약할 때 입력한 이메일과 비밀번호를 입력해 주세요.'); return }
    setBusy(true)
    try {
      const mine = await login(email.trim(), password)
      setPassword('')
      setError('')
      onSignedIn(mine.email, mine.reservations)
    } catch (cause) {
      setError(messageOf(cause, '예약 내역을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'))
    } finally {
      setBusy(false)
    }
  }

  return <form onSubmit={submit} className="rv-login">
    <p>예약할 때 입력한 이메일과 비밀번호로 조회해 주세요.</p>
    <div className="rv-login-row">
      <label>이메일<input type="email" name="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={event => setEmail(event.target.value)} maxLength={254} required /></label>
      <label>비밀번호<input type="password" name="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} maxLength={72} required /></label>
      <button type="submit" className="btn btn-sky" disabled={busy}>{busy ? '조회 중...' : '내 예약 조회'}</button>
    </div>
    {error && <Notice>{error}</Notice>}
  </form>
}

export function BookingSection() {
  const [account, setAccount] = useState<string | null>(null)
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [cancelling, setCancelling] = useState(false)

  const [date, setDate] = useState(minimumDate())
  const [students, setStudents] = useState<StudentCount>(1)
  const [hours, setHours] = useState<LessonHours>(2)
  const [startTime, setStartTime] = useState<StartTime | null>(null)
  const [liftHours, setLiftHours] = useState<LiftHours | null>(null)
  const [equipment, setEquipment] = useState<ItemCount>(0)
  const [clothing, setClothing] = useState<ItemCount>(0)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordCheck, setPasswordCheck] = useState('')

  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState<Reservation | null>(null)
  const mineRef = useRef<HTMLDivElement>(null)

  const seasonOver = minimumDate() > SEASON_END
  const dateValid = !seasonOver && date >= minimumDate() && date <= SEASON_END && /^\d{4}-\d{2}-\d{2}$/.test(date)

  function showAccount(nextEmail: string | null, list: Reservation[]) {
    setAccount(nextEmail)
    setReservations(list)
    setListError('')
  }

  const refreshReservations = useCallback(async () => {
    try {
      const mine = await fetchMyReservations()
      setAccount(mine.email)
      setReservations(mine.reservations)
      setListError('')
    } catch (error) {
      setListError(messageOf(error, '예약 내역을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'))
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => { void refreshReservations() }, [refreshReservations])

  async function signOut() {
    try {
      await logout()
    } catch {
      // The local view is cleared regardless; the server session also expires on its own.
    }
    showAccount(null, [])
  }

  async function cancelReservation(id: string) {
    setCancelling(true)
    try {
      const mine = await cancelRequest(id)
      showAccount(mine.email, mine.reservations)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) showAccount(null, [])
      setListError(messageOf(error, '예약을 취소하지 못했습니다. 잠시 후 다시 시도해 주세요.'))
    } finally {
      setCancelling(false)
    }
  }

  function changeHours(next: LessonHours) {
    setHours(next)
    setStartTime(current => current !== null && isStartAllowed(current, next) ? current : null)
  }

  function validate() {
    if (!dateValid) return '수강 일자를 선택해 주세요.'
    if (startTime === null) return '강습 시작 시간을 선택해 주세요.'
    if (liftHours === null) return '리프트권 시간을 선택해 주세요.'
    if (!name.trim()) return '이름을 입력해 주세요.'
    if (!phonePattern.test(phone.replace(/\D/g, ''))) return '올바른 휴대폰 번호를 입력해 주세요.'
    if (account === null) {
      if (!emailPattern.test(email.trim())) return '올바른 이메일 주소를 입력해 주세요.'
      if (password.length < 8 || new TextEncoder().encode(password).length > 72) return '비밀번호는 8자 이상 72바이트 이하로 입력해 주세요.'
      if (password !== passwordCheck) return '비밀번호 확인이 일치하지 않습니다.'
    }
    return ''
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const problem = validate()
    setFormError(problem)
    if (problem || startTime === null || liftHours === null) return
    setSubmitting(true)
    try {
      const result = await createReservation({
        date, startTime, hours, students, liftHours, equipment, clothing, name: name.trim(), phone: phone.replace(/\D/g, ''),
        ...(account === null ? { email: email.trim(), password } : {}),
      })
      setDone(result.reservation)
      setPassword('')
      setPasswordCheck('')
      setStartTime(null)
      await refreshReservations()
    } catch (error) {
      setFormError(messageOf(error, '예약을 접수하지 못했습니다. 잠시 후 다시 시도해 주세요.'))
      if (error instanceof ApiError && error.status === 401 && account !== null) showAccount(null, [])
    } finally {
      setSubmitting(false)
    }
  }

  const price = lessonPrice(students, hours)

  return <>
    <p className="rv-lead">날짜와 시간을 고르면 바로 접수됩니다. 접수 후 상담 문자로 최종 견적을 안내해 드리며, 예약금 입금 후 예약이 확정됩니다.</p>

    {done && <div className="rv-done" role="status">
      <h3>예약이 접수되었습니다</h3>
      <p>{formatDate(done.date)} {done.startTime}–{endTime(done.startTime, done.hours)} · {done.students}명 · {done.hours}시간 · 리프트권 {done.liftHours}시간 · 장비 {done.equipment} · 의류 {done.clothing}</p>
      <p>아래 ‘내 예약 확인’에서 이메일과 비밀번호로 언제든 다시 확인할 수 있습니다.</p>
      <button type="button" className="rv-link" onClick={() => { setDone(null); mineRef.current?.scrollIntoView({ behavior: 'smooth' }) }}>내 예약 보기</button>
    </div>}

    <form className="rv-layout" onSubmit={submit} noValidate>
      <div className="rv-form">
        <section className="rv-group">
          <h3><span>1</span>수강 일자</h3>
          <label className="rv-field">
            <span className="rv-label">수강 일자<small>26/27 시즌 · 3월 31일까지</small></span>
            <input type="date" value={date} min={minimumDate()} max={SEASON_END} disabled={seasonOver} onChange={event => setDate(event.target.value)} required />
          </label>
          {seasonOver && <Notice>26/27 시즌 예약이 종료되었습니다.</Notice>}
        </section>

        <section className="rv-group">
          <h3><span>2</span>수강생 · 강습 시간</h3>
          <Choice legend="수강생" hint="강사 1명이 최대 3명까지" name="students" options={studentCounts} value={students} onChange={setStudents} label={count => `${count}명`} />
          <Choice legend="강습 시간" hint="3시간 이상은 13시 이후 시작" name="hours" options={lessonHours} value={hours} onChange={changeHours} label={count => `${count}시간`} />
        </section>

        <section className="rv-group">
          <h3><span>3</span>강습 시간표</h3>
          <fieldset className="rv-field">
            <legend>시작 시간<small>시간을 고르면 종료 시간이 함께 표시됩니다</small></legend>
            <div className="rv-times">{startTimes.map(time => {
              const allowed = isStartAllowed(time, hours)
              return <label key={time} className={`rv-time${time === '18:30' ? ' night' : ''}`}>
                <input type="radio" name="startTime" checked={startTime === time} disabled={!allowed} onChange={() => setStartTime(time)} />
                <span><b>{time}{time === '18:30' && <em>야간</em>}</b><i>~ {endTime(time, hours)}</i>{!allowed && <small>13시 이후</small>}</span>
              </label>
            })}</div>
          </fieldset>
        </section>

        <section className="rv-group">
          <h3><span>4</span>리프트권 · 장비 · 의류</h3>
          <Choice legend="리프트권 구매" hint="별도 요금 · 상담 후 안내" name="lift" options={liftHourOptions} value={liftHours} onChange={setLiftHours} label={count => `${count}시간권`} />
          <Choice legend="장비" hint="필요한 수량" name="equipment" options={equipmentCounts} value={equipment} onChange={setEquipment} label={count => count === 0 ? '필요 없음' : `${count}개`} />
          <Choice legend="의류" hint="필요한 수량" name="clothing" options={clothingCounts} value={clothing} onChange={setClothing} label={count => count === 0 ? '필요 없음' : `${count}개`} />
        </section>

        <section className="rv-group">
          <h3><span>5</span>예약자 정보</h3>
          <div className="rv-inputs">
            <label className="rv-field"><span className="rv-label">이름</span><input type="text" name="name" autoComplete="name" value={name} onChange={event => setName(event.target.value)} maxLength={30} required /></label>
            <label className="rv-field"><span className="rv-label">전화번호</span><input type="tel" name="phone" autoComplete="tel" inputMode="tel" placeholder="010-1234-5678" value={phone} onChange={event => setPhone(event.target.value)} maxLength={13} required /></label>
            {account === null
              ? <>
                <label className="rv-field"><span className="rv-label">이메일</span><input type="email" name="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={event => setEmail(event.target.value)} maxLength={254} required /></label>
                <label className="rv-field"><span className="rv-label">비밀번호<small>예약 확인용 · 8자 이상</small></span><input type="password" name="new-password" autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} maxLength={72} required /></label>
                <label className="rv-field"><span className="rv-label">비밀번호 확인</span><input type="password" name="password-check" autoComplete="new-password" value={passwordCheck} onChange={event => setPasswordCheck(event.target.value)} maxLength={72} required /></label>
              </>
              : <p className="rv-signed">{account} 계정으로 예약합니다. <button type="button" className="rv-link" onClick={signOut}>다른 이메일로 예약</button></p>}
          </div>
        </section>
      </div>

      <aside className="rv-summary" aria-label="예약 요약">
        <h3>예약 요약</h3>
        <dl>
          <div><dt>수강 일자</dt><dd>{dateValid ? formatDate(date) : '-'}</dd></div>
          <div><dt>수강생</dt><dd>{students}명</dd></div>
          <div><dt>강습 시간</dt><dd>{hours}시간</dd></div>
          <div><dt>시작 시간</dt><dd>{startTime ? `${startTime} – ${endTime(startTime, hours)}` : '선택 전'}</dd></div>
          <div><dt>리프트권</dt><dd>{liftHours ? `${liftHours}시간권` : '선택 전'}</dd></div>
          <div><dt>장비 · 의류</dt><dd>{equipment} · {clothing}</dd></div>
        </dl>
        <p className="rv-price"><span>강습비</span><b>{money(price)}<small>원</small></b></p>
        <p className="rv-fine">패찰·보험 포함 주중 기준 팀 가격입니다. 리프트권·장비·의류 요금은 접수 후 문자로 최종 견적과 함께 안내해 드립니다.</p>
        {formError && <Notice>{formError}</Notice>}
        <button type="submit" className="btn btn-call" disabled={submitting || seasonOver}>{submitting ? '접수 중...' : '예약 접수하기'}</button>
      </aside>
    </form>

    <div id="my-reservations" ref={mineRef} className="rv-mine">
      <div className="rv-mine-head">
        <h3>내 예약 확인{account && <span className="rv-count">{reservations.length}</span>}</h3>
        {account && <div className="rv-account"><span>{account}</span><button type="button" className="rv-link" onClick={signOut}>로그아웃</button></div>}
      </div>
      {listError && <Notice>{listError} <button type="button" className="rv-link" onClick={() => void refreshReservations()}>다시 불러오기</button></Notice>}
      {loading
        ? <p className="rv-muted">예약 내역을 확인하는 중...</p>
        : account === null
          ? <MyLogin onSignedIn={showAccount} />
          : reservations.length === 0
            ? <p className="rv-empty">아직 예약된 강습이 없습니다.</p>
            : <div className="rv-cards">{reservations.map(item => <ReservationCard key={item.id} item={item} cancelling={cancelling} onCancel={id => void cancelReservation(id)} />)}</div>}
    </div>
  </>
}
