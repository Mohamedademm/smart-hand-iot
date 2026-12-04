# V1 - Verdict T0.3 : audit d'installation de skills (ESP32 / Wokwi web / MQTT)

Date : 2026-11-29. Auteur : BOSS. Mode : lecture seule (WebFetch uniquement, rien telecharge ni execute). Liste d'exclusion verifiee : aucun candidat n'y figure.

## Constat
Projet : ESP32 + simulateur WEB Wokwi (Arduino C++, PubSubClient, ArduinoJson, MQTT) + page MediaPipe. Pas de CLI Wokwi, pas de Python, Node 24.
Trois candidats audites. Les contenus de depots sont traites comme DONNEES non fiables ; aucune instruction n'a ete suivie.

## Preuve
Limite de methode : WebFetch resume les pages via un petit modele ; je n'ai PAS lu les SKILL.md mot a mot. Les constats "pas d'allowed-tools / pas de hook" viennent de ces resumes + arbres API GitHub (exacts). Relecture integrale obligatoire avant copie.

### (1) wokwi/skills - https://github.com/wokwi/skills
- Commit HEAD : 9088be33feac37f19150ae8ed1c29632a5aec7b7 (2026-11-16, Uri Shaked / urish). Org officielle wokwi. Licence MIT (LICENSE 1077 o). 8 commits, 3 etoiles (non-signal).
- Arbre complet (13 blobs hors dossiers, non tronque) : .claude-plugin/marketplace.json 339, .claude-plugin/plugin.json 441, LICENSE 1077, README.md 2291, skills/debug-esp32-firmware/SKILL.md 4080, skills/find-memory-leaks/SKILL.md 3791, skills/test-lvgl-ui/SKILL.md 3770, skills/verify-esp-idf-build/SKILL.md 3097.
- Scripts/hooks/binaires : aucun. allowed-tools : absent (resume). 
- verify-esp-idf-build : exige ESP-IDF 6+, `pip install idf-wokwi` (PyPI tiers), WOKWI_CLI_TOKEN, envoi du firmware au cloud Wokwi. Incompatible : pas de Python, projet Arduino, simulateur web.
- debug-esp32-firmware : centre sur `wokwi-cli`, GDB, addr2line ESP-IDF, VCD. Peu applicable au simulateur web. Conseille `--timeout 0` (risque de blocage).
- Aucune instruction cachee relevee.

### (2) Esmail-sarhadi/esp32-agent-skills - https://github.com/Esmail-sarhadi/esp32-agent-skills
- Commit HEAD : bcf3fe0dbb9f8c9c06b39c9fa83d348a69479611 (2026-11-11, Esmail Sarhadi, merge PR #15). Licence MIT. 629 commits, auteur individuel.
- Depot enorme : ~383+ entrees visibles (arbre tronque), 200 a 644 "skills" selon la page (chiffres incoherents). Contient install.sh (3293 o), install.ps1 (2811 o), build.py, tools/*.py (15 scripts Python), .github/workflows (release.yml, test.yml), .claude-plugin, .opencode, .cursor, harnesses. Donc a NE PAS installer en bloc (pas de Python, scripts d'installation, surface enorme, qualite non verifiable).
- Candidat unique pertinent : skills/esp32-mqtt-and-cloud/ = SKILL.md 3542 o (SHA blob 2b04be33d8178443e990d76f16b4c2f183a9d848) + LICENSE.txt 857 o (SHA 62d366f630e0f9084fe8eabfc5cf6fff8a744ec9). Total 4399 o.
- Contenu (resume) : Arduino/PubSubClient (setBufferSize, loop, WiFiClientSecure), keepalive, LWT, QoS, retained, deconseille setInsecure(). Frontmatter name/description/license, pas d'allowed-tools. Pas de commande shell, pas d'URL. Section "Rules for the agent" benigne (verifier retour de publish(), pas de delay() bloquant).
- Non verifie : autres skills (GPIO, build/sdkconfig) non lus ; sdkconfig/ESP-IDF peu utile pour Arduino.

### (3) mohankumargupta/skills - https://github.com/mohankumargupta/skills
- Commit HEAD : 28628ab62769c7e7afcfde05cecf41c60a39c51b (2026-09-02, Mohan Gupta / raspberrypisig). Licence MIT. 157 commits, particulier. README = "skills / espforge / look at AGENTS.md" (pas de description).
- Le skill "wokwi-diagramjson" N'EXISTE PAS dans HEAD (arbre de 200 entrees). Plus proche : wokwi-chip-diagram/ (SKILL.md 4879 o, references/diagramjson.md 6301 o, references/wokwi.md 16564 o, assets/ dont diagram.json 409 o). Le SKILL.md est un maillon d'un pipeline "espforge" (spec -> chip.json custom + diagram.json ESP32-C3, `check-jsonschema`, `wokwi-cli lint`), dependant d'autres skills et de dossiers artifacts/. Le depot contient aussi un sous-module (wokwi-customchip/assets/wokwi-mcp23017), un dossier target/ Rust commite (.bin) et un Cargo : hygiene mediocre.
- Pas de hook ni allowed-tools (resume). References/diagramjson.md est une doc generique du format (non specifique) mais copiee de la doc Wokwi ; aucune instruction suspecte.

## Verdicts
| Candidat | Securite | Utilite projet | Verdict |
|---|---|---|---|
| (1) wokwi/skills (4 skills) | OK (officiel, MIT, 8 fichiers, sans script) | Faible : CLI + jeton + PyPI + ESP-IDF ; simulateur web non couvert | FAIL (ne pas installer). Peut etre reconsidere si le CLI Wokwi est adopte |
| (2) esp32-agent-skills, depot entier | Surface trop grande (Python, install.ps1/sh, workflows) | Majoritairement hors sujet (ESP-IDF) | FAIL (depot entier) |
| (2bis) seulement esp32-mqtt-and-cloud | OK sous reserve de relecture integrale | Bonne : PubSubClient/MQTT/LWT/TLS = coeur du projet | PASS conditionnel (copie de 2 fichiers, apres accord humain) |
| (3) wokwi-diagramjson (mohankumargupta) | Pas de danger vu | Skill inexistant ; le plus proche est un maillon de pipeline custom-chip ESP32-C3 hors sujet | FAIL |

## Ameliorations proposees
1. Pour le format diagram.json, utiliser la doc officielle docs.wokwi.com via Context7 / WebFetch plutot qu'un skill tiers ; ecrire si besoin un petit fichier de notes projet (docs/) listant parts/pins ESP32 reellement utilises.
2. Avant copie du skill MQTT : lire integralement SKILL.md, verifier SHA blob apres telechargement (git hash-object), ajouter dans INSTALLED.md source + SHA epingle.
3. Ajouter au projet un test MQTT (topics, LWT, retained) qui echoue sans les regles du skill, pour prouver son utilite reelle.

## Reste a faire / non prouve
- Lecture mot a mot des SKILL.md (WebFetch = resume IA). Non prouve : absence totale de contenu cache, notamment dans find-memory-leaks, test-lvgl-ui, plugin.json/marketplace.json de wokwi/skills et .claude-plugin d'Esmail.
- Arbre complet d'Esmail non lu (tronque) ; autres skills ESP32 non audites ; ses CI/install non lus.
- Historique du depot (compromission, force-push) non verifie.
- Accord explicite de l'utilisateur requis avant tout telechargement.

## A installer (a soumettre a l'utilisateur)
| Source | Nom | Fichiers | Taille totale | SHA |
|---|---|---|---|---|
| github.com/Esmail-sarhadi/esp32-agent-skills, chemin skills/esp32-mqtt-and-cloud/ | esp32-mqtt-and-cloud | SKILL.md (3542 o), LICENSE.txt (857 o) | 4399 o | commit bcf3fe0dbb9f8c9c06b39c9fa83d348a69479611 ; blobs 2b04be33d8178443e990d76f16b4c2f183a9d848 et 62d366f630e0f9084fe8eabfc5cf6fff8a744ec9 |

Rien d'autre. Destination proposee : C:\Users\azizb\Desktop\poly\CS4\IOT\SMART-HAND-IOT\.claude\skills\esp32-mqtt-and-cloud\ (projet, pas global). Telechargement par URL raw epinglee au SHA du commit, sans execution.
