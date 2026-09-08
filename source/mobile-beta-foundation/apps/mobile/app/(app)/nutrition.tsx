import { describeApiError, type MealSlot } from "@athletica/api-client";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import {
  emptyMeal,
  formatWater,
  GLASS_ML,
  MEAL_SLOTS,
  orDash,
  parseMeal,
  SLOT_LABELS,
  totalsCaveat,
  type MealForm,
  type MealNumbers
} from "../../src/features/nutrition/wording.ts";
import { useNutrition } from "../../src/features/nutrition/use-nutrition.ts";
import { newWorkoutId } from "../../src/features/workout/new-workout-id.ts";

/** Числовые поля формы. Порядок и подписи одни на разметку и на testID. */
const NUMBER_FIELDS: [keyof MealNumbers, string][] = [
  ["kcal", "ккал"],
  ["proteinG", "белки"],
  ["fatG", "жиры"],
  ["carbsG", "углеводы"]
];

/**
 * Экран 9 прототипа: «Питание».
 *
 * Прототип показывал «1 840 из 2 650 ккал», полоски макросов с целями и
 * кнопку «Добавить через AI». Цели дня никто не считал, парсера еды не
 * существует, базы продуктов у приложения нет.
 *
 * Поэтому здесь: человек пишет, что он съел, и вводит числа с упаковки, если
 * знает их. Пустое поле остаётся пустым — «не знаю» и «ноль калорий» разные
 * утверждения. Под итогом всегда написано, по скольким записям он сложен.
 */
export default function NutritionScreen() {
  const router = useRouter();
  const nutrition = useNutrition();
  const [form, setForm] = useState<MealForm>(emptyMeal("breakfast"));
  const [adding, setAdding] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const day = nutrition.day;
  const totals = day?.totals;
  const caveat = totals ? totalsCaveat(totals.entries, totals.entriesWithNumbers) : null;

  const submit = async () => {
    const parsed = parseMeal(form);
    if (!parsed.ok) {
      setProblem(parsed.error);
      return;
    }
    setProblem(null);
    const ok = await nutrition.addMeal({
      // Идентификатор рождается на устройстве: повтор после обрыва не должен
      // добавлять вторую порцию.
      id: newWorkoutId(),
      slot: form.slot,
      title: parsed.title,
      ...parsed.numbers
    });
    if (ok) {
      setForm(emptyMeal(form.slot));
      setAdding(false);
    }
  };

  const mealsOf = (slot: MealSlot) => day?.meals.filter((meal) => meal.slot === slot) ?? [];

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.kicker}>СЕГОДНЯ</Text>
      <Text style={styles.title}>Питание</Text>

      {nutrition.loading && !day ? <ActivityIndicator testID="nutrition-spinner" /> : null}

      {nutrition.error ? (
        <Text testID="nutrition-error" style={styles.warn}>
          {describeApiError(nutrition.error)}
        </Text>
      ) : null}

      {totals ? (
        <View style={styles.card}>
          <Text style={styles.kicker}>ЗА ДЕНЬ</Text>
          <Text testID="nutrition-total-kcal" style={styles.total}>
            {totals.kcal} ккал
          </Text>
          <Text testID="nutrition-total-macros" style={styles.muted}>
            Б {totals.proteinG} · Ж {totals.fatG} · У {totals.carbsG}
          </Text>
          {/* Подпись обязательна: без неё сумма читается как весь съеденный
              день, хотя это лишь та его часть, где нашлись числа. */}
          {caveat ? (
            <Text testID="nutrition-total-caveat" style={styles.muted}>
              {caveat}
            </Text>
          ) : null}
          {totals.entries === 0 ? (
            <Text testID="nutrition-empty" style={styles.muted}>
              Сегодня ничего не записано.
            </Text>
          ) : null}
        </View>
      ) : null}

      {/* Единственное расчётное число экрана — и оно приходит с формулой. */}
      {day?.restingEnergy ? (
        <View style={styles.card}>
          <Text style={styles.kicker}>РАСХОД В ПОКОЕ</Text>
          <Text testID="nutrition-resting" style={styles.total}>
            {day.restingEnergy.kcal} ккал
          </Text>
          <Text testID="nutrition-resting-formula" style={styles.muted}>
            Формула {day.restingEnergy.formula}: рост {day.restingEnergy.inputs.heightCm} см, вес{" "}
            {day.restingEnergy.inputs.weightKg} кг, возраст {day.restingEnergy.inputs.age}.
          </Text>
          <Text style={styles.muted}>
            Это расход тела в покое, без тренировок и без ходьбы. Не цель: сколько вам есть, приложение не знает.
          </Text>
        </View>
      ) : (
        <Text testID="nutrition-resting-absent" style={styles.muted}>
          Расход в покое посчитаем, когда в профиле будут рост, вес, год рождения и пол.
        </Text>
      )}

      <View style={styles.card}>
        <Text style={styles.kicker}>ВОДА</Text>
        <Text testID="nutrition-water" style={styles.total}>
          {formatWater(day?.waterMl ?? 0)}
        </Text>
        <View style={styles.row}>
          <Pressable
            testID="nutrition-water-add"
            accessibilityRole="button"
            accessibilityLabel={`Добавить ${GLASS_ML} миллилитров`}
            accessibilityState={{ disabled: nutrition.saving, busy: nutrition.saving }}
            style={[styles.chip, nutrition.saving && styles.chipDisabled]}
            disabled={nutrition.saving}
            onPress={() => {
              void nutrition.adjustWater(GLASS_ML);
            }}
          >
            <Text style={styles.chipText}>+ стакан</Text>
          </Pressable>
          <Pressable
            testID="nutrition-water-remove"
            accessibilityRole="button"
            accessibilityState={{ disabled: nutrition.saving, busy: nutrition.saving }}
            style={[styles.chip, nutrition.saving && styles.chipDisabled]}
            disabled={nutrition.saving}
            onPress={() => void nutrition.adjustWater(-GLASS_ML)}
          >
            <Text style={styles.chipText}>− стакан</Text>
          </Pressable>
        </View>
      </View>

      {MEAL_SLOTS.map((slot) => (
        <View key={slot} style={styles.card}>
          <Text style={styles.kicker}>{SLOT_LABELS[slot].toUpperCase()}</Text>
          {mealsOf(slot).length === 0 ? (
            <Text testID={`nutrition-${slot}-empty`} style={styles.muted}>
              Пусто
            </Text>
          ) : null}
          {mealsOf(slot).map((meal) => (
            <View key={meal.id} testID={`nutrition-meal-${meal.id}`} style={styles.mealRow}>
              <View style={styles.mealText}>
                <Text style={styles.mealTitle}>{meal.title}</Text>
                {/* Неизвестное число — прочерк. Ноль здесь означал бы, что
                    человек съел ноль калорий. */}
                <Text style={styles.muted}>{orDash(meal.kcal, " ккал")}</Text>
              </View>
              <Pressable
                testID={`nutrition-remove-${meal.id}`}
                accessibilityRole="button"
                accessibilityLabel={`Удалить запись ${meal.title}`}
                accessibilityState={{ disabled: nutrition.saving, busy: nutrition.saving }}
                style={[styles.chip, nutrition.saving && styles.chipDisabled]}
                disabled={nutrition.saving}
                onPress={() => void nutrition.removeMeal(meal.id)}
              >
                <Text style={styles.chipText}>Убрать</Text>
              </Pressable>
            </View>
          ))}
          <Pressable
            testID={`nutrition-add-${slot}`}
            accessibilityRole="button"
            style={styles.secondary}
            onPress={() => {
              setForm(emptyMeal(slot));
              setAdding(true);
              setProblem(null);
            }}
          >
            <Text style={styles.secondaryText}>Добавить в «{SLOT_LABELS[slot]}»</Text>
          </Pressable>
        </View>
      ))}

      {adding ? (
        <View style={styles.card}>
          <Text style={styles.kicker}>{SLOT_LABELS[form.slot].toUpperCase()}</Text>
          <Text style={styles.label}>Что вы съели</Text>
          <TextInput
            testID="nutrition-form-title"
            style={styles.input}
            value={form.title}
            onChangeText={(title) => setForm((prev) => ({ ...prev, title }))}
            placeholder="Творог 5%, 200 г"
            maxLength={200}
            accessibilityLabel="Что вы съели"
          />

          <Text style={styles.label}>Числа с упаковки — если знаете</Text>
          <Text style={styles.muted}>
            Базы продуктов у приложения нет, и придумывать калорийность оно не станет. Пустые поля так и останутся
            пустыми.
          </Text>
          <View style={styles.row}>
            {NUMBER_FIELDS.map(([field, label]) => (
              <View key={field} style={styles.numberField}>
                <Text style={styles.muted}>{label}</Text>
                <TextInput
                  testID={`nutrition-form-${field}`}
                  style={styles.input}
                  value={form[field]}
                  onChangeText={(value) => setForm((prev) => ({ ...prev, [field]: value }))}
                  keyboardType="decimal-pad"
                  accessibilityLabel={label}
                />
              </View>
            ))}
          </View>

          {problem ? (
            <Text testID="nutrition-form-problem" style={styles.warn}>
              {problem}
            </Text>
          ) : null}

          <Pressable
            testID="nutrition-form-save"
            accessibilityRole="button"
            accessibilityState={{ disabled: nutrition.saving, busy: nutrition.saving }}
            disabled={nutrition.saving}
            style={[styles.action, nutrition.saving && styles.actionDisabled]}
            onPress={() => void submit()}
          >
            <Text style={styles.actionText}>{nutrition.saving ? "Записываем…" : "Записать"}</Text>
          </Pressable>
          <Pressable
            testID="nutrition-form-cancel"
            accessibilityRole="button"
            style={styles.secondary}
            onPress={() => {
              setAdding(false);
              setProblem(null);
            }}
          >
            <Text style={styles.secondaryText}>Отмена</Text>
          </Pressable>
        </View>
      ) : null}

      <Pressable
        testID="nutrition-home"
        accessibilityRole="button"
        style={styles.secondary}
        onPress={() => router.replace("/")}
      >
        <Text style={styles.secondaryText}>На главную</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FCFBF8" },
  content: { padding: 24, gap: 12, paddingBottom: 48 },
  kicker: { fontSize: 12, fontWeight: "700", color: "#59615D" },
  title: { fontSize: 28, fontWeight: "800", color: "#151918" },
  total: { fontSize: 32, fontWeight: "800", color: "#151918" },
  label: { fontSize: 13, fontWeight: "700", color: "#3A423E" },
  muted: { color: "#59615D" },
  warn: { fontWeight: "700", color: "#C64B2C" },
  card: { padding: 20, borderRadius: 24, backgroundColor: "#E5ECE9", gap: 6 },
  row: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  mealRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  mealText: { flex: 1 },
  mealTitle: { fontWeight: "700", color: "#151918" },
  numberField: { gap: 4, minWidth: 90, flexGrow: 1 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    borderWidth: 2,
    borderColor: "#fff",
    backgroundColor: "#fff"
  },
  chipText: { fontWeight: "700", color: "#59615D" },
  chipDisabled: { opacity: 0.5 },
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: "#fff",
    backgroundColor: "#fff",
    color: "#151918"
  },
  action: { minHeight: 56, alignItems: "center", justifyContent: "center", borderRadius: 18, backgroundColor: "#151918" },
  actionDisabled: { backgroundColor: "#9AA5A0" },
  actionText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  secondary: { minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 16 },
  secondaryText: { fontWeight: "700", color: "#59615D" }
});
