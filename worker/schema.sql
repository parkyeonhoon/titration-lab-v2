-- 가상 중화 적정 실험실 D1 테이블 정의
-- 학생 이름, 전화번호 등 개인정보는 저장하지 않는다.

CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  unknown_acid TEXT NOT NULL DEFAULT 'acetic',
  unknown_conc REAL NOT NULL DEFAULT 0.10,
  sample_volume_ml REAL NOT NULL DEFAULT 20.0,
  error_mode INTEGER NOT NULL DEFAULT 0,
  open_stage INTEGER NOT NULL DEFAULT 5,
  reflection_open INTEGER NOT NULL DEFAULT 0,
  ai_enabled INTEGER NOT NULL DEFAULT 1,
  eval_open INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
INSERT OR IGNORE INTO settings (id) VALUES (1);

CREATE TABLE IF NOT EXISTS students (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_no INTEGER NOT NULL,
  student_no INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (team_no, student_no)
);

CREATE TABLE IF NOT EXISTS runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('practice', 'eval')),
  round INTEGER NOT NULL,
  titrant_conc REAL,
  indicator TEXT,
  titrant_reason TEXT,
  indicator_reason TEXT,
  endpoint_volume REAL,
  restarted_count INTEGER NOT NULL DEFAULT 0,
  started_at TEXT,
  ended_at TEXT,
  UNIQUE (student_id, mode, round)
);

CREATE TABLE IF NOT EXISTS run_points (
  run_id INTEGER NOT NULL,
  seq INTEGER NOT NULL,
  volume_ml REAL NOT NULL,
  ph REAL NOT NULL,
  PRIMARY KEY (run_id, seq)
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL,
  page TEXT,
  action TEXT NOT NULL,
  payload_json TEXT,
  ts TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_student ON events (student_id, ts);

CREATE TABLE IF NOT EXISTS chats (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL,
  page TEXT,
  mode TEXT,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  ts TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_chats_student ON chats (student_id, ts);

CREATE TABLE IF NOT EXISTS submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('interpretation', 'final', 'eval')),
  payload_json TEXT NOT NULL,
  confidence_json TEXT,
  locked INTEGER NOT NULL DEFAULT 1,
  ts TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (student_id, kind)
);

CREATE TABLE IF NOT EXISTS ai_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL,
  payload_json TEXT NOT NULL,
  ts TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS comparisons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL,
  item TEXT NOT NULL,
  mine TEXT,
  ai TEXT,
  decision TEXT CHECK (decision IN ('accept', 'reject')),
  reason TEXT,
  ts TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 7차시 평가: 학생별 무작위 시료(정답)와 채점 점수. 정답은 교사 화면 API에서만 내려준다.
CREATE TABLE IF NOT EXISTS eval_assignments (
  student_id INTEGER PRIMARY KEY,
  acid TEXT NOT NULL,
  conc REAL NOT NULL,
  sample_volume_ml REAL NOT NULL,
  assigned_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  scores_json TEXT,
  comment TEXT,
  scored_at TEXT
);
