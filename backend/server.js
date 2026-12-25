import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import mysql from 'mysql2/promise';
import mqtt from 'mqtt';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadDir = path.join(__dirname, 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const PORT = Number(process.env.PORT || 3001);
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');
const TOPIC_PREFIX = (process.env.MQTT_TOPIC_PREFIX || 'project/68319090012').replace(/\/+$/, '');

// MySQL Connection Pool
const pool = mysql.createPool({
  host: process.env.MYSQL_HOST || '127.0.0.1',
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || '',
  database: process.env.MYSQL_DATABASE || 'soundalert',
  waitForConnections: true,
  connectionLimit: 10,
});

// Auto-create tables in the active database (e.g. db_68319090012)
async function initDatabase() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS system_settings (
        id INT PRIMARY KEY DEFAULT 1,
        device_id VARCHAR(64) NOT NULL DEFAULT 'esp32-node-01',
        armed TINYINT(1) NOT NULL DEFAULT 1,
        active_preset_id VARCHAR(32) NOT NULL DEFAULT 'library',
        threshold_db INT NOT NULL DEFAULT 60,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);
    await pool.query(`
      INSERT IGNORE INTO system_settings (id, device_id, armed, active_preset_id, threshold_db)
      VALUES (1, 'esp32-node-01', 1, 'library', 60)
    `);
    await pool.query(`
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
      )
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS situation_presets (PORT=3001
PUBLIC_BASE_URL=http://<IP-เครื่องที่รัน-Backend>:3001

MYSQL_HOST=db.pichyy.qzz.io
MYSQL_PORT=3306
MYSQL_USER=u_68319090012
MYSQL_PASSWORD=ABNjniZTVsydTnyb
MYSQL_DATABASE=db_68319090012

MQTT_URL=mqtt://mqtt.pichyy.qzz.io:1883
MQTT_USERNAME=68319090012
MQTT_PASSWORD=22/06/2550
MQTT_TOPIC_PREFIX=project/68319090012

        id VARCHAR(32) PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        subtitle VARCHAR(120) NOT NULL,
        threshold_db INT NOT NULL,
        audio_file_id VARCHAR(64) NULL,
        FOREIGN KEY (audio_file_id) REFERENCES audio_files(id) ON DELETE SET NULL
      )
    `);
    await pool.query(`
      INSERT IGNORE INTO situation_presets (id, name, subtitle, threshold_db, audio_file_id) VALUES
        ('exam', 'ห้องสอบ', 'ควบคุมความเงียบสูง', 50, NULL),
        ('library', 'ห้องสมุด', 'พื้นที่อ่านหนังสือ', 60, NULL),
        ('meeting', 'ห้องประชุม', 'ระดับสนทนาปกติ', 65, NULL),
        ('classroom', 'ห้องเรียน', 'การเรียนการสอน', 72, NULL)
    `);
    await pool.query(`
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
      )
    `);
    console.log('[MySQL] Tables verified/created successfully');
  } catch (err) {
    console.error('[MySQL] Table init error:', err.message);
  }
}

initDatabase();

// Optional HiveMQ Cloud MQTT Publisher
let mqttClient = null;
if (process.env.MQTT_URL && !process.env.MQTT_URL.includes('YOUR_CLUSTER')) {
  mqttClient = mqtt.connect(process.env.MQTT_URL, {
    username: process.env.MQTT_USERNAME || undefined,
    password: process.env.MQTT_PASSWORD || undefined,
  });
  mqttClient.on('connect', () => {
    console.log('[MQTT] Connected to HiveMQ Cloud');
    mqttClient.subscribe(`${TOPIC_PREFIX}/sd_status`);
    mqttClient.subscribe(`${TOPIC_PREFIX}/alert`);
  });
  mqttClient.on('message', async (topic, message) => {
    try {
      const payload = JSON.parse(message.toString());
      if (topic === `${TOPIC_PREFIX}/sd_status` && payload.status === 'ready' && payload.filename) {
        await pool.query(
          'UPDATE audio_files SET status = ?, synced_at = NOW() WHERE filename = ?',
          ['synced', payload.filename]
        );
      } else if (topic === `${TOPIC_PREFIX}/alert`) {
        await pool.query(
          `INSERT INTO alert_logs (peak_db, threshold_db, preset_id, preset_name, audio_filename, audio_title, trigger_type)
           VALUES (?, ?, ?, ?, ?, ?, 'auto')`,
          [
            Number(payload.peak_db || 0),
            Number(payload.threshold_db || 60),
            String(payload.preset_id || 'library'),
            String(payload.preset_name || 'โหมดห้องสมุด'),
            String(payload.filename || ''),
            String(payload.title || payload.filename || ''),
          ]
        );
      }
    } catch (err) {
      console.error('[MQTT] Message error:', err.message);
    }
  });
}

// Multer storage for .mp3 / .wav
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() === '.wav' ? '.wav' : '.mp3';
    const base = path
      .basename(file.originalname, path.extname(file.originalname))
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .slice(0, 32);
    cb(null, `${base || 'alert'}_${Date.now().toString(36)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext === '.mp3' || ext === '.wav') return cb(null, true);
    cb(new Error('Only .mp3 and .wav files are supported'));
  },
});

const app = express();
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(uploadDir));

app.get('/', (_req, res) => {
  res.json({
    service: 'SoundAlert Backend API',
    status: 'running',
    mqttConnected: Boolean(mqttClient?.connected),
    hint: 'หน้าเว็บควบคุมเปิดที่ http://localhost:5173 (รัน npm run dev ที่โฟลเดอร์หลัก)',
    endpoints: ['/api/health', '/api/audio', '/api/audio/upload', '/api/settings', '/api/logs'],
  });
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, mqtt: Boolean(mqttClient?.connected) });
});

app.get('/api/audio', async (_req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        id,
        title,
        filename,
        size_bytes AS sizeBytes,
        duration_sec AS durationSec,
        format,
        bound_preset_id AS boundPresetId,
        status,
        is_primary AS isPrimary,
        url,
        synced_at AS syncedAt
      FROM audio_files
      ORDER BY synced_at DESC
    `);
    res.json(rows.map((r) => ({ ...r, isPrimary: Boolean(r.isPrimary) })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/audio/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No audio file provided' });
    const id = `aud-${Date.now().toString(36)}`;
    const title = String(req.body.title || req.file.originalname);
    const boundPresetId = String(req.body.boundPresetId || 'all');
    const filename = req.file.filename;
    const format = filename.endsWith('.wav') ? 'wav' : 'mp3';
    const url = `${PUBLIC_BASE_URL}/uploads/${filename}`;

    await pool.query(
      `INSERT INTO audio_files (id, title, filename, size_bytes, format, bound_preset_id, status, url)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`,
      [id, title, filename, req.file.size, format, boundPresetId, url]
    );

    if (boundPresetId !== 'all') {
      await pool.query('UPDATE situation_presets SET audio_file_id = ? WHERE id = ?', [id, boundPresetId]);
    }

    if (mqttClient?.connected) {
      mqttClient.publish(
        `${TOPIC_PREFIX}/sd_sync`,
        JSON.stringify({ action: 'download', id, filename, title, url, preset_id: boundPresetId }),
        { qos: 1 }
      );
    }

    res.status(201).json({
      id,
      title,
      filename,
      sizeBytes: req.file.size,
      format,
      boundPresetId,
      url,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/audio/:id', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT filename FROM audio_files WHERE id = ?', [req.params.id]);
    const file = rows[0];
    if (file) {
      const fullPath = path.join(uploadDir, file.filename);
      if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
      if (mqttClient?.connected) {
        mqttClient.publish(
          `${TOPIC_PREFIX}/control`,
          JSON.stringify({ action: 'delete_sd', filename: file.filename }),
          { qos: 1 }
        );
      }
    }

    app.patch('/api/audio/:id/primary', async (req, res) => {
  try {
    await pool.query('UPDATE audio_files SET is_primary = 0');
    await pool.query('UPDATE audio_files SET is_primary = 1 WHERE id = ?', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

    await pool.query('DELETE FROM audio_files WHERE id = ?', [req.params.id]);
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
app.get('/api/settings', async (_req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT armed, active_preset_id AS activePresetId, threshold_db AS thresholdDb FROM system_settings WHERE id = 1'
    );
    const row = rows[0] || { armed: 1, activePresetId: 'library', thresholdDb: 60 };
    res.json({
      armed: Boolean(row.armed),
      activePresetId: row.activePresetId,
      thresholdDb: Number(row.thresholdDb),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


app.post('/api/settings', async (req, res) => {
  try {
    const { thresholdDb, armed, activePresetId } = req.body;
    const updates = [];
    const values = [];
    if (typeof thresholdDb === 'number') {
      updates.push('threshold_db = ?');
      values.push(thresholdDb);
    }
    if (typeof armed === 'boolean') {
      updates.push('armed = ?');
      values.push(armed ? 1 : 0);
    }
    if (typeof activePresetId === 'string') {
      updates.push('active_preset_id = ?');
      values.push(activePresetId);
    }
    if (updates.length > 0) {
      await pool.query(`UPDATE system_settings SET ${updates.join(', ')} WHERE id = 1`, values);
    }
    if (mqttClient?.connected) {
      mqttClient.publish(
        `${TOPIC_PREFIX}/control`,
        JSON.stringify({
          action: 'config',
          threshold_db: thresholdDb,
          armed,
          preset_id: activePresetId,
        }),
        { qos: 1 }
      );
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/logs', async (req, res) => {
  try {
    const { from, to, presetId } = req.query;
    const where = [];
    const params = [];
    if (from) {
      where.push('DATE(event_time) >= ?');
      params.push(String(from));
    }
    if (to) {
      where.push('DATE(event_time) <= ?');
      params.push(String(to));
    }
    if (presetId && presetId !== 'all') {
      where.push('preset_id = ?');
      params.push(String(presetId));
    }
    const sql = `SELECT id, event_time AS timestamp, peak_db AS peakDb, threshold_db AS thresholdDb,
      preset_id AS presetId, preset_name AS presetName, audio_filename AS audioFilename,
      audio_title AS audioTitle, trigger_type AS triggerType
      FROM alert_logs ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY event_time DESC LIMIT 200`;
    const [rows] = await pool.query(sql, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`SoundAlert Backend API listening on http://localhost:${PORT}`);
});
