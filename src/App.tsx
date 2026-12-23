import { useState } from 'react'
import { money } from './booking'
import { BookingSection } from './reservation/BookingSection'
import { contact, durations, faqs, flowSteps, intro, location, naverPlaceHref, priceCards, priceNotes, refundPolicy, sketches, smsHref, telHref, timetable, videoId } from './school'
import { useHydrated, useIsMobile } from './useIsMobile'

const quoteHref = '#/quote'

const navItems: readonly { href: string; label: string; quote?: boolean }[] = [
  { href: '#home', label: '홈' },
  { href: '#prices', label: '강습·요금' },
  { href: '#booking', label: '견적 신청', quote: true },
  { href: '#location', label: '오시는 길' },
  { href: '#faq', label: '자주 묻는 질문' },
  { href: '#contact', label: '문의' },
]

const NaverIcon = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.273 12.845 7.376 0H0v24h7.726V11.156L16.624 24H24V0h-7.727v12.845z" /></svg>
const PinIcon = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1.5a8 8 0 0 0-8 8c0 5.6 6.9 12.2 7.2 12.5a1.2 1.2 0 0 0 1.6 0c.3-.3 7.2-6.9 7.2-12.5a8 8 0 0 0-8-8Zm0 11a3 3 0 1 1 0-6 3 3 0 0 1 0 6Z" /></svg>
const TmapIcon = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 3h18v5h-6.5v13h-5V8H3z" /></svg>
const SmsIcon = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm3 6.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm5 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm5 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z" /></svg>
const PhoneIcon = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1L6.6 10.8Z" /></svg>

function Logo() {
  return <svg viewBox="0 0 100 100" aria-hidden="true"><defs><clipPath id="kb"><rect x="14" y="8" width="28" height="84" rx="14" /></clipPath></defs><rect x="14" y="8" width="28" height="84" rx="14" fill="#48B6EB" /><path d="M82 22 L36 50 L82 78" fill="none" stroke="#E51C86" strokeWidth="24" strokeLinecap="round" strokeLinejoin="round" /><path d="M82 22 L36 50 L82 78" fill="none" stroke="#934C98" strokeWidth="24" strokeLinecap="round" strokeLinejoin="round" clipPath="url(#kb)" /></svg>
}

function CopyButton({ value }: { value: string }) {
  const [label, setLabel] = useState('주소 복사')

  function show(message: string) {
    setLabel(message)
    setTimeout(() => setLabel('주소 복사'), 1600)
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      show('복사됨')
    } catch {
      show('길게 눌러 복사해 주세요')
    }
  }

  return <button type="button" className="copy" onClick={copy}>{label}</button>
}

function App() {
  const [mapNote, setMapNote] = useState('')
  const isMobile = useIsMobile()
  // The quote form depends on today's date, so it is left out of the pre-rendered HTML and added once the page is live.
  const hydrated = useHydrated()
  const mapQuery = encodeURIComponent(location.address)
  // On phones the quote form is its own page in a new tab, so the long form never buries the rest of the site.
  const quoteLink = { href: quoteHref, target: '_blank', rel: 'noopener noreferrer' } as const

  // The Tmap app only exists on phones, so desktop clicks show a hint instead.
  function openTmap(event: React.MouseEvent<HTMLAnchorElement>) {
    if (!window.matchMedia('(hover:none) and (pointer:coarse)').matches) {
      event.preventDefault()
      setMapNote('티맵은 휴대폰에서 누르면 티맵 앱으로 열립니다.')
    }
  }

  return <>
    <header className="site-header">
      <div className="wrap nav">
        <a className="brand" href="#home" aria-label="더케이스키스쿨 맨 위로"><Logo />더케이스키스쿨</a>
        <nav className="menu" aria-label="주 메뉴">{navItems.map(item => item.quote && isMobile
          ? <a key={item.label} {...quoteLink}>{item.label}</a>
          : <a key={item.label} href={item.href}>{item.label}</a>)}</nav>
      </div>
    </header>

    <main>
      <section className="hero" id="home">
        <div className="hero-text">
          <p className="season">엘리시안 강촌 스키강습 · SINCE 2009</p>
          <h1>우리 아이의 첫 스키,<br />믿고 맡길 수 있어야 합니다.</h1>
          <p className="cert">대한스키지도자연맹 · 대한스키협회<br className="m-br" /> 공인 자격 강사진</p>
          <p className="sub"><b>THE K SKISCHOOL</b><br />스키가 즐거워지는 첫 시간을 만들어 드립니다.</p>
          <div className="ctas">
            <a className="btn btn-naver" href={naverPlaceHref} target="_blank" rel="noopener noreferrer"><NaverIcon />네이버 플레이스</a>
          </div>
        </div>
        <div className="hero-media">
          <div className="ph hero-photo"><img src="images/hero.webp" alt="리프트에서 웃고 있는 어린이 수강생과 강사" fetchPriority="high" /></div>
          <div className="badge" aria-hidden="true"><img src="images/hero-badge.png" alt="" /></div>
        </div>
      </section>

      <section className="intro" aria-label="더케이스키스쿨 소개">
        <div className="wrap">
          <p>{intro.lead}</p>
          {intro.paragraphs.map(text => <p key={text}>{text}</p>)}
          <p className="promise">{intro.promise}</p>
        </div>
      </section>

      <section className="section" id="flow">
        <div className="wrap">
          <h2>강습 진행 순서</h2>
          <ol className="flow">{flowSteps.map((step, index) => <li key={step.title}><span className="no">{index + 1}</span><h3>{step.title}</h3><p>{step.text}</p></li>)}</ol>
        </div>
      </section>

      <section className="section" id="video">
        <div className="wrap">
          <h2>강습 영상</h2>
          <div className="video">
            <iframe src={`https://www.youtube-nocookie.com/embed/${videoId}?rel=0&autoplay=1&mute=1&loop=1&playlist=${videoId}&playsinline=1`} referrerPolicy="strict-origin-when-cross-origin" title="더케이스키스쿨 강습 영상" loading="lazy" allow="autoplay; accelerometer; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen />
          </div>
        </div>
      </section>

      <section className="section" id="sketch">
        <div className="wrap">
          <h2>현장 스케치</h2>
          <div className="sketch-grid">{sketches.map(shot => <figure key={shot.src} className={`shot${shot.wide ? ' wide' : ''}${shot.mobileWide ? ' m-wide' : ''}`}>
            <div className="ph"><img src={shot.src} alt={shot.alt} loading="lazy" style={shot.position ? { objectPosition: shot.position } : undefined} /></div>
            <figcaption><b>{shot.title}</b><span>{shot.text}</span></figcaption>
          </figure>)}</div>
        </div>
      </section>

      <section className="section" id="prices">
        <div className="wrap">
          <div className="price-top">
            <h2>강습·요금</h2>
            <p>팀 가격 · 패찰·보험 포함 · 리프트권·장비·의류 별도 · 주중 기준 (주말·공휴일은 1인당 10,000원 추가)</p>
          </div>
          <div className="pcards">{priceCards.map((card, index) => <article key={card.ratio} className={`pcard c${index + 1}`}>
            <h3><span className="ratio">{card.ratio}</span><span className="who">{card.who}</span></h3>
            <dl>{durations.map((duration, column) => <div key={duration}><dt>{duration}</dt><dd>{money(card.prices[column])}<small>원</small></dd></div>)}</dl>
          </article>)}</div>
          <div className="price-more">
            <div className="timetable">
              <h3>강습 시간표 <span>2시간 기준</span></h3>
              <ol>{timetable.map(slot => <li key={slot.label} className={slot.night ? 'night' : undefined}>
                <b>{slot.label}</b><time>{slot.start}</time><i>–</i>{slot.night ? <><span>이후</span><em>야간</em></> : <time>{slot.end}</time>}
              </li>)}</ol>
              <p>3시간은 13:00·18:30 시작, 4시간은 09:00~15:00 시작(야간 불가)만 가능합니다. 주간 슬로프는 17시에 마감합니다.</p>
            </div>
            <ul className="notes">{priceNotes.map(note => <li key={note}>{note}</li>)}</ul>
          </div>
        </div>
      </section>

      <section className="section" id="booking">
        <div className="wrap">
          <h2>실시간 견적 신청</h2>
          {!hydrated
            ? <p className="rv-lead">날짜와 강습 내용을 골라 보내 주시면, 확인 후 최종 견적을 문자로 안내해 드립니다. 예약금 입금 후 예약이 확정됩니다.</p>
            : isMobile
            ? <div className="quote-cta">
              <p>날짜와 인원만 고르면 끝! 확인 후 최종 견적을 문자로 안내해 드립니다.</p>
              <a className="btn btn-call" {...quoteLink}>견적 신청하기</a>
              <small>새 탭에서 열려요 · 총 비용과 신청 버튼이 화면 아래에 고정됩니다</small>
            </div>
            : <BookingSection />}
          <div className="book-grid">
            <div className="contact-card">
              <p className="lead">전화 또는 문자로도 문의해 주시면 자세하고 빠르게 안내가 가능합니다.</p>
              <a className="phone" href={telHref}>{contact.phone}</a>
              <div className="contact-row"><a className="btn btn-sms" href={smsHref}><SmsIcon />문자 보내기</a></div>
            </div>
            <div className="refund">
              <h3>환불 안내</h3>
              <ul>{refundPolicy.map(item => <li key={item}>{item}</li>)}</ul>
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="location">
        <div className="wrap">
          <h2>오시는 길</h2>
          <div className="place">
            <div>
              <p className="place-label">{location.placeLabel}</p>
              <p className="address">{location.address}</p>
              <CopyButton value={location.address} />
              <div className="maps">
                <a className="btn btn-naver" href={`https://map.naver.com/p/search/${mapQuery}`} target="_blank" rel="noopener noreferrer"><NaverIcon />네이버 지도</a>
                <a className="btn btn-kakao" href={`https://map.kakao.com/?q=${mapQuery}`} target="_blank" rel="noopener noreferrer"><PinIcon />카카오맵</a>
                <a className="btn btn-tmap" href={`tmap://search?name=${mapQuery}`} onClick={openTmap}><TmapIcon />티맵</a>
              </div>
              <p className="map-note" aria-live="polite">{mapNote}</p>
            </div>
            <div className="meet">
              <div><h3>만나는 곳</h3><p>{location.meetingPoint}</p></div>
              <div><h3>도착 시간</h3><p>{location.arrival}</p></div>
            </div>
          </div>
        </div>
      </section>

      <section className="section faq" id="faq">
        <div className="wrap">
          <h2>자주 묻는 질문</h2>
          <div className="faq-list">{faqs.map(item => <details key={item.q}>
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>)}</div>
        </div>
      </section>
    </main>

    <footer className="site-footer" id="contact">
      <div className="wrap">
        <div className="top">
          <div>전화<a className="big" href={telHref}>{contact.phone}</a></div>
          <div>카카오톡<span className="big">{contact.kakaoId}</span></div>
        </div>
        <div className="biz">
          <span>{contact.schoolName}</span>
          <span>대표 {contact.owner}</span>
          <span>사업자등록번호 {contact.businessNumber}</span>
          <span>{contact.businessAddress}</span>
        </div>
      </div>
    </footer>

    <div className="callbar">
      {isMobile && <a className="btn btn-quote" {...quoteLink}>견적 신청</a>}
      <a className="btn btn-call" href={telHref}><PhoneIcon />전화 문의</a>
    </div>
  </>
}

export default App
