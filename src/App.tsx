import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowUpRight, ArrowRight, ArrowLeft, Mountain, Menu, X, Star, Snowflake, ShieldCheck, Video, Heart, Check, MapPin, Clock3, CalendarDays, Users, Zap, BadgeCheck, MoveUpRight, Instagram, Youtube, Plus, Minus, AlertCircle, Ticket, CheckCircle2 } from 'lucide-react'
import { experiences, formatDate, lessonPrice, minimumDate, money, programs, readBookings, remainingSlots, resorts, SEASON_END, sessions, STORAGE_KEY, writeBookings } from './booking'
import type { Booking, GroupSize, ProgramId, Sport } from './booking'

const button = 'hard-button inline-flex items-center justify-center gap-3 border-[3px] border-black px-6 py-4 font-black shadow-[4px_4px_0_0_#000]'
const input = 'w-full border-[3px] border-black bg-[#F4F4F0] px-4 py-3 font-bold focus:bg-white'

function SectionHeading({ label, title, description }: { label: string; title: string; description: string }) {
  return <div className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end">
    <div><span className="display mb-3 block text-xs tracking-[.16em]">{label}</span><h2 className="text-3xl font-black tracking-[-.06em] md:text-[42px]">{title}</h2></div>
    <p className="text-sm leading-7 text-black/60">{description}</p>
  </div>
}

function App() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [program, setProgram] = useState<ProgramId>('adult')
  const [groupSize, setGroupSize] = useState<GroupSize>(1)
  const [bookings, setBookings] = useState<Booking[]>([])
  const [storageError, setStorageError] = useState('')
  const [cancelId, setCancelId] = useState<string | null>(null)

  function refreshBookings() {
    try {
      setBookings(readBookings())
      setStorageError('')
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : '예약 내역을 읽지 못했습니다. 브라우저 저장소 접근을 허용해 주세요.')
    }
  }
  useEffect(() => {
    refreshBookings()
    const onStorage = (event: StorageEvent) => { if (event.key === STORAGE_KEY || event.key === null) refreshBookings() }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  function cancelBooking(id: string) {
    try {
      const updated = readBookings().filter(booking => booking.id !== id)
      writeBookings(updated)
      setBookings(updated)
      setCancelId(null)
      setStorageError('')
    } catch {
      setStorageError('예약을 취소하지 못했습니다. 저장소 접근 설정을 확인한 후 다시 시도해 주세요.')
    }
  }

  const navItems = [{ href: '#why', label: 'WHY K-SKI' }, { href: '#programs', label: '강습 프로그램' }, { href: '#reviews', label: '수강 후기' }, { href: '#my-bookings', label: '내 예약 확인' }]

  return <>
    <div className="flex min-h-8 items-center justify-center gap-2 bg-black px-4 py-2 text-center text-[10px] font-bold tracking-wider text-white sm:text-xs">
      <Snowflake size={13} className="text-[#FFE600]" /><span>새로운 겨울, 새로운 나. 2026–2027 SEASON IS ON!</span><Snowflake size={13} className="text-[#FFE600]" />
    </div>
    <header className="sticky top-0 z-40 border-b-[3px] border-black bg-[#F4F4F0]">
      <div className="mx-auto flex h-[78px] max-w-[1320px] items-center justify-between px-5 md:px-10">
        <a href="#" aria-label="K-SKI 홈" className="display flex items-center gap-2 text-3xl tracking-[-.09em]"><Mountain size={34} strokeWidth={3} />K-SKI<span className="ml-1 self-start pt-1 text-xs tracking-normal">®</span></a>
        <nav aria-label="메인 메뉴" className="hidden items-center gap-8 lg:flex">{navItems.map(item => <a key={item.href} href={item.href} className="text-xs font-extrabold transition-colors hover:text-[#FF4880]">{item.label}</a>)}</nav>
        <div className="flex items-center gap-4"><a href="#reservation" className={`${button} bg-[#FFE600] !px-4 !py-2.5 text-xs sm:!px-5`}>실시간 예약<ArrowUpRight size={17} /></a><button onClick={() => setMenuOpen(!menuOpen)} className="border-2 border-black p-2 lg:hidden" aria-label={menuOpen ? '메뉴 닫기' : '메뉴 열기'} aria-expanded={menuOpen} aria-controls="mobile-nav">{menuOpen ? <X size={22} /> : <Menu size={22} />}</button></div>
      </div>
      {menuOpen && <nav id="mobile-nav" aria-label="모바일 메뉴" className="border-t-2 border-black px-6 py-4 lg:hidden">{navItems.map(item => <a key={item.href} href={item.href} onClick={() => setMenuOpen(false)} className="block py-3 text-sm font-black">{item.label}</a>)}</nav>}
    </header>

    <main className="overflow-x-clip">
      <section className="mx-auto grid max-w-[1320px] gap-10 px-5 pb-14 pt-12 md:px-10 md:pb-20 md:pt-16 lg:grid-cols-[1fr_1.06fr] lg:gap-12" aria-labelledby="hero-title">
        <div className="relative">
          <div className="mb-7 inline-flex items-center gap-2 border-2 border-black bg-white px-3 py-2 text-[10px] font-extrabold tracking-[.12em]"><span className="h-2 w-2 rounded-full bg-[#FF4880]" />2026–2027 WINTER SEASON</div>
          <h1 id="hero-title" className="display text-[clamp(62px,8.4vw,112px)] leading-[.92] tracking-[-.065em]"><span className="sr-only">2026-2027 </span>WINTER<br /><span className="relative inline-block bg-[#FFE600] px-2 pb-1 pt-2">SKI</span> <span className="stroke-text">LESSON</span></h1>
          <p className="mt-7 text-2xl font-black tracking-[-.07em] sm:text-[28px]">올겨울, 나답게 타자.</p>
          <p className="mt-3 max-w-sm text-sm leading-7 text-black/65">처음의 설렘부터 완벽한 턴까지.<br />당신의 겨울을 바꿀 스키 & 보드 맞춤 강습.</p>
          <div className="mt-8 flex flex-wrap gap-4"><a href="#reservation" className={`${button} bg-black text-sm text-white !shadow-[4px_4px_0_0_#FFE600]`}>내 겨울 예약하기<ArrowUpRight size={22} /></a><a href="#programs" className="inline-flex items-center gap-2 px-1 py-4 text-xs font-extrabold underline underline-offset-4">프로그램 둘러보기<ArrowRight size={16} /></a></div>
          <div className="mt-10 flex items-center gap-4 border-t-2 border-black/15 pt-5">
            <div className="flex -space-x-2" aria-hidden="true">{['#00F0FF', '#FF4880', '#FFE600', '#C6B4FF'].map((color, index) => <div key={color} style={{ backgroundColor: color }} className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-black text-sm">{['🏂', '⛷️', '🤘', '❄️'][index]}</div>)}</div>
            <div><div className="flex gap-0.5">{Array.from({ length: 5 }, (_, i) => <Star key={i} size={12} fill="#000" />)}<span className="ml-1 text-xs font-black">4.9 / 5</span></div><p className="mt-1 text-[10px] text-black/60">우리의 겨울은, 늘 함께니까. <span className="font-bold">(예시 평점)</span></p></div>
          </div>
        </div>
        <div className="relative mb-5 mt-5 min-h-[410px] sm:min-h-[530px] lg:mt-0">
          <div className="absolute -right-2 -top-4 h-full w-full rotate-[3deg] border-[3px] border-black bg-[#00F0FF]" />
          <div className="relative h-full min-h-[410px] overflow-hidden border-[3px] border-black bg-[#c7e5ed] shadow-[7px_7px_0_0_#000] sm:min-h-[530px]">
            <img className="mountain-photo absolute h-full w-full object-cover object-[53%_center]" src="https://images.unsplash.com/photo-1486911278844-a81c5267e227?auto=format&fit=crop&w=1400&q=85" alt="푸른 겨울 하늘 아래 펼쳐진 눈 덮인 산봉우리" fetchPriority="high" />
            <div className="absolute left-5 top-5 flex items-center gap-2 border-2 border-black bg-[#F4F4F0] px-3 py-2 text-[10px] font-black"><MapPin size={14} />ON THE SLOPES. OFF THE LIMITS.</div>
            <div className="absolute bottom-0 left-0 w-full border-t-[3px] border-black bg-[#FFE600] px-5 py-5"><div className="display text-[clamp(24px,3vw,40px)] leading-none tracking-[-.06em]">YOUR WINTER.<br />YOUR WAY.<span className="float-right -mt-7"><MoveUpRight size={52} strokeWidth={2.5} /></span></div></div>
          </div>
          <div className="absolute -right-3 -top-6 flex h-24 w-24 rotate-[12deg] flex-col items-center justify-center rounded-full border-[3px] border-black bg-[#FF4880] text-center shadow-[3px_3px_0_0_#000] sm:-right-4 sm:h-28 sm:w-28"><Snowflake size={23} strokeWidth={2.5} /><span className="display mt-1 text-sm leading-tight">LET'S<br />RIDE!</span></div>
          <div className="absolute -bottom-5 -left-3 -rotate-[6deg] border-[3px] border-black bg-white px-4 py-3 text-xs font-black shadow-[4px_4px_0_0_#000] sm:-left-6"><span className="mr-2">✳</span>실력은 UP, 두려움은 DOWN!</div>
        </div>
      </section>

      <div className="overflow-hidden border-y-[3px] border-black bg-[#FFE600] py-4" aria-hidden="true"><div className="display flex w-max items-center gap-8 text-lg tracking-[-.03em] sm:text-xl">{Array.from({ length: 5 }, (_, i) => <span key={i} className="flex items-center gap-8">NO FEAR. JUST RIDE.<Snowflake size={26} />SKI • BOARD • GOOD VIBES<Star size={25} fill="black" /></span>)}</div></div>

      <section id="why" className="mx-auto max-w-[1320px] px-5 py-16 md:px-10 md:py-20">
        <SectionHeading label="01 / WHY K-SKI?" title="잘 타는 것, 그 이상의 경험." description="강습은 진지하게. 겨울은 신나게." />
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {[{ icon: ShieldCheck, color: '#00F0FF', number: '01', title: '실력으로 증명하는\n전문 강사진', text: '자격을 갖춘 전문 코치의\n체계적인 커리큘럼', tag: 'PRO INSTRUCTORS' }, { icon: Users, color: '#FFE600', number: '02', title: '내 속도에 맞춘\n1:1 맞춤 코칭', text: '수준과 목표에 딱 맞게,\n무리 없이 한 단계씩', tag: 'YOUR OWN PACE' }, { icon: Video, color: '#FF4880', number: '03', title: '내 라이딩을 다시 보는\n무료 영상 피드백', text: '강습 중 촬영부터 자세 분석까지.\n추억도 실력도 남겨요', tag: 'REPLAY & IMPROVE' }, { icon: Heart, color: '#F4F4F0', number: '04', title: '안전하게 즐기는\n진짜 겨울의 재미', text: '꼼꼼한 안전 교육과 장비 점검.\n처음이라도 걱정 없이', tag: 'SAFETY FIRST' }].map(item => <article key={item.number} className="relative border-[3px] border-black p-6 shadow-[4px_4px_0_0_#000]" style={{ backgroundColor: item.color }}>
            <div className="mb-7 flex items-start justify-between"><item.icon size={35} strokeWidth={1.8} /><span className="display text-xs">/{item.number}</span></div><h3 className="whitespace-pre-line text-lg font-black leading-7 tracking-[-.05em]">{item.title}</h3><p className="mt-3 whitespace-pre-line text-xs leading-6 text-black/70">{item.text}</p><p className="display mt-7 border-t-2 border-black pt-3 text-[9px] tracking-wider">{item.tag}</p>
          </article>)}
        </div>
      </section>

      <section id="programs" className="border-y-[3px] border-black bg-white">
        <div className="mx-auto max-w-[1320px] px-5 py-16 md:px-10 md:py-20">
          <SectionHeading label="02 / FIND YOUR RIDE" title="당신에게 딱 맞는 겨울." description="스키도 보드도. 처음도 다음도. 모든 시작을 함께해요." />
          <div className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-center"><p className="flex items-center gap-2 text-xs font-bold"><Clock3 size={16} />전 프로그램 2시간 집중 강습<span className="text-black/30"> / </span>그룹 총액 기준</p><div className="flex border-[3px] border-black bg-[#F4F4F0] p-1" aria-label="강습 인원 선택">{([1, 2, 3] as const).map(size => <button key={size} onClick={() => setGroupSize(size)} aria-pressed={groupSize === size} className={`flex-1 px-4 py-2 text-xs font-black sm:px-5 ${groupSize === size ? 'bg-black text-white' : 'hover:bg-[#FFE600]'}`}>{size === 3 ? '1:3 소수정예' : `1:${size} ${size === 1 ? '개인' : '듀오'}`}</button>)}</div></div>
          <div className="grid gap-6 lg:grid-cols-3">
            {programs.map(item => <article key={item.id} className={`relative flex flex-col border-[3px] border-black bg-[#F4F4F0] shadow-[5px_5px_0_0_#000] transition-transform ${program === item.id ? '-translate-y-1' : ''}`}>
              <div className="flex items-center justify-between border-b-[3px] border-black px-6 py-4" style={{ backgroundColor: item.color }}><span className="display text-sm tracking-[-.02em]">{item.english}</span>{item.id === 'kids' ? <Snowflake size={25} /> : item.id === 'adult' ? <Mountain size={25} /> : <Zap size={25} />}</div>
              <div className="flex flex-1 flex-col p-6"><div className="mb-3 flex items-center justify-between"><h3 className="text-2xl font-black tracking-[-.06em]">{item.name}</h3>{program === item.id && <span className="flex items-center gap-1 border-2 border-black bg-[#FFE600] px-2 py-1 text-[10px] font-black"><Check size={12} />선택됨</span>}</div><p className="text-xs leading-6 text-black/65">{item.subtitle}</p><p className="mt-5 border-y-2 border-black/15 py-3 text-[11px] font-bold">{item.description}</p><div className="my-6"><span className="display text-4xl tracking-[-.07em]">{money(item.prices[groupSize - 1])}</span><span className="ml-1 text-sm font-black">원</span><span className="mt-2 block text-[10px] text-black/55">{groupSize}인 그룹 / 2시간 · 리프트권, 장비 렌탈 별도</span></div><button onClick={() => { setProgram(item.id); document.getElementById('reservation')?.scrollIntoView({ behavior: 'smooth' }) }} className={`${button} mt-auto w-full !py-3 text-xs ${program === item.id ? 'bg-black text-white' : 'bg-white'}`}>이 프로그램으로 예약<ArrowUpRight size={17} /></button></div>
            </article>)}
          </div>
          <p className="mt-7 flex items-start gap-2 text-[11px] leading-5 text-black/55"><AlertCircle size={14} className="mt-0.5 shrink-0" />예시 요금입니다. 1:3은 최대 3명이며 스키·보드 혼합 강습은 불가합니다. 장비 렌탈은 1인 30,000원, 리프트권은 별도 구매입니다.</p>
        </div>
      </section>

      <section id="reservation" className="mx-auto max-w-[1320px] px-5 py-16 md:px-10 md:py-20">
        <SectionHeading label="03 / BOOK YOUR WINTER" title="설레는 겨울, 예약은 가볍게." description="딱 3단계. 나머지는 우리가 준비할게요." />
        <Reservation program={program} groupSize={groupSize} setProgram={setProgram} setGroupSize={setGroupSize} bookings={bookings} onSaved={setBookings} storageError={storageError} onStorageError={setStorageError} />
        <div id="my-bookings" className="mt-10 border-[3px] border-black bg-white p-5 shadow-[4px_4px_0_0_#000] md:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="flex items-center gap-2 text-lg font-black"><Ticket size={23} />내 예약 확인 <span className="ml-1 flex h-6 w-6 items-center justify-center bg-[#FFE600] text-xs">{bookings.length}</span></h3><span className="text-[10px] text-black/55">이 브라우저에 저장된 데모 예약</span></div>
          {storageError && <div role="alert" className="mt-4 flex flex-wrap items-center gap-3 border-2 border-black bg-[#FFDCE7] p-4 text-xs leading-6"><AlertCircle size={18} /><span className="flex-1">{storageError}</span><button onClick={refreshBookings} className="font-black underline underline-offset-4">다시 불러오기</button></div>}
          {bookings.length === 0 ? <div className="mt-5 flex flex-col items-center border-2 border-dashed border-black/25 px-5 py-8 text-center"><CalendarDays size={30} className="mb-3 text-black/35" /><p className="text-sm font-bold">{storageError ? '예약 내역을 불러올 수 없습니다.' : '아직 예약된 겨울이 없어요.'}</p><p className="mt-2 text-xs text-black/50">위에서 나만의 첫 라이딩을 예약해 보세요.</p></div> : <div className="mt-5 grid gap-4 md:grid-cols-2">{bookings.map(item => <article key={item.id} className="border-2 border-black bg-[#F4F4F0] p-4">
            <div className="flex items-start justify-between gap-3"><div><span className="mb-2 inline-block bg-[#00F0FF] px-2 py-1 text-[9px] font-black">DEMO BOOKING</span><h4 className="text-base font-black">{item.resort}</h4></div><span className="text-xs font-black">{money(item.total)}원</span></div><p className="mt-3 flex items-center gap-2 text-xs font-bold"><CalendarDays size={14} />{formatDate(item.date)} · {item.time} · 2시간</p><p className="mt-2 text-[11px] leading-6 text-black/65">{programs.find(p => p.id === item.program)?.name} / {item.sport} / {item.groupSize}인 / {item.rental ? '장비 렌탈 포함' : '개인 장비'}<br />{item.name} · {item.phone.replace(/(\d{3})\d{3,4}(\d{4})/, '$1-****-$2')}</p><div className="mt-3 flex items-center justify-between border-t border-black/20 pt-3"><span className="font-mono text-[9px] text-black/50">#{item.id.slice(0, 8).toUpperCase()}</span>{cancelId === item.id ? <div className="flex items-center gap-3 text-[11px]"><span>취소할까요?</span><button onClick={() => cancelBooking(item.id)} className="border-2 border-black bg-[#FF4880] px-2 py-1 font-black">취소 확인</button><button onClick={() => setCancelId(null)} className="font-bold underline">유지</button></div> : <button onClick={() => setCancelId(item.id)} className="text-[11px] font-bold underline underline-offset-4">예약 취소</button>}</div>
          </article>)}</div>}
        </div>
      </section>

      <section id="reviews" className="overflow-hidden border-y-[3px] border-black bg-[#C6B4FF]">
        <div className="mx-auto max-w-[1320px] px-5 py-16 md:px-10 md:py-20">
          <SectionHeading label="04 / WORD ON THE SLOPES" title="겨울을 먼저 즐긴 사람들." description="광고보다 솔직한, 슬로프 위의 이야기. (예시 후기)" />
          <div className="grid gap-7 px-1 pb-4 md:grid-cols-3">{[{ quote: '넘어지는 게 무서웠는데,\n이젠 다음 주가 기다려져요!', text: '장비 신는 법부터 차근차근 알려주셔서 첫 스키인데도 너무 재밌었어요. 제 속도에 맞춰 주시는 게 최고!', name: '김○은', tag: '성인 입문반 · 스키', color: '#FFE600', rotation: '-2deg' }, { quote: '아이가 집에 와서도\n스키 얘기만 해요 😆', text: '아이 눈높이에 맞춰 놀이처럼 가르쳐 주시니 금방 적응하더라고요. 촬영 영상은 가족 단톡방에서 인기 만점!', name: '박○준 보호자', tag: '유소년 전용반 · 스키', color: '#00F0FF', rotation: '2deg' }, { quote: '딱 하루 만에,\n내 턴이 달라졌어요.', text: '혼자 타면서 생긴 습관을 영상으로 보니 바로 이해됐어요. 포인트를 콕 집어 주셔서 실력이 확 늘었습니다.', name: '이○호', tag: '원데이 마스터반 · 보드', color: '#FF4880', rotation: '-1.5deg' }].map(item => <article key={item.name} style={{ transform: `rotate(${item.rotation})` }} className="border-[3px] border-black bg-[#F4F4F0] p-6 shadow-[5px_5px_0_0_#000]"><div className="mb-5 flex items-center justify-between"><div className="flex gap-1">{Array.from({ length: 5 }, (_, i) => <Star key={i} size={15} fill="#000" />)}</div><span className="display text-3xl">“</span></div><h3 className="whitespace-pre-line text-lg font-black leading-7 tracking-[-.05em]">{item.quote}</h3><p className="mb-6 mt-4 text-xs leading-7 text-black/65">{item.text}</p><div className="flex items-center gap-3 border-t-2 border-black pt-4"><span style={{ backgroundColor: item.color }} className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-black"><Mountain size={20} /></span><div><p className="text-xs font-black">{item.name}</p><p className="mt-1 text-[10px] text-black/55">{item.tag}</p></div><BadgeCheck className="ml-auto" size={21} /></div></article>)}</div>
        </div>
      </section>

      <section className="border-b-[3px] border-black bg-[#FFE600] px-5 py-12 md:px-10"><div className="mx-auto flex max-w-[1240px] flex-col items-start justify-between gap-6 md:flex-row md:items-center"><div><span className="display text-[10px] tracking-wider">THE MOUNTAIN IS CALLING.</span><h2 className="mt-2 text-3xl font-black tracking-[-.06em] sm:text-4xl">이번 겨울, 망설임은 두고 오세요.</h2></div><a href="#reservation" className={`${button} shrink-0 bg-black text-sm text-white !shadow-[4px_4px_0_0_#FFF]`}>LET'S RIDE<ArrowUpRight size={22} /></a></div></section>
    </main>

    <footer className="bg-black text-[#F4F4F0]"><div className="mx-auto max-w-[1320px] px-5 py-12 md:px-10"><div className="grid gap-9 md:grid-cols-[1.5fr_1fr_1fr]"><div><a href="#" className="display flex w-fit items-center gap-2 text-4xl tracking-[-.08em]"><Mountain size={38} strokeWidth={3} />K-SKI®</a><p className="display mt-4 text-xs text-[#FFE600]">YOUR WINTER, YOUR WAY.</p><p className="mt-4 text-xs leading-6 text-white/50">스키와 보드, 그리고 당신의 새로운 겨울.<br />2026–2027 스키 & 보드 강습 브랜드 콘셉트 사이트</p></div><div><h3 className="display text-xs text-[#FFE600]">EXPLORE</h3><div className="mt-4 flex flex-col gap-3 text-xs">{navItems.map(item => <a key={item.href} href={item.href} className="w-fit hover:underline">{item.label}</a>)}</div></div><div><h3 className="display text-xs text-[#FFE600]">STAY IN THE LOOP</h3><p className="mt-4 text-xs leading-6 text-white/55">겨울의 새로운 소식을 만나보세요.</p><div className="mt-4 flex gap-3"><a href="https://www.instagram.com/" target="_blank" rel="noopener noreferrer" aria-label="인스타그램 (브랜드 계정 미연결)" className="border-2 border-white p-2.5 hover:bg-[#FF4880] hover:text-black"><Instagram size={19} /></a><a href="https://www.youtube.com/" target="_blank" rel="noopener noreferrer" aria-label="유튜브 (브랜드 채널 미연결)" className="border-2 border-white p-2.5 hover:bg-[#FFE600] hover:text-black"><Youtube size={19} /></a></div><p className="mt-3 text-[10px] text-white/40">소셜 링크는 플랫폼 홈으로 연결됩니다.</p></div></div><div className="mt-10 flex flex-col justify-between gap-3 border-t border-white/25 pt-5 text-[10px] leading-5 text-white/45 sm:flex-row"><p>© 2026 K-SKI. MADE FOR THE MOUNTAINS.</p><p>데모 사이트 · 실제 예약 및 결제 미지원 · 이미지: Unsplash</p></div></div></footer>
  </>
}

interface ReservationProps {
  program: ProgramId
  groupSize: GroupSize
  setProgram: (program: ProgramId) => void
  setGroupSize: (size: GroupSize) => void
  bookings: Booking[]
  onSaved: (bookings: Booking[]) => void
  storageError: string
  onStorageError: (message: string) => void
}

function Reservation({ program, groupSize, setProgram, setGroupSize, bookings, onSaved, storageError, onStorageError }: ReservationProps) {
  const [step, setStep] = useState(1)
  const [resort, setResort] = useState<string>(resorts[0].name)
  const [date, setDate] = useState(minimumDate() > '2026-12-19' ? minimumDate() : '2026-12-19')
  const [time, setTime] = useState<typeof sessions[number]>('09:00')
  const [sport, setSport] = useState<Sport>('스키')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [experience, setExperience] = useState<typeof experiences[number]>('처음이에요')
  const [rental, setRental] = useState(false)
  const [consent, setConsent] = useState(false)
  const [error, setError] = useState('')
  const [completed, setCompleted] = useState<Booking | null>(null)
  const [saving, setSaving] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const selectedProgram = programs.find(item => item.id === program)!
  const total = lessonPrice(program, groupSize, rental)
  const seasonClosed = minimumDate() > SEASON_END

  function goTo(next: number) {
    setError('')
    setStep(next)
    requestAnimationFrame(() => headingRef.current?.focus({ preventScroll: true }))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (seasonClosed) { setError('2026–2027 시즌 예약이 종료되었습니다.'); return }
    if (step === 1) { goTo(2); return }
    if (date < minimumDate() || date > SEASON_END || !date) { setError('시즌 내 예약 가능한 날짜를 선택해 주세요.'); return }
    if (remainingSlots(bookings, resort, date, time) === 0) { setError('선택한 시간이 마감되었습니다. 다른 세션을 선택해 주세요.'); return }
    if (step === 2) { goTo(3); return }
    if (!name.trim() || !/^01[016789]\d{7,8}$/.test(phone.replace(/\D/g, ''))) { setError('대표 수강생 이름과 올바른 휴대폰 번호를 입력해 주세요.'); return }
    if (!consent) { setError('예약 정보의 브라우저 저장에 동의해 주세요.'); return }
    if (program === 'master' && (experience === '처음이에요' || experience === '1~3회 경험')) { setError('마스터반은 기초 턴 가능자부터 수강할 수 있습니다. 입문반을 선택하거나 경력을 확인해 주세요.'); return }
    setSaving(true)
    try {
      const latest = readBookings()
      if (remainingSlots(latest, resort, date, time) === 0) {
        onSaved(latest)
        setError('방금 선택한 세션이 마감되었습니다. 이전 단계에서 다른 시간을 선택해 주세요.')
        return
      }
      const booking: Booking = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), resort, date, time, program, groupSize, sport, name: name.trim(), phone: phone.replace(/\D/g, ''), experience, rental, total }
      const updated = [booking, ...latest]
      writeBookings(updated)
      onSaved(updated)
      onStorageError('')
      setCompleted(booking)
      goTo(4)
    } catch (cause) {
      const message = cause instanceof Error && cause.message.includes('데이터 형식') ? cause.message : '예약을 저장하지 못했습니다. 브라우저 저장소 접근과 여유 공간을 확인한 후 다시 시도해 주세요.'
      setError(message)
      onStorageError(message)
    } finally {
      setSaving(false)
    }
  }

  return <div className="grid border-[3px] border-black bg-white shadow-[7px_7px_0_0_#000] lg:grid-cols-[1fr_320px]">
    <div className="min-w-0 p-5 md:p-8">
      <ol className="mb-8 flex items-center border-b-2 border-black pb-6">{['리조트', '날짜 & 시간', '수강생 정보', '완료'].map((label, index) => <li key={label} className="flex flex-1 items-center gap-1.5 last:flex-none sm:gap-2"><span className={`display flex h-7 w-7 shrink-0 items-center justify-center border-2 border-black text-[10px] sm:h-8 sm:w-8 ${step === index + 1 ? 'bg-[#FFE600]' : step > index + 1 ? 'bg-black text-white' : 'bg-white text-black/40'}`}>{step > index + 1 ? <Check size={14} /> : `0${index + 1}`}</span><span aria-current={step === index + 1 ? 'step' : undefined} className={`hidden text-[10px] font-black min-[420px]:block sm:text-xs ${step < index + 1 ? 'text-black/40' : ''}`}>{label}</span>{index < 3 && <span className="mx-1 h-0.5 flex-1 bg-black/15 sm:mx-3" />}</li>)}</ol>
      <h3 ref={headingRef} tabIndex={-1} className="mb-2 text-xl font-black tracking-[-.05em] focus:outline-none sm:text-2xl">{step === 1 ? '어디에서 만날까요?' : step === 2 ? '언제, 어떻게 타볼까요?' : step === 3 ? '당신에 대해 알려주세요.' : '당신의 겨울이 저장됐어요!'}</h3>
      <p className="mb-6 text-xs leading-6 text-black/55">{step === 1 ? '가까운 슬로프부터, 좋아하는 슬로프까지.' : step === 2 ? '12월 1일부터 3월 31일까지 · 모든 세션 2시간' : step === 3 ? '함께 탈 대표 수강생 정보를 입력해 주세요.' : '아래 내 예약 확인에서 언제든 다시 확인할 수 있어요.'}</p>
      <form onSubmit={submit}>
        {step === 1 && <fieldset><legend className="sr-only">강습 리조트 선택</legend><div className="grid gap-4 sm:grid-cols-2">{resorts.map(item => <label key={item.name} className={`relative cursor-pointer border-[3px] border-black p-4 shadow-[3px_3px_0_0_#000] transition-colors ${resort === item.name ? 'bg-[#FFE600]' : 'bg-[#F4F4F0] hover:bg-[#FFFBD2]'}`}><div className="mb-4 flex items-center justify-between"><span className="display text-[8px] tracking-wider">{item.tag}</span><input type="radio" name="resort" value={item.name} checked={resort === item.name} onChange={() => setResort(item.name)} /></div><div className="flex items-center gap-2"><Mountain size={24} /><span className="text-base font-black">{item.name}</span></div><p className="mt-3 text-[10px] text-black/65">{item.area}<span className="mx-2">·</span>{item.travel}</p></label>)}</div></fieldset>}
        {step === 2 && <div className="space-y-6">
          <div className="grid gap-5 sm:grid-cols-2"><label className="block text-xs font-black">강습 날짜<input type="date" aria-label="강습 날짜" value={date} min={minimumDate()} max={SEASON_END} required onChange={event => { setDate(event.target.value); setError('') }} className={`${input} mt-2`} /></label><fieldset><legend className="mb-2 text-xs font-black">스키 / 보드</legend><div className="flex gap-3">{(['스키', '보드'] as const).map(item => <label key={item} className={`flex flex-1 cursor-pointer items-center justify-center gap-3 border-[3px] border-black px-3 py-3 text-xs font-black ${sport === item ? 'bg-[#00F0FF]' : 'bg-[#F4F4F0]'}`}><input type="radio" name="sport" checked={sport === item} onChange={() => setSport(item)} />{item}</label>)}</div></fieldset></div>
          <fieldset><legend className="mb-2 text-xs font-black">시작 시간</legend><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{sessions.map(item => { const slots = remainingSlots(bookings, resort, date, item); return <button key={item} type="button" aria-pressed={time === item} disabled={slots === 0} onClick={() => { setTime(item); setError('') }} className={`border-[3px] border-black p-3 text-center disabled:opacity-35 ${time === item ? 'bg-black text-white' : 'bg-[#F4F4F0] hover:bg-[#FFE600]'}`}><span className="display text-lg">{item}</span><span className={`mt-1 block text-[9px] ${time === item ? 'text-[#FFE600]' : 'text-black/55'}`}>{slots === 0 ? '마감' : `${slots}팀 가능`}</span></button> })}</div><p className="mt-2 text-[10px] text-black/50">데모 잔여석 · 이 브라우저 기준 세션당 최대 6팀</p></fieldset>
          <div className="grid gap-5 sm:grid-cols-2"><label className="text-xs font-black">강습 프로그램<select value={program} onChange={event => setProgram(event.target.value as ProgramId)} className={`${input} mt-2`}>{programs.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><div><span className="text-xs font-black">함께 타는 인원</span><div className="mt-2 flex items-center justify-between border-[3px] border-black bg-[#F4F4F0] p-2"><button type="button" aria-label="수강 인원 줄이기" disabled={groupSize === 1} onClick={() => setGroupSize((groupSize - 1) as GroupSize)} className="border-2 border-black bg-white p-1.5 disabled:opacity-25"><Minus size={18} /></button><span className="text-sm font-black">{groupSize}명 <span className="text-xs text-black/50">(1:{groupSize})</span></span><button type="button" aria-label="수강 인원 늘리기" disabled={groupSize === 3} onClick={() => setGroupSize((groupSize + 1) as GroupSize)} className="border-2 border-black bg-white p-1.5 disabled:opacity-25"><Plus size={18} /></button></div></div></div>
        </div>}
        {step === 3 && <div className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2"><label className="text-xs font-black">대표 수강생 이름 <span className="text-[#D31C50]">*</span><input className={`${input} mt-2`} name="name" autoComplete="name" placeholder="홍길동" value={name} onChange={event => setName(event.target.value)} maxLength={30} required /></label><label className="text-xs font-black">휴대폰 번호 <span className="text-[#D31C50]">*</span><input className={`${input} mt-2`} name="phone" type="tel" autoComplete="tel" placeholder="010-1234-5678" value={phone} onChange={event => setPhone(event.target.value)} maxLength={13} required /></label></div>
          <label className="block text-xs font-black">스키 / 보드 경력<select className={`${input} mt-2`} value={experience} onChange={event => setExperience(event.target.value as typeof experience)}>{experiences.map(item => <option key={item}>{item}</option>)}</select></label>
          <label className={`flex cursor-pointer items-center gap-4 border-[3px] border-black p-4 ${rental ? 'bg-[#00F0FF]' : 'bg-[#F4F4F0]'}`}><input type="checkbox" checked={rental} onChange={event => setRental(event.target.checked)} /><span><span className="block text-xs font-black">장비 렌탈이 필요해요</span><span className="mt-1 block text-[10px] text-black/60">스키/보드 + 부츠 · 그룹 전체 {groupSize}인 · +{money(30000 * groupSize)}원</span></span></label>
          <div className="border-2 border-black bg-[#FFFBD2] p-4 text-[11px] leading-6"><p className="font-black">잠깐! 예약 전에 확인해 주세요.</p><p>리프트권, 의류, 헬멧은 요금에 포함되지 않습니다.<br />유소년반은 만 6~13세, 마스터반은 기초 턴 가능자 대상입니다.</p></div>
          <label className="flex cursor-pointer items-start gap-3 border-2 border-black p-3 text-[11px] leading-6"><input type="checkbox" className="mt-0.5 shrink-0" checked={consent} onChange={event => setConsent(event.target.checked)} required /><span><strong>[필수] 데모 예약 정보의 브라우저 저장에 동의합니다.</strong><br /><span className="text-black/55">이름·연락처는 서버로 전송되지 않고 이 기기에 저장됩니다. 공용 기기에서는 이용 후 예약을 삭제해 주세요.</span></span></label>
        </div>}
        {step === 4 && completed && <div className="border-[3px] border-black bg-[#FFE600] p-6 text-center"><CheckCircle2 className="mx-auto mb-4" size={48} strokeWidth={2} /><p className="display text-lg">YOU'RE ON THE LIST!</p><p className="mt-3 text-sm font-black">{completed.name}님, 데모 예약 저장 완료</p><p className="mt-3 text-xs leading-7">{completed.resort} · {formatDate(completed.date)}<br />{completed.time} / {completed.sport} / {completed.groupSize}인<br /><strong>{money(completed.total)}원</strong></p><p className="mt-4 border-t-2 border-black/25 pt-3 text-[10px] leading-6">예약 번호 #{completed.id.slice(0, 8).toUpperCase()}<br />실제 리조트 예약이나 결제가 진행된 것은 아닙니다.</p><a href="#my-bookings" className={`${button} mt-5 bg-white !py-3 text-xs`}>내 예약 확인하기<ArrowRight size={16} /></a></div>}
        {(error || seasonClosed) && <p role="alert" className="mt-5 flex items-start gap-2 border-2 border-black bg-[#FFDCE7] p-3 text-xs leading-6"><AlertCircle size={17} className="mt-1 shrink-0" />{error || '2026–2027 시즌 예약이 종료되었습니다.'}</p>}
        {storageError && !error && <p role="alert" className="mt-4 text-xs leading-6 text-[#BA123F]">저장소 오류: {storageError} 아래 내 예약 확인에서 다시 불러와 주세요.</p>}
        <div className="mt-7 flex items-center justify-between gap-3">{step > 1 && step < 4 ? <button type="button" onClick={() => goTo(step - 1)} className="flex items-center gap-2 py-3 text-xs font-black"><ArrowLeft size={15} />이전 단계</button> : <span className="flex items-center gap-1.5 text-[10px] text-black/50"><ShieldCheck size={14} />{step === 4 ? '브라우저에 안전하게 저장됨' : '간편하고 투명한 예약'}</span>}{step < 4 ? <button type="submit" disabled={saving || seasonClosed || Boolean(storageError)} className={`${button} bg-[#FFE600] !px-4 !py-3 text-xs disabled:opacity-40 sm:!px-6`}>{saving ? '저장 중...' : step === 3 ? '데모 예약 저장' : '다음 단계'}<ArrowRight size={17} /></button> : <button type="button" onClick={() => { setCompleted(null); setName(''); setPhone(''); setConsent(false); goTo(1) }} className="flex items-center gap-2 text-xs font-black underline underline-offset-4">새 예약하기<Plus size={15} /></button>}</div>
      </form>
    </div>
    <aside className="border-t-[3px] border-black bg-[#F4F4F0] p-6 lg:border-l-[3px] lg:border-t-0">
      <span className="display text-[10px] tracking-wider">YOUR WINTER PLAN</span><h3 className="mt-2 text-xl font-black">나의 강습 플랜</h3><div className="my-6 border-[3px] border-black bg-[#00F0FF] p-4"><Mountain size={32} strokeWidth={2} /><p className="mt-3 text-base font-black">{step === 4 && completed ? completed.resort : resort}</p><p className="mt-1 text-[10px] font-bold">2026–2027 WINTER SEASON</p></div>
      <dl className="space-y-4 text-xs">{[{ label: '프로그램', value: step === 4 && completed ? programs.find(p => p.id === completed.program)!.name : selectedProgram.name }, { label: '종목 / 인원', value: step === 4 && completed ? `${completed.sport} / ${completed.groupSize}인` : `${sport} / ${groupSize}인` }, { label: '강습 날짜', value: step === 4 && completed ? formatDate(completed.date) : date ? formatDate(date) : '날짜를 선택해 주세요' }, { label: '강습 시간', value: `${step === 4 && completed ? completed.time : time} 시작 · 2시간` }, { label: '장비 렌탈', value: (step === 4 && completed ? completed.rental : rental) ? '포함' : '미포함' }].map(item => <div key={item.label} className="flex justify-between gap-3"><dt className="shrink-0 text-black/55">{item.label}</dt><dd className="text-right font-black">{item.value}</dd></div>)}</dl>
      <div className="mt-6 border-t-[3px] border-black pt-5"><p className="mb-2 text-xs font-black">총 예상 금액 <span className="text-[9px] font-normal text-black/50">(그룹 총액)</span></p><p><span className="display text-4xl tracking-[-.07em]">{money(step === 4 && completed ? completed.total : total)}</span><span className="ml-1 text-sm font-black">원</span></p><p className="mt-3 text-[10px] leading-6 text-black/55">추가 비용 없이 명확하게.<br />리프트권, 의류, 헬멧은 별도입니다.</p></div><div className="mt-6 border-2 border-black bg-white p-3"><p className="flex items-center gap-2 text-[11px] font-black"><Snowflake size={17} />GOOD TO KNOW</p><p className="mt-2 text-[10px] leading-6 text-black/60">강습 시작 30분 전 도착을 권장해요.<br />따뜻한 장갑과 설레는 마음도 챙겨주세요!</p></div><p className="mt-4 text-[9px] leading-5 text-black/45">* 실제 실시간 리조트 재고가 아닙니다.<br />데모 예약은 현재 브라우저에만 저장됩니다.</p>
    </aside>
  </div>
}

export default App
