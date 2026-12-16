import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { allowedStarts, ApiError, clothingCounts, dayKind, dayKindLabel, disciplines, endTime, equipmentCounts, experiences, fetchHolidayCalendar, formatDate, helmetCounts, holidays, INQUIRY_MAX, isStartAllowed, lessonHours, lessonPrices, liftHourOptions, minimumDate, money, NIGHT_START, SEASON_END, startTimes, studentCounts, submitQuote, surcharge, WEEKEND_SURCHARGE } from '../booking'
import type { Discipline, Experience, ItemCount, LessonHours, LiftHours, Reservation, StartTime, StudentCount } from '../booking'
import './reservation.css'

const phonePattern = /^01[016789]\d{7,8}$/
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function messageOf(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback
}

function Choice<T extends string | number>({ legend, hint, name, options, value, onChange, label }: {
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

const countLabel = (count: number) => count === 0 ? '필요 없음' : `${count}개`

export function BookingSection() {
  const [date, setDate] = useState(minimumDate())
  const [students, setStudents] = useState<StudentCount>(1)
  const [hours, setHours] = useState<LessonHours>(2)
  const [startTime, setStartTime] = useState<StartTime | null>(null)
  const [kids, setKids] = useState(false)
  const [adults, setAdults] = useState(false)
  const [discipline, setDiscipline] = useState<Discipline | null>(null)
  const [experience, setExperience] = useState<Experience | null>(null)
  const [liftHours, setLiftHours] = useState<LiftHours | null>(null)
  const [equipment, setEquipment] = useState<ItemCount>(0)
  const [clothing, setClothing] = useState<ItemCount>(0)
  const [helmet, setHelmet] = useState<ItemCount>(0)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [inquiry, setInquiry] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [privacyOpen, setPrivacyOpen] = useState(false)

  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState<Reservation | null>(null)
  const [holidayCalendar, setHolidayCalendar] = useState<Record<string, string> | null>(null)
  const [holidayLoadError, setHolidayLoadError] = useState('')
  const doneRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let active = true
    void fetchHolidayCalendar().then(calendar => {
      if (active) setHolidayCalendar(calendar)
    }).catch(error => {
      if (active) setHolidayLoadError(messageOf(error, '공휴일 정보를 불러오지 못했습니다. 다시 시도해 주세요.'))
    })
    return () => { active = false }
  }, [])

  const seasonOver = minimumDate() > SEASON_END
  const dateValid = !seasonOver && date >= minimumDate() && date <= SEASON_END && /^\d{4}-\d{2}-\d{2}$/.test(date)

  function changeHours(next: LessonHours) {
    setHours(next)
    setStartTime(current => current !== null && isStartAllowed(current, next) ? current : null)
  }

  function validate() {
    if (!dateValid) return '수강 일자를 선택해 주세요.'
    if (startTime === null) return '강습 시작 시간을 선택해 주세요.'
    if (!kids && !adults) return '강습생(유아/초등생, 중/고등/성인)을 선택해 주세요.'
    if (discipline === null) return '종목(스키강습·보드강습)을 선택해 주세요.'
    if (experience === null) return '경험(입문·초급·중상급)을 선택해 주세요.'
    if (liftHours === null) return '리프트권을 선택해 주세요. 필요 없으면 ‘필요 없음’을 선택해 주세요.'
    if (!name.trim()) return '이름을 입력해 주세요.'
    if (!phonePattern.test(phone.replace(/\D/g, ''))) return '올바른 휴대폰 번호를 입력해 주세요.'
    if (!emailPattern.test(email.trim())) return '올바른 이메일 주소를 입력해 주세요.'
    if (!agreed) return '개인정보 수집·이용에 동의해 주세요.'
    return ''
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const problem = validate()
    setFormError(problem)
    if (problem || startTime === null || liftHours === null || discipline === null || experience === null) return
    setSubmitting(true)
    try {
      const result = await submitQuote({
        date, startTime, hours, students, studentKids: kids, studentAdults: adults, discipline, experience, liftHours, equipment, clothing, helmet,
        inquiry: inquiry.trim(), name: name.trim(), phone: phone.replace(/\D/g, ''), email: email.trim(), privacyAgreed: true,
      })
      setDone(result)
      setStartTime(null)
      setInquiry('')
      setAgreed(false)
      setTimeout(() => doneRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0)
    } catch (error) {
      setFormError(messageOf(error, '견적 신청을 접수하지 못했습니다. 잠시 후 다시 시도해 주세요.'))
    } finally {
      setSubmitting(false)
    }
  }

  const basePrice = lessonPrices[students][hours]
  const activeHolidayCalendar = holidayCalendar ?? holidays
  const extra = dateValid ? surcharge(date, students, activeHolidayCalendar) : 0
  const kind = dateValid ? dayKind(date, activeHolidayCalendar) : 'weekday'

  return <>
    <p className="rv-lead">날짜와 강습 내용을 골라 보내 주시면, 확인 후 최종 견적을 적어 주신 연락처로 문자로 안내해 드립니다. 예약금 입금 후 예약이 확정됩니다.</p>

    {done && <div className="rv-done" role="status" ref={doneRef}>
      <h3>견적 신청이 접수되었습니다</h3>
      <p>{formatDate(done.date)} {done.startTime}–{endTime(done.startTime, done.hours)} · {done.students}명 · {done.hours}시간</p>
      <p>확인 후 {done.name}님의 연락처로 최종 견적을 문자로 안내해 드립니다.</p>
      <button type="button" className="rv-link" onClick={() => setDone(null)}>닫기</button>
    </div>}

    <form className="rv-layout" onSubmit={submit} noValidate>
      <div className="rv-form">
        <section className="rv-group">
          <h3><span>1</span>수강 일자</h3>
          <label className="rv-field">
            <span className="rv-label">수강 일자<small>26/27 시즌 · 3월 31일까지</small></span>
            <input type="date" value={date} min={minimumDate()} max={SEASON_END} disabled={seasonOver} onChange={event => setDate(event.target.value)} required />
          </label>
          {dateValid && <p className={`rv-daykind ${kind}`}>{formatDate(date)} · <b>{dayKindLabel(date, activeHolidayCalendar)}</b>{kind !== 'weekday' && <> · 1인당 {money(WEEKEND_SURCHARGE)}원이 추가됩니다</>}</p>}
          {holidayCalendar === null && <Notice>{holidayLoadError || '공휴일 정보를 불러오는 중입니다.'}</Notice>}
          {holidayCalendar === null && holidayLoadError && <button type="button" className="rv-link" onClick={() => {
            setHolidayLoadError('')
            void fetchHolidayCalendar().then(setHolidayCalendar).catch(error => setHolidayLoadError(messageOf(error, '공휴일 정보를 불러오지 못했습니다. 다시 시도해 주세요.')))
          }}>다시 시도</button>}
          {seasonOver && <Notice>26/27 시즌 견적 신청이 종료되었습니다.</Notice>}
        </section>

        <section className="rv-group">
          <h3><span>2</span>수강 인원 · 강습 시간</h3>
          <Choice legend="수강 인원" hint="강사 1명이 최대 3명까지" name="students" options={studentCounts} value={students} onChange={setStudents} label={count => `${count}명`} />
          <Choice legend="강습 시간" hint="시간에 따라 선택할 수 있는 시작 시간이 달라집니다" name="hours" options={lessonHours} value={hours} onChange={changeHours} label={count => `${count}시간`} />
        </section>

        <section className="rv-group">
          <h3><span>3</span>강습 시간표</h3>
          <fieldset className="rv-field">
            <legend>시작 시간<small>시간을 고르면 종료 시간이 함께 표시됩니다</small></legend>
            <div className="rv-times">{startTimes.map(time => {
              const allowed = allowedStarts[hours].includes(time)
              return <label key={time} className={`rv-time${time === NIGHT_START ? ' night' : ''}`}>
                <input type="radio" name="startTime" checked={startTime === time} disabled={!allowed} onChange={() => setStartTime(time)} />
                <span><b>{time}{time === NIGHT_START && <em>야간</em>}</b><i>~ {endTime(time, hours)}</i>{!allowed && <small>선택 불가</small>}</span>
              </label>
            })}</div>
            <p className="rv-hint">2시간: 모든 시간 · 3시간: 13:00, 18:30 · 4시간: 09:00, 11:00, 13:00, 15:00 (야간 불가) · 주간 슬로프는 17시에 마감합니다.</p>
          </fieldset>
        </section>

        <section className="rv-group">
          <h3><span>4</span>강습생 정보</h3>
          <fieldset className="rv-field">
            <legend>강습생<small>아이와 어른이 함께 배우시면 둘 다 선택해 주세요.</small></legend>
            <div className="rv-pills">
              <label className="rv-pill"><input type="checkbox" name="kids" checked={kids} onChange={event => setKids(event.target.checked)} /><span>유아/초등생</span></label>
              <label className="rv-pill"><input type="checkbox" name="adults" checked={adults} onChange={event => setAdults(event.target.checked)} /><span>중/고등/성인</span></label>
            </div>
          </fieldset>
          <Choice legend="종목" name="discipline" options={Object.keys(disciplines) as Discipline[]} value={discipline} onChange={setDiscipline} label={key => disciplines[key]} />
          <Choice legend="경험" name="experience" options={Object.keys(experiences) as Experience[]} value={experience} onChange={setExperience} label={key => experiences[key]} />
        </section>

        <section className="rv-group">
          <h3><span>5</span>리프트권 · 장비 · 의류 · 헬멧</h3>
          <Choice legend="리프트권" hint="별도 요금 · 확인 후 안내" name="lift" options={liftHourOptions} value={liftHours} onChange={setLiftHours} label={count => count === 0 ? '필요 없음' : `${count}시간권`} />
          <Choice legend="장비" hint="필요한 수량" name="equipment" options={equipmentCounts} value={equipment} onChange={setEquipment} label={countLabel} />
          <Choice legend="의류" hint="필요한 수량" name="clothing" options={clothingCounts} value={clothing} onChange={setClothing} label={countLabel} />
          <Choice legend="헬멧" hint="필요한 수량" name="helmet" options={helmetCounts} value={helmet} onChange={setHelmet} label={countLabel} />
        </section>

        <section className="rv-group">
          <h3><span>6</span>신청자 정보</h3>
          <div className="rv-inputs">
            <label className="rv-field"><span className="rv-label">이름</span><input type="text" name="name" autoComplete="name" value={name} onChange={event => setName(event.target.value)} maxLength={30} required /></label>
            <label className="rv-field"><span className="rv-label">연락처<small>견적을 문자로 보내 드립니다</small></span><input type="tel" name="phone" autoComplete="tel" inputMode="tel" placeholder="010-1234-5678" value={phone} onChange={event => setPhone(event.target.value)} maxLength={13} required /></label>
            <label className="rv-field"><span className="rv-label">이메일<small>견적 확인용</small></span><input type="email" name="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={event => setEmail(event.target.value)} maxLength={254} required /></label>
            <label className="rv-field rv-wide"><span className="rv-label">추가 문의사항<small>선택 · 자유롭게 적어 주세요</small></span><textarea name="inquiry" rows={4} value={inquiry} onChange={event => setInquiry(event.target.value)} maxLength={INQUIRY_MAX} /></label>
          </div>
          <div className="rv-consent">
            <div className="rv-consent-row">
              <label><input type="checkbox" name="privacy" checked={agreed} onChange={event => setAgreed(event.target.checked)} />개인정보 수집·이용에 동의합니다. (필수)</label>
              <button type="button" className="rv-link" aria-expanded={privacyOpen} aria-controls="privacy-detail" onClick={() => setPrivacyOpen(open => !open)}>{privacyOpen ? '접기' : '자세히 보기'}</button>
            </div>
            {privacyOpen && <ul id="privacy-detail" className="rv-privacy">
              <li>수집 항목: 이름, 연락처, 이메일</li>
              <li>이용 목적: 강습 견적 안내 및 예약 상담</li>
              <li>보관 기간: 상담 완료 후 1년 이내 파기</li>
              <li>동의하지 않으실 수 있으나, 이 경우 견적 신청이 어렵습니다.</li>
            </ul>}
          </div>
        </section>
      </div>

      <aside className="rv-summary" aria-label="견적 신청 요약">
        <h3>견적 신청 요약</h3>
        <dl>
          <div><dt>수강 일자</dt><dd>{dateValid ? `${formatDate(date)} (${dayKindLabel(date, activeHolidayCalendar)})` : '-'}</dd></div>
          <div><dt>수강 인원</dt><dd>{students}명</dd></div>
          <div><dt>강습 시간</dt><dd>{hours}시간</dd></div>
          <div><dt>시작 시간</dt><dd>{startTime ? `${startTime} – ${endTime(startTime, hours)}` : '선택 전'}</dd></div>
          <div><dt>강습생</dt><dd>{[kids && '유아/초등생', adults && '중/고등/성인'].filter(Boolean).join(', ') || '선택 전'}</dd></div>
          <div><dt>종목 · 경험</dt><dd>{discipline && experience ? `${disciplines[discipline]} · ${experiences[experience]}` : '선택 전'}</dd></div>
          <div><dt>리프트권</dt><dd>{liftHours === null ? '선택 전' : liftHours === 0 ? '필요 없음' : `${liftHours}시간권`}</dd></div>
          <div><dt>장비 · 의류 · 헬멧</dt><dd>{equipment} · {clothing} · {helmet}</dd></div>
        </dl>
        {extra > 0 && <dl className="rv-breakdown">
          <div><dt>주중 기준 강습비</dt><dd>{money(basePrice)}원</dd></div>
          <div><dt>{kind === 'holiday' ? '공휴일' : '주말'} 추가 ({students}명 × {money(WEEKEND_SURCHARGE)}원)</dt><dd>+{money(extra)}원</dd></div>
        </dl>}
        <p className="rv-price"><span>강습비</span><b>{money(basePrice + extra)}<small>원</small></b></p>
        <p className="rv-fine">패찰·보험 포함 팀 가격이며, 주말·공휴일은 1인당 {money(WEEKEND_SURCHARGE)}원이 추가됩니다. 리프트권·장비·의류·헬멧 요금은 확인 후 문자로 최종 견적과 함께 안내해 드립니다.</p>
        {formError && <Notice>{formError}</Notice>}
        <button type="submit" className="btn btn-call" disabled={submitting || seasonOver || !agreed || holidayCalendar === null}>{submitting ? '신청 중...' : '견적 신청하기'}</button>
      </aside>
    </form>
  </>
}
