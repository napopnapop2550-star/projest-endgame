/*
 * SoundAlert ESP32 Firmware Reference
 * Features:
 * - Connects to Wi-Fi and HiveMQ Cloud MQTT (TLS port 8883)
 * - Publishes real-time dB telemetry + MicroSD usage
 * - Subscribes to soundalert/esp32/sd_sync to download .mp3/.wav from HTTPS URL directly to MicroSD
 * - Reports sync progress: downloading -> writing_sd -> ready
 * - Supports live threshold updates, armed/standby toggle, and manual play/delete commands
 *
 * Required Libraries: WiFiClientSecure, PubSubClient, ArduinoJson, HTTPClient, SD, SPI
 * Optional Audio Playback: ESP32-audioI2S (I2S DAC MAX98357A)
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <SD.h>
#include <SPI.h>

const char* WIFI_SSID     = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

const char* MQTT_HOST = "mqtt.pichyy.qzz.io";
const int   MQTT_PORT = 1883; // หรือเปลี่ยนตามพอร์ต TCP/TLS ของ broker
const char* MQTT_USER = "68319090012";
const char* MQTT_PASS = "22/06/2550";
const char* TOPIC_PREFIX = "project/68319090012";

const int SD_CS_PIN = 5;
const int SOUND_SENSOR_PIN = 34; // Analog sound sensor

WiFiClientSecure net;
PubSubClient mqtt(net);

int thresholdDb = 60;
bool systemArmed = true;
String activePresetId = "library";
unsigned long lastTelemetryMs = 0;

void publishSdStatus(const char* status, const char* filename, int progress, const char* err = "") {
  StaticJsonDocument<256> doc;
  doc["status"] = status;
  doc["filename"] = filename;
  doc["progress"] = progress;
  if (strlen(err) > 0) doc["error"] = err;

  char buf[256];
  serializeJson(doc, buf);
  String topic = String(TOPIC_PREFIX) + "/sd_status";
  mqtt.publish(topic.c_str(), buf);
}

bool downloadToSdCard(const char* url, const char* filename) {
  publishSdStatus("downloading", filename, 35);

  WiFiClientSecure dlClient;
  dlClient.setInsecure(); // Replace with Root CA certificate in production
  HTTPClient http;
  if (!http.begin(dlClient, url)) {
    publishSdStatus("error", filename, 0, "HTTP begin failed");
    return false;
  }

  int httpCode = http.GET();
  if (httpCode != HTTP_CODE_OK) {
    http.end();
    publishSdStatus("error", filename, 0, "HTTP download failed");
    return false;
  }

  String path = String("/soundalert/") + filename;
  if (!SD.exists("/soundalert")) SD.mkdir("/soundalert");

  publishSdStatus("writing_sd", filename, 70);
  File file = SD.open(path.c_str(), FILE_WRITE);
  if (!file) {
    http.end();
    publishSdStatus("error", filename, 0, "SD open failed");
    return false;
  }

  WiFiClient* stream = http.getStreamPtr();
  uint8_t buffer[1024];
  while (http.connected() && stream->available()) {
    size_t len = stream->readBytes(buffer, sizeof(buffer));
    if (len > 0) file.write(buffer, len);
    delay(1);
  }

  file.close();
  http.end();
  publishSdStatus("ready", filename, 100);
  return true;
}

void onMqttMessage(char* topic, byte* payload, unsigned int length) {
  StaticJsonDocument<512> doc;
  if (deserializeJson(doc, payload, length)) return;

  String t(topic);
  if (t.endsWith("/sd_sync")) {
    const char* url = doc["url"];
    const char* filename = doc["filename"];
    if (url && filename) downloadToSdCard(url, filename);
  } else if (t.endsWith("/control")) {
    const char* action = doc["action"];
    if (action && strcmp(action, "config") == 0) {
      if (doc.containsKey("threshold_db")) thresholdDb = doc["threshold_db"].as<int>();
      if (doc.containsKey("armed")) systemArmed = doc["armed"].as<bool>();
      if (doc.containsKey("preset_id")) activePresetId = doc["preset_id"].as<String>();
    } else if (action && strcmp(action, "delete_sd") == 0) {
      const char* filename = doc["filename"];
      if (filename) {
        String path = String("/soundalert/") + filename;
        if (SD.exists(path.c_str())) SD.remove(path.c_str());
      }
    } else if (action && strcmp(action, "play") == 0) {
  const char* filename = doc["filename"];
  if (filename) {
    String path = String("/soundalert/") + filename;
    if (SD.exists(path.c_str())) {
      audio.connecttoFS(SD, path.c_str());
    }
  }
}


void reconnectMqtt() {
  while (!mqtt.connected()) {
    String clientId = "esp32-soundalert-" + String((uint32_t)ESP.getEfuseMac(), HEX);
    if (mqtt.connect(clientId.c_str(), MQTT_USER, MQTT_PASS)) {
      mqtt.subscribe((String(TOPIC_PREFIX) + "/sd_sync").c_str());
      mqtt.subscribe((String(TOPIC_PREFIX) + "/control").c_str());
    } else {
      delay(2500);
    }
  }
}

void setup() {
  Serial.begin(115200);
  SD.begin(SD_CS_PIN);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) delay(500);

  
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setBufferSize(1024);
  mqtt.setCallback(onMqttMessage);
  audio.setPinout(I2S_BCLK, I2S_LRC, I2S_DOUT);
  audio.setVolume(18);
}

void loop() {
  if (!mqtt.connected()) reconnectMqtt();
  mqtt.loop();

  if (systemArmed && db >= thresholdDb && !audio.isRunning() && millis() - lastAlertMs > 10000) {
  lastAlertMs = millis();
  if (primaryAudioFile.length() > 0) {
    String path = String("/soundalert/") + primaryAudioFile;
    if (SD.exists(path.c_str())) audio.connecttoFS(SD, path.c_str());
  }
  StaticJsonDocument<256> alertDoc;
  alertDoc["peak_db"] = db;
  alertDoc["threshold_db"] = thresholdDb;
  alertDoc["preset_id"] = activePresetId;
  alertDoc["filename"] = primaryAudioFile;
  char alertBuf[256];
  serializeJson(alertDoc, alertBuf);
  mqtt.publish((String(TOPIC_PREFIX) + "/alert").c_str(), alertBuf);
}

