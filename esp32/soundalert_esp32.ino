#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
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
const char* MQTT_HOST    = "mqtt.pichyy.qzz.io";
const int   MQTT_PORT    = 1883;
const char* MQTT_USER    = "68319090012";
const char* MQTT_PASS    = "22/06/2550";
const char* TOPIC_PREFIX = "project/68319090012";

// ===== 3. ขาต่ออุปกรณ์ =====
// MicroSD Card (SPI: MOSI=23, MISO=19, SCK=18)
#define SD_CS_PIN   5

// ลำโพง MAX98357A (I2S ช่อง 0)
#define I2S_DOUT    25
#define I2S_BCLK    27
#define I2S_LRC     26

// ไมโครโฟน INMP441 (I2S ช่อง 1, L/R ต่อ GND, VCC ต่อ 3.3V)
#define I2S_MIC_SCK 32
#define I2S_MIC_WS  33
#define I2S_MIC_SD  35

WiFiClient net;
PubSubClient mqtt(net);
Audio audio;
I2SClass i2sMic;

float thresholdDb = 60.0;
bool systemArmed = true;
String activePresetId = "library";
String primaryAudioFile = "";

unsigned long lastTelemetryMs = 0;
unsigned long lastAlertMs = 0;
const unsigned long ALERT_COOLDOWN_MS = 10000;

void setupI2SMic() {
  i2sMic.setPins(I2S_MIC_SCK, I2S_MIC_WS, -1, I2S_MIC_SD);
  if (!i2sMic.begin(I2S_MODE_STD, 16000, I2S_DATA_BIT_WIDTH_32BIT, I2S_SLOT_MODE_MONO, I2S_STD_SLOT_LEFT)) {
    Serial.println("I2S Mic init failed!");
  } else {
    Serial.println("I2S Mic Ready!");
  }
}

void publishSdStatus(const char* state, const char* filename, int progress, const char* err = "") {
  StaticJsonDocument<256> doc;
  doc["status"] = state;
  doc["filename"] = filename;
  doc["progress"] = progress;
  if (strlen(err) > 0) doc["error"] = err;

  char buf[256];
  serializeJson(doc, buf);
  mqtt.publish((String(TOPIC_PREFIX) + "/sd_status").c_str(), buf);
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

void reconnectMqtt() {
  while (!mqtt.connected()) {
    String clientId = "esp32-soundalert-" + String((uint32_t)ESP.getEfuseMac(), HEX);
    String statusTopic = String(TOPIC_PREFIX) + "/status";
    if (mqtt.connect(clientId.c_str(), MQTT_USER, MQTT_PASS, statusTopic.c_str(), 1, true, "offline")) {
      mqtt.publish(statusTopic.c_str(), "online", true);
      mqtt.subscribe((String(TOPIC_PREFIX) + "/sd_sync").c_str());
      mqtt.subscribe((String(TOPIC_PREFIX) + "/control").c_str());
      Serial.println("MQTT Connected!");
    } else {
      Serial.print("MQTT failed, rc=");
      Serial.println(mqtt.state());
      delay(3000);
    }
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
  delay(1000);
  Serial.println("\n--- System Booting ---");

  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) {
    delay(400);
    Serial.print(".");
  }
  Serial.println("\nWiFi Connected!");

  if (!SD.begin(SD_CS_PIN)) {
    Serial.println("SD Card mount failed!");
  } else {
    Serial.println("SD Card Ready!");
  }

  audio.setPinout(I2S_BCLK, I2S_LRC, I2S_DOUT);
  audio.setVolume(18);
  setupI2SMic();

  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setBufferSize(1024);
  mqtt.setCallback(onMqttMessage);
}

void loop() {
  if (!mqtt.connected()) reconnectMqtt();
  mqtt.loop();
  audio.loop();

  if (millis() - lastTelemetryMs > 1000) {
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
    mqtt.publish((String(TOPIC_PREFIX) + "/sensor").c_str(), buf);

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
      mqtt.publish((String(TOPIC_PREFIX) + "/alert").c_str(), alertBuf);
    }
  }
}
