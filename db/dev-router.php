<?php
// 로컬 PHP 내장 서버용 라우터: php -S 127.0.0.1:8000 -t public db/dev-router.php
declare(strict_types=1);

if (str_starts_with(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?? '', '/api/_lib')) {
    http_response_code(404);
    return true;
}

// public/api/_lib/config.php(운영과 같은 MariaDB 설정)가 있으면 그것을 쓰고, 없을 때만 로컬 SQLite로 대체합니다.
// 로컬 SQLite를 강제로 쓰려면 KSKI_DB_DSN 환경변수를 지정하세요.
$usesConfigFile = getenv('KSKI_DB_DSN') === false && is_file(__DIR__ . '/../public/api/_lib/config.php');
if (getenv('KSKI_DB_DSN') === false && !$usesConfigFile) {
    putenv('KSKI_DB_DSN=sqlite:' . __DIR__ . '/dev.sqlite');
    // SQLite 개발용 기본 설정 키(최초 관리자 생성용). config.php를 쓸 때는 그 파일의 admin_setup_key를 사용합니다.
    if (getenv('KSKI_ADMIN_SETUP_KEY') === false) {
        putenv('KSKI_ADMIN_SETUP_KEY=dev-setup-key');
    }
}

$dsn = (string) getenv('KSKI_DB_DSN');
if (str_starts_with($dsn, 'sqlite:')) {
    $pdo = new PDO($dsn);
    if ($pdo->query("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'reservations'")->fetchColumn() === false) {
        $pdo->exec((string) file_get_contents(__DIR__ . '/schema.sqlite.sql'));
    }
    // 이미 만들어진 로컬 DB에 새 컬럼을 추가합니다(db/migrations의 SQLite 버전).
    $columns = array_column($pdo->query('PRAGMA table_info(reservations)')->fetchAll(PDO::FETCH_ASSOC), 'name');
    foreach (['progress' => 'TEXT NULL', 'age' => 'TEXT NULL', 'needed_equipment' => 'TEXT NULL', 'lift_amount' => 'INTEGER NOT NULL DEFAULT 0', 'equipment_amount' => 'INTEGER NOT NULL DEFAULT 0', 'clothing_amount' => 'INTEGER NOT NULL DEFAULT 0', 'discount_amount' => 'INTEGER NOT NULL DEFAULT 0', 'instructor_fee' => 'INTEGER NULL', 'deposit' => 'INTEGER NOT NULL DEFAULT 0', 'balance' => 'INTEGER NOT NULL DEFAULT 0'] as $column => $type) {
        if (!in_array($column, $columns, true)) {
            $pdo->exec("ALTER TABLE reservations ADD COLUMN $column $type");
        }
    }
}

return false;
