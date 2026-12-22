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
    // 로컬에서는 SMTP 서버를 입력하지 않았다면 메일을 실제로 보내지 않고 db/notify-out/ 폴더에 파일로 저장합니다.
    // 관리자 화면에서 SMTP 서버를 입력하면 로컬에서도 실제로 발송합니다.
    if (getenv('KSKI_NOTIFY_DIR') === false && getenv('KSKI_NOTIFY_DIR_DEV') === false) {
        putenv('KSKI_NOTIFY_DIR_DEV=' . __DIR__ . '/notify-out');
    }
}

$dsn = (string) getenv('KSKI_DB_DSN');
if (str_starts_with($dsn, 'sqlite:')) {
    $pdo = new PDO($dsn);
    $schema = (string) file_get_contents(__DIR__ . '/schema.sqlite.sql');
    $columns = array_column($pdo->query('PRAGMA table_info(reservations)')->fetchAll(PDO::FETCH_ASSOC), 'name');
    // 견적 신청 이전 버전(고객 계정 사용)의 로컬 DB는 새 구조로 옮겨 담습니다(db/migrations의 SQLite 버전).
    if (in_array('customer_id', $columns, true)) {
        $pdo->exec('DROP TABLE IF EXISTS reservations_old');
        $pdo->exec('ALTER TABLE reservations RENAME TO reservations_old');
        $pdo->exec('DROP INDEX IF EXISTS idx_reservations_date');
        $pdo->exec('DROP INDEX IF EXISTS idx_reservations_customer');
        $pdo->exec('DROP INDEX IF EXISTS idx_reservations_staff');
        $pdo->exec($schema);
        $shared = array_intersect($columns, array_column($pdo->query('PRAGMA table_info(reservations)')->fetchAll(PDO::FETCH_ASSOC), 'name'));
        $list = implode(', ', $shared);
        $pdo->exec("INSERT INTO reservations ($list) SELECT $list FROM reservations_old");
        $pdo->exec('DROP TABLE reservations_old');
    }
    $pdo->exec($schema);
    // 견적 신청 버전 중간에 만들어진 로컬 DB에 이메일 칸을 추가합니다.
    if (!in_array('email', array_column($pdo->query('PRAGMA table_info(reservations)')->fetchAll(PDO::FETCH_ASSOC), 'name'), true)) {
        $pdo->exec('ALTER TABLE reservations ADD COLUMN email TEXT NULL');
    }
}

return false;
