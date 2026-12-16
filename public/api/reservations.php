<?php
declare(strict_types=1);

require __DIR__ . '/_lib/bootstrap.php';

handle([
    'GET' => function (): array {
        return ['holidays' => holiday_calendar(db())];
    },

    'POST:create' => function (array $body): array {
        $pdo = db();
        $lesson = validate_reservation($body, null, holiday_calendar($pdo));
        if (($body['privacyAgreed'] ?? false) !== true) {
            throw new ApiError(422, '개인정보 수집·이용에 동의해 주세요.');
        }
        assert_lesson_not_past($lesson['date']);
        throttle_quote($pdo);

        $row = [
            'id' => uuid4(),
            'lesson_date' => $lesson['date'],
            'start_time' => $lesson['startTime'],
            'hours' => $lesson['hours'],
            'students' => $lesson['students'],
            'student_kids' => (int) $lesson['studentKids'],
            'student_adults' => (int) $lesson['studentAdults'],
            'discipline' => $lesson['discipline'],
            'experience' => $lesson['experience'],
            'lift_hours' => $lesson['liftHours'],
            'equipment' => $lesson['equipment'],
            'clothing' => $lesson['clothing'],
            'helmet' => $lesson['helmet'],
            'inquiry' => $lesson['inquiry'] === '' ? null : $lesson['inquiry'],
            'name' => $lesson['name'],
            'phone' => $lesson['phone'],
            'email' => $lesson['email'],
            'lesson_price' => $lesson['lessonPrice'],
            'status' => 'received',
            'privacy_agreed_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ];
        $columns = implode(', ', array_keys($row));
        $placeholders = implode(', ', array_fill(0, count($row), '?'));
        $pdo->prepare("INSERT INTO reservations ($columns) VALUES ($placeholders)")->execute(array_values($row));

        notify_new_request($pdo, $row['id']);
        return ['reservation' => customer_view(find_reservation($pdo, $row['id']))];
    },
]);
