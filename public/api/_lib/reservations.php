<?php
declare(strict_types=1);

const RESERVATION_SELECT = 'SELECT r.*, s.display_name AS staff_name
    FROM reservations r
    LEFT JOIN staff s ON s.id = r.staff_id';

/** The quote request fields shared by every view. */
function lesson_view(array $row): array
{
    return [
        'id' => $row['id'],
        'date' => $row['lesson_date'],
        'startTime' => $row['start_time'],
        'hours' => (int) $row['hours'],
        'students' => (int) $row['students'],
        'studentKids' => (bool) $row['student_kids'],
        'studentAdults' => (bool) $row['student_adults'],
        'discipline' => (string) $row['discipline'],
        'experience' => (string) $row['experience'],
        'liftHours' => (int) $row['lift_hours'],
        'equipment' => (int) $row['equipment'],
        'clothing' => (int) $row['clothing'],
        'helmet' => (int) $row['helmet'],
        'inquiry' => (string) ($row['inquiry'] ?? ''),
        'name' => $row['name'],
        'phone' => $row['phone'],
        'status' => $row['status'],
    ];
}

/** What a customer sees right after sending a quote request. */
function customer_view(array $row): array
{
    return lesson_view($row) + [
        'createdAt' => $row['created_at'],
        'lessonPrice' => (int) $row['lesson_price'],
    ];
}

/** What an instructor sees about a reservation handed to them (no price). */
function instructor_view(array $row): array
{
    return lesson_view($row) + [
        'adminNote' => (string) ($row['admin_note'] ?? ''),
        'deliveredAt' => $row['delivered_at'],
        'progress' => (string) ($row['progress'] ?? ''),
        'age' => (string) ($row['age'] ?? ''),
        'neededEquipment' => (string) ($row['needed_equipment'] ?? ''),
    ];
}

function admin_view(array $row): array
{
    $lessonPrice = (int) $row['lesson_price'];
    $lift = (int) $row['lift_amount'];
    $equipment = (int) $row['equipment_amount'];
    $clothing = (int) $row['clothing_amount'];
    $discount = (int) $row['discount_amount'];
    $deposit = (int) $row['deposit'];
    $balance = (int) $row['balance'];
    return customer_view($row) + [
        'email' => (string) ($row['email'] ?? ''),
        'adminNote' => (string) ($row['admin_note'] ?? ''),
        'staffId' => $row['staff_id'] === null ? null : (int) $row['staff_id'],
        'staffName' => $row['staff_name'],
        'deliveredAt' => $row['delivered_at'],
        'updatedAt' => $row['updated_at'],
        'progress' => (string) ($row['progress'] ?? ''),
        'age' => (string) ($row['age'] ?? ''),
        'neededEquipment' => (string) ($row['needed_equipment'] ?? ''),
        'liftAmount' => $lift,
        'equipmentAmount' => $equipment,
        'clothingAmount' => $clothing,
        'discountAmount' => $discount,
        'totalAmount' => total_amount($lessonPrice, $lift, $equipment, $clothing, $discount),
        // null means "automatic": the default share of the lesson fee is used.
        'instructorFee' => $row['instructor_fee'] === null ? null : (int) $row['instructor_fee'],
        'instructorFeeAmount' => $row['instructor_fee'] === null ? default_instructor_fee($lessonPrice) : (int) $row['instructor_fee'],
        'deposit' => $deposit,
        'balance' => $balance,
        'paidTotal' => $deposit + $balance,
    ];
}

function find_reservation(PDO $pdo, string $id): ?array
{
    $query = $pdo->prepare(RESERVATION_SELECT . ' WHERE r.id = ?');
    $query->execute([$id]);
    $row = $query->fetch();
    return $row === false ? null : $row;
}

function uuid4(): string
{
    $bytes = random_bytes(16);
    $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
    $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
}
