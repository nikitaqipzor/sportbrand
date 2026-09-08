import test from "node:test";
import assert from "node:assert/strict";

import {
  checkDeleteForm,
  CONFIRMATION_WORD,
  describeDeleteFailure,
  WHAT_DISAPPEARS
} from "../src/features/account/delete-account.ts";

test("слово подтверждения сверяется точно, без снисхождения к регистру", () => {
  // Набрать слово — это и есть подтверждение. «удалить» строчными означало бы,
  // что человек его не читал.
  assert.equal(checkDeleteForm({ word: "удалить", password: "x" }).ready, false);
  assert.equal(checkDeleteForm({ word: "Удалить", password: "x" }).ready, false);
  assert.equal(checkDeleteForm({ word: CONFIRMATION_WORD, password: "x" }).ready, true);
});

test("лишние пробелы вокруг слова не мешают", () => {
  assert.equal(checkDeleteForm({ word: `  ${CONFIRMATION_WORD} `, password: "x" }).ready, true);
});

test("без пароля удаление не отправляется", () => {
  const result = checkDeleteForm({ word: CONFIRMATION_WORD, password: "" });

  assert.equal(result.ready, false);
  assert.match(result.reason, /пароль/i);
});

test("пустая форма объясняет, чего не хватает", () => {
  const result = checkDeleteForm({ word: "", password: "" });

  assert.equal(result.ready, false);
  // Сообщение называет слово, а не отсылает «прочитайте выше».
  assert.ok(result.reason.includes(CONFIRMATION_WORD));
});

test("экран перечисляет, что именно исчезнет", () => {
  // «Все данные» — не объяснение. Человек имеет право знать список до того,
  // как нажмёт кнопку.
  assert.ok(WHAT_DISAPPEARS.length >= 4);
  const all = WHAT_DISAPPEARS.join(" ").toLowerCase();
  for (const domain of ["тренировок", "программа", "профиль", "чек-ины"]) {
    assert.ok(all.includes(domain), `в списке нет упоминания: ${domain}`);
  }
});

test("403 объясняется как неверный пароль, а не как сбой", () => {
  const message = describeDeleteFailure(403, "что-то пошло не так");

  assert.match(message, /пароль/i);
  // И человек должен узнать, что аккаунт цел.
  assert.match(message, /на месте/i);
});

test("прочие ошибки остаются собой", () => {
  assert.equal(describeDeleteFailure(500, "сервер недоступен"), "сервер недоступен");
  assert.equal(describeDeleteFailure(undefined, "нет сети"), "нет сети");
});
