import { useState, useRef } from "react";
import { Bookmark, Check, ChevronDown, Search } from "lucide-react";
import { fmt, nutrients, parseNutrients } from "./journal";
import { portion, recipe } from "./journalTools";
import { groups, findFoods, measures } from "./foodCatalog";
import "./food.css";

function Serving({ food, grams, setGrams, amount }) {
  const example = food.ingredients
    ? "Всё блюдо"
    : food.measure
      ? measures[food.measure]
      : "Пример";
  return (
    <>
      <div className="food-weight">
        <label className="sp-item">
          Масса порции, г
          <input
            className="field"
            inputMode="decimal"
            value={grams}
            onChange={(e) => setGrams(e.target.value)}
            onFocus={(e) => e.target.select()}
          />
        </label>
        <div className="food-sizes">
          <button type="button" onClick={() => setGrams("100")}>
            100 г
          </button>
          {food.grams > 0 && food.grams !== 100 && (
            <button type="button" onClick={() => setGrams(String(food.grams))}>
              {example} · {fmt(food.grams)} г
            </button>
          )}
        </div>
      </div>
      {amount ? (
        <div className="food-values" aria-live="polite" aria-atomic="true">
          <div className="split">
            <span>Порция · {fmt(amount.grams)} г</span>
            <strong>{amount.kcal == null ? "—" : fmt(amount.kcal)} ккал</strong>
          </div>
          <div className="food-macros">
            {nutrients
              .filter(([k]) => k !== "kcal")
              .map(([key, label]) => (
                <div key={key}>
                  <small>{label}</small>
                  <b>{amount[key] == null ? "—" : fmt(amount[key]) + " г"}</b>
                </div>
              ))}
          </div>
          {nutrients.some(([k]) => amount[k] == null) && (
            <small>Прочерк означает, что данных нет.</small>
          )}
        </div>
      ) : (
        <p className="sp-error" role="alert">
          Укажите массу порции от 0,1 до 100 000 г.
        </p>
      )}
    </>
  );
}

function FoodSource({ food }) {
  if (!food.group)
    return (
      <small>
        {food.ingredients ? "Свой рецепт" : "Свой продукт"} ·{" "}
        {food.kcal == null
          ? "ккал не указаны"
          : fmt(food.kcal) + " ккал на 100 г"}
      </small>
    );
  const kcal =
    food.kcal == null ? "ккал не указаны" : fmt(food.kcal) + " ккал на 100 г";
  return (
    <small>
      {kcal} ·{" "}
      {food.fdcId ? (
        <a
          href={
            "https://fdc.nal.usda.gov/food-details/" + food.fdcId + "/nutrients"
          }
          target="_blank"
          rel="noopener noreferrer"
        >
          USDA №{food.fdcId}
        </a>
      ) : (
        "Базовый справочник"
      )}
    </small>
  );
}

function FoodChoices({ items, select, current }) {
  const [limit, show] = useState(12);
  return (
    <div className="food-results" role="group" aria-label="Найденные продукты">
      <small>Калорийность на 100 г</small>
      {items.slice(0, limit).map((food) => (
        <button
          key={food.id}
          type="button"
          aria-pressed={food.id === current.id}
          onClick={() => select(food)}
        >
          <span>{food.name}</span>
          {food.id === current.id && <Check size={18} />}
          <small>{food.kcal == null ? "—" : fmt(food.kcal)} ккал</small>
        </button>
      ))}
      {items.length > limit && (
        <button type="button" onClick={() => show((n) => n + 24)}>
          Показать ещё
        </button>
      )}
    </div>
  );
}

export function FoodPicker({ prefs, update, select, fields: Fields }) {
  const [query, search] = useState(""),
    [group, setGroup] = useState(""),
    [scope, setScope] = useState("all");
  const [selected, choose] = useState("chicken-breast"),
    [grams, weigh] = useState("100"),
    [expanded, expand] = useState(false);
  const [draft, edit] = useState({}),
    [rows, change] = useState([]),
    [name, title] = useState(""),
    [yieldGrams, output] = useState("");
  const [error, fail] = useState(""),
    [notice, notify] = useState("");
  const box = useRef(null);
  const pantry = prefs.pantry || [],
    favorites = prefs.favoriteFoods || [];
  const items = findFoods({ query, scope, group, pantry, favorites });
  const current = items.find((f) => f.id === selected) || items[0];
  const fav = current && favorites.includes(current.id);
  const open = expanded && items.length > 1;
  function act(fn) {
    fail("");
    notify("");
    try {
      fn();
    } catch (e) {
      fail(e.message);
    }
  }
  function reset(expandResults = true) {
    choose(null);
    weigh("100");
    expand(expandResults);
    notify("");
    fail("");
  }
  function store(food) {
    const id = crypto.randomUUID();
    update({ pantry: [{ ...food, id }, ...pantry] });
    reset(false);
    choose(id);
    weigh(String(food.grams || 100));
    search("");
    setScope("mine");
    setGroup("");
    notify("Сохранено в списке «Мои»");
    box.current?.scrollIntoView({ block: "start" });
  }
  function toggleFavorite() {
    update({
      favoriteFoods: fav
        ? favorites.filter((id) => id !== current.id)
        : [...favorites, current.id],
    });
    if (scope === "favorites" && fav) reset(false);
  }
  let amount;
  if (current) {
    try {
      amount = portion(current, grams);
    } catch {
      amount = null;
    }
  }
  return (
    <details className="food-picker" ref={box}>
      <summary>Продукты и рецепты</summary>
      <div className="food-body">
        <div className="food-search">
          <Search aria-hidden size={19} />
          <input
            type="search"
            className="field"
            aria-label="Поиск продуктов"
            placeholder="Продукт или рецепт"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              reset(Boolean(e.target.value.trim()));
            }}
          />
        </div>
        <div className="food-scopes" role="group" aria-label="Список продуктов">
          {[
            ["all", "Все"],
            ["favorites", "Избранное · " + favorites.length],
            ["mine", "Мои · " + pantry.length],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={scope === key}
              onClick={() => {
                setScope(key);
                setGroup("");
                reset();
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="food-controls">
          {scope !== "mine" && (
            <select
              className="field"
              aria-label="Группа продуктов"
              value={group}
              onChange={(e) => {
                setGroup(e.target.value);
                reset();
              }}
            >
              <option value="">Все группы</option>
              {Object.entries(groups).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            aria-expanded={open}
            disabled={items.length < 2}
            onClick={() => expand(!open)}
          >
            <span>
              {open ? "Скрыть" : "Список"} · {items.length}
            </span>
            <ChevronDown size={17} />
          </button>
        </div>
        {current ? (
          <>
            {open && (
              <FoodChoices
                key={JSON.stringify([scope, group, query])}
                items={items}
                current={current}
                select={(food) => {
                  choose(food.id);
                  weigh("100");
                  expand(false);
                  notify("");
                  fail("");
                }}
              />
            )}
            <div className="food-product">
              <div>
                <h3>{current.name}</h3>
                <FoodSource food={current} />
                {["chicken-breast", "turkey-breast", "salmon", "egg"].includes(
                  current.id,
                ) && <p className="meta">Способ приготовления не указан.</p>}
              </div>
              <button
                type="button"
                className="iconbtn"
                aria-label={
                  fav ? "Убрать продукт из избранного" : "В избранные продукты"
                }
                aria-pressed={fav}
                onClick={toggleFavorite}
              >
                <Bookmark size={21} fill={fav ? "currentColor" : "none"} />
              </button>
            </div>
            {current.ingredients && (
              <p className="meta">
                {current.ingredients
                  .map((x) => x.name + " " + fmt(x.grams) + " г")
                  .join(", ")}{" "}
                · Выход {fmt(current.grams)} г
              </p>
            )}
            <Serving
              food={current}
              grams={grams}
              setGrams={weigh}
              amount={amount}
            />
            <div className="sp-actions">
              <button
                type="button"
                className="btn"
                disabled={!amount}
                onClick={() => select(amount)}
              >
                Внести в форму
              </button>
              <button
                type="button"
                className="btn soft"
                disabled={!amount}
                onClick={() => act(() => change([...rows, amount]))}
              >
                В рецепт
              </button>
            </div>
            <p className="meta">
              Взвешивайте съедобную часть. Сверяйте состав с упаковкой.
            </p>
          </>
        ) : (
          <div className="food-empty">
            <p>
              {scope === "mine" && !pantry.length
                ? "Здесь появятся ваши продукты и рецепты."
                : scope === "favorites" && !favorites.length
                  ? "Добавьте продукт в избранное кнопкой с закладкой."
                  : "Совпадений нет. Попробуйте другое название или добавьте свой продукт."}
            </p>
            <button
              type="button"
              className="textlink"
              onClick={() => {
                search("");
                setGroup("");
                setScope("all");
                reset(false);
              }}
            >
              Сбросить фильтры
            </button>
          </div>
        )}
        {notice && (
          <p className="meta" role="status">
            {notice}
          </p>
        )}
        {rows.length > 0 && (
          <div className="stack notebox">
            <b>Состав рецепта</b>
            {rows.map((row, i) => (
              <div className="split" key={i}>
                {row.name} · {fmt(row.grams)} г
                <button
                  type="button"
                  className="textlink"
                  onClick={() => change(rows.filter((_, n) => n !== i))}
                >
                  Убрать
                </button>
              </div>
            ))}
            <label className="sp-item">
              Название рецепта
              <input
                className="field"
                value={name}
                maxLength={60}
                onChange={(e) => title(e.target.value)}
              />
            </label>
            <label className="sp-item">
              Выход готового блюда, г
              <input
                className="field"
                inputMode="decimal"
                value={yieldGrams}
                placeholder={String(rows.reduce((n, r) => n + r.grams, 0))}
                onChange={(e) => output(e.target.value)}
              />
            </label>
            <p className="meta">
              Если не указан выход, берём массу ингредиентов. Учитываем только
              показатели, известные для всех ингредиентов.
            </p>
            <button
              type="button"
              className="btn"
              onClick={() =>
                act(() => {
                  store(recipe(name, rows, yieldGrams));
                  change([]);
                  title("");
                  output("");
                })
              }
            >
              Сохранить рецепт
            </button>
          </div>
        )}
        <details>
          <summary>Свой продукт</summary>
          <div className="stack">
            <label className="sp-item">
              Название продукта
              <input
                className="field"
                maxLength={60}
                value={draft.name || ""}
                onChange={(e) => edit({ ...draft, name: e.target.value })}
              />
            </label>
            <p className="meta">Пищевая ценность на 100 г</p>
            <Fields prefix="На 100 г · " draft={draft} update={edit} />
            <button
              type="button"
              className="btn soft"
              onClick={() =>
                act(() => {
                  if (!draft.name?.trim())
                    throw Error("Укажите название продукта.");
                  store({ ...parseNutrients(draft), name: draft.name.trim() });
                  edit({});
                })
              }
            >
              Сохранить продукт
            </button>
          </div>
        </details>
        {error && (
          <p className="sp-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </details>
  );
}
