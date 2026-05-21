-- ============================================================
-- QuizBil — MySQL Full Database Export
-- Version: 2.0
-- Date: 2026-05-21
-- Description: Complete schema + seed data for QuizBil platform
-- ============================================================
-- HOW TO IMPORT:
--   mysql -u root -p < database/quizbil_full.sql
-- ============================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;
SET SQL_MODE = 'NO_AUTO_VALUE_ON_ZERO';

-- ============================================================
-- إنشاء قاعدة البيانات
-- ============================================================
CREATE DATABASE IF NOT EXISTS quiz_platform
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE quiz_platform;

-- ============================================================
-- 1. جدول المستخدمين (users)
-- ============================================================
DROP TABLE IF EXISTS users;
CREATE TABLE users (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  username    VARCHAR(50)  NOT NULL UNIQUE,
  email       VARCHAR(100) NOT NULL UNIQUE,
  password    VARCHAR(255) NOT NULL,
  role        ENUM('admin','creator','player') DEFAULT 'creator',
  avatar      VARCHAR(255) DEFAULT NULL,
  created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 2. جدول الاختبارات (quizzes)
-- ============================================================
DROP TABLE IF EXISTS quizzes;
CREATE TABLE quizzes (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  creator_id       INT NOT NULL,
  title            VARCHAR(200) NOT NULL,
  description      TEXT,
  category         VARCHAR(100) DEFAULT NULL,
  pin_code         VARCHAR(10)  NOT NULL UNIQUE,
  status           ENUM('draft','active','closed') DEFAULT 'draft',
  is_public        BOOLEAN DEFAULT TRUE,
  difficulty       ENUM('kids','students','professional','expert') DEFAULT 'students',
  created_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (creator_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 3. جدول الأسئلة (questions)
-- ============================================================
DROP TABLE IF EXISTS questions;
CREATE TABLE questions (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  quiz_id        INT NOT NULL,
  question_type  ENUM('quiz','true_false','short_answer','number_guess','word_bomb') DEFAULT 'quiz',
  question_text  TEXT NOT NULL,
  time_limit     INT  DEFAULT 20,
  points         INT  DEFAULT 500,
  order_num      INT  DEFAULT 1,
  image_url      VARCHAR(255) DEFAULT NULL,
  mission_type   ENUM('normal','double_points','speed_only','bonus_round') DEFAULT 'normal',
  correct_number DECIMAL(15,2) DEFAULT NULL,
  created_at     DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 4. جدول خيارات الإجابة (options)
-- ============================================================
DROP TABLE IF EXISTS options;
CREATE TABLE options (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  question_id   INT NOT NULL,
  option_text   VARCHAR(500) NOT NULL,
  is_correct    BOOLEAN DEFAULT FALSE,
  answer_text   VARCHAR(255) DEFAULT NULL,
  option_label  VARCHAR(50) NOT NULL,
  FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 5. جدول جلسات اللعب (game_sessions)
-- ============================================================
DROP TABLE IF EXISTS game_sessions;
CREATE TABLE game_sessions (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  quiz_id          INT NOT NULL,
  host_id          INT NOT NULL,
  current_question INT  DEFAULT 0,
  status           ENUM('waiting','active','finished') DEFAULT 'waiting',
  game_mode        ENUM('classic','speed_rush','survivor','team_clash','blind_buzz','card_flip','hot_potato','number_guess','word_bomb') DEFAULT 'classic',
  team_count       INT DEFAULT 2,
  started_at       DATETIME DEFAULT NULL,
  ended_at         DATETIME DEFAULT NULL,
  created_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (quiz_id) REFERENCES quizzes(id),
  FOREIGN KEY (host_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 6. جدول اللاعبين (players)
-- ============================================================
DROP TABLE IF EXISTS players;
CREATE TABLE players (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  session_id    INT NOT NULL,
  user_id       INT DEFAULT NULL,
  nickname      VARCHAR(50)  NOT NULL,
  avatar        VARCHAR(10)  DEFAULT '🦁',
  score         INT DEFAULT 0,
  rank_pos      INT DEFAULT NULL,
  is_eliminated BOOLEAN DEFAULT FALSE,
  eliminated_at INT DEFAULT NULL,
  team_id       TINYINT DEFAULT 0,
  first_answers INT DEFAULT 0,
  joined_at     DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (session_id) REFERENCES game_sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id)    REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 7. جدول إجابات اللاعبين (player_answers)
-- ============================================================
DROP TABLE IF EXISTS player_answers;
CREATE TABLE player_answers (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  player_id      INT NOT NULL,
  question_id    INT NOT NULL,
  option_id      INT DEFAULT NULL,
  response_time  DECIMAL(6,2) NOT NULL DEFAULT 0,
  is_correct     BOOLEAN DEFAULT FALSE,
  points_earned  INT  DEFAULT 0,
  answer_text    VARCHAR(255) DEFAULT NULL,
  was_first      BOOLEAN DEFAULT FALSE,
  answered_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (player_id)   REFERENCES players(id)  ON DELETE CASCADE,
  FOREIGN KEY (question_id) REFERENCES questions(id),
  FOREIGN KEY (option_id)   REFERENCES options(id)  ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 8. جدول فرق اللعب (game_teams) - Team Clash
-- ============================================================
DROP TABLE IF EXISTS game_teams;
CREATE TABLE game_teams (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  session_id  INT NOT NULL,
  team_name   VARCHAR(50) NOT NULL,
  team_color  VARCHAR(20) DEFAULT '#3B82F6',
  team_emoji  VARCHAR(10) DEFAULT '🔵',
  total_score INT DEFAULT 0,
  FOREIGN KEY (session_id) REFERENCES game_sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 9. جدول بطاقات اللعب (game_cards) - Card Flip
-- ============================================================
DROP TABLE IF EXISTS game_cards;
CREATE TABLE game_cards (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- بيانات تجريبية (Seed Data)
-- كلمة المرور للحسابين: Demo@1234
-- ============================================================

-- مستخدمون تجريبيون
INSERT INTO users (username, email, password, role) VALUES
('admin', 'admin@quizbil.com', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LePtinas', 'admin'),
('demo',  'demo@quizbil.com',  '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LePtinas', 'creator');

-- اختبار تجريبي
INSERT INTO quizzes (creator_id, title, description, category, pin_code, status, difficulty) VALUES
(2, 'اختبار جغرافيا المملكة', 'أسئلة عن مدن وجغرافيا المملكة العربية السعودية', 'جغرافيا', '123456', 'draft', 'students'),
(2, 'اختبار الرياضيات الأساسية', 'أسئلة في الجمع والطرح والضرب', 'رياضيات', '654321', 'draft', 'kids');

-- أسئلة الاختبار الأول
INSERT INTO questions (quiz_id, question_type, question_text, time_limit, points, order_num) VALUES
(1, 'quiz',       'ما هي عاصمة المملكة العربية السعودية؟', 20, 500, 1),
(1, 'quiz',       'ما هو أطول جبل في المملكة؟', 20, 500, 2),
(1, 'true_false', 'جدة تقع على ساحل البحر الأحمر', 15, 300, 3),
(1, 'quiz',       'في أي منطقة تقع مدينة أبها؟', 20, 500, 4);

-- خيارات السؤال الأول
INSERT INTO options (question_id, option_text, is_correct, option_label) VALUES
(1, 'الرياض',  TRUE,  'A'),
(1, 'جدة',     FALSE, 'B'),
(1, 'مكة',     FALSE, 'C'),
(1, 'الدمام',  FALSE, 'D');

-- خيارات السؤال الثاني
INSERT INTO options (question_id, option_text, is_correct, option_label) VALUES
(2, 'جبل اللوز',  TRUE,  'A'),
(2, 'جبل أبو العجاج', FALSE, 'B'),
(2, 'جبل عير',    FALSE, 'C'),
(2, 'جبل الطور',  FALSE, 'D');

-- خيارات السؤال الثالث (صح/خطأ)
INSERT INTO options (question_id, option_text, is_correct, option_label) VALUES
(3, 'صح',  TRUE,  'True'),
(3, 'خطأ', FALSE, 'False');

-- خيارات السؤال الرابع
INSERT INTO options (question_id, option_text, is_correct, option_label) VALUES
(4, 'منطقة عسير',   TRUE,  'A'),
(4, 'منطقة مكة',    FALSE, 'B'),
(4, 'منطقة الرياض', FALSE, 'C'),
(4, 'منطقة جازان',  FALSE, 'D');

-- أسئلة الاختبار الثاني
INSERT INTO questions (quiz_id, question_type, question_text, time_limit, points, order_num) VALUES
(2, 'quiz',         'كم ناتج 7 × 8؟',          15, 300, 1),
(2, 'number_guess', 'كم ناتج 15 × 15؟',        20, 500, 2),
(2, 'true_false',   '2 + 2 = 5',                10, 200, 3);

-- خيارات الاختبار الثاني
INSERT INTO options (question_id, option_text, is_correct, option_label) VALUES
(5, '54', FALSE, 'A'),
(5, '56', TRUE,  'B'),
(5, '48', FALSE, 'C'),
(5, '64', FALSE, 'D');

INSERT INTO options (question_id, option_text, is_correct, option_label) VALUES
(6, '225', TRUE, 'TEXT');

INSERT INTO options (question_id, option_text, is_correct, option_label) VALUES
(7, 'صح',  FALSE, 'True'),
(7, 'خطأ', TRUE,  'False');

SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================
-- التحقق من الاستيراد
-- ============================================================
SELECT 'تم إنشاء قاعدة البيانات بنجاح ✅' AS status;
SHOW TABLES;
