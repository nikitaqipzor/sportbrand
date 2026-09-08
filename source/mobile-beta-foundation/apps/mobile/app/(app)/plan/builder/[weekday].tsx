import { describeApiError, type PlanExerciseInput } from "@athletica/api-client";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { useExerciseCatalog } from "../../../../src/features/catalog/use-catalog.ts";
import { planStyles as styles } from "../../../../src/features/plan/styles.ts";
import { usePlan } from "../../../../src/features/plan/use-plan.ts";
import { WEEKDAY_FULL } from "../../../../src/features/plan/weekdays.ts";
import { exerciseTitle } from "../../../../src/features/workout/exercise-catalog.ts";

/**
 * Экран 12 прототипа: «Конструктор».
 *
 * День редактируется целиком и сохраняется одним запросом. Список с порядком —
 * не набор независимых строк: правка по одной пропускала бы день через
 * состояния, которые планом не являются, и в этот момент по нему кто-то мог бы
 * начать тренировку.
 */
const MAX_EXERCISES = 20;

export default function BuilderScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ weekday?: string }>();
  const weekday = Number(params.weekday ?? "0");
  const plan = usePlan();
  const catalogue = useExerciseCatalog();

  const [rows, setRows] = useState<PlanExerciseInput[]>([]);
  const [title, setTitle] = useState("");
  const [rest, setRest] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [adding, setAdding] = useState(false);

  // День подставляется один раз: перечитывание программы не вправе затирать
  // то, что человек уже набрал.
  useEffect(() => {
    if (loaded || plan.loading) return;
    const day = plan.plan?.days.find((entry) => entry.weekday === weekday);
    if (day) {
      setTitle(day.title);
      setRest(day.rest);
      setRows(
        day.exercises.map((exercise) => ({
          exerciseId: exercise.exerciseId,
          targetSets: exercise.targetSets,
          repMin: exercise.repMin,
          repMax: exercise.repMax,
          note: exercise.note
        }))
      );
    }
    setLoaded(true);
  }, [loaded, plan.loading, plan.plan, weekday]);

  const update = (index: number, patch: Partial<PlanExerciseInput>) =>
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  const move = (index: number, direction: -1 | 1) =>
    setRows((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const moved = next[index];
      const displaced = next[target];
      if (!moved || !displaced) return prev;
      next[index] = displaced;
      next[target] = moved;
      return next;
    });

  const save = async () => {
    const day = rest
      ? { weekday, kind: "rest", title: title.trim() || "Отдых", exercises: [] }
      : { weekday, kind: "strength", title: title.trim() || "Тренировка", exercises: rows };
    if (await plan.replaceDay(weekday, day)) router.replace(`/plan/day/${weekday}`);
  };

  const alreadyIn = new Set(rows.map((row) => row.exerciseId));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.kicker}>КОНСТРУКТОР</Text>
      <Text style={styles.title}>{WEEKDAY_FULL[weekday] ?? "День"}</Text>

      {plan.loading && !plan.plan ? <ActivityIndicator testID="builder-spinner" /> : null}

      {!plan.loading && !plan.plan ? (
        <Text testID="builder-no-plan" style={styles.warn}>
          Программы ещё нет — сначала соберите её.
        </Text>
      ) : null}

      <View style={{ gap: 8 }}>
        <Text style={styles.label}>Название дня</Text>
        <TextInput
          testID="builder-title"
          style={styles.input}
          value={title}
          onChangeText={setTitle}
          placeholder="Например: верх тела"
          maxLength={120}
          accessibilityLabel="Название дня"
        />
      </View>

      <View style={styles.row}>
        <Pressable
          testID="builder-kind-training"
          accessibilityRole="button"
          accessibilityState={{ selected: !rest }}
          style={[styles.chip, !rest && styles.chipActive]}
          onPress={() => setRest(false)}
        >
          <Text style={[styles.chipText, !rest && styles.chipTextActive]}>Тренировка</Text>
        </Pressable>
        <Pressable
          testID="builder-kind-rest"
          accessibilityRole="button"
          accessibilityState={{ selected: rest }}
          style={[styles.chip, rest && styles.chipActive]}
          onPress={() => setRest(true)}
        >
          <Text style={[styles.chipText, rest && styles.chipTextActive]}>Отдых</Text>
        </Pressable>
      </View>

      {rest ? (
        <Text testID="builder-rest-note" style={styles.muted}>
          День отдыха остаётся в программе строкой: «в этот день отдыхаем» — тоже решение.
        </Text>
      ) : null}

      {!rest ? (
        <>
          {rows.length === 0 ? (
            <Text testID="builder-empty" style={styles.muted}>
              Упражнений пока нет.
            </Text>
          ) : null}

          {rows.map((row, index) => (
            <View key={row.exerciseId} testID={`builder-row-${row.exerciseId}`} style={styles.dayRow}>
              <Text style={styles.dayName}>{String(index + 1).padStart(2, "0")}</Text>
              <Text style={styles.dayTitle}>{exerciseTitle(row.exerciseId)}</Text>

              <Text style={styles.label}>Подходы</Text>
              <View style={styles.row}>
                {[2, 3, 4, 5].map((sets) => (
                  <Pressable
                    key={sets}
                    testID={`builder-sets-${row.exerciseId}-${sets}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: row.targetSets === sets }}
                    style={[styles.chip, row.targetSets === sets && styles.chipActive]}
                    onPress={() => update(index, { targetSets: sets })}
                  >
                    <Text style={[styles.chipText, row.targetSets === sets && styles.chipTextActive]}>{sets}</Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.label}>Повторения</Text>
              <View style={styles.row}>
                {[
                  [3, 5],
                  [6, 8],
                  [8, 12],
                  [12, 15]
                ].map(([min, max]) => {
                  const active = row.repMin === min && row.repMax === max;
                  return (
                    <Pressable
                      key={`${min}-${max}`}
                      testID={`builder-reps-${row.exerciseId}-${min}-${max}`}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => update(index, { repMin: min, repMax: max })}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {min}–{max}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.row}>
                <Pressable
                  testID={`builder-up-${row.exerciseId}`}
                  accessibilityRole="button"
                  accessibilityLabel="Выше в списке"
                  style={styles.chip}
                  onPress={() => move(index, -1)}
                >
                  <Text style={styles.chipText}>↑</Text>
                </Pressable>
                <Pressable
                  testID={`builder-down-${row.exerciseId}`}
                  accessibilityRole="button"
                  accessibilityLabel="Ниже в списке"
                  style={styles.chip}
                  onPress={() => move(index, 1)}
                >
                  <Text style={styles.chipText}>↓</Text>
                </Pressable>
                <Pressable
                  testID={`builder-remove-${row.exerciseId}`}
                  accessibilityRole="button"
                  style={styles.chip}
                  onPress={() => setRows((prev) => prev.filter((_, i) => i !== index))}
                >
                  <Text style={styles.chipText}>Убрать</Text>
                </Pressable>
              </View>
            </View>
          ))}

          {rows.length >= MAX_EXERCISES ? (
            <Text testID="builder-limit" style={styles.muted}>
              Больше {MAX_EXERCISES} упражнений в один день сохранить нельзя.
            </Text>
          ) : (
            <Pressable
              testID="builder-add"
              accessibilityRole="button"
              style={styles.secondary}
              onPress={() => setAdding((prev) => !prev)}
            >
              <Text style={styles.secondaryText}>{adding ? "Скрыть каталог" : "Добавить упражнение"}</Text>
            </Pressable>
          )}

          {adding ? (
            <View style={styles.card}>
              <Text style={styles.kicker}>КАТАЛОГ</Text>
              {catalogue.loading && catalogue.items.length === 0 ? (
                <ActivityIndicator testID="builder-catalog-spinner" />
              ) : null}
              {catalogue.items.slice(0, 20).map((exercise) => (
                <Pressable
                  key={exercise.id}
                  testID={`builder-add-${exercise.id}`}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: alreadyIn.has(exercise.id) }}
                  disabled={alreadyIn.has(exercise.id)}
                  style={styles.secondary}
                  onPress={() => {
                    // Одно упражнение дважды за день — ошибка ввода: подходы
                    // к нему всё равно считались бы вместе.
                    if (alreadyIn.has(exercise.id)) return;
                    setRows((prev) => [
                      ...prev,
                      { exerciseId: exercise.id, targetSets: 3, repMin: 8, repMax: 12, note: "" }
                    ]);
                    setAdding(false);
                  }}
                >
                  <Text style={styles.secondaryText}>
                    {exercise.nameRu}
                    {alreadyIn.has(exercise.id) ? " · уже в дне" : ""}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </>
      ) : null}

      {plan.error ? (
        <Text testID="builder-error" style={styles.warn}>
          {describeApiError(plan.error)}
        </Text>
      ) : null}

      <Pressable
        testID="builder-save"
        accessibilityRole="button"
        accessibilityState={{ disabled: plan.saving || !plan.plan || (!rest && rows.length === 0), busy: plan.saving }}
        disabled={plan.saving || !plan.plan || (!rest && rows.length === 0)}
        style={[styles.action, (plan.saving || !plan.plan || (!rest && rows.length === 0)) && styles.actionDisabled]}
        onPress={() => void save()}
      >
        <Text style={styles.actionText}>{plan.saving ? "Сохраняем…" : "Сохранить день"}</Text>
      </Pressable>

      <Pressable
        testID="builder-cancel"
        accessibilityRole="button"
        style={styles.secondary}
        onPress={() => router.back()}
      >
        <Text style={styles.secondaryText}>Отмена</Text>
      </Pressable>
    </ScrollView>
  );
}
