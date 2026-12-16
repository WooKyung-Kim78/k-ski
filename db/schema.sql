-- K-SKI 견적 신청 스키마 (MariaDB 10.x / InnoDB / utf8mb4)
-- 카페24 DB 관리 도구(phpMyAdmin)에서 한 번 실행합니다.
-- 예전 `bookings` 테이블은 더 이상 사용하지 않습니다(새 테이블은 `reservations`). 데이터가 필요 없으면 DROP 해도 됩니다.
-- 이미 이전 버전으로 만든 DB는 db/migrations/ 의 파일을 날짜순으로 실행하세요.

-- 관리자(role=admin)와 강사(role=instructor) 계정
CREATE TABLE IF NOT EXISTS staff (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(30) NOT NULL,
  display_name VARCHAR(30) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(12) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_staff_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reservations (
  id CHAR(36) NOT NULL,
  lesson_date DATE NOT NULL,
  start_time CHAR(5) NOT NULL,
  hours TINYINT UNSIGNED NOT NULL,
  students TINYINT UNSIGNED NOT NULL,
  student_kids TINYINT(1) NOT NULL DEFAULT 0,
  student_adults TINYINT(1) NOT NULL DEFAULT 0,
  discipline VARCHAR(8) NOT NULL DEFAULT '',
  experience VARCHAR(12) NOT NULL DEFAULT '',
  lift_hours TINYINT UNSIGNED NOT NULL,
  equipment TINYINT UNSIGNED NOT NULL,
  clothing TINYINT UNSIGNED NOT NULL,
  helmet TINYINT UNSIGNED NOT NULL DEFAULT 0,
  inquiry TEXT NULL,
  name VARCHAR(30) NOT NULL,
  phone VARCHAR(11) NOT NULL,
  email VARCHAR(254) NULL,
  lesson_price INT UNSIGNED NOT NULL,
  progress VARCHAR(200) NULL,
  age VARCHAR(200) NULL,
  needed_equipment VARCHAR(200) NULL,
  lift_amount INT UNSIGNED NOT NULL DEFAULT 0,
  equipment_amount INT UNSIGNED NOT NULL DEFAULT 0,
  clothing_amount INT UNSIGNED NOT NULL DEFAULT 0,
  discount_amount INT UNSIGNED NOT NULL DEFAULT 0,
  instructor_fee INT UNSIGNED NULL,
  deposit INT UNSIGNED NOT NULL DEFAULT 0,
  balance INT UNSIGNED NOT NULL DEFAULT 0,
  status VARCHAR(12) NOT NULL DEFAULT 'received',
  staff_id INT UNSIGNED NULL,
  delivered_at DATETIME NULL,
  admin_note TEXT NULL,
  privacy_agreed_at DATETIME NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  cancelled_at DATETIME NULL,
  PRIMARY KEY (id),
  KEY idx_reservations_date (lesson_date, status),
  KEY idx_reservations_staff (staff_id, lesson_date),
  CONSTRAINT fk_reservations_staff FOREIGN KEY (staff_id) REFERENCES staff (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 관리자 페이지의 알림 설정(메일·구글 시트)
CREATE TABLE IF NOT EXISTS settings (
  name VARCHAR(50) NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS login_failures (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  email VARCHAR(254) NOT NULL,
  ip VARCHAR(45) NOT NULL,
  failed_at DATETIME NOT NULL,
  PRIMARY KEY (id),
  KEY idx_login_failures_email (email, failed_at),
  KEY idx_login_failures_ip (ip, failed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
