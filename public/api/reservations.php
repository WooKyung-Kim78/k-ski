<?php
declare(strict_types=1);

require __DIR__ . '/_lib/bootstrap.php';

function require_customer(): array
{
    return current_customer() ?? throw new ApiError(401, '로그인이 만료되었습니다. 이메일과 비밀번호로 다시 조회해 주세요.');
}

handle([
    'GET' => function (): array {
        $customer = current_customer();
        return $customer === null
            ? ['email' => null, 'reservations' => []]
            : ['email' => $customer['email'], 'reservations' => customer_reservations(db(), $customer['id'])];
    },

    'POST:create' => function (array $body): array {
        $lesson = validate_reservation($body);
        assert_lesson_not_past($lesson['date']);
        $pdo = db();

        if (array_key_exists('email', $body)) {
            $email = normalize_email($body['email']);
            $password = require_password($body['password'] ?? null);
            $customer = verify_customer($pdo, $email, $password);
            $passwordHash = $customer === null ? password_hash($password, PASSWORD_DEFAULT) : null;
        } else {
            $customer = require_customer();
            $email = $customer['email'];
            $passwordHash = null;
        }

        // The lock keeps "create the account, then the reservation" atomic for one email.
        $saved = with_lock($pdo, 'customer:' . $email, function () use ($pdo, $lesson, $customer, $email, $passwordHash): array {
            if ($customer === null) {
                try {
                    $pdo->prepare('INSERT INTO customers (email, password_hash, created_at) VALUES (?, ?, ?)')
                        ->execute([$email, $passwordHash, now()]);
                } catch (PDOException $error) {
                    if ($error->getCode() === '23000') {
                        throw new ApiError(409, '같은 이메일로 동시에 예약이 진행되었습니다. 다시 시도해 주세요.');
                    }
                    throw $error;
                }
                $customer = ['id' => (int) $pdo->lastInsertId(), 'email' => $email];
            }

            $row = [
                'id' => uuid4(),
                'customer_id' => $customer['id'],
                'lesson_date' => $lesson['date'],
                'start_time' => $lesson['startTime'],
                'hours' => $lesson['hours'],
                'students' => $lesson['students'],
                'lift_hours' => $lesson['liftHours'],
                'equipment' => $lesson['equipment'],
                'clothing' => $lesson['clothing'],
                'name' => $lesson['name'],
                'phone' => $lesson['phone'],
                'lesson_price' => $lesson['lessonPrice'],
                'status' => 'received',
                'created_at' => now(),
                'updated_at' => now(),
            ];
            $columns = implode(', ', array_keys($row));
            $placeholders = implode(', ', array_fill(0, count($row), '?'));
            $pdo->prepare("INSERT INTO reservations ($columns) VALUES ($placeholders)")->execute(array_values($row));

            return ['customer' => $customer, 'id' => $row['id']];
        });

        sign_in($saved['customer']['id'], $saved['customer']['email']);
        return ['email' => $saved['customer']['email'], 'reservation' => customer_view(find_reservation($pdo, $saved['id']))];
    },

    'POST:cancel' => function (array $body): array {
        $customer = require_customer();
        $id = $body['id'] ?? null;
        if (!is_string($id) || $id === '') {
            throw new ApiError(422, '취소할 예약을 선택해 주세요.');
        }
        $pdo = db();
        $cancel = $pdo->prepare("UPDATE reservations SET status = 'cancelled', cancelled_at = ?, updated_at = ? WHERE id = ? AND customer_id = ? AND status IN ('received', 'confirmed')");
        $cancel->execute([now(), now(), $id, $customer['id']]);
        if ($cancel->rowCount() === 0) {
            throw new ApiError(404, '취소할 예약을 찾지 못했습니다. 이미 취소되었거나 완료된 예약일 수 있습니다.');
        }
        return ['email' => $customer['email'], 'reservations' => customer_reservations($pdo, $customer['id'])];
    },
]);
