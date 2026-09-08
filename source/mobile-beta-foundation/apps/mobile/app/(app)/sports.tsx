import { describeApiError } from "@athletica/api-client";
import { useRouter } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { useCodes } from "../../src/features/profile/use-profile.ts";
import { formatAccuracy, formatDistance, formatDuration } from "../../src/features/sports/wording.ts";
import { useSportTotals } from "../../src/features/sports/use-sports.ts";

/**
 * Экран 22 прототипа: «По видам спорта».
 *
 * Каждое число здесь — сумма того, что человек ввёл сам. Ни тренировочной
 * нагрузки, ни уровня формы, ни тренда: считать их продукту не из чего, и
 * любое такое число человек не смог бы проверить.
 *
 * Рядом с суммарной дистанцией стоит число занятий, по которым она сложена.
 * Без этого средняя дистанция врала бы: занятие без указанной дистанции —
 * не ноль.
 */
export default function SportsScreen() {
  const router = useRouter();
  const { totals, loading, error } = useSportTotals();
  const sports = useCodes("sport");

  const nameOf = (code: string) => sports.items.find((entry) => entry.code === code)?.nameRu ?? code;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.kicker}>ПО ВИДАМ СПОРТА</Text>
      <Text style={styles.title}>Что было</Text>

      {totals ? (
        <Text testID="sports-window" style={styles.muted}>
          {totals.from} — {totals.to}
        </Text>
      ) : null}

      {loading && !totals ? <ActivityIndicator testID="sports-totals-spinner" /> : null}

      {error ? (
        <Text testID="sports-totals-error" style={styles.warn}>
          {describeApiError(error)}
        </Text>
      ) : null}

      {totals && totals.items.length === 0 && !loading ? (
        <Text testID="sports-totals-empty" style={styles.muted}>
          За этот период занятий не записано.
        </Text>
      ) : null}

      {totals?.items.map((total) => (
        <View key={total.sport} testID={`sports-total-${total.sport}`} style={styles.card}>
          <Text style={styles.cardTitle}>{nameOf(total.sport)}</Text>
          <Text style={styles.muted}>
            Занятий: {total.sessions} · {formatDuration(total.minutes)}
          </Text>
          {total.sessionsWithDistance > 0 ? (
            <Text testID={`sports-total-${total.sport}-distance`} style={styles.muted}>
              Дистанция: {formatDistance(total.distanceM)} за {total.sessionsWithDistance}{" "}
              {total.sessionsWithDistance === 1 ? "занятие" : "занятий"}
            </Text>
          ) : null}
          {total.shotsAttempted > 0 ? (
            <Text testID={`sports-total-${total.sport}-shots`} style={styles.muted}>
              Броски: {total.shotsMade} из {total.shotsAttempted} · {formatAccuracy(total.accuracy)}
            </Text>
          ) : null}
        </View>
      ))}

      <View style={styles.card}>
        <Text style={styles.kicker}>ЗАПИСАТЬ ЗАНЯТИЕ</Text>
        {[
          ["swimming", "Плавание"],
          ["cycling", "Велосипед"],
          ["basketball", "Баскетбол"]
        ].map(([key, label]) => (
          <Pressable
            key={key}
            testID={`sports-open-${key}`}
            accessibilityRole="button"
            style={styles.secondary}
            onPress={() => router.push(`/sport/${key}`)}
          >
            <Text style={styles.secondaryText}>{label}</Text>
          </Pressable>
        ))}
      </View>

      {/* Силовые тренировки живут в своём разделе: у них другие данные и
          другой экран, и сводка честно об этом говорит. */}
      <Text testID="sports-strength-note" style={styles.muted}>
        Силовые тренировки записываются в зале и видны в «Прогрессе».
      </Text>

      <Pressable
        testID="sports-home"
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
  cardTitle: { fontSize: 18, fontWeight: "800", color: "#151918" },
  muted: { color: "#59615D" },
  warn: { fontWeight: "700", color: "#C64B2C" },
  card: { padding: 20, borderRadius: 24, backgroundColor: "#E5ECE9", gap: 6 },
  secondary: { minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 16 },
  secondaryText: { fontWeight: "700", color: "#59615D" }
});
