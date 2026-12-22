import { useEffect } from 'react'
import { contact, telHref } from '../school'
import { BookingSection } from './BookingSection'

// A focused page for phones: opened in its own tab from the site, with the total and the submit button pinned to the bottom.
export function QuotePage() {
  useEffect(() => {
    const title = document.title
    document.title = `견적 신청 · ${contact.schoolName}`
    document.body.classList.add('quote-page')
    window.scrollTo(0, 0)
    return () => {
      document.title = title
      document.body.classList.remove('quote-page')
    }
  }, [])

  return <div className="qp">
    <header className="qp-header">
      <a href="#home" className="qp-back">← 홈</a>
      <b>견적 신청</b>
      <a href={telHref} className="qp-call">전화 문의</a>
    </header>
    <main className="wrap qp-main">
      <BookingSection standalone />
    </main>
  </div>
}
