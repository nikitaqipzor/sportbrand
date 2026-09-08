import { describeApiError } from "@athletica/api-client";
import { useRouter } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { localDay } from "../../src/features/readiness/local-day.ts";
import { useCheckInHistory, useToday } from "../../src/features/readiness/use-readiness.ts";
import {
  BAND_EXPLANATIONS,
  BAND_TITLES,
  CAP_EXPLANATIONS,
  COMPONENT_LABELS
} from "../../src/features/readiness/wording.ts";

/**
 * Экран 7 прототипа: «Готовность».
 *
 * Здесь число разбирается на части. Каждый ответ, его вклад и его максимум —
 * чтобы человек мог сложить их сам и получить тот же балл. Приложение, которое
 * показывает «готовность 78» и не может объяснить, откуда взялось 78, просит
 * планировать нагрузку по числу, которое нечем проверить: именно такую цифру
 * из этого прототипа пришлось вырезать.
 *
 * И главное — экран показывает не только балл, но и то, что он изменил.
 */
export default function ReadinessScreen() {
  const router = useRouter();
  const { today, loading, error } = useToday(localDay());
  const history = useCheckInHistory(7);

  const readiness = today?.readiness ?? null;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.kicker}>ГОТОВНОСТЬ</Text>

      {loading ? <ActivityIndicator testID="readiness-spinner" /> : null}

      {error ? (
        <Text testID="readiness-error" style={styles.warn}>
          {describeApiError(error)}
        </Text>
      ) : null}

      {!loading && !readiness && !error ? (
        <View style={styles.card}>
          {/* Готовность не выдумывается: без ответов её просто нет. */}
          <Text testID="readiness-absent" style={styles.title}>
            Не посчитана
          </Text>
          <Text style={styles.muted}>
            Готовность считается только по вашим ответам. Пока их нет, показывать нечего.
          </Text>
          <Pressable
            testID="readiness-open-checkin"
            accessibilityRole="button"
            style={styles.action}
            onPress={() => router.push("/recovery")}
          >
            <Text style={styles.actionText}>Ответить на пять вопросов</Text>
          </Pressable>
        </View>
      ) : null}

      {readiness ? (
        <>
          <Text testID="readiness-score" style={styles.score}>
            {readiness.score}
          </Text>
          <Text testID="readiness-band" style={styles.bandTitle}>
            {BAND_TITLES[readiness.decision.band]}
          </Text>
          <Text style={styles.lead}>{BAND_EXPLANATIONS[readiness.decision.band]}</Text>

          {readiness.decision.cap ? (
            // Когда полосу опустил один ответ, а не общий балл, человек обязан
            // узнать, какой именно: иначе высокий балл рядом с «отдых» выглядит
            // ошибкой приложения.
            <Text testID="readiness-cap" style={styles.warn}>
              {CAP_EXPLANATIONS[readiness.decision.cap] ?? "Полосу определил один из ответов."}
            </Text>
          ) : null}

          <View style={styles.card}>
            <Text style={styles.kicker}>ИЗ ЧЕГО СЛОЖИЛОСЬ</Text>
            {readiness.components.map((component) => (
              <View key={component.key} testID={`readiness-component-${component.key}`} style={styles.componentRow}>
                <Text style={styles.componentName}>{COMPONENT_LABELS[component.key] ?? component.key}</Text>
                <Text style={styles.componentPoints}>
                  {component.points} из {component.maxPoints}
                </Text>
              </View>
            ))}
            <Text style={styles.muted}>Сумма этих чисел и есть балл — его можно сложить самому.</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.kicker}>ЧТО ЭТО МЕНЯЕТ</Text>
            {today && today.suggestions.length === 0 ? (
              <Text testID="readiness-no-session" style={styles.muted}>
                Менять пока нечего: завершённых тренировок ещё нет.
              </Text>
            ) : null}
            {today?.adjusted === false && today.suggestions.length > 0 ? (
              <Text testID="readiness-unchanged" style={styles.muted}>
                Ничего не меняем — работайте как в прошлый раз.
              </Text>
            ) : null}
            {today?.suggestions.map((suggestion) => (
              <View key={suggestion.exerciseId} testID={`readiness-suggestion-${suggestion.exerciseId}`}>
                <Text style={styles.componentName}>{suggestion.exerciseId}</Text>
                {/* «Было» стоит рядом с «станет»: правку, о которой не просили,
                    иначе невозможно понять. */}
                <Text style={styles.muted}>
                  было {suggestion.previousWeightKg} кг × {suggestion.previousSets}
                  {suggestion.changed
                    ? suggestion.suggestedSets === 0
                      ? " → сегодня отдых"
                      : ` → станет ${suggestion.suggestedWeightKg} кг × ${suggestion.suggestedSets}`
                    : " → без изменений"}
                </Text>
              </View>
            ))}
          </View>

          <Pressable
            testID="readiness-edit-checkin"
            accessibilityRole="button"
            style={styles.secondary}
            onPress={() => router.push("/recovery")}
          >
            <Text style={styles.secondaryText}>Исправить ответы</Text>
          </Pressable>
        </>
      ) : null}

      {history.items.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.kicker}>ПОСЛЕДНИЕ ДНИ</Text>
          {history.items.map((entry) => (
            <Text key={entry.checkIn.date} testID={`readiness-history-${entry.checkIn.date}`} style={styles.muted}>
              {entry.checkIn.date} · {entry.score} · {BAND_TITLES[entry.band]}
            </Text>
          ))}
        </View>
      ) : null}

      {history.error ? (
        <View style={styles.card}>
          <Text testID="readiness-history-error" style={styles.warn}>
            Не удалось загрузить историю: {describeApiError(history.error)}
          </Text>
          <Pressable
            testID="readiness-history-retry"
            accessibilityRole="button"
            accessibilityState={{ disabled: history.loading, busy: history.loading }}
            style={styles.secondary}
            disabled={history.loading}
            onPress={() => void history.reload()}
          >
            <Text style={styles.secondaryText}>{history.loading ? "Загружаем…" : "Повторить"}</Text>
          </Pressable>
        </View>
      ) : null}

      <Pressable
        testID="readiness-home"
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
  title: { fontSize: 26, fontWeight: "800", color: "#151918" },
  score: { fontSize: 64, fontWeight: "800", color: "#151918" },
  bandTitle: { fontSize: 22, fontWeight: "800", color: "#151918" },
  lead: { fontSize: 15, lineHeight: 22, color: "#3A423E" },
  muted: { color: "#59615D" },
  warn: { fontWeight: "700", color: "#C64B2C" },
  card: { padding: 20, borderRadius: 24, backgroundColor: "#E5ECE9", gap: 8 },
  componentRow: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  componentName: { fontWeight: "700", color: "#151918" },
  componentPoints: { color: "#3A423E" },
  action: { minHeight: 52, alignItems: "center", justifyContent: "center", borderRadius: 16, backgroundColor: "#151918" },
  actionText: { color: "#fff", fontWeight: "700" },
  secondary: { minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 16 },
  secondaryText: { fontWeight: "700", color: "#59615D" }
});
