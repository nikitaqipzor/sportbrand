// Run from source/web-prototype. Input is the unzipped USDA SR Legacy CSV directory.
// The app never downloads data. See ../../docs/food-catalogue.md for source and verification.
import assert from "node:assert/strict";
import { createReadStream } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";

const dir = process.argv[2];
if (!dir || dir.startsWith("--"))
  throw Error(
    "Usage: node scripts/food-catalogue.mjs <csv-folder> [--write] [--list]",
  );
const file = new URL("../app/fitness/foodUSDA.json", import.meta.url);
const previous = JSON.parse(await readFile(file, "utf8"));
const products = new Map();
const names = new Set();
const macros = { 1003: "protein", 1004: "fat", 1005: "carbs", 1008: "kcal" };
const normalize = (name) => name.trim().toLowerCase().replaceAll("ё", "е");

for (const { fdcId, group, name, aliases } of previous) {
  assert(Number.isInteger(fdcId) && name?.trim() && group, String(fdcId));
  assert(!products.has(fdcId), "Duplicate FDC ID " + fdcId);
  assert(!names.has(normalize(name)), "Duplicate product " + name);
  names.add(normalize(name));
  products.set(fdcId, {
    fdcId,
    group,
    name,
    ...(aliases ? { aliases } : {}),
    kcal: null,
    protein: null,
    fat: null,
    carbs: null,
  });
}

// All fields in the named USDA release are quoted. Match escaped quotes and
// embedded commas in descriptions. Skip rows outside the requested ID set.
async function* rows(filename, key, wanted, headers) {
  const input = createReadStream(join(dir, filename + ".csv"), {
    encoding: "utf8",
  });
  const lines = createInterface({ input, crlfDelay: Infinity });
  const fields = (line) =>
    Array.from(line.matchAll(/(?:^|,)"((?:[^"]|"")*)"/g), (m) =>
      m[1].replaceAll('""', '"'),
    );
  let first = true;
  for await (const line of lines) {
    if (first) {
      assert.deepEqual(fields(line).slice(0, headers.length), headers);
      first = false;
      continue;
    }
    const id = Number(line.split(",", key + 1)[key]?.replaceAll('"', ""));
    if (!wanted.has(id)) continue;
    const parts = fields(line);
    assert(parts.length >= headers.length, filename + " " + id);
    yield parts;
  }
}

const units = new Set(Object.keys(macros).map(Number));
for await (const [id, , unit] of rows("nutrient", 0, units, [
  "id",
  "name",
  "unit_name",
])) {
  assert.equal(unit, id === "1008" ? "KCAL" : "G");
  units.delete(Number(id));
}
assert.equal(units.size, 0);
const descriptions = new Map();
for await (const [id, type, name] of rows("food", 0, products, [
  "fdc_id",
  "data_type",
  "description",
])) {
  assert.equal(type, "sr_legacy_food");
  assert(name.trim());
  descriptions.set(Number(id), name);
}
assert.equal(descriptions.size, products.size, "Unknown FDC ID");

for await (const [, id, nutrient, amount] of rows(
  "food_nutrient",
  1,
  products,
  ["id", "fdc_id", "nutrient_id", "amount"],
)) {
  if (!Object.hasOwn(macros, nutrient) || !amount.trim()) continue;
  const product = products.get(Number(id)),
    key = macros[nutrient];
  assert.equal(
    product[key],
    null,
    "Duplicate nutrient " + nutrient + " for " + id,
  );
  assert(
    Number.isFinite(Number(amount)) && Number(amount) >= 0,
    "Invalid nutrient " + id,
  );
  product[key] = Number(amount);
}

// Choose a single, unambiguous shortcut per product. No conversion from
// volume to grams by assumption. Weight must occur in that product's row.
const measures = [
  [/^large$/, "large"],
  [/^medium( whole)?( \(.+\))?$/, "medium"],
  [/^fruit without refuse$/, "fruit"],
  [/^fillet$/, "fillet"],
  [/^slice$/, "slice"],
  [/^(tsp|teaspoon)$/, "tsp"],
  [/^(tbsp|tablespoon)$/, "tbsp"],
  [/^cup$/, "cup"],
];
const headers = [
  "id",
  "fdc_id",
  "seq_num",
  "amount",
  "measure_unit_id",
  "portion_description",
  "modifier",
  "gram_weight",
];
const selected = new Map();
for await (const [, id, , count, , , modifier, weight] of rows(
  "food_portion",
  1,
  products,
  headers,
)) {
  if (Number(count) !== 1 || !(Number(weight) > 0)) continue;
  const product = products.get(Number(id));
  const rank = measures.findIndex(
    ([re, code]) =>
      re.test(modifier) && (code !== "large" || product.group === "eggs"),
  );
  if (rank < 0 || rank >= (selected.get(id) ?? Infinity)) continue;
  product.measure = measures[rank][1];
  product.grams = Number(weight);
  selected.set(id, rank);
}
const catalogue = [...products.values()];
for (const item of catalogue) {
  assert(
    Object.values(macros).some((k) => item[k] !== null),
    "No nutrition data for " + item.fdcId,
  );
  if (process.argv.includes("--list"))
    console.log(item.fdcId, item.name, "—", descriptions.get(item.fdcId));
}
if (process.argv.includes("--write")) {
  const json =
    "[\n" +
    catalogue.map((item) => "  " + JSON.stringify(item)).join(",\n") +
    "\n]\n";
  await writeFile(file, json);
} else
  assert.deepEqual(
    catalogue,
    previous,
    "Stored catalogue differs from official source files",
  );
const unknown = catalogue.flatMap((item) =>
  Object.values(macros).filter((k) => item[k] === null),
);
console.log({
  foods: catalogue.length,
  knownMeasures: selected.size,
  missingNutrients: unknown.length,
});
