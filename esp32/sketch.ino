/*
 * SMART-HAND-IOT — ESP32 (simulé sous Wokwi)
 *
 * Reçoit par MQTT le geste de la main (0 à 5 doigts) publié par l'application web,
 * valide le message, commande 3 LED et publie son état.
 * Contrat complet : documentation/CONTRAT-MQTT.md (sujets, JSON, codes de rejet, table LED).
 *
 * Câblage : LED1 verte GPIO25, LED2 jaune GPIO26, LED3 rouge GPIO27 (220 ohms chacune).
 * Bibliothèques : PubSubClient, ArduinoJson (wokwi/libraries.txt).
 */
#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <WiFiClientSecure.h>

// ---- Configuration (identique à web-app/js/config.js : voir CONTRAT-MQTT.md) -------------
const char ROOM[] = "2f1bb9e723b02278";
const char MQTT_HOST[] = "broker.hivemq.com";
const uint16_t MQTT_PORT = 1883;               // 8883 = TLS (broker privé)
// Broker privé (HiveMQ Cloud) : renseigner ces 4 valeurs DANS WOKWI uniquement, ne jamais les enregistrer dans le dépôt.
// Hôte du cluster (….hivemq.cloud), port 8883, identifiant et mot de passe du compte « esp32 ».
// Laisser MQTT_USER vide pour le broker public (connexion sans authentification).
const char MQTT_USER[] = "";
const char MQTT_PASSWORD[] = "";
const char WIFI_SSID[] = "Wokwi-GUEST";
const char WIFI_PASSWORD[] = "";
const int WIFI_CHANNEL = 6;

const uint8_t LED_PINS[3] = {25, 26, 27};
const char* const GESTURE_NAMES[6] = {"FIST","ONE_FINGER","TWO_FINGERS","THREE_FINGERS","FOUR_FINGERS","OPEN_HAND"};
const uint8_t LED_MAP[6][3] = {{0,0,0},{1,0,0},{0,1,0},{0,0,1},{1,1,0},{1,1,1}};

const size_t MAX_PAYLOAD = 256;                 // octets (contrat §5)
const uint8_t MAX_MSG_PER_SECOND = 10;          // au-delà : rejet "rate"
const unsigned long HEARTBEAT_MS = 15000;

// ---- État ---------------------------------------------------------------------------
WiFiClient netPlain;
WiFiClientSecure netTls;                        // TLS chiffré, certificat du serveur non vérifié (setInsecure)
PubSubClient mqtt;

char topicGesture[48];
char topicStatus[48];
char topicGame[48];
char clientId[40];

uint8_t ledState[3] = {0, 0, 0};
int lastFingers = -1;                           // -1 : aucune commande valide reçue
int lastPose = 0;                               // 0 : aucune ; 1 : pouce levé ; 2 : victoire
long lastSeq = -1;                              // -1 : aucun seq reçu
uint32_t rejectedCount = 0;

// Jeu Pierre-Feuille-Ciseaux (contrat 1.2) : le résultat de la manche s'affiche 5 s, puis le dernier geste revient.
const unsigned long GAME_SHOW_MS = 5000;
bool gameActive = false;
unsigned long gameUntil = 0;
int gameResult = 0;                             // 1 : gagné, 2 : perdu, 0 : égalité
int gameScore[2] = {0, 0};
bool gameOver = false;

unsigned long lastHeartbeat = 0;
unsigned long lastReconnectTry = 0;
unsigned long rateWindowStart = 0;
uint8_t rateWindowCount = 0;
uint8_t reconnectAttempt = 0;
bool wifiWasUp = false;

// ---- Écran OLED SSD1306 128x64 (facultatif : le programme fonctionne sans écran) -----------
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
Adafruit_SSD1306 oled(128, 64, &Wire, -1);
bool oledOk = false;
bool mqttOk = false;
const char* const POSE_NAMES[3] = {"", "THUMBS_UP", "VICTORY"};
const char* const POSE_SHORT[3] = {"", "POUCE LEVE", "VICTOIRE"};
const char* const SHORT_NAMES[6] = {"POING","1 DOIGT","2 DOIGTS","3 DOIGTS","4 DOIGTS","OUVERTE"};

// Main dessinée doigt par doigt : doigt levé = capsule pleine, doigt plié = contour sur la paume.
void drawHand(int count) {
  bool up[5] = {count == 5, count >= 1, count >= 2, count >= 3, count >= 4};
  const int xs[4] = {16, 25, 34, 43};
  const int tops[4] = {10, 4, 9, 17};
  oled.fillRoundRect(14, 36, 38, 26, 8, SSD1306_WHITE);
  for (int i = 0; i < 4; i++) {
    if (up[i + 1]) oled.fillRoundRect(xs[i], tops[i], 8, 42 - tops[i], 3, SSD1306_WHITE);
    else oled.drawRoundRect(xs[i], 27, 8, 12, 3, SSD1306_WHITE);
  }
  if (up[0]) oled.fillRoundRect(2, 24, 9, 24, 4, SSD1306_WHITE);
  else oled.drawRoundRect(4, 38, 12, 9, 3, SSD1306_WHITE);
}

void drawGameScreen() {
  char buf[16];
  oled.clearDisplay();
  oled.setTextColor(SSD1306_WHITE);
  oled.setTextSize(2); oled.setCursor(4, 4);
  oled.print(gameResult == 1 ? "GAGNE !" : gameResult == 2 ? "PERDU" : "EGALITE");
  snprintf(buf, sizeof(buf), "%d-%d", gameScore[0], gameScore[1]);
  oled.setTextSize(4); oled.setCursor(10, 26); oled.print(buf);
  oled.setTextSize(1); oled.setCursor(4, 57); oled.print(gameOver ? "PARTIE TERMINEE" : "VOUS - ROBOT");
  oled.display();
}

void drawScreen() {
  if (!oledOk) return;
  if (gameActive) { drawGameScreen(); return; }
  oled.clearDisplay();
  oled.setTextColor(SSD1306_WHITE);
  if (lastFingers >= 0) {
    drawHand(lastFingers);
    oled.setTextSize(5); oled.setCursor(88, 4); oled.print(lastFingers);
    oled.setTextSize(1); oled.setCursor(66, 48); oled.print(lastPose ? POSE_SHORT[lastPose] : SHORT_NAMES[lastFingers]);
  } else {
    oled.setTextSize(1); oled.setCursor(4, 20); oled.print("En attente");
    oled.setCursor(4, 32); oled.print("d'un geste...");
  }
  oled.setTextSize(1); oled.setCursor(66, 57); oled.print(mqttOk ? "MQTT OK" : "MQTT ...");
  oled.display();
}

// ---- Sorties --------------------------------------------------------------------------
void applyLeds(int fingers) {
  for (int i = 0; i < 3; i++) {
    ledState[i] = LED_MAP[fingers][i];
    digitalWrite(LED_PINS[i], ledState[i] ? HIGH : LOW);
  }
  drawScreen();
}

// ---- Statut (ESP32 -> web), retained -------------------------------------------------
void publishStatus(const char* event, const char* reason = nullptr) {
  if (!mqtt.connected()) return;
  JsonDocument doc;
  doc["state"] = "online";
  doc["event"] = event;
  if (lastFingers >= 0) {
    doc["fingers"] = lastFingers;
    doc["gesture"] = GESTURE_NAMES[lastFingers];
  } else {
    doc["fingers"] = nullptr;
    doc["gesture"] = nullptr;
  }
  JsonArray leds = doc["leds"].to<JsonArray>();
  for (int i = 0; i < 3; i++) leds.add(ledState[i]);
  if (lastPose) doc["pose"] = POSE_NAMES[lastPose];
  if (lastSeq >= 0) doc["ack"] = lastSeq; else doc["ack"] = nullptr;
  doc["rejected"] = rejectedCount;
  doc["rssi"] = WiFi.RSSI();
  doc["uptime"] = millis() / 1000;
  if (reason) doc["reason"] = reason;
  char buf[320];
  size_t n = serializeJson(doc, buf, sizeof(buf));
  mqtt.publish(topicStatus, (const uint8_t*)buf, n, true);
}

void reject(const char* reason, unsigned int length) {
  rejectedCount++;
  Serial.printf("[REJECT] %s (%u octets)\n", reason, length);
  publishStatus("rejected", reason);
}

// ---- Validation et application d'un message de geste (CONTRAT-MQTT.md §5) -------------
void handleGesture(const uint8_t* payload, unsigned int length) {
  unsigned long now = millis();
  if (now - rateWindowStart >= 1000) { rateWindowStart = now; rateWindowCount = 0; }
  if (rateWindowCount < 255) rateWindowCount++;   // saturé : pas de débordement de uint8_t
  if (rateWindowCount > MAX_MSG_PER_SECOND) { reject("rate", length); return; }

  if (length > MAX_PAYLOAD) { reject("too_big", length); return; }

  JsonDocument doc;
  if (deserializeJson(doc, payload, length)) { reject("bad_json", length); return; }
  if (!doc.is<JsonObject>()) { reject("not_object", length); return; }

  JsonVariant vf = doc["fingers"];
  if (!vf.is<int>()) { reject("bad_fingers", length); return; }
  int fingers = vf.as<int>();
  if (fingers < 0 || fingers > 5) { reject("bad_fingers", length); return; }

  JsonVariant vg = doc["gesture"];
  if (!vg.is<const char*>()) { reject("bad_gesture", length); return; }
  const char* gesture = vg.as<const char*>();
  bool known = false;
  for (int i = 0; i < 6; i++) if (strcmp(gesture, GESTURE_NAMES[i]) == 0) known = true;
  if (!known) { reject("bad_gesture", length); return; }
  if (strcmp(gesture, GESTURE_NAMES[fingers]) != 0) { reject("mismatch", length); return; }

  JsonVariant vd = doc["detected"];
  if (!vd.is<bool>() || !vd.as<bool>()) { reject("bad_detected", length); return; }

  bool hasSeq = false;
  for (JsonPair kv : doc.as<JsonObject>()) if (strcmp(kv.key().c_str(), "seq") == 0) hasSeq = true;
  int pose = 0;
  bool hasPose = false;
  for (JsonPair kv : doc.as<JsonObject>()) if (strcmp(kv.key().c_str(), "pose") == 0) hasPose = true;
  if (hasPose) {
    JsonVariant vp = doc["pose"];
    if (!vp.is<const char*>()) { reject("bad_pose", length); return; }
    const char* ps = vp.as<const char*>();
    if (strcmp(ps, "THUMBS_UP") == 0 && fingers == 1) pose = 1;
    else if (strcmp(ps, "VICTORY") == 0 && fingers == 2) pose = 2;
    else { reject("bad_pose", length); return; }
  }
  long seq = -1;
  if (hasSeq) {
    JsonVariant vs = doc["seq"];
    if (!vs.is<int32_t>() || vs.as<long>() < 0) { reject("bad_seq", length); return; }
    seq = vs.as<long>();
  }

  lastFingers = fingers;
  lastPose = pose;
  if (hasSeq) lastSeq = seq;
  applyLeds(fingers);
  Serial.printf("[APPLY] fingers=%d gesture=%s leds=%d%d%d seq=%ld\n",
                fingers, gesture, ledState[0], ledState[1], ledState[2], lastSeq);
  publishStatus("applied");
}

// ---- Résultat de manche (CONTRAT-MQTT.md §3b, v1.2) : {"result":"win|lose|draw","score":[p,r],"over":bool,"seq":n} ----
void handleGame(const uint8_t* payload, unsigned int length) {
  unsigned long now = millis();
  if (now - rateWindowStart >= 1000) { rateWindowStart = now; rateWindowCount = 0; }
  if (rateWindowCount < 255) rateWindowCount++;
  if (rateWindowCount > MAX_MSG_PER_SECOND) { reject("rate", length); return; }
  if (length > MAX_PAYLOAD) { reject("too_big", length); return; }

  JsonDocument doc;
  if (deserializeJson(doc, payload, length)) { reject("bad_json", length); return; }
  if (!doc.is<JsonObject>()) { reject("not_object", length); return; }

  JsonVariant vr = doc["result"];
  if (!vr.is<const char*>()) { reject("bad_result", length); return; }
  const char* rs = vr.as<const char*>();
  int result;
  if (strcmp(rs, "win") == 0) result = 1;
  else if (strcmp(rs, "lose") == 0) result = 2;
  else if (strcmp(rs, "draw") == 0) result = 0;
  else { reject("bad_result", length); return; }

  JsonVariant vs = doc["score"];
  if (!vs.is<JsonArray>()) { reject("bad_score", length); return; }
  JsonArray sc = vs.as<JsonArray>();
  if (sc.size() != 2) { reject("bad_score", length); return; }
  int score[2];
  for (int i = 0; i < 2; i++) {
    JsonVariant e = sc[i];
    if (!e.is<int>() || e.as<int>() < 0 || e.as<int>() > 99) { reject("bad_score", length); return; }
    score[i] = e.as<int>();
  }

  bool over = false;
  bool hasOver = false;
  for (JsonPair kv : doc.as<JsonObject>()) if (strcmp(kv.key().c_str(), "over") == 0) hasOver = true;
  if (hasOver) {
    JsonVariant vo = doc["over"];
    if (!vo.is<bool>()) { reject("bad_over", length); return; }
    over = vo.as<bool>();
  }
  bool hasSeq = false;
  for (JsonPair kv : doc.as<JsonObject>()) if (strcmp(kv.key().c_str(), "seq") == 0) hasSeq = true;
  if (hasSeq) {
    JsonVariant vq = doc["seq"];
    if (!vq.is<int32_t>() || vq.as<long>() < 0) { reject("bad_seq", length); return; }
  }

  gameResult = result; gameScore[0] = score[0]; gameScore[1] = score[1]; gameOver = over;
  gameActive = true; gameUntil = millis() + GAME_SHOW_MS;
  // LED 1 verte : vous gagnez ; LED 2 : égalité ; LED 3 rouge : le robot gagne.
  ledState[0] = (result == 1); ledState[1] = (result == 0); ledState[2] = (result == 2);
  for (int i = 0; i < 3; i++) digitalWrite(LED_PINS[i], ledState[i] ? HIGH : LOW);
  drawScreen();
  Serial.printf("[GAME] result=%s score=%d-%d over=%d leds=%d%d%d\n", rs, score[0], score[1], over, ledState[0], ledState[1], ledState[2]);
  publishStatus("game");
}

void endGameDisplay() {
  gameActive = false;
  if (lastFingers >= 0) applyLeds(lastFingers);
  else { for (int i = 0; i < 3; i++) { ledState[i] = 0; digitalWrite(LED_PINS[i], LOW); } drawScreen(); }
  publishStatus("game_end");
}

void onMessage(char* topic, uint8_t* payload, unsigned int length) {
  if (strcmp(topic, topicGame) == 0) {
    Serial.print("[RX game] ");
    Serial.write(payload, length > 120 ? 120 : length);
    Serial.println(length > 120 ? "..." : "");
    handleGame(payload, length);
    return;
  }
  if (strcmp(topic, topicGesture) != 0) return;
  Serial.print("[RX] ");
  Serial.write(payload, length > 120 ? 120 : length);
  Serial.println(length > 120 ? "..." : "");
  handleGesture(payload, length);
}

// ---- Connexions ----------------------------------------------------------------------
unsigned long reconnectDelayMs() {              // 2 s, 4 s, 8 s puis 10 s
  unsigned long d = 2000UL << (reconnectAttempt > 2 ? 2 : reconnectAttempt);
  return d > 10000UL ? 10000UL : d;
}

void connectMqtt() {
  reconnectAttempt++;
  Serial.printf("[MQTT] connexion a %s:%u (tentative %u)\n", MQTT_HOST, MQTT_PORT, reconnectAttempt);
  const bool ok = MQTT_USER[0]
    ? mqtt.connect(clientId, MQTT_USER, MQTT_PASSWORD, topicStatus, 1, true, "{\"state\":\"offline\"}")
    : mqtt.connect(clientId, nullptr, nullptr, topicStatus, 1, true, "{\"state\":\"offline\"}");
  if (ok) {
    reconnectAttempt = 0;
    Serial.println("[MQTT] connecte");
    mqtt.subscribe(topicGesture);
    mqtt.subscribe(topicGame);
    lastHeartbeat = millis();
    publishStatus("boot");
  } else {
    Serial.printf("[MQTT] echec rc=%d\n", mqtt.state());
  }
}

void setup() {
  Serial.begin(115200);
  oledOk = oled.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  drawScreen();
  for (int i = 0; i < 3; i++) { pinMode(LED_PINS[i], OUTPUT); digitalWrite(LED_PINS[i], LOW); }

  snprintf(topicGesture, sizeof(topicGesture), "smart-hand/%s/gesture", ROOM);
  snprintf(topicStatus, sizeof(topicStatus), "smart-hand/%s/status", ROOM);
  snprintf(topicGame, sizeof(topicGame), "smart-hand/%s/game", ROOM);
  snprintf(clientId, sizeof(clientId), "shi-%.8s-%04x", ROOM, (unsigned)(esp_random() & 0xFFFF));
  Serial.printf("[BOOT] SMART-HAND-IOT salle %s\n", ROOM);

  if (MQTT_PORT == 8883) { netTls.setInsecure(); mqtt.setClient(netTls); } else mqtt.setClient(netPlain);
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setBufferSize(512);
  mqtt.setKeepAlive(15);
  mqtt.setCallback(onMessage);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD, WIFI_CHANNEL);
}

void loop() {
  unsigned long now = millis();
  if (mqtt.connected() != mqttOk) { mqttOk = mqtt.connected(); drawScreen(); }
  if (gameActive && (long)(now - gameUntil) >= 0) endGameDisplay();

  if (WiFi.status() != WL_CONNECTED) {
    if (wifiWasUp) { Serial.println("[WIFI] perdu"); wifiWasUp = false; }
    delay(50);
    return;
  }
  if (!wifiWasUp) {
    wifiWasUp = true;
    Serial.printf("[WIFI] connecte, IP %s\n", WiFi.localIP().toString().c_str());
  }

  if (!mqtt.connected()) {
    if (now - lastReconnectTry >= reconnectDelayMs()) {
      lastReconnectTry = now;
      connectMqtt();
    }
  } else {
    mqtt.loop();
    if (now - lastHeartbeat >= HEARTBEAT_MS) {
      lastHeartbeat = now;
      publishStatus("heartbeat");
    }
  }
  delay(10);
}
