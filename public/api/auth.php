<?php
declare(strict_types=1);

require __DIR__ . '/_lib/bootstrap.php';

handle([
    'POST:login' => function (array $body): array {
        $email = normalize_email($body['email'] ?? null);
        $password = is_string($body['password'] ?? null) ? $body['password'] : '';
        $pdo = db();
        $customer = verify_customer($pdo, $email, $password) ?? record_login_failure($pdo, $email);
        sign_in($customer['id'], $customer['email']);
        return ['email' => $customer['email'], 'reservations' => customer_reservations($pdo, $customer['id'])];
    },
    'POST:logout' => function (): array {
        sign_out();
        return ['email' => null, 'reservations' => []];
    },
]);
