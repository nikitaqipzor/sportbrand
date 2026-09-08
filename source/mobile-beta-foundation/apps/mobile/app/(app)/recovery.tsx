import { describeApiError } from "@athletica/api-client";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { localDay } from "../../src/features/readiness/local-day.ts";
import { useCheckIn } from "../../src/features/readiness/use-readiness.ts";
import {
  BAND_TITLES,
  ENERGY_LABELS,
  labelFor,
  SLEEP_QUALITY_LABELS,
  SORENESS_LABELS,
  STRESS_LABELS
} from "../../src/features/readiness/wording.ts";

/**
 * Экран 8 прототипа: «Восстановление».
 *
 * Пять вопросов о собственном утре. Каждая ступень шкалы подписана словами:
 * голое число от одного до пяти каждый толкует по-своему, а от этих ответов
 * зависит нагрузка.
 *
 * Приложение не ставит диагнозов и ничего здесь не измеряет. Это то, что
 * человек сказал о себе сам.
 */

const SLEEP_STEPS = [4, 5, 6, 7, 8, 9];

type Answers = { sleepHours: number; sleepQuality: number; energy: number; stress: number; soreness: number };

const DEFAULT_ANSWERS: Answers = { sleepHours: 7, sleepQuality: 3, energy: 3, stress: 3, soreness: 2 };

function Scale({
  testID,
  title,
  labels,
  value,
  onChange
}: {
  testID: string;
  title: string;
  labels: Record<number, string>;
  value: number;
  onChange: (next: number) => void;
}) {
  return (
    <View style={styles.block}>
      <Text style={styles.label}>{title}</Text>
      <View style={styles.row}>
        {[1, 2, 3, 4, 5].map((answer) => (
          <Pressable
            key={answer}
            testID={`${testID}-${answer}`}
            accessibilityRole="button"
            accessibilityState={{ selected: value === answer }}
            accessibilityLabel={`${title}: ${labelFor(labels, answer)}`}
            style={[styles.chip, value === answer && styles.chipActive]}
            onPress={() => onChange(answer)}
          >
            <Text style={[styles.chipText, value === answer && styles.chipTextActive]}>{answer}</Text>
          </Pressable>
        ))}
      </View>
      {/* Подпись обязательна: число без слов ничего не значит. */}
      <Text testID={`${testID}-label`} style={styles.muted}>
        {labelFor(labels, value)}
      </Text>
    </View>
  );
}

export default function RecoveryScreen() {
  const router = useRouter();
  const day = localDay();
  const state = useCheckIn(day);
  const [answers, setAnswers] = useState<Answers>(DEFAULT_ANSWERS);
  const [note, setNote] = useState("");
  const [loaded, setLoaded] = useState(false);

  // Уже заполненное утро подставляется в форму: человек пришёл его исправить,
  // а не отвечать заново.
  useEffect(() => {
    if (loaded || state.loading) return;
    const existing = state.today?.checkIn;
    if (existing) {
      setAnswers({
        sleepHours: existing.sleepHours,
        sleepQuality: existing.sleepQuality,
        energy: existing.energy,
        stress: existing.stress,
        soreness: existing.soreness
      });
      setNote(existing.note);
    }
    setLoaded(true);
  }, [loaded, state.loading, state.today]);

  const set = (field: keyof Answers, value: number) => setAnswers((prev) => ({ ...prev, [field]: value }));

  const submit = async () => {
    if (await state.save({ ...answers, note: note.trim() })) router.push("/readiness");
  };

  const readiness = state.today?.readiness ?? null;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.kicker}>ВОССТАНОВЛЕНИЕ</Text>
      <Text style={styles.title}>Как прошло утро</Text>
      <Text style={styles.lead}>
        Пять вопросов о себе. По ним приложение решит, что предложить сегодня, — и покажет, что именно изменило.
      </Text>

      {state.loading ? <ActivityIndicator testID="recovery-spinner" /> : null}

      {state.today?.checkIn ? (
        <Text testID="recovery-already-filled" style={styles.muted}>
          Сегодня вы уже отвечали. Новые ответы заменят прежние — это то же утро, а не второе.
        </Text>
      ) : null}

      <View style={styles.block}>
        <Text style={styles.label}>Сколько спали, часов</Text>
        <View style={styles.row}>
          {SLEEP_STEPS.map((hours) => (
            <Pressable
              key={hours}
              testID={`recovery-sleep-${hours}`}
              accessibilityRole="button"
              accessibilityState={{ selected: answers.sleepHours === hours }}
              style={[styles.chip, answers.sleepHours === hours && styles.chipActive]}
              onPress={() => set("sleepHours", hours)}
            >
              <Text style={[styles.chipText, answers.sleepHours === hours && styles.chipTextActive]}>{hours}</Text>
            </Pressable>
          ))}
        </View>
        <Text testID="recovery-sleep-label" style={styles.muted}>
          {answers.sleepHours} ч
        </Text>
      </View>

      <Scale
        testID="recovery-sleep-quality"
        title="Качество сна"
        labels={SLEEP_QUALITY_LABELS}
        value={answers.sleepQuality}
        onChange={(next) => set("sleepQuality", next)}
      />
      <Scale
        testID="recovery-energy"
        title="Силы"
        labels={ENERGY_LABELS}
        value={answers.energy}
        onChange={(next) => set("energy", next)}
      />
      <Scale
        testID="recovery-stress"
        title="Стресс"
        labels={STRESS_LABELS}
        value={answers.stress}
        onChange={(next) => set("stress", next)}
      />
      <Scale
        testID="recovery-soreness"
        title="Болезненность"
        labels={SORENESS_LABELS}
        value={answers.soreness}
        onChange={(next) => set("soreness", next)}
      />

      <View style={styles.block}>
        <Text style={styles.label}>Своими словами</Text>
        <TextInput
          testID="recovery-note"
          style={styles.input}
          value={note}
          onChangeText={setNote}
          placeholder="Например: проснулся ночью"
          maxLength={500}
          accessibilityLabel="Заметка о самочувствии"
        />
      </View>

      {state.error ? (
        <Text testID="recovery-error" style={styles.warn}>
          {describeApiError(state.error)}
        </Text>
      ) : null}

      <Pressable
        testID="recovery-submit"
        accessibilityRole="button"
        accessibilityState={{ disabled: state.saving, busy: state.saving }}
        disabled={state.saving}
        style={[styles.action, state.saving && styles.actionDisabled]}
        onPress={() => void submit()}
      >
        <Text style={styles.actionText}>{state.saving ? "Считаем…" : "Посчитать готовность"}</Text>
      </Pressable>

      {readiness ? (
        <Pressable
          testID="recovery-open-readiness"
          accessibilityRole="button"
          style={styles.secondary}
          onPress={() => router.push("/readiness")}
        >
          <Text style={styles.secondaryText}>
            Сегодня: {BAND_TITLES[readiness.decision.band]} · {readiness.score}
          </Text>
        </Pressable>
      ) : null}

      <Pressable
        testID="recovery-home"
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
  content: { padding: 24, gap: 16, paddingBottom: 48 },
  kicker: { fontSize: 12, fontWeight: "700", color: "#59615D" },
  title: { fontSize: 28, fontWeight: "800", color: "#151918" },
  lead: { fontSize: 15, lineHeight: 22, color: "#3A423E" },
  label: { fontSize: 13, fontWeight: "700", color: "#3A423E" },
  muted: { color: "#59615D" },
  warn: { fontWeight: "700", color: "#C64B2C" },
  block: { gap: 8 },
  row: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  chip: {
    minWidth: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    borderWidth: 2,
    borderColor: "#E5ECE9",
    backgroundColor: "#fff"
  },
  chipActive: { borderColor: "#151918", backgroundColor: "#151918" },
  chipText: { fontWeight: "700", color: "#59615D" },
  chipTextActive: { color: "#fff" },
  input: {
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: "#E5ECE9",
    backgroundColor: "#fff",
    color: "#151918"
  },
  action: { minHeight: 56, alignItems: "center", justifyContent: "center", borderRadius: 18, backgroundColor: "#151918" },
  actionDisabled: { backgroundColor: "#9AA5A0" },
  actionText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  secondary: { minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 16 },
  secondaryText: { fontWeight: "700", color: "#59615D" }
});
