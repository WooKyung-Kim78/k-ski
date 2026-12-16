-- 로컬 개발/테스트용 SQLite 스키마. db/schema.sql과 같은 구조를 유지합니다.

CREATE TABLE IF NOT EXISTS staff (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reservations (
  id TEXT PRIMARY KEY,
  lesson_date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  hours INTEGER NOT NULL,
  students INTEGER NOT NULL,
  student_kids INTEGER NOT NULL DEFAULT 0,
  student_adults INTEGER NOT NULL DEFAULT 0,
  discipline TEXT NOT NULL DEFAULT '',
  experience TEXT NOT NULL DEFAULT '',
  lift_hours INTEGER NOT NULL,
  equipment INTEGER NOT NULL,
  clothing INTEGER NOT NULL,
  helmet INTEGER NOT NULL DEFAULT 0,
  inquiry TEXT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NULL,
  lesson_price INTEGER NOT NULL,
  progress TEXT NULL,
  age TEXT NULL,
  needed_equipment TEXT NULL,
  lift_amount INTEGER NOT NULL DEFAULT 0,
  equipment_amount INTEGER NOT NULL DEFAULT 0,
  clothing_amount INTEGER NOT NULL DEFAULT 0,
  discount_amount INTEGER NOT NULL DEFAULT 0,
  instructor_fee INTEGER NULL,
  deposit INTEGER NOT NULL DEFAULT 0,
  balance INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'received',
  staff_id INTEGER NULL REFERENCES staff (id),
  delivered_at TEXT NULL,
  admin_note TEXT NULL,
  privacy_agreed_at TEXT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  cancelled_at TEXT NULL
);
CREATE INDEX IF NOT EXISTS idx_reservations_date ON reservations (lesson_date, status);
CREATE INDEX IF NOT EXISTS idx_reservations_staff ON reservations (staff_id, lesson_date);

CREATE TABLE IF NOT EXISTS settings (
  name TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS login_failures (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  ip TEXT NOT NULL,
  failed_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_login_failures_email ON login_failures (email, failed_at);
CREATE INDEX IF NOT EXISTS idx_login_failures_ip ON login_failures (ip, failed_at);
