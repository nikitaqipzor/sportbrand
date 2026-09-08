import { describeApiError, type SportSessionInput } from "@athletica/api-client";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { localDay } from "../readiness/local-day.ts";
import { newWorkoutId } from "../workout/new-workout-id.ts";
import { useSportLog } from "./use-sports.ts";
import {
  distanceToMetres,
  effortLabel,
  formatAccuracy,
  formatDistance,
  formatDuration,
  MAX_EFFORT,
  type SportForm
} from "./wording.ts";

/**
 * Общая форма занятия вне зала.
 *
 * Плавание, велосипед и баскетбол — один экран с разными полями, потому что
 * отличаются они не устройством записи, а тем, какие измерения осмысленны.
 * Три почти одинаковых экрана разъехались бы на первой же правке.
 *
 * Каждый экран честно говорит, чего приложение не умеет: пульса, мощности и
 * темпа оно не измеряет — датчиков нет. Прототип рисовал их все.
 */

const DURATIONS = [15, 30, 45, 60, 90];

export function SportSessionForm({ form }: { form: SportForm }) {
  const router = useRouter();
  const log = useSportLog(form.key);
  const [duration, setDuration] = useState(45);
  const [effort, setEffort] = useState(5);
  const [distance, setDistance] = useState("");
  const [pool, setPool] = useState("25");
  const [made, setMade] = useState(0);
  const [tried, setTried] = useState(0);
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async () => {
    const input: SportSessionInput = {
      // Идентификатор рождается на устройстве, до всякой сети: занятие
      // записывают у бортика, где связи обычно нет.
      id: newWorkoutId(),
      sport: form.key,
      date: localDay(),
      durationMin: duration,
      effort,
      note: note.trim()
    };

    if (form.distance) {
      const metres = distanceToMetres(distance, form.distance);
      if (Number.isNaN(metres)) {
        setProblem("Дистанция должна быть положительным числом");
        return;
      }
      if (metres !== null) input.distanceM = metres;
    }
    if (form.pool) {
      const poolLength = Number(pool.trim().replace(",", "."));
      if (pool.trim() !== "" && (!Number.isFinite(poolLength) || poolLength <= 0)) {
        setProblem("Длина бассейна должна быть положительным числом");
        return;
      }
      if (pool.trim() !== "") input.poolLengthM = Math.round(poolLength);
    }
    if (form.shots && tried > 0) {
      input.shotsMade = made;
      input.shotsAttempted = tried;
    }

    setProblem(null);
    if (await log.log(input)) {
      setDistance("");
      setMade(0);
      setTried(0);
      setNote("");
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.kicker}>{form.kicker}</Text>
      <Text style={styles.title}>{form.title}</Text>
      {/* Честная граница возможностей стоит выше формы, а не в сноске. */}
      <Text testID={`sport-${form.key}-limits`} style={styles.lead}>
        {form.limits}
      </Text>

      <View style={styles.block}>
        <Text style={styles.label}>Сколько занимались</Text>
        <View style={styles.row}>
          {DURATIONS.map((minutes) => (
            <Pressable
              key={minutes}
              testID={`sport-${form.key}-duration-${minutes}`}
              accessibilityRole="button"
              accessibilityState={{ selected: duration === minutes }}
              style={[styles.chip, duration === minutes && styles.chipActive]}
              onPress={() => setDuration(minutes)}
            >
              <Text style={[styles.chipText, duration === minutes && styles.chipTextActive]}>{minutes}</Text>
            </Pressable>
          ))}
        </View>
        <Text testID={`sport-${form.key}-duration-label`} style={styles.muted}>
          {formatDuration(duration)}
        </Text>
      </View>

      {form.distance ? (
        <View style={styles.block}>
          <Text style={styles.label}>Дистанция, {form.distance === "metres" ? "метров" : "километров"}</Text>
          <TextInput
            testID={`sport-${form.key}-distance`}
            style={styles.input}
            value={distance}
            onChangeText={setDistance}
            keyboardType="decimal-pad"
            placeholder={form.distance === "metres" ? "1500" : "20"}
            accessibilityLabel="Дистанция"
          />
          <Text style={styles.muted}>Можно оставить пустым — занятие всё равно запишется.</Text>
        </View>
      ) : null}

      {form.pool ? (
        <View style={styles.block}>
          <Text style={styles.label}>Длина бассейна, метров</Text>
          <TextInput
            testID={`sport-${form.key}-pool`}
            style={styles.input}
            value={pool}
            onChangeText={setPool}
            keyboardType="number-pad"
            accessibilityLabel="Длина бассейна"
          />
        </View>
      ) : null}

      {form.shots ? (
        <View style={styles.block}>
          <Text style={styles.label}>Броски</Text>
          <View style={styles.row}>
            <Pressable
              testID={`sport-${form.key}-shot-made`}
              accessibilityRole="button"
              style={[styles.chip, styles.chipWide]}
              onPress={() => {
                setMade((prev) => prev + 1);
                setTried((prev) => prev + 1);
              }}
            >
              <Text style={styles.chipText}>Попал</Text>
            </Pressable>
            <Pressable
              testID={`sport-${form.key}-shot-missed`}
              accessibilityRole="button"
              style={[styles.chip, styles.chipWide]}
              onPress={() => setTried((prev) => prev + 1)}
            >
              <Text style={styles.chipText}>Мимо</Text>
            </Pressable>
            <Pressable
              testID={`sport-${form.key}-shot-reset`}
              accessibilityRole="button"
              style={styles.chip}
              onPress={() => {
                setMade(0);
                setTried(0);
              }}
            >
              <Text style={styles.chipText}>Сброс</Text>
            </Pressable>
          </View>
          {/* Точность выводится из двух чисел рядом и не может с ними разойтись. */}
          <Text testID={`sport-${form.key}-shots`} style={styles.muted}>
            {tried === 0
              ? "Броски не считаем"
              : `${made} из ${tried} · ${formatAccuracy(tried === 0 ? null : made / tried)}`}
          </Text>
        </View>
      ) : null}

      <View style={styles.block}>
        <Text style={styles.label}>Насколько тяжело</Text>
        <View style={styles.row}>
          {Array.from({ length: MAX_EFFORT }, (_, index) => index + 1).map((value) => (
            <Pressable
              key={value}
              testID={`sport-${form.key}-effort-${value}`}
              accessibilityRole="button"
              accessibilityState={{ selected: effort === value }}
              style={[styles.chip, effort === value && styles.chipActive]}
              onPress={() => setEffort(value)}
            >
              <Text style={[styles.chipText, effort === value && styles.chipTextActive]}>{value}</Text>
            </Pressable>
          ))}
        </View>
        <Text testID={`sport-${form.key}-effort-label`} style={styles.muted}>
          {effortLabel(effort)}
        </Text>
      </View>

      <View style={styles.block}>
        <Text style={styles.label}>Своими словами</Text>
        <TextInput
          testID={`sport-${form.key}-note`}
          style={styles.input}
          value={note}
          onChangeText={setNote}
          placeholder="Например: работал над техникой"
          maxLength={500}
          accessibilityLabel="Заметка о занятии"
        />
      </View>

      {problem ? (
        <Text testID={`sport-${form.key}-problem`} style={styles.warn}>
          {problem}
        </Text>
      ) : null}
      {log.error ? (
        <Text testID={`sport-${form.key}-error`} style={styles.warn}>
          {describeApiError(log.error)}
        </Text>
      ) : null}

      <Pressable
        testID={`sport-${form.key}-save`}
        accessibilityRole="button"
        accessibilityState={{ disabled: log.saving, busy: log.saving }}
        disabled={log.saving}
        style={[styles.action, log.saving && styles.actionDisabled]}
        onPress={() => void submit()}
      >
        <Text style={styles.actionText}>{log.saving ? "Записываем…" : "Записать занятие"}</Text>
      </Pressable>

      <View style={styles.card}>
        <Text style={styles.kicker}>ПОСЛЕДНИЕ ЗАНЯТИЯ</Text>
        {log.loading && log.sessions.length === 0 ? <ActivityIndicator testID={`sport-${form.key}-spinner`} /> : null}
        {!log.loading && log.sessions.length === 0 ? (
          <Text testID={`sport-${form.key}-empty`} style={styles.muted}>
            Пока ничего не записано.
          </Text>
        ) : null}
        {log.sessions.map((session) => (
          <Text key={session.id} testID={`sport-session-${session.id}`} style={styles.muted}>
            {session.date} · {formatDuration(session.durationMin)}
            {session.distanceM !== null ? ` · ${formatDistance(session.distanceM)}` : ""}
            {session.accuracy !== null ? ` · ${formatAccuracy(session.accuracy)}` : ""}
          </Text>
        ))}
      </View>

      <Pressable
        testID={`sport-${form.key}-totals`}
        accessibilityRole="button"
        style={styles.secondary}
        onPress={() => router.push("/sports")}
      >
        <Text style={styles.secondaryText}>Сводка по видам спорта</Text>
      </Pressable>

      <Pressable
        testID={`sport-${form.key}-home`}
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
  lead: { fontSize: 14, lineHeight: 20, color: "#3A423E" },
  label: { fontSize: 13, fontWeight: "700", color: "#3A423E" },
  muted: { color: "#59615D" },
  warn: { fontWeight: "700", color: "#C64B2C" },
  block: { gap: 8 },
  row: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  card: { padding: 20, borderRadius: 24, backgroundColor: "#E5ECE9", gap: 6 },
  chip: {
    minWidth: 46,
    minHeight: 46,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    borderWidth: 2,
    borderColor: "#E5ECE9",
    backgroundColor: "#fff"
  },
  chipWide: { paddingHorizontal: 20 },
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
