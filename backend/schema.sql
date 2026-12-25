-- SoundAlert IoT Acoustic Control Console
-- MySQL 8+ Schema (รันในฐานข้อมูลที่เลือกไว้แล้ว เช่น db_68319090012)

CREATE TABLE IF NOT EXISTS system_settings (
  id INT PRIMARY KEY DEFAULT 1,
  device_id VARCHAR(64) NOT NULL DEFAULT 'esp32-node-01',
  armed TINYINT(1) NOT NULL DEFAULT 1,
  active_preset_id VARCHAR(32) NOT NULL DEFAULT 'library',
  threshold_db INT NOT NULL DEFAULT 60,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

INSERT IGNORE INTO system_settings (id, device_id, armed, active_preset_id, threshold_db)
VALUES (1, 'esp32-node-01', 1, 'library', 60);

CREATE TABLE IF NOT EXISTS audio_files (
  id VARCHAR(64) PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  filename VARCHAR(128) NOT NULL UNIQUE,
  size_bytes BIGINT NOT NULL DEFAULT 0,
  duration_sec INT NOT NULL DEFAULT 0,
  format ENUM('mp3', 'wav') NOT NULL DEFAULT 'mp3',
  bound_preset_id VARCHAR(32) NOT NULL DEFAULT 'all',
  status ENUM('active', 'synced', 'pending', 'error') NOT NULL DEFAULT 'pending',
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  url VARCHAR(512) NOT NULL,
  synced_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS situation_presets (
  id VARCHAR(32) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  subtitle VARCHAR(120) NOT NULL,
  threshold_db INT NOT NULL,
  audio_file_id VARCHAR(64) NULL,
  FOREIGN KEY (audio_file_id) REFERENCES audio_files(id) ON DELETE SET NULL
);

INSERT IGNORE INTO situation_presets (id, name, subtitle, threshold_db, audio_file_id) VALUES
  ('exam', 'โหมดห้องสอบ', 'Strict Silence', 50, NULL),
  ('library', 'โหมดห้องสมุด', 'Reading Zone', 60, NULL),
  ('meeting', 'โหมดห้องประชุม', 'Conference Room', 65, NULL),
  ('classroom', 'โหมดห้องเรียน', 'Active Learning', 72, NULL);

CREATE TABLE IF NOT EXISTS alert_logs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  event_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  peak_db DECIMAL(5,1) NOT NULL,
  threshold_db INT NOT NULL,
  preset_id VARCHAR(32) NOT NULL,
  preset_name VARCHAR(120) NOT NULL,
  audio_filename VARCHAR(128) NOT NULL,
  audio_title VARCHAR(255) NOT NULL,
  trigger_type ENUM('auto', 'manual') NOT NULL DEFAULT 'auto',
  INDEX idx_event_time (event_time),
  INDEX idx_preset_id (preset_id)
);
