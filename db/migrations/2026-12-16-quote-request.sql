-- 견적 신청 방식으로 바뀌면서 필요한 변경입니다. 이미 schema.sql로 DB를 만든 경우에만, 아래를 순서대로 한 번만 실행하세요.
-- (새로 만드는 DB는 schema.sql만 실행하면 됩니다.)
-- 기존 접수 내역은 그대로 남고, 새 항목(강습생·종목·경험·헬멧 등)은 비어 있는 값으로 채워집니다.

ALTER TABLE reservations DROP FOREIGN KEY fk_reservations_customer;

ALTER TABLE reservations
  DROP INDEX idx_reservations_customer,
  DROP COLUMN customer_id,
  ADD COLUMN student_kids TINYINT(1) NOT NULL DEFAULT 0 AFTER students,
  ADD COLUMN student_adults TINYINT(1) NOT NULL DEFAULT 0 AFTER student_kids,
  ADD COLUMN discipline VARCHAR(8) NOT NULL DEFAULT '' AFTER student_adults,
  ADD COLUMN experience VARCHAR(12) NOT NULL DEFAULT '' AFTER discipline,
  ADD COLUMN helmet TINYINT UNSIGNED NOT NULL DEFAULT 0 AFTER clothing,
  ADD COLUMN inquiry TEXT NULL AFTER helmet,
  ADD COLUMN email VARCHAR(254) NULL AFTER phone,
  ADD COLUMN privacy_agreed_at DATETIME NULL AFTER admin_note;

CREATE TABLE IF NOT EXISTS settings (
  name VARCHAR(50) NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 고객 계정(이메일·비밀번호)은 더 이상 사용하지 않습니다. 필요 없다면 아래 줄의 주석(--)을 지우고 실행해 삭제하세요.
-- DROP TABLE customers;
