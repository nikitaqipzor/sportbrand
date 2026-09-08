#!/usr/bin/env node
// Проверка OpenAPI-контракта.
//
// Контрактная джоба и раньше проверяла, что файл разбирается как YAML. Но
// разбирающийся контракт может быть неработающим: ссылка на несуществующую
// схему проходит проверку синтаксиса и падает у того, кто попробует
// сгенерировать по нему клиент. Так и вышло — две висячие ссылки прожили в
// файле несколько версий, потому что никто их не искал.
//
// Поэтому здесь четыре проверки: файл разбирается, каждая $ref разрешается,
// обязательные части контракта на месте, и у каждой операции есть описание.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const contractPath = join(root, "services/api/api/openapi.yaml");
const raw = readFileSync(contractPath, "utf8");
const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const spec = JSON.parse(execFileSync(npx, ["--yes", "js-yaml@4", contractPath], {
  encoding: "utf8",
  shell: process.platform === "win32",
}));

const failures = [];
const check = (condition, message) => {
  if (!condition) failures.push(message);
};

// 1. Каждая ссылка разрешается.
const refs = new Set();
const walk = (node) => {
  if (Array.isArray(node)) return node.forEach(walk);
  if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      if (key === "$ref" && typeof value === "string") refs.add(value);
      else walk(value);
    }
  }
};
walk(spec);

const resolveRef = (ref) => {
  if (!ref.startsWith("#/")) return true;
  let node = spec;
  for (const part of ref.slice(2).split("/")) {
    if (!node || typeof node !== "object" || !(part in node)) return false;
    node = node[part];
  }
  return true;
};
for (const ref of refs) {
  check(resolveRef(ref), `висячая ссылка: ${ref}`);
}

// 2. Идемпотентная запись подхода — то, на чём держится офлайн-режим.
check(raw.includes("clientMutationId"), "контракт не требует clientMutationId");
check(Boolean(spec.paths?.["/workouts/{workoutId}/sets"]), "контракт не описывает запись подхода");

// 3. Удаление аккаунта — требование Google Play. Оно обязано быть в контракте
//    и обязано просить пароль: токена доступа для уничтожения мало.
const deleteAccount = spec.paths?.["/account"]?.delete;
check(Boolean(deleteAccount), "контракт не описывает удаление аккаунта");
if (deleteAccount) {
  const required = deleteAccount.requestBody?.content?.["application/json"]?.schema?.required ?? [];
  check(required.includes("password"), "удаление аккаунта не требует пароля");
  check(required.includes("confirm"), "удаление аккаунта не требует подтверждения");
}

// 4. У каждой операции есть краткое описание: контракт читают люди.
for (const [route, methods] of Object.entries(spec.paths ?? {})) {
  for (const [method, operation] of Object.entries(methods)) {
    if (typeof operation !== "object" || Array.isArray(operation)) continue;
    check(Boolean(operation.summary), `${method.toUpperCase()} ${route}: нет summary`);
  }
}

if (failures.length > 0) {
  for (const failure of failures) console.error(`FAIL ${failure}`);
  throw new Error(`Contract verification failed: ${failures.length} problem(s).`);
}

const paths = Object.keys(spec.paths ?? {}).length;
console.log(`Контракт проверен: версия ${spec.info?.version}, ${paths} путей, ${refs.size} ссылок, все разрешаются.`);
