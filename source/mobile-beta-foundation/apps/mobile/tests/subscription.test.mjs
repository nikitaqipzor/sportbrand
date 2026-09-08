import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  INCLUDED,
  NOT_BUILT,
  PAYMENT_FACTS,
  PLAN_PRICE_RUB,
  includedCount
} from "../src/features/subscription/access.ts";

const appDir = fileURLToPath(new URL("../app/(app)/", import.meta.url));

test("цена ровно ноль: приложение ничего не продаёт", () => {
  // Любое другое число здесь означало бы, что где-то есть оплата. Её нет.
  assert.equal(PLAN_PRICE_RUB, 0);
});

test("каждый открытый раздел — существующий экран", () => {
  // Перечислять в подписке разделы, которых нет, — тот же обман, что рисовать
  // тариф за функцию, которой не существует.
  for (const section of INCLUDED) {
    const route = section.href.replace(/^\//, "");
    const candidates =
      route === ""
        ? ["index.tsx"]
        : [`${route}.tsx`, `${route}/index.tsx`];
    assert.ok(
      candidates.some((candidate) => existsSync(`${appDir}${candidate}`)),
      `${section.key}: нет экрана ${section.href}`
    );
  }
});

test("счётчик открытых разделов совпадает со списком", () => {
  assert.equal(includedCount(), INCLUDED.length);
  assert.ok(INCLUDED.length > 0);
});

test("ключи разделов не повторяются", () => {
  const keys = INCLUDED.map((section) => section.key);
  assert.equal(new Set(keys).size, keys.length);
});

test("отсутствующее названо отсутствующим, а не отложенным за деньги", () => {
  const text = NOT_BUILT.map((item) => `${item.title} ${item.detail}`).join(" ");
  assert.doesNotMatch(text, /в платной|premium|про-версии|подписк/i);
  for (const item of NOT_BUILT) {
    assert.ok(item.detail.trim() !== "", `${item.key}: нет объяснения`);
  }
});

test("про деньги сказано отрицаниями, и ни одно из них не обещает списание", () => {
  assert.ok(PAYMENT_FACTS.length >= 3);
  const text = PAYMENT_FACTS.join(" ");
  assert.match(text, /не принимает оплату/);
  assert.match(text, /[Пп]робного периода нет/);
  assert.match(text, /[Аа]втопродления нет/);
});
