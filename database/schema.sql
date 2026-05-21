-- ============================================
-- QuizBil — MySQL Database Schema v2.0
-- إضافة أنماط الألعاب والمستويات
-- ============================================

CREATE DATABASE IF NOT EXISTS quiz_platform
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE quiz_platform;

-- ============================================
-- جدول المستخدمين
-- ============================================
CREATE TABLE IF NOT EXISTS users (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  username    VARCHAR(50)  NOT NULL UNIQUE,
  email       VARCHAR(100) NOT NULL UNIQUE,
  password    VARCHAR(255) NOT NULL,
  role        ENUM('admin','creator','player') DEFAULT 'creator',
  avatar      VARCHAR(255) DEFAULT NULL,
  created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- ============================================
-- جدول الـ Quiz (مع إضافة المستوى)
-- ============================================
CREATE TABLE IF NOT EXISTS quizzes (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  creator_id       INT NOT NULL,
  title            VARCHAR(200) NOT NULL,
  description      TEXT,
  category         VARCHAR(100) DEFAULT NULL,
  pin_code         VARCHAR(10)  NOT NULL UNIQUE,
  status           ENUM('draft','active','closed') DEFAULT 'draft',
  is_public        BOOLEAN DEFAULT TRUE,
  -- ✅ جديد: مستوى الصعوبة
  difficulty       ENUM('kids','students','professional','expert') DEFAULT 'students',
  created_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (creator_id) REFERENCES users(id) ON DELETE CASCADE
);

-- ============================================
-- جدول الأسئلة (مع mission type)
-- ============================================
CREATE TABLE IF NOT EXISTS questions (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  quiz_id       INT NOT NULL,
  question_type ENUM('quiz','true_false','short_answer','number_guess','word_bomb') DEFAULT 'quiz',
  question_text TEXT NOT NULL,
  time_limit    INT  DEFAULT 20,
  points        INT  DEFAULT 500,
  order_num     INT  DEFAULT 1,
  image_url     VARCHAR(255) DEFAULT NULL,
  -- ✅ جديد: نوع المهمة الخاصة
  mission_type  ENUM('normal','double_points','speed_only','bonus_round') DEFAULT 'normal',
  -- ✅ جديد: للأسئلة الرقمية
  correct_number DECIMAL(15,2) DEFAULT NULL,
  created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
);

-- ============================================
-- جدول خيارات الإجابة
-- ============================================
CREATE TABLE IF NOT EXISTS options (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  question_id   INT NOT NULL,
  option_text   VARCHAR(500) NOT NULL,
  is_correct    BOOLEAN DEFAULT FALSE,
  answer_text   VARCHAR(255) DEFAULT NULL,
  option_label  VARCHAR(50) NOT NULL,
  FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
);

-- ============================================
-- جدول جلسات اللعب (مع نمط اللعبة)
-- ============================================
CREATE TABLE IF NOT EXISTS game_sessions (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  quiz_id           INT NOT NULL,
  host_id           INT NOT NULL,
  current_question  INT  DEFAULT 0,
  status            ENUM('waiting','active','finished') DEFAULT 'waiting',
  -- ✅ جديد: نمط اللعبة
  game_mode         ENUM('classic','speed_rush','survivor','team_clash','blind_buzz','card_flip','hot_potato','number_guess','word_bomb') DEFAULT 'classic',
  -- ✅ جديد: عدد الفرق للـ team mode
  team_count        INT DEFAULT 2,
  started_at        DATETIME DEFAULT NULL,
  ended_at          DATETIME DEFAULT NULL,
  created_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (quiz_id)  REFERENCES quizzes(id),
  FOREIGN KEY (host_id)  REFERENCES users(id)
);

-- ============================================
-- جدول اللاعبين (مع Survivor + Teams)
-- ============================================
CREATE TABLE IF NOT EXISTS players (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  session_id    INT NOT NULL,
  user_id       INT DEFAULT NULL,
  nickname      VARCHAR(50)  NOT NULL,
  avatar        VARCHAR(10)  DEFAULT '🦁',
  score         INT DEFAULT 0,
  rank_pos      INT DEFAULT NULL,
  -- ✅ جديد: للـ Survivor mode
  is_eliminated BOOLEAN DEFAULT FALSE,
  eliminated_at INT DEFAULT NULL,
  -- ✅ جديد: للـ Team Clash mode
  team_id       TINYINT DEFAULT 0,
  -- ✅ جديد: للـ Speed Rush — عدد الإجابات الأولى
  first_answers INT DEFAULT 0,
  joined_at     DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (session_id) REFERENCES game_sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id)    REFERENCES users(id) ON DELETE SET NULL
);

-- ============================================
-- جدول إجابات اللاعبين
-- ============================================
CREATE TABLE IF NOT EXISTS player_answers (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  player_id      INT NOT NULL,
  question_id    INT NOT NULL,
  option_id      INT DEFAULT NULL,
  response_time  DECIMAL(6,2) NOT NULL DEFAULT 0,
  is_correct     BOOLEAN DEFAULT FALSE,
  points_earned  INT  DEFAULT 0,
  answer_text    VARCHAR(255) DEFAULT NULL,
  -- ✅ جديد: هل كان الأول في الإجابة؟
  was_first      BOOLEAN DEFAULT FALSE,
  answered_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (player_id)   REFERENCES players(id)  ON DELETE CASCADE,
  FOREIGN KEY (question_id) REFERENCES questions(id),
  FOREIGN KEY (option_id)   REFERENCES options(id)  ON DELETE SET NULL
);

-- ============================================
-- ✅ جديد: جدول فرق اللعب (Team Clash)
-- ============================================
CREATE TABLE IF NOT EXISTS game_teams (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  session_id  INT NOT NULL,
  team_name   VARCHAR(50) NOT NULL,
  team_color  VARCHAR(20) DEFAULT '#3B82F6',
  team_emoji  VARCHAR(10) DEFAULT '🔵',
  total_score INT DEFAULT 0,
  FOREIGN KEY (session_id) REFERENCES game_sessions(id) ON DELETE CASCADE
);

-- ============================================
-- ✅ جديد: جدول بطاقات اللعب (Card Flip)
-- ============================================
CREATE TABLE IF NOT EXISTS game_cards (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  session_id    INT NOT NULL,
  question_id   INT NOT NULL,
  card_position INT NOT NULL,
  point_value   INT NOT NULL,
  is_joker      BOOLEAN DEFAULT FALSE,
  is_flipped    BOOLEAN DEFAULT FALSE,
  flipped_by    INT DEFAULT NULL,
  FOREIGN KEY (session_id)  REFERENCES game_sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (question_id) REFERENCES questions(id)
);

-- ============================================
-- بيانات تجريبية
-- ============================================
INSERT IGNORE INTO users (username, email, password, role) VALUES
('admin', 'admin@quizbil.com', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LePtinas', 'admin'),
('demo',  'demo@quizbil.com',  '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LePtinas', 'creator');

-- ============================================
-- Migration (للقواعد الموجودة مسبقاً)
-- ============================================
ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS difficulty ENUM('kids','students','professional','expert') DEFAULT 'students';
ALTER TABLE game_sessions ADD COLUMN IF NOT EXISTS game_mode ENUM('classic','speed_rush','survivor','team_clash','blind_buzz','card_flip','hot_potato','number_guess','word_bomb') DEFAULT 'classic';
ALTER TABLE game_sessions ADD COLUMN IF NOT EXISTS team_count INT DEFAULT 2;
ALTER TABLE players ADD COLUMN IF NOT EXISTS is_eliminated BOOLEAN DEFAULT FALSE;
ALTER TABLE players ADD COLUMN IF NOT EXISTS eliminated_at INT DEFAULT NULL;
ALTER TABLE players ADD COLUMN IF NOT EXISTS team_id TINYINT DEFAULT 0;
ALTER TABLE players ADD COLUMN IF NOT EXISTS first_answers INT DEFAULT 0;
ALTER TABLE player_answers ADD COLUMN IF NOT EXISTS answer_text VARCHAR(255) DEFAULT NULL;
ALTER TABLE player_answers ADD COLUMN IF NOT EXISTS was_first BOOLEAN DEFAULT FALSE;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS mission_type ENUM('normal','double_points','speed_only','bonus_round') DEFAULT 'normal';
ALTER TABLE questions ADD COLUMN IF NOT EXISTS correct_number DECIMAL(15,2) DEFAULT NULL;

SHOW TABLES;
