<?php
declare(strict_types=1);

// Must stay in sync with src/booking.ts (checked by tests/api.test.mjs).
const SEASON_START = '2026-12-01';
const SEASON_END = '2027-03-31';
const STUDENT_COUNTS = [1, 2, 3];
const LESSON_HOURS = [2, 3, 4];
const START_TIMES = ['09:00', '11:00', '13:00', '15:00', '18:30'];
// Start times allowed for each lesson length (the daytime slope closes at 17:00).
const ALLOWED_STARTS = [
    2 => ['09:00', '11:00', '13:00', '15:00', '18:30'],
    3 => ['13:00', '18:30'],
    4 => ['09:00', '11:00', '13:00', '15:00'],
];
// 0 means no lift ticket is needed.
const LIFT_HOURS = [0, 3, 4, 6];
const EQUIPMENT_COUNTS = [0, 1, 2, 3];
const CLOTHING_COUNTS = [0, 1, 2, 3];
const HELMET_COUNTS = [0, 1, 2, 3];
const DISCIPLINES = ['ski' => '스키강습', 'board' => '보드강습'];
const EXPERIENCES = ['beginner' => '무(입문과정)', 'basic' => '유(초급과정)', 'advanced' => '유(중상급)'];
const INQUIRY_MAX = 1000;
// LESSON_PRICES[students][hours] are weekday prices; weekends and public holidays add WEEKEND_SURCHARGE per student.
const LESSON_PRICES = [
    1 => [2 => 160000, 3 => 240000, 4 => 300000],
    2 => [2 => 200000, 3 => 280000, 4 => 360000],
    3 => [2 => 240000, 3 => 330000, 4 => 390000],
];
const WEEKEND_SURCHARGE = 10000;
// Public holidays (including substitute holidays) inside the season. Extend this list when the season dates change.
const HOLIDAYS = [
    '2026-12-25' => '성탄절',
    '2027-01-01' => '신정',
    '2027-02-06' => '설날 연휴',
    '2027-02-07' => '설날',
    '2027-02-08' => '설날 연휴',
    '2027-02-09' => '대체공휴일',
    '2027-03-01' => '삼일절',
];
const RESERVATION_STATUSES = ['received', 'confirmed', 'completed', 'cancelled'];

function today(): string
{
    $override = getenv('KSKI_TODAY');
    return is_string($override) && $override !== '' ? $override : date('Y-m-d');
}

/** 'holiday', 'weekend' or 'weekday' for a YYYY-MM-DD date. */
function day_kind(string $date, array $holidays = HOLIDAYS): string
{
    if (isset($holidays[$date])) {
        return 'holiday';
    }
    return in_array((new DateTimeImmutable($date . ' 12:00:00'))->format('w'), ['0', '6'], true) ? 'weekend' : 'weekday';
}

function lesson_price(string $date, int $students, int $hours, array $holidays = HOLIDAYS): int
{
    return LESSON_PRICES[$students][$hours] + (day_kind($date, $holidays) === 'weekday' ? 0 : WEEKEND_SURCHARGE * $students);
}

function end_time(string $start, int $hours): string
{
    [$hour, $minute] = array_map('intval', explode(':', $start));
    $total = $hour * 60 + $minute + $hours * 60;
    return sprintf('%02d:%02d', intdiv($total, 60), $total % 60);
}

function is_calendar_date(mixed $value): bool
{
    if (!is_string($value) || preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $value, $m) !== 1) {
        return false;
    }
    return checkdate((int) $m[2], (int) $m[3], (int) $m[1]);
}

function assert_season_date(mixed $date): void
{
    if (!is_calendar_date($date) || $date < SEASON_START || $date > SEASON_END) {
        throw new ApiError(422, '시즌 내 강습 날짜를 선택해 주세요.');
    }
}

function is_start_allowed(string $start, int $hours): bool
{
    return in_array($start, ALLOWED_STARTS[$hours] ?? [], true);
}

/**
 * Validates the fields shared by customers and the admin editor.
 *
 * For the admin editor $current is the stored row: the new quote fields may be left out (the stored values are kept),
 * and a start time or price that did not change is not re-checked, so older requests stay editable.
 *
 * @return array{date: string, startTime: string, hours: int, students: int, studentKids: bool, studentAdults: bool, discipline: string, experience: string, liftHours: int, equipment: int, clothing: int, helmet: int, inquiry: string, name: string, phone: string, email: string, lessonPrice: int}
 */
function validate_reservation(array $input, ?array $current = null, array $holidays = HOLIDAYS): array
{
    $keep = static fn (string $key, string $column): mixed => array_key_exists($key, $input) || $current === null ? ($input[$key] ?? null) : $current[$column];

    $date = $input['date'] ?? null;
    assert_season_date($date);

    $students = $input['students'] ?? null;
    if (!in_array($students, STUDENT_COUNTS, true)) {
        throw new ApiError(422, '수강생은 1~3명 중에서 선택해 주세요.');
    }
    $hours = $input['hours'] ?? null;
    if (!in_array($hours, LESSON_HOURS, true)) {
        throw new ApiError(422, '강습 시간은 2, 3, 4시간 중에서 선택해 주세요.');
    }
    $startTime = $input['startTime'] ?? null;
    if (!is_string($startTime) || preg_match('/^\d{2}:\d{2}$/', $startTime) !== 1) {
        throw new ApiError(422, '강습 시작 시간을 선택해 주세요.');
    }
    $startUnchanged = $current !== null && $current['start_time'] === $startTime && (int) $current['hours'] === $hours;
    if (!$startUnchanged) {
        if (!in_array($startTime, START_TIMES, true)) {
            throw new ApiError(422, '강습 시작 시간을 선택해 주세요.');
        }
        if (!is_start_allowed($startTime, $hours)) {
            throw new ApiError(422, '3시간 강습은 13:00·18:30, 4시간 강습은 09:00~15:00 시작만 선택할 수 있습니다.');
        }
    }
    $liftHours = $input['liftHours'] ?? null;
    $legacyLiftUnchanged = $current !== null && (int) $current['lift_hours'] === 2 && $liftHours === 2;
    if (!in_array($liftHours, LIFT_HOURS, true) && !$legacyLiftUnchanged) {
        throw new ApiError(422, '리프트권은 필요 없음 또는 3, 4, 6시간권 중에서 선택해 주세요.');
    }
    $equipment = $input['equipment'] ?? null;
    if (!in_array($equipment, EQUIPMENT_COUNTS, true)) {
        throw new ApiError(422, '장비는 0~3개 중에서 선택해 주세요.');
    }
    $clothing = $input['clothing'] ?? null;
    if (!in_array($clothing, CLOTHING_COUNTS, true)) {
        throw new ApiError(422, '의류는 0~3개 중에서 선택해 주세요.');
    }
    $helmet = $keep('helmet', 'helmet');
    if (!in_array($helmet, HELMET_COUNTS, true)) {
        throw new ApiError(422, '헬멧은 0~3개 중에서 선택해 주세요.');
    }

    $kids = $keep('studentKids', 'student_kids');
    $adults = $keep('studentAdults', 'student_adults');
    $kids = is_bool($kids) ? $kids : (is_int($kids) ? $kids === 1 : null);
    $adults = is_bool($adults) ? $adults : (is_int($adults) ? $adults === 1 : null);
    if ($kids === null || $adults === null || ($current === null && !$kids && !$adults)) {
        throw new ApiError(422, '강습생(유아/초등생, 중/고등/성인)을 선택해 주세요.');
    }
    // Requests saved before these fields existed have empty values; only the admin editor may keep them.
    $discipline = $keep('discipline', 'discipline');
    if (!(is_string($discipline) && (isset(DISCIPLINES[$discipline]) || ($current !== null && $discipline === '')))) {
        throw new ApiError(422, '종목(스키강습·보드강습)을 선택해 주세요.');
    }
    $experience = $keep('experience', 'experience');
    if (!(is_string($experience) && (isset(EXPERIENCES[$experience]) || ($current !== null && $experience === '')))) {
        throw new ApiError(422, '경험(입문·초급·중상급)을 선택해 주세요.');
    }
    $inquiry = $keep('inquiry', 'inquiry') ?? '';
    $inquiry = is_string($inquiry) ? trim($inquiry) : null;
    if ($inquiry === null || mb_strlen($inquiry) > INQUIRY_MAX) {
        throw new ApiError(422, '추가 문의사항은 ' . INQUIRY_MAX . '자 이내로 입력해 주세요.');
    }

    $name = is_string($input['name'] ?? null) ? trim($input['name']) : '';
    $phone = is_string($input['phone'] ?? null) ? preg_replace('/\D/', '', $input['phone']) : '';
    if ($name === '' || mb_strlen($name) > 30) {
        throw new ApiError(422, '이름을 30자 이내로 입력해 주세요.');
    }
    if (preg_match('/^01[016789]\d{7,8}$/', $phone) !== 1) {
        throw new ApiError(422, '올바른 휴대폰 번호를 입력해 주세요.');
    }
    // Requests saved before the e-mail question existed have none; only the admin editor may keep that.
    $email = $keep('email', 'email') ?? '';
    $email = is_string($email) ? strtolower(trim($email)) : null;
    if ($email === null || ($email === '' && $current === null)) {
        throw new ApiError(422, '올바른 이메일 주소를 입력해 주세요.');
    }
    $email = $email === '' ? '' : normalize_email($email);

    return [
        'date' => $date,
        'startTime' => $startTime,
        'hours' => $hours,
        'students' => $students,
        'studentKids' => $kids,
        'studentAdults' => $adults,
        'discipline' => $discipline,
        'experience' => $experience,
        'liftHours' => $liftHours,
        'equipment' => $equipment,
        'clothing' => $clothing,
        'helmet' => $helmet,
        'inquiry' => $inquiry,
        'name' => $name,
        'phone' => $phone,
        'email' => $email,
        // A price already quoted does not change when only other fields are edited.
        'lessonPrice' => $current !== null && $current['lesson_date'] === $date && (int) $current['students'] === $students && (int) $current['hours'] === $hours
            ? (int) $current['lesson_price']
            : lesson_price($date, $students, $hours, $holidays),
    ];
}

/** Extra check for quotes requested by customers: past dates are rejected, but no start time is ever "full". */
function assert_lesson_not_past(string $date): void
{
    if (today() > SEASON_END) {
        throw new ApiError(422, '2026–2027 시즌 견적 신청이 종료되었습니다.');
    }
    if ($date < today()) {
        throw new ApiError(422, '지난 날짜는 신청할 수 없습니다.');
    }
}

// Fields only staff fill in (never shown to customers). Amounts are whole won.
const STAFF_TEXT_FIELDS = ['progress' => 'progress', 'age' => 'age', 'neededEquipment' => 'needed_equipment'];
const STAFF_AMOUNT_FIELDS = ['liftAmount' => 'lift_amount', 'equipmentAmount' => 'equipment_amount', 'clothingAmount' => 'clothing_amount', 'discountAmount' => 'discount_amount', 'deposit' => 'deposit', 'balance' => 'balance'];
const STAFF_TEXT_MAX = 200;
const AMOUNT_MAX = 100000000;
// The instructor's share defaults to this percentage of the lesson fee.
const INSTRUCTOR_FEE_PERCENT = 80;

function default_instructor_fee(int $lessonPrice): int
{
    return intdiv($lessonPrice * INSTRUCTOR_FEE_PERCENT, 100);
}

/** 총 금액 = 강습비 + 리프트 + 장비 + 의류 − 할인 */
function total_amount(int $lessonPrice, int $lift, int $equipment, int $clothing, int $discount): int
{
    return $lessonPrice + $lift + $equipment + $clothing - $discount;
}

/**
 * Reads the staff-only fields. A field missing from $input keeps its value from $current (a reservations row).
 *
 * @return array<string, int|string|null> column => value
 */
function validate_staff_details(array $input, array $current, int $lessonPrice): array
{
    $values = [];
    foreach (STAFF_TEXT_FIELDS as $key => $column) {
        if (!array_key_exists($key, $input)) {
            $values[$column] = $current[$column];
            continue;
        }
        $text = is_string($input[$key]) ? trim($input[$key]) : ($input[$key] === null ? '' : false);
        if ($text === false || mb_strlen($text) > STAFF_TEXT_MAX) {
            throw new ApiError(422, '진도·나이·필요장비는 ' . STAFF_TEXT_MAX . '자 이내의 글자로 입력해 주세요.');
        }
        $values[$column] = $text === '' ? null : $text;
    }
    foreach (STAFF_AMOUNT_FIELDS as $key => $column) {
        $amount = array_key_exists($key, $input) ? $input[$key] : (int) $current[$column];
        if (!is_int($amount) || $amount < 0 || $amount > AMOUNT_MAX) {
            throw new ApiError(422, '금액은 0원 이상의 숫자로 입력해 주세요.');
        }
        $values[$column] = $amount;
    }
    $fee = array_key_exists('instructorFee', $input) ? $input['instructorFee'] : ($current['instructor_fee'] === null ? null : (int) $current['instructor_fee']);
    if ($fee !== null && (!is_int($fee) || $fee < 0 || $fee > AMOUNT_MAX)) {
        throw new ApiError(422, '강사 금액은 0원 이상의 숫자로 입력해 주세요.');
    }
    $values['instructor_fee'] = $fee;
    if (total_amount($lessonPrice, $values['lift_amount'], $values['equipment_amount'], $values['clothing_amount'], $values['discount_amount']) < 0) {
        throw new ApiError(422, '할인 금액이 총 금액보다 클 수 없습니다.');
    }
    return $values;
}
