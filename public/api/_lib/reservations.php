<?php
declare(strict_types=1);

const RESERVATION_SELECT = 'SELECT r.*, c.email AS customer_email, s.display_name AS staff_name
    FROM reservations r
    JOIN customers c ON c.id = r.customer_id
    LEFT JOIN staff s ON s.id = r.staff_id';

/** What a customer sees about their own reservation. */
function customer_view(array $row): array
{
    return [
        'id' => $row['id'],
        'createdAt' => $row['created_at'],
        'date' => $row['lesson_date'],
        'startTime' => $row['start_time'],
        'hours' => (int) $row['hours'],
        'students' => (int) $row['students'],
        'liftHours' => (int) $row['lift_hours'],
        'equipment' => (int) $row['equipment'],
        'clothing' => (int) $row['clothing'],
        'name' => $row['name'],
        'phone' => $row['phone'],
        'lessonPrice' => (int) $row['lesson_price'],
        'status' => $row['status'],
    ];
}

/** What an instructor sees about a reservation handed to them (no email, no price). */
function instructor_view(array $row): array
{
    return [
        'id' => $row['id'],
        'date' => $row['lesson_date'],
        'startTime' => $row['start_time'],
        'hours' => (int) $row['hours'],
        'students' => (int) $row['students'],
        'liftHours' => (int) $row['lift_hours'],
        'equipment' => (int) $row['equipment'],
        'clothing' => (int) $row['clothing'],
        'name' => $row['name'],
        'phone' => $row['phone'],
        'status' => $row['status'],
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
        'email' => $row['customer_email'],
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

function customer_reservations(PDO $pdo, int $customerId): array
{
    $query = $pdo->prepare(RESERVATION_SELECT . " WHERE r.customer_id = ? AND r.status <> 'cancelled' ORDER BY r.created_at DESC, r.id");
    $query->execute([$customerId]);
    return array_map('customer_view', $query->fetchAll());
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
