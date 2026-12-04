@echo off
rem KC MarktKasse - Marktstart am Mini-PC (KC-MARKTSTART-MINIPC).
rem Leert Test- und Bewegungsdaten in den Datenbanken des schwarzen Fensters. Kopplungen, QR-Zettel,
rem Stammdaten und Dienstplan bleiben. Vorher wird automatisch eine geprufte Sicherung angelegt.
rem Zuerst erscheint eine Vorschau. Geleert wird nur nach Eingabe von MARKTSTART.
title KC MarktKasse - Marktstart Mini-PC
cd /d "%~dp0"
set "KC_NODE=%~dp0runtime\node.exe"
set "KC_SKRIPT=%~dp0programm\aktuell\markt-kasse-suite\backend-source\marktstart-minipc.js"
if not exist "%KC_SKRIPT%" set "KC_SKRIPT=%~dp0markt-kasse-suite\backend-source\marktstart-minipc.js"
if not exist "%KC_NODE%" goto OHNE_NODE
if not exist "%KC_SKRIPT%" goto OHNE_NODE
set "NODE_PATH=%~dp0node_modules"
echo.
echo  REIHENFOLGE:
echo   1. Vorher (schwarzes Fenster laeuft): Vorfuehrdaten entfernen, Kassen-App auf den Tablets schliessen
echo      und auf JEDEM Tablet und im PC-Manager die Seite "Marktstart 2026 vorbereiten" ausfuehren.
echo   2. Schwarzes Fenster (KC MarktKasse) schliessen.
echo   3. Jetzt dieses Werkzeug: erst Vorschau, dann MARKTSTART eingeben.
echo   4. Danach schwarzes Fenster wieder starten.
echo.
"%KC_NODE%" --no-warnings "%KC_SKRIPT%" --ausfuehren
echo.
pause
exit /b 0
:OHNE_NODE
echo FEHLER: Die KC-Laufzeit fehlt. Bitte zuerst einmal KC_Manager_Start.cmd starten.
pause
exit /b 1
