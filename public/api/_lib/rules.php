<?php
declare(strict_types=1);

// Must stay in sync with src/booking.ts (checked by tests/api.test.mjs).
const SEASON_START = '2026-12-01';
const SEASON_END = '2027-03-31';
const STUDENT_COUNTS = [1, 2, 3];
const LESSON_HOURS = [2, 3, 4];
const START_TIMES = ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '18:30'];
// Lessons of three hours or more start at 13:00 or later.
const LONG_LESSON_HOURS = 3;
const LONG_LESSON_EARLIEST_START = '13:00';
const LIFT_HOURS = [2, 3, 4];
const EQUIPMENT_COUNTS = [0, 1, 2, 3];
const CLOTHING_COUNTS = [0, 1, 2, 3];
// LESSON_PRICES[students][hours]
const LESSON_PRICES = [
    1 => [2 => 160000, 3 => 240000, 4 => 300000],
    2 => [2 => 200000, 3 => 280000, 4 => 360000],
    3 => [2 => 240000, 3 => 330000, 4 => 390000],
];
const RESERVATION_STATUSES = ['received', 'confirmed', 'completed', 'cancelled'];

function today(): string
{
    $override = getenv('KSKI_TODAY');
    return is_string($override) && $override !== '' ? $override : date('Y-m-d');
}

function lesson_price(int $students, int $hours): int
{
    return LESSON_PRICES[$students][$hours];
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
        throw new ApiError(422, '시즌 내 예약 가능한 날짜를 선택해 주세요.');
    }
}

function is_start_allowed(string $start, int $hours): bool
{
    return in_array($start, START_TIMES, true) && ($hours < LONG_LESSON_HOURS || $start >= LONG_LESSON_EARLIEST_START);
}

/**
 * Validates the fields shared by customers and the admin editor.
 *
 * @return array{date: string, startTime: string, hours: int, students: int, liftHours: int, equipment: int, clothing: int, name: string, phone: string, lessonPrice: int}
 */
function validate_reservation(array $input): array
{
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
    if (!is_string($startTime) || !in_array($startTime, START_TIMES, true)) {
        throw new ApiError(422, '강습 시작 시간을 선택해 주세요.');
    }
    if (!is_start_allowed($startTime, $hours)) {
        throw new ApiError(422, '3시간 이상 강습은 13시 이후부터 시작할 수 있습니다.');
    }
    $liftHours = $input['liftHours'] ?? null;
    if (!in_array($liftHours, LIFT_HOURS, true)) {
        throw new ApiError(422, '리프트권은 2, 3, 4시간 중에서 선택해 주세요.');
    }
    $equipment = $input['equipment'] ?? null;
    if (!in_array($equipment, EQUIPMENT_COUNTS, true)) {
        throw new ApiError(422, '장비는 0~3개 중에서 선택해 주세요.');
    }
    $clothing = $input['clothing'] ?? null;
    if (!in_array($clothing, CLOTHING_COUNTS, true)) {
        throw new ApiError(422, '의류는 0~3개 중에서 선택해 주세요.');
    }

    $name = is_string($input['name'] ?? null) ? trim($input['name']) : '';
    $phone = is_string($input['phone'] ?? null) ? preg_replace('/\D/', '', $input['phone']) : '';
    if ($name === '' || mb_strlen($name) > 30) {
        throw new ApiError(422, '이름을 30자 이내로 입력해 주세요.');
    }
    if (preg_match('/^01[016789]\d{7,8}$/', $phone) !== 1) {
        throw new ApiError(422, '올바른 휴대폰 번호를 입력해 주세요.');
    }

    return [
        'date' => $date,
        'startTime' => $startTime,
        'hours' => $hours,
        'students' => $students,
        'liftHours' => $liftHours,
        'equipment' => $equipment,
        'clothing' => $clothing,
        'name' => $name,
        'phone' => $phone,
        'lessonPrice' => lesson_price($students, $hours),
    ];
}

/** Extra check for lessons booked by customers: past dates cannot be booked, but no start time is ever "full". */
function assert_lesson_not_past(string $date): void
{
    if (today() > SEASON_END) {
        throw new ApiError(422, '2026–2027 시즌 예약이 종료되었습니다.');
    }
    if ($date < today()) {
        throw new ApiError(422, '지난 날짜는 예약할 수 없습니다.');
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
