import test from "node:test";
import assert from "node:assert/strict";

import { isoWeekday, mondayOf, shortDate, WEEKDAY_FULL, WEEKDAY_SHORT } from "../src/features/plan/weekdays.ts";

test("воскресенье — седьмой день, а не нулевой", () => {
  // JavaScript считает воскресенье нулём, план — семёркой. Два представления
  // одного порядка дней разъехались бы ровно здесь.
  const sunday = new Date(2026, 8, 13);

  assert.equal(isoWeekday(sunday), 7);
  assert.equal(isoWeekday(new Date(2026, 8, 7)), 1);
});

test("неделя начинается с понедельника, каким бы днём ни спросили", () => {
  for (let offset = 0; offset < 7; offset += 1) {
    const date = new Date(2026, 8, 7 + offset);
    const monday = mondayOf(date);
    assert.equal(monday.getDate(), 7, `день +${offset} дал ${monday.toDateString()}`);
  }
});

test("воскресенье принадлежит уходящей неделе", () => {
  const monday = mondayOf(new Date(2026, 8, 13));

  assert.equal(monday.getDate(), 7);
  assert.equal(monday.getMonth(), 8);
});

test("у каждого дня недели есть короткое и полное имя", () => {
  for (const weekday of [1, 2, 3, 4, 5, 6, 7]) {
    assert.equal(typeof WEEKDAY_SHORT[weekday], "string");
    assert.equal(typeof WEEKDAY_FULL[weekday], "string");
  }
});

test("дата недели показывается по-русски, а не строкой ISO", () => {
  assert.equal(shortDate("2026-09-07"), "7 сен");
  assert.equal(shortDate("2026-01-31"), "31 янв");
});

test("непонятная дата остаётся собой, а не превращается в выдумку", () => {
  assert.equal(shortDate("не дата"), "не дата");
});
