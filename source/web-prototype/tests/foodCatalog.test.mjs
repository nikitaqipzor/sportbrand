import test from "node:test";
import assert from "node:assert/strict";
import {
  findFoods,
  foods,
  groups,
  measures,
} from "../app/fitness/foodCatalog.js";
import { portion, recipe } from "../app/fitness/journalTools.js";

const first = (query) => findFoods({ query })[0];

test("offline foods retain existing IDs, use unique USDA IDs and real serving weights", () => {
  const old = foods.filter((f) => !f.fdcId),
    records = foods.filter((f) => f.fdcId);
  assert.deepEqual(
    old.map((f) => f.id),
    [
      "chicken-breast",
      "turkey-breast",
      "salmon",
      "egg",
      "cottage-cheese-5",
      "greek-yogurt",
      "oats-dry",
      "rice-cooked",
      "buckwheat-cooked",
      "pasta-cooked",
      "potato-boiled",
      "banana",
      "apple",
      "avocado",
      "olive-oil",
      "almonds",
      "wholegrain-bread",
      "milk-2",
      "whey-protein",
      "syrniki",
    ],
  );
  assert.deepEqual(portion(old[0], "150"), {
    name: "Куриная грудка",
    grams: 150,
    kcal: 247.5,
    protein: 46.5,
    fat: 5.4,
    carbs: 0,
  });
  assert.ok(records.length >= 421);
  assert.ok(records.filter((x) => x.measure).length >= 212);
  assert.equal(new Set(foods.map((f) => f.id)).size, foods.length);
  assert.equal(
    new Set(foods.map((f) => f.name.trim().toLowerCase().replaceAll("ё", "е")))
      .size,
    foods.length,
  );
  assert.deepEqual(
    new Set(foods.map((f) => f.group)),
    new Set(Object.keys(groups)),
  );
  for (const f of records) {
    assert.equal(f.id, "fdc-" + f.fdcId);
    assert(Number.isSafeInteger(f.fdcId));
    assert(f.name.length <= 60);
    if (f.grams != null || f.measure != null) {
      assert(Object.hasOwn(measures, f.measure));
      assert(Number.isFinite(f.grams) && f.grams > 0);
    }
    for (const k of ["protein", "fat", "carbs", "kcal"])
      assert(
        f[k] === null ||
          (Number.isFinite(f[k]) &&
            f[k] >= 0 &&
            f[k] <= (k === "kcal" ? 900 : 100)),
        f.name + " " + k,
      );
  }
});

test("the entire catalogue is searchable, with word order, aliases, decimal comma and ё variants", () => {
  for (const food of foods) {
    assert(
      findFoods({ query: food.name }).some((f) => f.id === food.id),
      food.name,
    );
  }
  for (const [query, name] of [
    ["  ТОмат   СВЕЖИЙ ", "Помидор свежий"],
    ["помидоры", "Помидор свежий"],
    ["СВЕКЛА отварная", "Свёкла варёная"],
    ["яйца вареные", "Яйцо куриное вкрутую"],
    ["гречка сухая", "Гречневая крупа обжаренная сухая"],
    ["вареная гречка", "Гречка варёная"],
    ["каша овсянка", "Каша овсяная на воде без соли"],
    ["3,25% молоко", "Молоко цельное 3,25%"],
    ["филе куриное сырое", "Куриная грудка сырая без кожи"],
    ["вареный нут", "Нут варёный"],
    ["тунец вода", "Тунец консервированный в воде, без заливки"],
  ])
    assert.equal(first(query)?.name, name, query);
  assert(!findFoods({ query: "сыр" }).some((f) => f.name.includes("сырая")));
  assert.deepEqual(findFoods({ query: "вымышленный продукт" }), []);
});

test("measured servings use the correct raw and cooked records, with decimal grams", () => {
  const tomato = first("помидор свежий");
  assert.equal(tomato.fdcId, 170457);
  assert.equal(tomato.grams, 123);
  assert.deepEqual(portion(tomato, tomato.grams), {
    name: "Помидор свежий",
    grams: 123,
    kcal: 22.1,
    protein: 1.1,
    fat: 0.2,
    carbs: 4.8,
  });
  const egg = first("Яйцо куриное вкрутую");
  assert.equal(egg.fdcId, 173424);
  assert.equal(portion(egg, egg.grams).kcal, 77.5);
  const boiled = first("Нут варёный"),
    dry = first("Нут сухой");
  assert.equal(boiled.fdcId, 173757);
  assert.equal(dry.fdcId, 173756);
  assert.equal(portion(boiled, "42,5").kcal, 69.7);
  assert.equal(dry.kcal, 378);
});

test("favourites and recipes work across catalogue, legacy and custom IDs without guessing missing nutrients", () => {
  const pantry = [{ name: "Мой продукт", id: 22, protein: 20, kcal: null }];
  const tomato = first("помидор свежий");
  const favorites = [22, tomato.id, "banana"];
  const mine = findFoods({ scope: "mine", pantry });
  assert.deepEqual(mine, pantry);
  assert.deepEqual(
    findFoods({ scope: "favorites", pantry, favorites, group: "vegetables" }),
    [tomato],
  );
  assert.deepEqual(
    findFoods({ scope: "favorites", pantry, favorites }).map((f) => f.id),
    [22, "banana", tomato.id],
  );
  const mixed = recipe(
    "Пример",
    [portion(mine[0], 100), portion(tomato, 100)],
    "200",
  );
  const serving = portion(mixed, "100");
  assert.equal(serving.kcal, null);
  assert.equal(serving.carbs, null);
  assert.equal(serving.fat, null);
  assert.equal(serving.protein, 10.5);
});
