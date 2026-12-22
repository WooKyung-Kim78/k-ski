<?php
// 이 파일을 같은 폴더에 config.php로 복사한 뒤 카페24 나의서비스관리 > DB 정보의 값을 입력하세요.
return [
    'dsn' => 'mysql:host=localhost;dbname=YOUR_DB_NAME;charset=utf8mb4',
    'user' => 'YOUR_DB_USER',
    'password' => 'YOUR_DB_PASSWORD',
    // 최초 관리자 계정을 만들 때 /#/admin 화면에서 입력하는 키입니다. 계정을 만든 뒤에는 비워 두어도 됩니다.
    'admin_setup_key' => 'CHANGE_ME_TO_A_LONG_RANDOM_STRING',
];
