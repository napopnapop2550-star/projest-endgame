#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <mqtt_client.h>
#include <esp_crt_bundle.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <SD.h>
#include <SPI.h>
#include <Audio.h>
#include <ESP_I2S.h>
#include <math.h>

// ===== 1. ตั้งค่า Wi-Fi ของคุณ =====
const char* WIFI_SSID = "INTERNET_SANDBOY";
const char* WIFI_PASS = "Admin0823592688";

// ===== 2. ตั้งค่า MQTT จากเซิร์ฟเวอร์ของคุณ =====
const char* MQTT_URI     = "wss://mqtt.pichyy.qzz.io/mqtt";
const char* MQTT_USER    = "68319090012";
const char* MQTT_PASS    = "22/06/2550";
const char* TOPIC_PREFIX = "project/68319090012";

// ===== 3. ตั้งค่าประหยัดไฟ =====
// Wi-Fi ต้องใช้ซีพียูอย่างน้อย 80 MHz; ค่าอื่นลดไฟได้แต่ต้องไม่ต่ำกว่านี้
const uint32_t CPU_FREQ_MHZ      = 80;
const wifi_power_t WIFI_TX_POWER = WIFI_POWER_2dBm; // กำลังส่งต่ำสุด ลดกระแสไฟกระชากตอนส่ง
const wifi_ps_type_t WIFI_POWER_SAVE = WIFI_PS_MAX_MODEM;
const uint8_t SPEAKER_VOLUME     = 8;                // 0-21 เดิม 18 ลดกระแสไฟตอนเล่นเสียง
const unsigned long TELEMETRY_INTERVAL_MS = 2000;    // ส่งข้อมูลทุก 2 วินาที ลดการใช้ Wi-Fi

// ===== 4. Wiring map: classic ESP32 DevKit / WROOM-32 =====
// INMP441: SCK/BCLK -> GPIO32, WS -> GPIO33, SD -> GPIO35,
// VDD -> 3V3, GND -> GND, L/R -> GND (left channel).
// MAX98357A: BCK/BCLK -> GPIO27, DIN -> GPIO25,
// LCK/LRC -> GPIO26, VIN -> 5V, GND -> common GND.
// If the amp board has an SD/EN pin, keep it enabled per its board guide.
// A MAX98357A normally has BCLK/BCK, not a separate SCK and BCK input.
// MicroSD module (SPI): MOSI -> GPIO23, MISO -> GPIO19,
// SCK/CLK -> GPIO18, CS -> GPIO5; VCC -> module-rated supply, GND -> common GND.
#define SD_MOSI_PIN 23
#define SD_MISO_PIN 19
#define SD_SCK_PIN  18
#define SD_CS_PIN    5

// MAX98357A speaker amplifier (I2S) signal pins.
#define I2S_DOUT_PIN 25
#define I2S_BCLK_PIN 27
#define I2S_LRC_PIN  26

// INMP441 microphone (I2S) signal pins; tie L/R to GND.
#define I2S_MIC_SCK_PIN 32
#define I2S_MIC_WS_PIN  33
#define I2S_MIC_SD_PIN  35

esp_mqtt_client_handle_t mqttClient = nullptr;
volatile bool mqttConnected = false;
String mqttStatusTopic;
Audio audio;
I2SClass i2sMic;

float thresholdDb = 60.0;
bool systemArmed = true;
String activePresetId = "library";
String primaryAudioFile = "";

unsigned long lastTelemetryMs = 0;
unsigned long lastAlertMs = 0;
unsigned long lastMqttReconnectMs = 0;
const unsigned long ALERT_COOLDOWN_MS = 10000;

void setupI2SMic() {
  // Keep the microphone on I2S1 so it does not contend with the speaker's I2S0.
  if (!i2sMic.setPort(I2S_NUM_1)) {
    Serial.println("I2S Mic port selection failed!");
  }
  i2sMic.setPins(I2S_MIC_SCK_PIN, I2S_MIC_WS_PIN, -1, I2S_MIC_SD_PIN);
  if (!i2sMic.begin(I2S_MODE_STD, 16000, I2S_DATA_BIT_WIDTH_32BIT, I2S_SLOT_MODE_MONO, I2S_STD_SLOT_LEFT)) {
    Serial.println("I2S Mic init failed!");
  } else {
    Serial.println("I2S Mic Ready!");
  }
}

bool publishMqtt(const String& topic, const char* payload, bool retained = false) {
  if (!mqttConnected || mqttClient == nullptr) return false;
  return esp_mqtt_client_publish(mqttClient, topic.c_str(), payload, 0, 1, retained) >= 0;
}

void publishSdStatus(const char* state, const char* filename, int progress, const char* err = "") {
  StaticJsonDocument<256> doc;
  doc["status"] = state;
  doc["filename"] = filename;
  doc["progress"] = progress;
  if (strlen(err) > 0) doc["error"] = err;

  char buf[256];
  serializeJson(doc, buf);
  publishMqtt(String(TOPIC_PREFIX) + "/sd_status", buf);
}

bool downloadToSdCard(const char* url, const char* filename) {
  publishSdStatus("downloading", filename, 35);

  HTTPClient http;
  WiFiClient plainClient;
  WiFiClientSecure secureClient;
  bool begun = false;

  if (String(url).startsWith("https://")) {
    secureClient.setInsecure();
    begun = http.begin(secureClient, url);
  } else {
    begun = http.begin(plainClient, url);
  }

  if (!begun) {
    publishSdStatus("error", filename, 0, "HTTP begin failed");
    return false;
  }

  int httpCode = http.GET();
  if (httpCode != HTTP_CODE_OK) {
    http.end();
    publishSdStatus("error", filename, 0, "HTTP download failed");
    return false;
  }

  if (!SD.exists("/soundalert")) SD.mkdir("/soundalert");
  String path = String("/soundalert/") + filename;

  publishSdStatus("writing_sd", filename, 70);
  File file = SD.open(path.c_str(), FILE_WRITE);
  if (!file) {
    http.end();
    publishSdStatus("error", filename, 0, "SD open failed");
    return false;
  }

  int remaining = http.getSize();
  WiFiClient* stream = http.getStreamPtr();
  uint8_t buffer[1024];
  unsigned long lastDataMs = millis();

  while (http.connected() && (remaining > 0 || remaining == -1)) {
    size_t avail = stream->available();
    if (avail > 0) {
      int toRead = avail > sizeof(buffer) ? sizeof(buffer) : avail;
      int len = stream->readBytes(buffer, toRead);
      if (len > 0) {
        file.write(buffer, len);
        if (remaining > 0) remaining -= len;
        lastDataMs = millis();
      }
    } else if (millis() - lastDataMs > 5000) {
      break;
    }
    delay(1);
  }

  file.close();
  http.end();

  if (remaining > 0) {
    SD.remove(path.c_str());
    publishSdStatus("error", filename, 0, "Incomplete download");
    return false;
  }

  primaryAudioFile = String(filename);
  publishSdStatus("ready", filename, 100);
  return true;
}

void onMqttMessage(char* topic, byte* payload, unsigned int length) {
  StaticJsonDocument<512> doc;
  if (deserializeJson(doc, payload, length)) return;

  String t = String(topic);
  if (t.endsWith("/sd_sync")) {
    const char* action = doc["action"];
    const char* url = doc["url"];
    const char* filename = doc["filename"];
    if (action && strcmp(action, "download") == 0 && url && filename) {
      downloadToSdCard(url, filename);
    }
  } else if (t.endsWith("/control")) {
    if (doc.containsKey("threshold_db")) thresholdDb = doc["threshold_db"].as<float>();
    if (doc.containsKey("armed")) systemArmed = doc["armed"].as<bool>();
    if (doc.containsKey("preset_id")) activePresetId = doc["preset_id"].as<String>();

    const char* action = doc["action"];
    if (action && strcmp(action, "delete_sd") == 0) {
      const char* filename = doc["filename"];
      if (filename) SD.remove((String("/soundalert/") + filename).c_str());
    } else if (action && strcmp(action, "play") == 0) {
      const char* filename = doc["filename"];
      if (filename) {
        String path = String("/soundalert/") + filename;
        if (SD.exists(path.c_str())) {
          audio.connecttoFS(SD, path.c_str());
        }
      }
    }
  }
}

void onMqttEvent(void* handlerArgs, esp_event_base_t base, int32_t eventId, void* eventData) {
  esp_mqtt_event_handle_t event = (esp_mqtt_event_handle_t)eventData;
  if (eventId == MQTT_EVENT_CONNECTED) {
    mqttConnected = true;
    String statusTopic = String(TOPIC_PREFIX) + "/status";
    esp_mqtt_client_subscribe(mqttClient, (String(TOPIC_PREFIX) + "/sd_sync").c_str(), 1);
    esp_mqtt_client_subscribe(mqttClient, (String(TOPIC_PREFIX) + "/control").c_str(), 1);
    publishMqtt(statusTopic, "online", true);
    Serial.println("MQTT WSS Connected!");
  } else if (eventId == MQTT_EVENT_DISCONNECTED) {
    mqttConnected = false;
    Serial.println("MQTT WSS disconnected; reconnecting...");
  } else if (eventId == MQTT_EVENT_DATA && event != nullptr && event->topic_len < 128 && event->data_len <= 512) {
    char topic[128];
    memcpy(topic, event->topic, event->topic_len);
    topic[event->topic_len] = '\0';
    onMqttMessage(topic, (byte*)event->data, (unsigned int)event->data_len);
  } else if (eventId == MQTT_EVENT_ERROR) {
    mqttConnected = false;
    Serial.println("MQTT WSS error");
  }
}

float readSoundDb() {
  int32_t samples[256];
  size_t bytesRead = i2sMic.readBytes((char*)samples, sizeof(samples));

  int count = bytesRead / sizeof(int32_t);
  if (count == 0) return 35.0;

  double sumSq = 0;
  for (int i = 0; i < count; i++) {
    int32_t val = samples[i] >> 14;
    sumSq += (double)val * (double)val;
  }
  double rms = sqrt(sumSq / count);
  if (rms < 1.0) rms = 1.0;

  float db = 20.0 * log10(rms) + 30.0;
  return constrain(db, 30.0, 100.0);
}

void setup() {
  Serial.begin(115200);
  delay(250);
  Serial.println("\n--- System Booting ---");

  setCpuFrequencyMhz(CPU_FREQ_MHZ);
  Serial.printf("CPU: %lu MHz\n", (unsigned long)getCpuFrequencyMhz());

  WiFi.persistent(false);
  WiFi.setAutoReconnect(true);
  Serial.println("WiFi init: starting");
  Serial.flush();
  WiFi.mode(WIFI_STA);
  Serial.println("WiFi init: driver started");
  Serial.flush();
  bool txOk = WiFi.setTxPower(WIFI_TX_POWER);
  bool psOk = WiFi.setSleep(WIFI_POWER_SAVE);
  Serial.printf("WiFi TX: %.1f dBm (%s) | power save: %s\n",
                WiFi.getTxPower() / 4.0, txOk ? "ok" : "FAILED", psOk ? "ok" : "FAILED");
  Serial.flush();
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) {
    delay(400);
    Serial.print(".");
  }
  Serial.println("\nWiFi Connected!");

  SPI.begin(SD_SCK_PIN, SD_MISO_PIN, SD_MOSI_PIN, SD_CS_PIN);
  if (!SD.begin(SD_CS_PIN)) {
    Serial.println("SD Card mount failed!");
  } else {
    Serial.println("SD Card Ready!");
  }

  audio.setPinout(I2S_BCLK_PIN, I2S_LRC_PIN, I2S_DOUT_PIN);
  audio.setVolume(SPEAKER_VOLUME);
  setupI2SMic();

  esp_mqtt_client_config_t mqttConfig = {};
  mqttConfig.broker.address.uri = MQTT_URI;
  mqttConfig.broker.verification.crt_bundle_attach = esp_crt_bundle_attach;
  mqttConfig.credentials.username = MQTT_USER;
  mqttConfig.credentials.authentication.password = MQTT_PASS;
  mqttConfig.session.keepalive = 30;
  mqttConfig.network.timeout_ms = 10000;
  mqttConfig.network.disable_auto_reconnect = true;
  mqttConfig.buffer.size = 1024;
  mqttStatusTopic = String(TOPIC_PREFIX) + "/status";
  mqttConfig.session.last_will.topic = mqttStatusTopic.c_str();
  mqttConfig.session.last_will.msg = "offline";
  mqttConfig.session.last_will.qos = 1;
  mqttConfig.session.last_will.retain = 1;
  mqttClient = esp_mqtt_client_init(&mqttConfig);
  if (mqttClient != nullptr) {
    esp_mqtt_client_register_event(mqttClient, MQTT_EVENT_ANY, onMqttEvent, nullptr);
    esp_err_t startResult = esp_mqtt_client_start(mqttClient);
    lastMqttReconnectMs = millis();
    if (startResult != ESP_OK) Serial.printf("MQTT client start failed: %s\n", esp_err_to_name(startResult));
  } else {
    Serial.println("MQTT client init failed!");
  }
}

void loop() {
  audio.loop();

  // Retry MQTT WSS if the connection drops; keep the rest of the device running.
  if (mqttClient != nullptr && !mqttConnected && WiFi.status() == WL_CONNECTED &&
      millis() - lastMqttReconnectMs >= 10000) {
    lastMqttReconnectMs = millis();
    esp_err_t reconnectResult = esp_mqtt_client_reconnect(mqttClient);
    if (reconnectResult != ESP_OK) {
      Serial.printf("MQTT reconnect request failed: %s\n", esp_err_to_name(reconnectResult));
    }
  }

  if (millis() - lastTelemetryMs >= TELEMETRY_INTERVAL_MS) {
    lastTelemetryMs = millis();
    float db = readSoundDb();
    Serial.printf("Sound: %.1f dB | Threshold: %.1f dB\n", db, thresholdDb);

    StaticJsonDocument<256> doc;
    doc["db"] = db;
    doc["rssi"] = WiFi.RSSI();
    doc["uptime"] = millis() / 1000;
    doc["ip"] = WiFi.localIP().toString();
    doc["sd_total_mb"] = (float)(SD.totalBytes() / (1024.0 * 1024.0));
    doc["sd_used_mb"] = (float)(SD.usedBytes() / (1024.0 * 1024.0));

    char buf[256];
    serializeJson(doc, buf);
    publishMqtt(String(TOPIC_PREFIX) + "/sensor", buf);

    if (systemArmed && db >= thresholdDb && !audio.isRunning() &&
        millis() - lastAlertMs > ALERT_COOLDOWN_MS) {
      lastAlertMs = millis();

      if (primaryAudioFile.length() > 0) {
        String path = String("/soundalert/") + primaryAudioFile;
        if (SD.exists(path.c_str())) {
          audio.connecttoFS(SD, path.c_str());
        }
      }

      StaticJsonDocument<256> alertDoc;
      alertDoc["peak_db"] = db;
      alertDoc["threshold_db"] = thresholdDb;
      alertDoc["preset_id"] = activePresetId;
      alertDoc["filename"] = primaryAudioFile;
      alertDoc["title"] = primaryAudioFile;

      char alertBuf[256];
      serializeJson(alertDoc, alertBuf);
      publishMqtt(String(TOPIC_PREFIX) + "/alert", alertBuf);
    }
  }
}
