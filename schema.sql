CREATE DATABASE IF NOT EXISTS experiment_submission_system
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE experiment_submission_system;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(120) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role VARCHAR(40) NOT NULL,
  display_name VARCHAR(255) NOT NULL,
  assigned_subjects TEXT NULL
);

CREATE TABLE IF NOT EXISTS submissions (
  id VARCHAR(120) PRIMARY KEY,
  student_name VARCHAR(255) NOT NULL,
  roll_no VARCHAR(120) NOT NULL,
  subject VARCHAR(255) NOT NULL,
  experiment_no VARCHAR(60) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  stored_file_name VARCHAR(255) NULL,
  submitted_at DATETIME NOT NULL,
  status VARCHAR(60) NOT NULL,
  mark_c1 INT NULL,
  mark_c2 INT NULL,
  mark_c3 INT NULL,
  mark_total INT NULL,
  remarks TEXT NULL,
  locked TINYINT(1) NOT NULL DEFAULT 0,
  reupload_allowed TINYINT(1) NOT NULL DEFAULT 0,
  plagiarism_score INT NOT NULL DEFAULT 0,
  plagiarism_match_id VARCHAR(120) NULL,
  plagiarism_text LONGTEXT NULL
);

CREATE TABLE IF NOT EXISTS subjects (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  submission_id VARCHAR(120) NOT NULL,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  type VARCHAR(80) NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL
);

CREATE TABLE IF NOT EXISTS experiments (
  id VARCHAR(120) PRIMARY KEY,
  subject VARCHAR(255) NOT NULL,
  experiment_no VARCHAR(60) NOT NULL,
  title VARCHAR(255) NOT NULL,
  deadline DATETIME NOT NULL,
  instructions TEXT NULL
);

INSERT INTO users (username, password, role, display_name)
VALUES
  ('admin', 'admin123', 'admin', 'System Admin'),
  ('faculty', 'faculty123', 'faculty', 'Faculty Reviewer')
ON DUPLICATE KEY UPDATE
  password = VALUES(password),
  role = VALUES(role),
  display_name = VALUES(display_name);

UPDATE users
SET assigned_subjects = 'Physics, Chemistry, Biology, Computer Science'
WHERE username = 'faculty' AND role = 'faculty' AND (assigned_subjects IS NULL OR assigned_subjects = '');

INSERT INTO subjects (name)
VALUES
  ('Physics'),
  ('Chemistry'),
  ('Biology'),
  ('Computer Science')
ON DUPLICATE KEY UPDATE
  name = VALUES(name);

INSERT INTO experiments (id, subject, experiment_no, title, deadline, instructions)
VALUES
  ('exp-1', 'Physics', '1', 'Measurement of acceleration due to gravity', '2026-03-18 23:59:59', 'Upload a clear report with aim, apparatus, observations, and result.'),
  ('exp-2', 'Chemistry', '2', 'Acid-base titration', '2026-03-19 23:59:59', 'Include balanced equations, calculations, and indicator observations.'),
  ('exp-3', 'Biology', '3', 'Microscopic slide observation', '2026-03-20 23:59:59', 'Upload labelled diagrams and observation notes.'),
  ('exp-4', 'Computer Science', '4', 'Algorithm implementation', '2026-03-21 23:59:59', 'Include code, output screenshots, and complexity discussion.')
ON DUPLICATE KEY UPDATE
  title = VALUES(title),
  deadline = VALUES(deadline),
  instructions = VALUES(instructions);
