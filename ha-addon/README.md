# Ring-MQTT (Fork mit Ding-Fix)

Dieses Add-on entspricht dem Original-Add-on „Ring-MQTT with Video Streaming“
(tsightler/ring-mqtt-ha-addon), wird aber von Home Assistant direkt aus dem Fork
`isibizi/ring-mqtt` gebaut. Es enthält den Fix für fehlende Klingel-, Bewegungs-
und Intercom-Events (`@eneris/push-receiver` 4.4.0, siehe ioBroker.ring#1056).

## Installation

1. Einstellungen → Add-ons → Add-on Store → ⋮ (oben rechts) → **Repositories**
2. `https://github.com/isibizi/ring-mqtt` hinzufügen
3. **Ring-MQTT (Fork mit Ding-Fix)** auswählen → **Installieren**
   (Home Assistant baut das Image selbst, das dauert einige Minuten.)
4. Das Original-Add-on stoppen, damit nicht zwei Instanzen parallel laufen.
5. Add-on starten, **Web-UI öffnen** und mit dem Ring-Konto anmelden
   (das neue Add-on hat einen eigenen Datenordner, die Anmeldung ist einmal neu nötig).

Die Geräte in Home Assistant sollten erhalten bleiben, weil ring-mqtt sie über
MQTT mit den IDs der Ring-Geräte anlegt. Prüfe nach dem Wechsel kurz deine
Automationen.

## Prüfen, ob der Fix aktiv ist

Im Log des Add-ons muss stehen:

```
Using @eneris/push-receiver 4.4.0 for Ring push notifications
```

Danach einmal klingeln: Der Ding-Sensor der Türklingel muss in Home Assistant auslösen.

## Optionen

Die Optionen sind dieselben wie beim Original-Add-on, siehe
https://github.com/tsightler/ring-mqtt/wiki. Die Option `branch` ist fest auf
`addon` gesetzt, weil `latest`/`dev` den Code dieses Forks durch den Original-Code
ersetzen würden.

## Updates

Das Add-on baut immer den Stand des Branches `main` dieses Repositories
(siehe `build.yaml`). Nach Änderungen an `main` die `version` in
`ha-addon/config.yaml` erhöhen, dann bietet Home Assistant ein Update an.
