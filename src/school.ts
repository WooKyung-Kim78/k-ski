export const contact = {
  phone: '010-4920-5872',
  kakaoId: 'theksports',
  schoolName: '엘리시안 강촌 스키강습 더케이스키스쿨',
  owner: '박성진',
  businessNumber: '311-23-01586',
  businessAddress: '강원 춘천시 남산면 강촌로 184',
}

export const telHref = `tel:${contact.phone}`
export const smsHref = `sms:${contact.phone}`

export const naverPlaceHref = 'https://map.naver.com/p/entry/place/1077121166'
export const videoId = 'E8m0ewGK8zs'

export const intro = {
  lead: '다년간 노하우를 쌓아 온, 공식 인증 강사진의 스키 강습.',
  paragraphs: [
    '더케이스키스쿨은 대한스키지도자연맹·대한스키협회 공인 강사진이 직접 운영하는 엘리시안 강촌의 스키 강습 전문 팀입니다.',
    '많은 인원을 한꺼번에 가르치기보다, 적은 인원에게 제대로 가르치는 것을 원칙으로 삼고 있습니다.',
  ],
  promise: '가족과 아이를 믿고 맡기실 수 있는 강습을 약속드립니다.',
}

export const flowSteps = [
  { title: '예약 상담', text: '전화 또는 문자로 상담후 최종 견적을 문자로 안내해 드립니다.' },
  { title: '예약 확정', text: '예약금 입금 후 예약이 확정됩니다.' },
  { title: '만나기', text: '스키하우스 1층 정문 앞. 강습 시작 최소 40분 전까지 도착해 주세요.' },
  { title: '강습', text: '공인 강사가 한 명 한 명 눈높이에 맞춰 지도합니다.' },
  { title: '영상·사진 피드백', text: '강습 영상과 사진으로 피드백해 드립니다.' },
] as const

type Sketch = { src: string; alt: string; title: string; text: string; wide?: boolean; mobileWide?: boolean; position?: string }

export const sketches: readonly Sketch[] = [
  { src: 'images/sketch-01.webp', alt: '헬멧을 쓰고 손을 흔드는 두 어린이 수강생', title: '처음이라도 괜찮아요', text: '스키 신는 법부터 차근차근 시작해요', wide: true },
  { src: 'images/sketch-02.jpg', alt: '슬로프 위에서 포즈를 취한 어린이 수강생', title: '영상과 사진을 보내 드려요', text: '수업 모습을 부모님께 그대로 전해 드려요' },
  { src: 'images/sketch-03.jpg', alt: '분홍 헬멧을 쓰고 손가락 하트를 하는 두 수강생', title: '헬멧까지 포함', text: '패찰·보험·헬멧이 강습에 들어 있어요' },
  { src: 'images/sketch-04.jpg', alt: '리프트 아래에서 스키를 신고 선 수강생', title: '1:1부터 1:3까지', text: '강사 한 명이 아이 세 명까지만 맡아요' },
  { src: 'images/sketch-05.jpg', alt: '슬로프에서 양팔을 벌린 세 어린이 수강생', title: '1:3 소수 정예', text: '친구, 형제와 함께 한 팀으로 배워요' },
  { src: 'images/sketch-06.jpg', alt: '리프트에서 수강생 두 명과 셀카를 찍는 강사', title: '공인 강사가 직접 지도해요', text: '처음 타는 아이도 강사가 곁에서 봐 줘요', wide: true },
  { src: 'images/sketch-07.jpg', alt: '리프트 아래 슬로프를 내려오는 수강생', title: '이제 혼자서도 슝', text: '수업이 끝나면 스스로 내려올 수 있도록', mobileWide: true, position: '50% 70%' },
]

export const durations = ['2시간', '3시간', '4시간'] as const

export const priceCards = [
  { ratio: '1:1', who: '강사 1명 · 수강생 1명', prices: [160000, 240000, 300000] },
  { ratio: '1:2', who: '강사 1명 · 수강생 2명', prices: [200000, 280000, 360000] },
  { ratio: '1:3', who: '강사 1명 · 수강생 3명', prices: [240000, 330000, 390000] },
] as const

export const timetable = [
  { label: '1교시', start: '09:00', end: '11:00', night: false },
  { label: '2교시', start: '11:00', end: '13:00', night: false },
  { label: '3교시', start: '13:00', end: '15:00', night: false },
  { label: '4교시', start: '15:00', end: '17:00', night: false },
  { label: '5교시', start: '18:30', end: '', night: true },
] as const

export const priceNotes = [
  '위 금액은 주중 기준입니다. 주말과 공휴일은 1인당 10,000원이 추가됩니다.',
  '리프트권은 별도이며 3시간, 4시간, 6시간권 중 선택하실 수 있습니다.',
  '장비, 의류도 별도입니다. 전화 주시면 안내해 드립니다.',
  '단체 강습은 전화로 문의해 주십시오.',
] as const

export const refundPolicy = [
  '이용일 3일 전까지 취소하시면 100% 환불해 드립니다.',
  '이용일 2일 전부터는 환불이 어렵습니다.',
  '날짜 변경은 이용일 3일 전까지 한 번 가능합니다.',
  '강습이 시작된 뒤에는 늦게 오시거나 중간에 그만두셔도 환불이 어렵습니다.',
  '리프트권과 렌탈은 받으신 뒤에는 환불이 어렵습니다.',
] as const

// Keep in sync with the FAQPage JSON-LD in index.html: the markup must match the visible text.
export const faqs = [
  { q: '엘리시안 강촌 스키 강습은 어떤 형태로 진행되나요?', a: '1:1, 1:2, 1:3 소수 정예 팀 강습으로 운영되며, 2시간·3시간·4시간 코스를 선택할 수 있습니다. 강습비에는 패찰, 보험, 헬멧이 포함됩니다.' },
  { q: '강습 요금은 얼마이고 주말 추가금이 있나요?', a: '주중 기준 1:1은 2시간 160,000원·3시간 240,000원·4시간 300,000원, 1:2는 200,000원·280,000원·360,000원, 1:3은 240,000원·330,000원·390,000원입니다. 주말과 공휴일에는 1인당 10,000원이 추가됩니다.' },
  { q: '리프트권, 장비, 의류도 강습비에 포함되나요?', a: '아니요. 리프트권(3시간·4시간·6시간권 선택)과 장비·의류 렌탈은 별도입니다. 렌탈 및 단체 강습은 전화(010-4920-5872)로 안내해 드립니다.' },
  { q: '강습 시간표와 야간 강습 가능 시간이 궁금해요.', a: '2시간 기준 1교시(09:00–11:00), 2교시(11:00–13:00), 3교시(13:00–15:00), 4교시(15:00–17:00), 5교시 야간(18:30–이후)이 있습니다. 3시간은 13:00·18:30 시작, 4시간은 09:00~15:00 시작만 가능하며 주간 슬로프는 17시에 마감합니다.' },
  { q: '어디서 만나고 몇 시까지 가야 하나요?', a: '강원 춘천시 남산면 북한강변길 688 엘리시안 강촌 스키하우스 1층 정문 앞(챌린지하우스 아님)에서 만나며, 강습 시작 최소 40분 전까지 도착해 주세요.' },
  { q: '취소·환불 및 날짜 변경 규정은 어떻게 되나요?', a: '이용일 3일 전까지 100% 환불 및 날짜 변경 1회가 가능하고, 2일 전부터는 환불이 어렵습니다. 강습 시작 후 중도 취소·지각 및 수령 완료된 리프트권·렌탈은 환불되지 않습니다.' },
] as const

export const location = {
  placeLabel: '엘리시안 강촌 강습장소',
  meetingPoint: '엘리시안 강촌 스키하우스 1층 정문 앞 (챌린지하우스가 아닙니다)',
  arrival: '강습 시작 최소 40분 전까지 도착해 주세요.',
  address: '강원 춘천시 남산면 북한강변길 688 엘리시안 강촌',
}
