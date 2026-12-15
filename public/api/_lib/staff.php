<?php
declare(strict_types=1);

const STAFF_SESSION = 'KSKI_STAFF';
const STAFF_IDLE_SECONDS = 28800;
const STAFF_ROLES = ['admin', 'instructor'];

function normalize_username(mixed $value): string
{
    $username = is_string($value) ? strtolower(trim($value)) : '';
    if (preg_match('/^[a-z0-9_.-]{3,30}$/', $username) !== 1) {
        throw new ApiError(422, '아이디는 영문 소문자·숫자·._- 3~30자로 입력해 주세요.');
    }
    return $username;
}

function normalize_display_name(mixed $value): string
{
    $name = is_string($value) ? trim($value) : '';
    if ($name === '' || mb_strlen($name) > 30) {
        throw new ApiError(422, '이름을 30자 이내로 입력해 주세요.');
    }
    return $name;
}

/** Never exposes the password hash. */
function staff_view(array $row): array
{
    return [
        'id' => (int) $row['id'],
        'username' => $row['username'],
        'displayName' => $row['display_name'],
        'role' => $row['role'],
        'active' => (bool) $row['active'],
        'createdAt' => $row['created_at'],
    ];
}

/**
 * The signed-in staff member, re-read from the DB so deactivated or demoted accounts lose access at once.
 */
function current_staff(PDO $pdo): ?array
{
    if (!isset($_COOKIE[STAFF_SESSION])) {
        return null;
    }
    start_session(STAFF_SESSION);
    $id = $_SESSION['staff_id'] ?? null;
    $seen = $_SESSION['seen_at'] ?? 0;
    if (!is_int($id) || time() - $seen > STAFF_IDLE_SECONDS) {
        if ($id !== null) {
            sign_out(STAFF_SESSION);
        }
        return null;
    }
    $query = $pdo->prepare('SELECT * FROM staff WHERE id = ? AND active = 1');
    $query->execute([$id]);
    $row = $query->fetch();
    if ($row === false) {
        sign_out(STAFF_SESSION);
        return null;
    }
    $_SESSION['seen_at'] = time();
    return $row;
}

function staff_sign_in(int $id): void
{
    start_session(STAFF_SESSION);
    session_regenerate_id(true);
    $_SESSION['staff_id'] = $id;
    $_SESSION['seen_at'] = time();
}

function verify_staff(PDO $pdo, string $username, string $password): array
{
    $key = 'staff:' . $username;
    assert_not_throttled($pdo, $key);
    $find = $pdo->prepare('SELECT * FROM staff WHERE username = ?');
    $find->execute([$username]);
    $row = $find->fetch();
    $failure = '아이디 또는 비밀번호가 일치하지 않습니다.';
    if ($row === false) {
        password_verify($password, DUMMY_PASSWORD_HASH);
        record_login_failure($pdo, $key, $failure);
    }
    if (!password_verify($password, $row['password_hash']) || !(bool) $row['active']) {
        record_login_failure($pdo, $key, $failure);
    }
    throttle_clear($pdo, $key);
    return $row;
}

/** One-time bootstrap key from config.php ('admin_setup_key') or the KSKI_ADMIN_SETUP_KEY environment variable. */
function admin_setup_key(): string
{
    $env = getenv('KSKI_ADMIN_SETUP_KEY');
    if (is_string($env) && $env !== '') {
        return $env;
    }
    $key = config()['admin_setup_key'] ?? '';
    return is_string($key) ? $key : '';
}

function staff_exists(PDO $pdo): bool
{
    return $pdo->query('SELECT COUNT(*) FROM staff')->fetchColumn() > 0;
}

function require_staff(PDO $pdo): array
{
    return current_staff($pdo) ?? throw new ApiError(401, '로그인이 필요합니다.');
}

function require_admin(PDO $pdo): array
{
    $staff = require_staff($pdo);
    if ($staff['role'] !== 'admin') {
        throw new ApiError(403, '관리자만 사용할 수 있습니다.');
    }
    return $staff;
}
