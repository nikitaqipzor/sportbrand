import original from "./foods.json" with { type: "json" };
import usda from "./foodUSDA.json" with { type: "json" };

export const groups = {
  meat: "Мясо и птица",
  fish: "Рыба и морепродукты",
  eggs: "Яйца",
  dairy: "Молочные продукты",
  grains: "Крупы, паста и мука",
  bakery: "Хлеб и лепёшки",
  vegetables: "Овощи, зелень и грибы",
  fruit: "Фрукты и ягоды",
  legumes: "Бобовые",
  nuts: "Орехи и семена",
  fats: "Масла, соусы и специи",
  sweets: "Сладости и снеки",
  drinks: "Напитки",
};
export const measures = {
  fruit: "1 плод без отходов",
  medium: "1 шт. среднего размера",
  large: "1 крупное яйцо",
  fillet: "1 филе",
  slice: "1 ломтик",
  tsp: "1 ч. л.",
  tbsp: "1 ст. л.",
  cup: "1 чашка США",
};

// Add only the stable ID to the diary's favourites. The full USDA record
// stays in the offline catalogue, never in a user's backup or meal log.
export const foods = [
  ...original,
  ...usda.map((food) => ({ ...food, id: "fdc-" + food.fdcId })),
];

function words(text) {
  return (
    String(text)
      .toLowerCase()
      .replaceAll("ё", "е")
      .replace(/(\d),(\d)/g, "$1.$2")
      .match(/[а-яa-z]+|\d+(?:\.\d+)?/g) || []
  );
}

// Normalize common food descriptions without stemming short words such as рис.
function root(word) {
  if (/^(?:отвар|вар[её]н)/.test(word)) return "варен";
  if (/^запечен/.test(word)) return "запечен";
  if (/^помидор/.test(word)) return "томат";
  if (/^вод[аеы]$/.test(word)) return "вода";
  if (/^яйц/.test(word)) return "яйц";
  if (/^сыр(?:ая|ые|ой|ых|ое|ого|ую)$/.test(word)) return "сырой";
  if (/^сух(?:ая|ие|ой|их|ое|ого|ую)$/.test(word)) return "сухой";
  return word.length > 4
    ? word.replace(
        /(?:ыми|ими|ого|ому|ая|ый|ое|ые|ую|ым|ых|ой|ий|ов|а|я|у|ы|и)$/,
        "",
      )
    : word;
}

function index(food) {
  const title = words(food.name).map(root);
  const keywords = words(food.aliases || "").map(root);
  return { food, title, terms: [...title, ...keywords] };
}
const catalogue = foods.map(index);
const matches = (word, term) =>
  /^\d/.test(term)
    ? word === term
    : word.startsWith(term) && !(term === "сыр" && word === "сырой");

export function findFoods({
  query = "",
  scope = "all",
  group = "",
  pantry = [],
  favorites = [],
} = {}) {
  const terms = words(query).map(root);
  const results = [];
  const items =
    scope === "mine" ? pantry.map(index) : [...pantry.map(index), ...catalogue];
  for (const { food, title, terms: keywords } of items) {
    if (group && food.group !== group) continue;
    if (scope === "favorites" && !favorites.includes(food.id)) continue;
    let score = 0;
    for (const term of terms) {
      if (title.includes(term)) score += 4;
      else if (title.some((word) => matches(word, term))) score += 3;
      else if (keywords.some((word) => matches(word, term))) score += 2;
      else {
        score = -1;
        break;
      }
    }
    if (score < 0) continue;
    if (terms.length && title[0] === terms[0]) score++;
    results.push({ food, score });
  }
  return results.sort((a, b) => b.score - a.score).map((row) => row.food);
}
