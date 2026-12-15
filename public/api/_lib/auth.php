<?php
declare(strict_types=1);

const SESSION_IDLE_SECONDS = 7200;
const FAILURE_WINDOW_SECONDS = 900;
const MAX_FAILURES_PER_EMAIL = 5;
const MAX_FAILURES_PER_IP = 30;
// Verified against when the email is unknown so response time does not reveal registered emails.
const DUMMY_PASSWORD_HASH = '$2y$12$PdO1TR.eJ8AF0BKRYDmAJOx8aJtgvx7VWUoIu375GjE.kLXEQnxUq';

function normalize_email(mixed $value): string
{
    $email = is_string($value) ? strtolower(trim($value)) : '';
    if ($email === '' || strlen($email) > 254 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
        throw new ApiError(422, '올바른 이메일 주소를 입력해 주세요.');
    }
    return $email;
}

function require_password(mixed $value): string
{
    // bcrypt ignores bytes after the 72nd, so longer passwords would be silently truncated.
    if (!is_string($value) || mb_strlen($value) < 8 || strlen($value) > 72) {
        throw new ApiError(422, '비밀번호는 8자 이상 72바이트 이하로 입력해 주세요.');
    }
    return $value;
}

// Customers and staff use separate cookies so signing in as one never replaces the other.
function start_session(string $name = 'KSKI_SESSION'): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || strtolower($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_name($name);
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'secure' => $https,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

/**
 * @return array{id: int, email: string}|null
 */
function current_customer(): ?array
{
    if (!isset($_COOKIE['KSKI_SESSION'])) {
        return null;
    }
    start_session();
    $id = $_SESSION['customer_id'] ?? null;
    $seen = $_SESSION['seen_at'] ?? 0;
    if (!is_int($id) || time() - $seen > SESSION_IDLE_SECONDS) {
        if ($id !== null) {
            sign_out();
        }
        return null;
    }
    $_SESSION['seen_at'] = time();
    return ['id' => $id, 'email' => (string) $_SESSION['email']];
}

function sign_in(int $id, string $email): void
{
    start_session();
    session_regenerate_id(true);
    $_SESSION['customer_id'] = $id;
    $_SESSION['email'] = $email;
    $_SESSION['seen_at'] = time();
}

function sign_out(string $name = 'KSKI_SESSION'): void
{
    start_session($name);
    $_SESSION = [];
    $params = session_get_cookie_params();
    setcookie(session_name(), '', [
        'expires' => time() - 3600,
        'path' => $params['path'],
        'secure' => $params['secure'],
        'httponly' => $params['httponly'],
        'samesite' => $params['samesite'],
    ]);
    session_destroy();
}

function client_ip(): string
{
    return substr((string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown'), 0, 45);
}

// $email is the throttle key: a customer email, or "staff:<username>" for staff logins.
function assert_not_throttled(PDO $pdo, string $email): void
{
    $since = date('Y-m-d H:i:s', time() - FAILURE_WINDOW_SECONDS);
    $byEmail = $pdo->prepare('SELECT COUNT(*) FROM login_failures WHERE email = ? AND failed_at >= ?');
    $byEmail->execute([$email, $since]);
    $byIp = $pdo->prepare('SELECT COUNT(*) FROM login_failures WHERE ip = ? AND failed_at >= ?');
    $byIp->execute([client_ip(), $since]);
    if ((int) $byEmail->fetchColumn() >= MAX_FAILURES_PER_EMAIL || (int) $byIp->fetchColumn() >= MAX_FAILURES_PER_IP) {
        throw new ApiError(429, '비밀번호 오류가 여러 번 발생했습니다. 15분 후 다시 시도해 주세요.');
    }
}

function throttle_clear(PDO $pdo, string $key): void
{
    $pdo->prepare('DELETE FROM login_failures WHERE email = ?')->execute([$key]);
}

/**
 * Returns the customer row for the email, or null when no customer exists yet.
 * Throws 401 on a wrong password so callers never proceed with an unverified account.
 *
 * @return array{id: int, email: string}|null
 */
function verify_customer(PDO $pdo, string $email, string $password): ?array
{
    assert_not_throttled($pdo, $email);
    $find = $pdo->prepare('SELECT id, password_hash FROM customers WHERE email = ?');
    $find->execute([$email]);
    $row = $find->fetch();
    if ($row === false) {
        password_verify($password, DUMMY_PASSWORD_HASH);
        return null;
    }
    if (!password_verify($password, $row['password_hash'])) {
        record_login_failure($pdo, $email);
    }
    throttle_clear($pdo, $email);
    if (password_needs_rehash($row['password_hash'], PASSWORD_DEFAULT)) {
        $pdo->prepare('UPDATE customers SET password_hash = ? WHERE id = ?')->execute([password_hash($password, PASSWORD_DEFAULT), $row['id']]);
    }
    return ['id' => (int) $row['id'], 'email' => $email];
}

function record_login_failure(PDO $pdo, string $key, string $message = '이메일 또는 비밀번호가 일치하지 않습니다.'): never
{
    $pdo->prepare('DELETE FROM login_failures WHERE failed_at < ?')->execute([date('Y-m-d H:i:s', time() - 86400)]);
    $pdo->prepare('INSERT INTO login_failures (email, ip, failed_at) VALUES (?, ?, ?)')->execute([$key, client_ip(), now()]);
    throw new ApiError(401, $message);
}
