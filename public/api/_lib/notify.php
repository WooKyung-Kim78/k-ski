<?php
declare(strict_types=1);

// Notifications for new quote requests: an e-mail and/or a new row in a Google Sheet.
// The settings live in the `settings` table and are edited on the admin page.

const NOTIFY_RECIPIENTS_MAX = 5;
const SHEET_HOSTS = ['script.google.com'];
const SETTING_DEFAULTS = [
    'email_enabled' => '0',
    'email_to' => '',
    'smtp_host' => '',
    'smtp_port' => '465',
    'smtp_secure' => 'ssl',
    'smtp_user' => '',
    'smtp_password' => '',
    'sheet_enabled' => '0',
    'sheet_url' => '',
    'sheet_secret' => '',
    'email_last' => '',
    'sheet_last' => '',
    'custom_holidays' => '[]',
];
const SMTP_SECURE_MODES = ['ssl', 'tls', 'none'];
const WEEKDAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];

/** @return array<string, string> */
function load_settings(PDO $pdo): array
{
    $settings = SETTING_DEFAULTS;
    foreach ($pdo->query('SELECT name, value FROM settings')->fetchAll() as $row) {
        if (array_key_exists($row['name'], $settings)) {
            $settings[$row['name']] = (string) $row['value'];
        }
    }
    return $settings;
}

/** @return list<array{date: string, name: string}> */
function custom_holidays(array $settings): array
{
    try {
        $holidays = json_decode($settings['custom_holidays'], true, 8, JSON_THROW_ON_ERROR);
    } catch (JsonException $error) {
        throw new RuntimeException('Stored custom holidays are invalid.', 0, $error);
    }
    if (!is_array($holidays)) {
        throw new RuntimeException('Stored custom holidays are invalid.');
    }
    foreach ($holidays as $holiday) {
        if (!is_array($holiday) || !is_string($holiday['date'] ?? null) || !is_string($holiday['name'] ?? null)) {
            throw new RuntimeException('Stored custom holidays are invalid.');
        }
    }
    return array_values($holidays);
}

/** @return array<string, string> */
function holiday_calendar(PDO $pdo): array
{
    $holidays = HOLIDAYS;
    foreach (custom_holidays(load_settings($pdo)) as $holiday) {
        $holidays[$holiday['date']] = $holiday['name'];
    }
    return $holidays;
}

/** @param array<string, string> $values */
function store_settings(PDO $pdo, array $values): void
{
    $delete = $pdo->prepare('DELETE FROM settings WHERE name = ?');
    $insert = $pdo->prepare('INSERT INTO settings (name, value) VALUES (?, ?)');
    foreach ($values as $name => $value) {
        if (array_key_exists($name, SETTING_DEFAULTS)) {
            $delete->execute([$name]);
            $insert->execute([$name, $value]);
        }
    }
}

/** What the admin page may see: the sheet secret is never sent back. */
function settings_view(array $settings): array
{
    return [
        'emailEnabled' => $settings['email_enabled'] === '1',
        'emailTo' => $settings['email_to'],
        'smtpHost' => $settings['smtp_host'],
        'smtpPort' => (int) $settings['smtp_port'],
        'smtpSecure' => $settings['smtp_secure'],
        'smtpUser' => $settings['smtp_user'],
        'smtpPasswordSet' => $settings['smtp_password'] !== '',
        'sheetEnabled' => $settings['sheet_enabled'] === '1',
        'sheetUrl' => $settings['sheet_url'],
        'sheetSecretSet' => $settings['sheet_secret'] !== '',
        'emailLast' => $settings['email_last'],
        'sheetLast' => $settings['sheet_last'],
        'customHolidays' => custom_holidays($settings),
    ];
}

/** @return list<string> */
function split_recipients(string $text): array
{
    return array_values(array_filter(array_map('trim', preg_split('/[\s,;]+/', $text) ?: []), static fn (string $item): bool => $item !== ''));
}

function is_sheet_url(string $url): bool
{
    $parts = parse_url($url);
    return $parts !== false && ($parts['scheme'] ?? '') === 'https' && in_array($parts['host'] ?? '', SHEET_HOSTS, true)
        && !isset($parts['user']) && !isset($parts['port']) && strlen($url) <= 500;
}

/**
 * Validates an admin request against the stored settings. Fields left out keep their stored value,
 * and an empty sheet secret keeps the stored one.
 *
 * @return array<string, string> setting name => value
 */
function validate_notify_settings(array $body, array $current): array
{
    $values = $current;
    if (array_key_exists('customHolidays', $body)) {
        if (!is_array($body['customHolidays'])) {
            throw new ApiError(422, '추가 공휴일 목록이 올바르지 않습니다.');
        }
        $custom = [];
        foreach ($body['customHolidays'] as $holiday) {
            if (!is_array($holiday) || !is_string($holiday['date'] ?? null) || !is_string($holiday['name'] ?? null)) {
                throw new ApiError(422, '공휴일 날짜와 이름을 입력해 주세요.');
            }
            $date = $holiday['date'];
            $name = trim($holiday['name']);
            if (!is_calendar_date($date) || $date < SEASON_START || $date > SEASON_END) {
                throw new ApiError(422, '공휴일은 26/27 시즌(2026-12-01~2027-03-31) 안에서 선택해 주세요.');
            }
            if ($name === '' || mb_strlen($name) > 40) {
                throw new ApiError(422, '공휴일 이름을 1~40자 이내로 입력해 주세요.');
            }
            if (array_key_exists($date, $custom)) {
                throw new ApiError(422, '같은 날짜를 여러 번 추가할 수 없습니다.');
            }
            $custom[$date] = $name;
        }
        ksort($custom);
        $values['custom_holidays'] = json_encode(array_map(
            static fn (string $date, string $name): array => ['date' => $date, 'name' => $name],
            array_keys($custom),
            array_values($custom),
        ), JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }
    foreach (['emailEnabled', 'sheetEnabled'] as $flag) {
        if (array_key_exists($flag, $body) && !is_bool($body[$flag])) {
            throw new ApiError(422, '알림 사용 여부가 올바르지 않습니다.');
        }
    }
    foreach (['emailTo', 'smtpHost', 'smtpSecure', 'smtpUser', 'smtpPassword', 'sheetUrl', 'sheetSecret'] as $text) {
        if (array_key_exists($text, $body) && !is_string($body[$text])) {
            throw new ApiError(422, '알림 설정 값이 올바르지 않습니다.');
        }
    }
    if (array_key_exists('smtpPort', $body) && (!is_int($body['smtpPort']) || $body['smtpPort'] < 1 || $body['smtpPort'] > 65535)) {
        throw new ApiError(422, 'SMTP 포트는 1~65535 사이의 숫자로 입력해 주세요.');
    }
    if (array_key_exists('smtpHost', $body)) {
        $host = strtolower(trim($body['smtpHost']));
        if ($host !== '' && preg_match('/^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/', $host) !== 1) {
            throw new ApiError(422, 'SMTP 서버 주소를 올바르게 입력해 주세요. (예: smtp.gmail.com)');
        }
        $values['smtp_host'] = $host;
    }
    if (array_key_exists('smtpPort', $body)) {
        $values['smtp_port'] = (string) $body['smtpPort'];
    }
    if (array_key_exists('smtpSecure', $body)) {
        if (!in_array($body['smtpSecure'], SMTP_SECURE_MODES, true)) {
            throw new ApiError(422, 'SMTP 암호화 방식을 선택해 주세요.');
        }
        $values['smtp_secure'] = $body['smtpSecure'];
    }
    // Passwords would travel in clear text, so an unencrypted connection is only accepted for a relay on the same machine.
    if ($values['smtp_host'] !== '' && $values['smtp_secure'] === 'none' && !in_array($values['smtp_host'], ['localhost', '127.0.0.1'], true)) {
        throw new ApiError(422, '암호화 없이 보내기는 localhost 서버에서만 사용할 수 있습니다.');
    }
    if (array_key_exists('smtpUser', $body)) {
        $user = trim($body['smtpUser']);
        if (strlen($user) > 254 || preg_match('/[\r\n]/', $user) === 1) {
            throw new ApiError(422, 'SMTP 계정을 254자 이내로 입력해 주세요.');
        }
        $values['smtp_user'] = $user;
    }
    if (array_key_exists('smtpPassword', $body) && $body['smtpPassword'] !== '') {
        if (strlen($body['smtpPassword']) > 200 || preg_match('/[\r\n]/', $body['smtpPassword']) === 1) {
            throw new ApiError(422, 'SMTP 비밀번호는 200자 이내로 입력해 주세요.');
        }
        $values['smtp_password'] = $body['smtpPassword'];
    }
    if (array_key_exists('emailEnabled', $body)) {
        $values['email_enabled'] = $body['emailEnabled'] ? '1' : '0';
    }
    if (array_key_exists('emailTo', $body)) {
        $recipients = split_recipients($body['emailTo']);
        if (count($recipients) > NOTIFY_RECIPIENTS_MAX) {
            throw new ApiError(422, '받는 메일 주소는 ' . NOTIFY_RECIPIENTS_MAX . '개 이하로 입력해 주세요.');
        }
        $values['email_to'] = implode(', ', array_map('normalize_email', $recipients));
    }
    if (array_key_exists('sheetEnabled', $body)) {
        $values['sheet_enabled'] = $body['sheetEnabled'] ? '1' : '0';
    }
    if (array_key_exists('sheetUrl', $body)) {
        $url = trim($body['sheetUrl']);
        if ($url !== '' && !is_sheet_url($url)) {
            throw new ApiError(422, '구글 시트 주소는 https://script.google.com/macros/s/.../exec 형식의 Apps Script 웹 앱 URL이어야 합니다.');
        }
        $values['sheet_url'] = $url;
    }
    if (array_key_exists('sheetSecret', $body) && $body['sheetSecret'] !== '') {
        if (strlen($body['sheetSecret']) > 100) {
            throw new ApiError(422, '시트 비밀 키는 100자 이내로 입력해 주세요.');
        }
        $values['sheet_secret'] = $body['sheetSecret'];
    }
    if ($values['email_enabled'] === '1' && $values['email_to'] === '') {
        throw new ApiError(422, '메일 알림을 켜려면 받는 메일 주소를 입력해 주세요.');
    }
    if ($values['sheet_enabled'] === '1' && $values['sheet_url'] === '') {
        throw new ApiError(422, '구글 시트 알림을 켜려면 Apps Script 웹 앱 URL을 입력해 주세요.');
    }
    return $values;
}

function day_label(string $date, array $holidays = HOLIDAYS): string
{
    $weekday = WEEKDAY_NAMES[(int) (new DateTimeImmutable($date . ' 12:00:00'))->format('w')];
    $kind = day_kind($date, $holidays);
    return $date . " ($weekday) · " . match ($kind) {
        'holiday' => '공휴일(' . $holidays[$date] . ')',
        'weekend' => '주말',
        default => '주중',
    };
}

function format_phone(string $phone): string
{
    return (string) preg_replace('/^(\d{3})(\d{3,4})(\d{4})$/', '$1-$2-$3', $phone);
}

/**
 * The quote request as ordered label => text pairs, used by both the e-mail and the sheet row.
 *
 * @param array $row a reservations row
 * @return array<string, string>
 */
function quote_fields(array $row, array $holidays = HOLIDAYS): array
{
    $hours = (int) $row['hours'];
    $groups = array_filter([(int) $row['student_kids'] === 1 ? '유아/초등생' : null, (int) $row['student_adults'] === 1 ? '중/고등/성인' : null]);
    $count = static fn (int $value, string $unit): string => $value === 0 ? '필요 없음' : $value . $unit;
    $price = (int) $row['lesson_price'];
    $surcharge = day_kind($row['lesson_date'], $holidays) === 'weekday' ? 0 : WEEKEND_SURCHARGE * (int) $row['students'];
    return [
        '접수번호' => strtoupper(substr((string) $row['id'], 0, 8)),
        '접수일시' => (string) $row['created_at'],
        '수강일자' => day_label($row['lesson_date'], $holidays),
        '강습시간' => $row['start_time'] . ' ~ ' . end_time($row['start_time'], $hours) . " ({$hours}시간)",
        '수강생 수' => (int) $row['students'] . '명',
        '강습생' => $groups === [] ? '-' : implode(', ', $groups),
        '종목' => DISCIPLINES[$row['discipline']] ?? '-',
        '경험' => EXPERIENCES[$row['experience']] ?? '-',
        '리프트권' => (int) $row['lift_hours'] === 0 ? '필요 없음' : $row['lift_hours'] . '시간권',
        '장비' => $count((int) $row['equipment'], '개'),
        '의류' => $count((int) $row['clothing'], '개'),
        '헬멧' => $count((int) $row['helmet'], '개'),
        '예상 강습비' => number_format($price) . '원' . ($surcharge > 0 ? ' (주말·공휴일 +' . number_format($surcharge) . '원 포함)' : ''),
        '이름' => (string) $row['name'],
        '연락처' => format_phone((string) $row['phone']),
        '이메일' => trim((string) ($row['email'] ?? '')) === '' ? '-' : (string) $row['email'],
        '추가 문의사항' => trim((string) ($row['inquiry'] ?? '')) === '' ? '-' : trim((string) $row['inquiry']),
    ];
}

/**
 * Where a notification is saved as a file instead of being delivered.
 * KSKI_NOTIFY_DIR (tests) always applies; KSKI_NOTIFY_DIR_DEV (local dev server) only applies to mail that has no SMTP server to go through.
 */
function notify_dir(array $settings, string $channel): ?string
{
    $forced = getenv('KSKI_NOTIFY_DIR');
    if (is_string($forced) && $forced !== '') {
        return $forced;
    }
    $dev = getenv('KSKI_NOTIFY_DIR_DEV');
    return is_string($dev) && $dev !== '' && $channel === 'mail' && $settings['smtp_host'] === '' ? $dev : null;
}

/** @return string a note for the admin page's result line */
function save_notification(string $dir, string $kind, string $extension, string $content): string
{
    if (!is_dir($dir) && !mkdir($dir, 0775, true) && !is_dir($dir)) {
        throw new RuntimeException('알림 저장 폴더를 만들지 못했습니다.');
    }
    $now = microtime(true);
    file_put_contents($dir . '/' . $kind . '-' . date('Ymd-His', (int) $now) . sprintf('-%06d-', (int) (($now - floor($now)) * 1000000)) . bin2hex(random_bytes(2)) . '.' . $extension, $content);
    return ' (실제 발송 없이 ' . basename($dir) . ' 폴더에 파일로 저장)';
}

function default_mail_sender(array $settings = []): string
{
    // Gmail and most providers only accept the signed-in account as the sender.
    if (filter_var($settings['smtp_user'] ?? '', FILTER_VALIDATE_EMAIL) !== false) {
        return $settings['smtp_user'];
    }
    $host = strtolower((string) preg_replace('/:\d+$/', '', (string) ($_SERVER['HTTP_HOST'] ?? '')));
    return preg_match('/^[a-z0-9.-]+\.[a-z]{2,}$/', $host) === 1 ? 'no-reply@' . preg_replace('/^www\./', '', $host) : 'no-reply@localhost.localdomain';
}

/** Reads one (possibly multi-line) SMTP reply and returns [code, text]. */
function smtp_read($socket): array
{
    $text = '';
    do {
        $line = fgets($socket, 1024);
        if ($line === false) {
            throw new RuntimeException('SMTP 서버의 응답이 없습니다(시간 초과 또는 연결 끊김).');
        }
        $text .= $line;
    } while (strlen($line) >= 4 && $line[3] === '-');
    return [(int) substr($text, 0, 3), trim($text)];
}

/** @param list<int> $accept reply codes that count as success */
function smtp_command($socket, ?string $command, array $accept): string
{
    if ($command !== null) {
        fwrite($socket, $command . "\r\n");
    }
    [$code, $text] = smtp_read($socket);
    if (!in_array($code, $accept, true)) {
        throw new RuntimeException('SMTP 오류: ' . mb_substr($text, 0, 160));
    }
    return $text;
}

/**
 * Sends one plain-text message through an SMTP server (implicit TLS on port 465, STARTTLS on 587, or no encryption for a local relay).
 *
 * @param list<string> $recipients
 */
function smtp_send(array $settings, string $from, array $recipients, string $subject, string $body, string $replyTo = ''): void
{
    $host = $settings['smtp_host'];
    $port = (int) $settings['smtp_port'];
    $secure = $settings['smtp_secure'];
    $context = stream_context_create(['ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'peer_name' => $host]]);
    $socket = @stream_socket_client(($secure === 'ssl' ? 'ssl://' : 'tcp://') . $host . ':' . $port, $errno, $error, 10, STREAM_CLIENT_CONNECT, $context);
    if ($socket === false) {
        throw new RuntimeException("SMTP 서버($host:$port)에 연결하지 못했습니다. " . mb_substr((string) $error, 0, 100));
    }
    stream_set_timeout($socket, 15);
    try {
        $name = preg_replace('/[^a-z0-9.-]/', '', strtolower((string) preg_replace('/:\d+$/', '', (string) ($_SERVER['HTTP_HOST'] ?? '')))) ?: 'localhost';
        smtp_command($socket, null, [220]);
        smtp_command($socket, "EHLO $name", [250]);
        if ($secure === 'tls') {
            smtp_command($socket, 'STARTTLS', [220]);
            if (!stream_socket_enable_crypto($socket, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) {
                throw new RuntimeException('SMTP 암호화(STARTTLS) 연결에 실패했습니다.');
            }
            smtp_command($socket, "EHLO $name", [250]);
        }
        if ($settings['smtp_user'] !== '') {
            smtp_command($socket, 'AUTH LOGIN', [334]);
            smtp_command($socket, base64_encode($settings['smtp_user']), [334]);
            smtp_command($socket, base64_encode($settings['smtp_password']), [235]);
        }
        smtp_command($socket, "MAIL FROM:<$from>", [250]);
        foreach ($recipients as $recipient) {
            smtp_command($socket, "RCPT TO:<$recipient>", [250, 251]);
        }
        smtp_command($socket, 'DATA', [354]);
        $headers = [
            'Date: ' . date('r'),
            'From: ' . $from,
            'To: ' . implode(', ', $recipients),
            ...($replyTo !== '' ? ['Reply-To: ' . $replyTo] : []),
            'Subject: =?UTF-8?B?' . base64_encode($subject) . '?=',
            'Message-ID: <' . bin2hex(random_bytes(8)) . '@' . $name . '>',
            'MIME-Version: 1.0',
            'Content-Type: text/plain; charset=UTF-8',
            'Content-Transfer-Encoding: base64',
        ];
        // Base64 lines never start with a dot, so no dot-stuffing is needed.
        smtp_command($socket, implode("\r\n", $headers) . "\r\n\r\n" . chunk_split(base64_encode($body)) . '.', [250]);
        @fwrite($socket, "QUIT\r\n");
    } finally {
        fclose($socket);
    }
}

function send_quote_mail(array $settings, array $fields, bool $test, string $replyTo): string
{
    $recipients = split_recipients($settings['email_to']);
    // The sender is the sending account itself (providers reject or flag a forged sender); replies go to the applicant.
    $from = default_mail_sender($settings);
    $summary = substr($fields['수강일자'], 5, 5) . ' ' . substr($fields['강습시간'], 0, 5);
    $subject = ($test ? '[테스트] ' : '') . "[K-SKI] 견적 신청 · $summary · {$fields['이름']} {$fields['수강생 수']}";
    $lines = [$test ? '알림 설정을 확인하기 위한 테스트 메일입니다.' : '새 견적 신청이 접수되었습니다.', ''];
    foreach ($fields as $label => $value) {
        $lines[] = "$label: $value";
    }
    $host = (string) ($_SERVER['HTTP_HOST'] ?? '');
    if ($host !== '') {
        $lines[] = '';
        $lines[] = '관리자 페이지: https://' . $host . '/#/admin';
    }
    $body = implode("\r\n", $lines);

    $dir = notify_dir($settings, 'mail');
    if ($dir !== null) {
        return save_notification($dir, 'mail', 'txt', "To: " . implode(', ', $recipients) . "\nFrom: $from\nReply-To: $replyTo\nSubject: $subject\n\n$body\n");
    }
    if ($settings['smtp_host'] !== '') {
        smtp_send($settings, $from, $recipients, $subject, $body, $replyTo);
        return '';
    }
    $headers = [
        'From: ' . $from,
        'Reply-To: ' . $replyTo,
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
    ];
    $encodedSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';
    if (!mail(implode(', ', $recipients), $encodedSubject, chunk_split(base64_encode($body)), implode("\r\n", $headers))) {
        throw new RuntimeException('메일 서버가 발송 요청을 받지 않았습니다.');
    }
    return '';
}

/** A cell starting with these characters would be run as a formula by Google Sheets. */
function sheet_cell(string $value): string
{
    return preg_match('/^[=+\-@\t\r]/', $value) === 1 ? "'" . $value : $value;
}

function send_quote_sheet(array $settings, array $fields, bool $test): string
{
    if ($test) {
        $fields['접수번호'] = '[테스트] ' . $fields['접수번호'];
    }
    $values = array_map('sheet_cell', array_values($fields));
    $payload = ['token' => $settings['sheet_secret'], 'headers' => array_keys($fields), 'values' => $values];

    $dir = notify_dir($settings, 'sheet');
    if ($dir !== null) {
        return save_notification($dir, 'sheet', 'json', json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR));
    }
    $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    if (!function_exists('curl_init')) {
        // Apps Script runs the script before it redirects, so a redirect without following it still means "received".
        $context = stream_context_create(['http' => ['method' => 'POST', 'header' => "Content-Type: application/json\r\n", 'content' => $json, 'timeout' => 15, 'follow_location' => 0, 'ignore_errors' => true]]);
        $result = @file_get_contents($settings['sheet_url'], false, $context);
        $status = isset($http_response_header[0]) && preg_match('/\s(\d{3})\s/', $http_response_header[0], $match) === 1 ? (int) $match[1] : 0;
        if ($result === false || $status < 200 || $status >= 400) {
            throw new RuntimeException('구글 시트 서버에 연결하지 못했습니다.');
        }
        return '';
    }
    $curl = curl_init($settings['sheet_url']);
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $json,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_MAXREDIRS => 5,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 20,
    ]);
    $response = curl_exec($curl);
    $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    $error = curl_error($curl);
    curl_close($curl);
    if ($response === false) {
        throw new RuntimeException('구글 시트 서버에 연결하지 못했습니다. ' . $error);
    }
    $answer = json_decode((string) $response, true);
    if (!is_array($answer)) {
        throw new RuntimeException("Apps Script 응답을 확인하지 못했습니다(HTTP $status). 웹 앱 배포의 접근 권한이 '모든 사용자'인지 확인해 주세요.");
    }
    if (($answer['ok'] ?? false) !== true) {
        throw new RuntimeException('Apps Script 오류: ' . mb_substr((string) ($answer['error'] ?? '알 수 없음'), 0, 100));
    }
    return '';
}

function remember_notify_result(PDO $pdo, string $channel, ?Throwable $error, string $note = ''): void
{
    $text = date('Y-m-d H:i') . ($error === null ? ' 성공' . $note : ' 실패: ' . mb_substr($error->getMessage(), 0, 150));
    store_settings($pdo, [$channel . '_last' => $text]);
}

/**
 * Sends the quote request through every enabled channel. One failing channel never blocks the other,
 * and the outcome is saved so the admin page can show it.
 */
function dispatch_notifications(PDO $pdo, array $row, bool $test = false): void
{
    $settings = load_settings($pdo);
    $fields = quote_fields($row, holiday_calendar($pdo));
    $replyTo = $test ? (split_recipients($settings['email_to'])[0] ?? '') : (string) ($row['email'] ?? '');
    $senders = [
        'email' => static fn () => send_quote_mail($settings, $fields, $test, filter_var($replyTo, FILTER_VALIDATE_EMAIL) === false ? '' : $replyTo),
        'sheet' => static fn () => send_quote_sheet($settings, $fields, $test),
    ];
    foreach ($senders as $channel => $send) {
        if ($settings[$channel . '_enabled'] !== '1') {
            continue;
        }
        try {
            remember_notify_result($pdo, $channel, null, $send());
        } catch (Throwable $error) {
            error_log('[k-ski] ' . $channel . ' notification failed: ' . $error->getMessage());
            remember_notify_result($pdo, $channel, $error);
        }
    }
}

/** Sends after the response so a slow mail or Google server never delays the customer. */
function notify_new_request(PDO $pdo, string $id): void
{
    ignore_user_abort(true);
    register_shutdown_function(static function () use ($pdo, $id): void {
        if (function_exists('fastcgi_finish_request')) {
            fastcgi_finish_request();
        }
        try {
            $row = find_reservation($pdo, $id);
            if ($row !== null) {
                dispatch_notifications($pdo, $row);
            }
        } catch (Throwable $error) {
            error_log('[k-ski] notification failed: ' . $error->getMessage());
        }
    });
}

/** A made-up request for the admin page's "send a test" button. */
function sample_quote_row(array $holidays = HOLIDAYS): array
{
    $date = today() < SEASON_START ? SEASON_START : (today() > SEASON_END ? SEASON_END : today());
    return [
        'id' => 'test0000-0000-4000-8000-000000000000',
        'created_at' => now(),
        'lesson_date' => $date,
        'start_time' => '09:00',
        'hours' => 2,
        'students' => 2,
        'student_kids' => 1,
        'student_adults' => 1,
        'discipline' => 'ski',
        'experience' => 'beginner',
        'lift_hours' => 3,
        'equipment' => 2,
        'clothing' => 0,
        'helmet' => 2,
        'inquiry' => '테스트 신청입니다.',
        'name' => '테스트',
        'phone' => '01012345678',
        'email' => '',
        'lesson_price' => lesson_price($date, 2, 2, $holidays),
    ];
}
