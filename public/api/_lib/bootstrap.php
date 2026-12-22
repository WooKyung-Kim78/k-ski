<?php
declare(strict_types=1);

date_default_timezone_set('Asia/Seoul');
mb_internal_encoding('UTF-8');

require __DIR__ . '/rules.php';
require __DIR__ . '/auth.php';
require __DIR__ . '/reservations.php';
require __DIR__ . '/notify.php';
require __DIR__ . '/staff.php';

final class ApiError extends RuntimeException
{
    public function __construct(public readonly int $status, string $message)
    {
        parent::__construct($message);
    }
}

function config(): array
{
    static $config = null;
    if ($config === null) {
        $dsn = getenv('KSKI_DB_DSN');
        if (is_string($dsn) && $dsn !== '') {
            $config = ['dsn' => $dsn, 'user' => null, 'password' => null];
        } else {
            $file = __DIR__ . '/config.php';
            if (!is_file($file)) {
                throw new RuntimeException('api/_lib/config.php is missing. Copy config.sample.php and fill in the DB settings.');
            }
            $config = require $file;
        }
    }
    return $config;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $config = config();
        $pdo = new PDO($config['dsn'], $config['user'] ?? null, $config['password'] ?? null, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        if (is_sqlite($pdo)) {
            $pdo->exec('PRAGMA foreign_keys = ON');
            $pdo->exec('PRAGMA busy_timeout = 5000');
        }
    }
    return $pdo;
}

function is_sqlite(PDO $pdo): bool
{
    return $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'sqlite';
}

function now(): string
{
    return date('Y-m-d H:i:s');
}

/**
 * Serializes concurrent writers for one key so capacity checks and inserts stay atomic.
 */
function with_lock(PDO $pdo, string $key, callable $work): mixed
{
    if (is_sqlite($pdo)) {
        $pdo->exec('BEGIN IMMEDIATE');
        try {
            $result = $work();
            $pdo->exec('COMMIT');
            return $result;
        } catch (Throwable $error) {
            $pdo->exec('ROLLBACK');
            throw $error;
        }
    }

    $lock = $pdo->prepare('SELECT GET_LOCK(?, 5)');
    $lock->execute(['kski:' . md5($key)]);
    if ((int) $lock->fetchColumn() !== 1) {
        throw new ApiError(503, '예약 요청이 몰리고 있습니다. 잠시 후 다시 시도해 주세요.');
    }
    try {
        $pdo->beginTransaction();
        $result = $work();
        $pdo->commit();
        return $result;
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    } finally {
        $pdo->prepare('SELECT RELEASE_LOCK(?)')->execute(['kski:' . md5($key)]);
    }
}

function read_json(): array
{
    if (!str_starts_with(strtolower($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json')) {
        throw new ApiError(415, 'JSON 형식으로 요청해 주세요.');
    }
    $raw = file_get_contents('php://input', length: 20000);
    try {
        $data = json_decode((string) $raw, true, 8, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        throw new ApiError(400, '요청 형식이 올바르지 않습니다.');
    }
    if (!is_array($data)) {
        throw new ApiError(400, '요청 형식이 올바르지 않습니다.');
    }
    return $data;
}

function respond(int $status, array $body): never
{
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    exit;
}

/**
 * @param array<string, callable(): array> $routes keyed by "GET" or "POST:<action>"
 */
function handle(array $routes): never
{
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');

    try {
        $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
        if ($method === 'POST') {
            // A custom header cannot be sent cross-site without a CORS preflight, which this API never grants.
            if (($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'k-ski') {
                throw new ApiError(403, '허용되지 않은 요청입니다.');
            }
            $body = read_json();
            $route = 'POST:' . (is_string($body['action'] ?? null) ? $body['action'] : '');
            if (!isset($routes[$route])) {
                throw new ApiError(400, '알 수 없는 요청입니다.');
            }
            respond(200, $routes[$route]($body));
        }
        if ($method === 'GET' && isset($routes['GET'])) {
            respond(200, $routes['GET']());
        }
        header('Allow: GET, POST');
        throw new ApiError(405, '지원하지 않는 요청 방식입니다.');
    } catch (ApiError $error) {
        respond($error->status, ['error' => $error->getMessage()]);
    } catch (Throwable $error) {
        error_log('[k-ski] ' . $error);
        respond(500, ['error' => '서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.', 'code' => failure_code($error)]);
    }
}

/**
 * A short, non-sensitive label for an unexpected failure so a missing config file, a wrong DB login or a
 * missing table can be told apart without reading server logs.
 */
function failure_code(Throwable $error): string
{
    if ($error instanceof PDOException) {
        $state = (string) $error->getCode();
        return match (true) {
            $state === '42S02' => 'db_table_missing',
            $state === '42S22' => 'db_column_missing',
            in_array($state, ['1044', '1045', '1049', '2002', '2006'], true) => 'db_connect',
            default => 'db_error',
        };
    }
    if ($error instanceof RuntimeException && str_contains($error->getMessage(), 'config.php is missing')) {
        return 'config_missing';
    }
    return 'server_error';
}
