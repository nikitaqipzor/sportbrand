import test from "node:test";
import assert from "node:assert/strict";

import {
  CONNECTED_SOURCES,
  HEALTH_CONNECT_BUILT_IN_API,
  HEALTH_CONNECT_MIN_API,
  healthConnectAvailability,
  NOT_MEASURED
} from "../src/features/devices/health-connect.ts";

test("ни один источник данных не подключён — и это не заглушка, а факт", () => {
  // Приложение не читает часы и не просит разрешений. Как только оно начнёт,
  // этот список перестанет быть пустым, и тест придётся менять осознанно.
  assert.deepEqual(CONNECTED_SOURCES, []);
});

test("Android 14 и новее: Health Connect встроен", () => {
  const availability = healthConnectAvailability("android", HEALTH_CONNECT_BUILT_IN_API);
  assert.equal(availability.state, "built-in");
  assert.match(availability.detail, /34/);
  // Даже здесь экран не обещает подключения — его нет.
  assert.match(availability.detail, /не сделали/);
});

test("Android с 9 по 13: ставится из Google Play", () => {
  assert.equal(healthConnectAvailability("android", HEALTH_CONNECT_MIN_API).state, "installable");
  assert.equal(healthConnectAvailability("android", 33).state, "installable");
});

test("до Android 9 Health Connect не существует", () => {
  const availability = healthConnectAvailability("android", HEALTH_CONNECT_MIN_API - 1);
  assert.equal(availability.state, "old-android");
  assert.match(availability.detail, /28/);
});

test("на не-Android разговор про Health Connect не начинается", () => {
  assert.equal(healthConnectAvailability("ios", 17).state, "not-android");
  assert.equal(healthConnectAvailability("web", null).state, "not-android");
});

test("неизвестная версия системы не выдаётся за известную", () => {
  const availability = healthConnectAvailability("android", null);
  assert.equal(availability.state, "installable");
  assert.match(availability.detail, /не берётся судить/);
});

test("у каждого неизмеряемого числа сказано, где оно нужно", () => {
  assert.ok(NOT_MEASURED.length > 0);
  for (const item of NOT_MEASURED) {
    assert.ok(item.name.trim() !== "", `${item.key}: нет названия`);
    assert.ok(item.usedOn.trim() !== "", `${item.key}: не сказано, где нужно`);
    if (item.manual !== null) {
      assert.ok(item.manual.href.startsWith("/"), `${item.key}: ссылка не похожа на маршрут`);
      assert.ok(item.manual.label.trim() !== "", `${item.key}: у ссылки нет подписи`);
    }
  }
});

test("ключи не повторяются: строка списка — одно число", () => {
  const keys = NOT_MEASURED.map((item) => item.key);
  assert.equal(new Set(keys).size, keys.length);
});

test("ссылки ведут на существующие экраны", async () => {
  // Ручной ввод — единственное, что экран устройств может предложить вместо
  // датчика. Обещание, которое никуда не ведёт, хуже честного «негде».
  const { existsSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const appDir = fileURLToPath(new URL("../app/(app)/", import.meta.url));
  for (const item of NOT_MEASURED) {
    if (item.manual === null) continue;
    const route = item.manual.href.replace(/^\//, "");
    assert.ok(existsSync(`${appDir}${route}.tsx`), `${item.key}: нет экрана ${item.manual.href}`);
  }
});
