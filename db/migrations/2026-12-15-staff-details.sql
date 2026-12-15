-- 이미 schema.sql을 실행해 reservations 테이블이 있는 MariaDB에서 한 번만 실행합니다.
-- (새로 만드는 DB는 schema.sql만 실행하면 됩니다.)

ALTER TABLE reservations
  ADD COLUMN progress VARCHAR(200) NULL AFTER lesson_price,
  ADD COLUMN age VARCHAR(200) NULL AFTER progress,
  ADD COLUMN needed_equipment VARCHAR(200) NULL AFTER age,
  ADD COLUMN lift_amount INT UNSIGNED NOT NULL DEFAULT 0 AFTER needed_equipment,
  ADD COLUMN equipment_amount INT UNSIGNED NOT NULL DEFAULT 0 AFTER lift_amount,
  ADD COLUMN clothing_amount INT UNSIGNED NOT NULL DEFAULT 0 AFTER equipment_amount,
  ADD COLUMN discount_amount INT UNSIGNED NOT NULL DEFAULT 0 AFTER clothing_amount,
  ADD COLUMN instructor_fee INT UNSIGNED NULL AFTER discount_amount,
  ADD COLUMN deposit INT UNSIGNED NOT NULL DEFAULT 0 AFTER instructor_fee,
  ADD COLUMN balance INT UNSIGNED NOT NULL DEFAULT 0 AFTER deposit;
