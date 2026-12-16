<?php
declare(strict_types=1);

require __DIR__ . '/_lib/bootstrap.php';

const ADMIN_NOTE_MAX = 2000;

/**
 * Everything the signed-in staff member may see. Admins get all reservations and accounts;
 * instructors only get the reservations handed to them.
 */
function admin_state(PDO $pdo, ?array $staff): array
{
    if ($staff === null) {
        return ['staff' => null, 'setupNeeded' => !staff_exists($pdo) && admin_setup_key() !== '', 'reservations' => [], 'staffList' => [], 'settings' => null];
    }
    $order = ' ORDER BY r.lesson_date, r.start_time, r.created_at';
    $settings = null;
    if ($staff['role'] === 'admin') {
        $reservations = array_map('admin_view', $pdo->query(RESERVATION_SELECT . $order)->fetchAll());
        $staffList = array_map('staff_view', $pdo->query('SELECT * FROM staff ORDER BY role, id')->fetchAll());
        $settings = settings_view(load_settings($pdo));
    } else {
        $query = $pdo->prepare(RESERVATION_SELECT . ' WHERE r.staff_id = ?' . $order);
        $query->execute([$staff['id']]);
        $reservations = array_map('instructor_view', $query->fetchAll());
        $staffList = [];
    }
    return ['staff' => staff_view($staff), 'setupNeeded' => false, 'reservations' => $reservations, 'staffList' => $staffList, 'settings' => $settings];
}

function insert_staff(PDO $pdo, string $username, string $displayName, string $password, string $role): int
{
    try {
        $pdo->prepare('INSERT INTO staff (username, display_name, password_hash, role, active, created_at) VALUES (?, ?, ?, ?, 1, ?)')
            ->execute([$username, $displayName, password_hash($password, PASSWORD_DEFAULT), $role, now()]);
    } catch (PDOException $error) {
        if ($error->getCode() === '23000') {
            throw new ApiError(409, '이미 사용 중인 아이디입니다.');
        }
        throw $error;
    }
    return (int) $pdo->lastInsertId();
}

handle([
    'GET' => function (): array {
        $pdo = db();
        return admin_state($pdo, current_staff($pdo));
    },

    'POST:setup' => function (array $body): array {
        $pdo = db();
        $expected = admin_setup_key();
        if ($expected === '') {
            throw new ApiError(403, '관리자 초기 설정이 비활성화되어 있습니다. 서버 설정에 admin_setup_key를 먼저 입력해 주세요.');
        }
        assert_not_throttled($pdo, 'staff-setup');
        $given = is_string($body['setupKey'] ?? null) ? $body['setupKey'] : '';
        if (!hash_equals($expected, $given)) {
            record_login_failure($pdo, 'staff-setup', '설정 키가 일치하지 않습니다.');
        }
        $username = normalize_username($body['username'] ?? null);
        $displayName = normalize_display_name($body['displayName'] ?? null);
        $password = require_password($body['password'] ?? null);

        $id = with_lock($pdo, 'staff-setup', function () use ($pdo, $username, $displayName, $password): int {
            if (staff_exists($pdo)) {
                throw new ApiError(409, '이미 관리자 계정이 만들어졌습니다. 로그인해 주세요.');
            }
            return insert_staff($pdo, $username, $displayName, $password, 'admin');
        });
        throttle_clear($pdo, 'staff-setup');
        staff_sign_in($id);
        $row = $pdo->prepare('SELECT * FROM staff WHERE id = ?');
        $row->execute([$id]);
        return admin_state($pdo, $row->fetch());
    },

    'POST:login' => function (array $body): array {
        $pdo = db();
        $username = is_string($body['username'] ?? null) ? strtolower(trim($body['username'])) : '';
        $password = is_string($body['password'] ?? null) ? $body['password'] : '';
        $staff = verify_staff($pdo, $username, $password);
        staff_sign_in((int) $staff['id']);
        return admin_state($pdo, $staff);
    },

    'POST:logout' => function (): array {
        sign_out(STAFF_SESSION);
        return admin_state(db(), null);
    },

    'POST:change_password' => function (array $body): array {
        $pdo = db();
        $staff = require_staff($pdo);
        $current = is_string($body['currentPassword'] ?? null) ? $body['currentPassword'] : '';
        if (!password_verify($current, $staff['password_hash'])) {
            throw new ApiError(401, '현재 비밀번호가 일치하지 않습니다.');
        }
        $new = require_password($body['newPassword'] ?? null);
        $pdo->prepare('UPDATE staff SET password_hash = ? WHERE id = ?')->execute([password_hash($new, PASSWORD_DEFAULT), $staff['id']]);
        return admin_state($pdo, $staff);
    },

    'POST:update_reservation' => function (array $body): array {
        $pdo = db();
        $admin = require_admin($pdo);
        $id = is_string($body['id'] ?? null) ? $body['id'] : '';
        $current = find_reservation($pdo, $id);
        if ($current === null) {
            throw new ApiError(404, '예약을 찾지 못했습니다.');
        }
        $lesson = validate_reservation($body, $current, holiday_calendar($pdo));
        $status = $body['status'] ?? null;
        if (!in_array($status, RESERVATION_STATUSES, true)) {
            throw new ApiError(422, '예약 상태를 선택해 주세요.');
        }
        $note = is_string($body['adminNote'] ?? null) ? trim($body['adminNote']) : '';
        if (mb_strlen($note) > ADMIN_NOTE_MAX) {
            throw new ApiError(422, '추가 내용은 ' . ADMIN_NOTE_MAX . '자 이내로 입력해 주세요.');
        }
        $details = validate_staff_details($body, $current, $lesson['lessonPrice']);
        $cancelledAt = $status === 'cancelled' ? ($current['cancelled_at'] ?? now()) : null;
        $columns = [
            'lesson_date' => $lesson['date'], 'start_time' => $lesson['startTime'], 'hours' => $lesson['hours'], 'students' => $lesson['students'],
            'student_kids' => (int) $lesson['studentKids'], 'student_adults' => (int) $lesson['studentAdults'], 'discipline' => $lesson['discipline'], 'experience' => $lesson['experience'],
            'lift_hours' => $lesson['liftHours'], 'equipment' => $lesson['equipment'], 'clothing' => $lesson['clothing'], 'helmet' => $lesson['helmet'],
            'inquiry' => $lesson['inquiry'] === '' ? null : $lesson['inquiry'], 'name' => $lesson['name'], 'phone' => $lesson['phone'], 'email' => $lesson['email'] === '' ? null : $lesson['email'], 'lesson_price' => $lesson['lessonPrice'],
            'status' => $status, 'admin_note' => $note === '' ? null : $note, 'cancelled_at' => $cancelledAt, 'updated_at' => now(),
        ] + $details;
        $assignments = implode(', ', array_map(fn (string $column): string => "$column = ?", array_keys($columns)));
        $pdo->prepare("UPDATE reservations SET $assignments WHERE id = ?")->execute([...array_values($columns), $id]);
        return admin_state($pdo, $admin);
    },

    // Handing a reservation to an instructor is what makes it appear in that instructor's list.
    'POST:assign' => function (array $body): array {
        $pdo = db();
        $admin = require_admin($pdo);
        $id = is_string($body['id'] ?? null) ? $body['id'] : '';
        $reservation = find_reservation($pdo, $id);
        if ($reservation === null) {
            throw new ApiError(404, '예약을 찾지 못했습니다.');
        }
        $staffId = $body['staffId'] ?? null;
        if ($staffId === null) {
            $pdo->prepare('UPDATE reservations SET staff_id = NULL, delivered_at = NULL, updated_at = ? WHERE id = ?')->execute([now(), $id]);
            return admin_state($pdo, $admin);
        }
        if ($reservation['status'] === 'cancelled') {
            throw new ApiError(422, '취소된 예약은 강사에게 전달할 수 없습니다.');
        }
        $instructor = $pdo->prepare("SELECT id FROM staff WHERE id = ? AND role = 'instructor' AND active = 1");
        $instructor->execute([is_int($staffId) ? $staffId : 0]);
        if ($instructor->fetchColumn() === false) {
            throw new ApiError(422, '전달할 강사를 선택해 주세요.');
        }
        $pdo->prepare('UPDATE reservations SET staff_id = ?, delivered_at = ?, updated_at = ? WHERE id = ?')->execute([$staffId, now(), now(), $id]);
        return admin_state($pdo, $admin);
    },

    'POST:save_settings' => function (array $body): array {
        $pdo = db();
        $admin = require_admin($pdo);
        store_settings($pdo, validate_notify_settings($body, load_settings($pdo)));
        return admin_state($pdo, $admin);
    },

    // Sends a sample request through the channels that are switched on; the outcome is shown as "last result".
    'POST:test_notify' => function (): array {
        $pdo = db();
        $admin = require_admin($pdo);
        $settings = load_settings($pdo);
        if ($settings['email_enabled'] !== '1' && $settings['sheet_enabled'] !== '1') {
            throw new ApiError(422, '켜져 있는 알림이 없습니다. 먼저 설정을 저장해 주세요.');
        }
        dispatch_notifications($pdo, sample_quote_row(holiday_calendar($pdo)), true);
        return admin_state($pdo, $admin);
    },

    'POST:create_staff' => function (array $body): array {
        $pdo = db();
        $admin = require_admin($pdo);
        insert_staff($pdo, normalize_username($body['username'] ?? null), normalize_display_name($body['displayName'] ?? null), require_password($body['password'] ?? null), 'instructor');
        return admin_state($pdo, $admin);
    },

    'POST:update_staff' => function (array $body): array {
        $pdo = db();
        $admin = require_admin($pdo);
        $find = $pdo->prepare("SELECT * FROM staff WHERE id = ? AND role = 'instructor'");
        $find->execute([is_int($body['id'] ?? null) ? $body['id'] : 0]);
        $instructor = $find->fetch();
        if ($instructor === false) {
            throw new ApiError(404, '강사 계정을 찾지 못했습니다.');
        }
        if (array_key_exists('active', $body) && !is_bool($body['active'])) {
            throw new ApiError(422, '계정 사용 여부가 올바르지 않습니다.');
        }
        $displayName = array_key_exists('displayName', $body) ? normalize_display_name($body['displayName']) : $instructor['display_name'];
        $passwordHash = array_key_exists('password', $body) ? password_hash(require_password($body['password']), PASSWORD_DEFAULT) : $instructor['password_hash'];
        $active = array_key_exists('active', $body) ? (int) $body['active'] : (int) $instructor['active'];
        $pdo->prepare('UPDATE staff SET display_name = ?, password_hash = ?, active = ? WHERE id = ?')->execute([$displayName, $passwordHash, $active, $instructor['id']]);
        return admin_state($pdo, $admin);
    },
]);
