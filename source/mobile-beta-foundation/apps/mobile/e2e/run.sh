#!/usr/bin/env bash
# Прогон сценария на эмуляторе одним скриптом.
#
# Раннер эмулятора выполняет каждую строку своего `script` отдельным шеллом:
# `set +e` там не переживает следующую строку, а падение Maestro обрывает всё
# остальное. Из-за этого логи приложения — единственное место, где видна
# настоящая причина, — не попадали в вывод. Поэтому всё живёт в одном файле.
set -uo pipefail

apk="source/mobile-beta-foundation/apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk"
flow="source/mobile-beta-foundation/apps/mobile/e2e/smoke.yaml"

adb install -r "$apk"
adb logcat -c
adb logcat > /tmp/logcat.txt 2>&1 &
logcat_pid=$!

maestro test "$flow"
status=$?

kill "$logcat_pid" 2>/dev/null || true

if [ "$status" -ne 0 ]; then
  echo "=============== ЧТО СКАЗАЛО ПРИЛОЖЕНИЕ ==============="
  # Ошибка JS видна в ReactNativeJS; падение процесса — в AndroidRuntime.
  grep -aE 'ReactNativeJS|ReactNative:|AndroidRuntime|FATAL EXCEPTION|athletica' /tmp/logcat.txt | tail -60
  echo "=============== ЧТО ВИДНО НА ЭКРАНЕ =================="
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb shell cat /sdcard/ui.xml 2>/dev/null | tr '>' '>\n' | grep -aoE 'resource-id="[^"]*"|text="[^"]{1,60}"' | sort -u | head -40
fi

exit "$status"
