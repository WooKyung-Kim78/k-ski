<?php
declare(strict_types=1);

const FAILURE_WINDOW_SECONDS = 900;
const MAX_FAILURES_PER_EMAIL = 5;
const MAX_FAILURES_PER_IP = 30;
// Quote requests are throttled per IP address with the same table; this key keeps them out of the login lockout counts.
const QUOTE_THROTTLE_KEY = 'quote-request';
const MAX_QUOTES_PER_IP_PER_HOUR = 20;
// Verified against when the username is unknown so response time does not reveal registered accounts.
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

function start_session(string $name): void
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

function sign_out(string $name): void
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

// $email is the throttle key: "staff:<username>" for staff logins.
function assert_not_throttled(PDO $pdo, string $email): void
{
    $since = date('Y-m-d H:i:s', time() - FAILURE_WINDOW_SECONDS);
    $byEmail = $pdo->prepare('SELECT COUNT(*) FROM login_failures WHERE email = ? AND failed_at >= ?');
    $byEmail->execute([$email, $since]);
    $byIp = $pdo->prepare('SELECT COUNT(*) FROM login_failures WHERE ip = ? AND email <> ? AND failed_at >= ?');
    $byIp->execute([client_ip(), QUOTE_THROTTLE_KEY, $since]);
    if ((int) $byEmail->fetchColumn() >= MAX_FAILURES_PER_EMAIL || (int) $byIp->fetchColumn() >= MAX_FAILURES_PER_IP) {
        throw new ApiError(429, '비밀번호 오류가 여러 번 발생했습니다. 15분 후 다시 시도해 주세요.');
    }
}

function throttle_clear(PDO $pdo, string $key): void
{
    $pdo->prepare('DELETE FROM login_failures WHERE email = ?')->execute([$key]);
}

/** Counts this quote request against the caller's IP address and rejects it when the hourly limit is reached. */
function throttle_quote(PDO $pdo): void
{
    $count = $pdo->prepare('SELECT COUNT(*) FROM login_failures WHERE email = ? AND ip = ? AND failed_at >= ?');
    $count->execute([QUOTE_THROTTLE_KEY, client_ip(), date('Y-m-d H:i:s', time() - 3600)]);
    if ((int) $count->fetchColumn() >= MAX_QUOTES_PER_IP_PER_HOUR) {
        throw new ApiError(429, '짧은 시간에 신청이 너무 많습니다. 잠시 후 다시 시도하거나 전화로 문의해 주세요.');
    }
    $pdo->prepare('INSERT INTO login_failures (email, ip, failed_at) VALUES (?, ?, ?)')->execute([QUOTE_THROTTLE_KEY, client_ip(), now()]);
}

function record_login_failure(PDO $pdo, string $key, string $message = '아이디 또는 비밀번호가 일치하지 않습니다.'): never
{
    $pdo->prepare('DELETE FROM login_failures WHERE failed_at < ?')->execute([date('Y-m-d H:i:s', time() - 86400)]);
    $pdo->prepare('INSERT INTO login_failures (email, ip, failed_at) VALUES (?, ?, ?)')->execute([$key, client_ip(), now()]);
    throw new ApiError(401, $message);
}
