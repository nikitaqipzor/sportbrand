import { useRouter } from "expo-router";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import {
  CONNECTED_SOURCES,
  healthConnectAvailability,
  NOT_MEASURED
} from "../../src/features/devices/health-connect.ts";

/**
 * Экран 25 прототипа: «Устройства».
 *
 * В прототипе здесь были подключённые часы, нагрудный ремень и синхронизация
 * «5 минут назад». Ни одного датчика приложение не читает: Health Connect —
 * Фаза 5, разрешений приложение не запрашивает, и делать вид, что часы
 * подключены, значит обещать пульс, которого не будет.
 *
 * Экран говорит три вещи: подключено ноль источников; вот чего приложение не
 * измеряет и где то же самое можно ввести руками; вот что известно про
 * Health Connect на этом телефоне.
 */
export default function DevicesScreen() {
  const router = useRouter();
  const apiLevel = Platform.OS === "android" ? Number(Platform.Version) : null;
  const availability = healthConnectAvailability(
    Platform.OS,
    apiLevel !== null && Number.isFinite(apiLevel) ? apiLevel : null
  );

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.kicker}>ИСТОЧНИКИ ДАННЫХ</Text>
      <Text style={styles.title}>Устройства</Text>

      <View style={styles.card}>
        <Text style={styles.kicker}>ПОДКЛЮЧЕНО</Text>
        {CONNECTED_SOURCES.length === 0 ? (
          <Text testID="devices-none" style={styles.total}>
            Ни одного
          </Text>
        ) : (
          CONNECTED_SOURCES.map((source) => <Text key={source}>{source}</Text>)
        )}
        <Text style={styles.muted}>
          Приложение не читает часы, ремни и браслеты и не просит на это разрешений. Всё, что оно
          показывает, вы ввели сами.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.kicker}>ЧЕГО ПРИЛОЖЕНИЕ НЕ ИЗМЕРЯЕТ</Text>
        {/* Список собран в одном месте специально: так видно цену отсутствия
            датчиков целиком, а не по одной пустой строке на разных экранах. */}
        {NOT_MEASURED.map((item) => {
          const manual = item.manual;
          return (
          <View key={item.key} testID={`devices-missing-${item.key}`} style={styles.block}>
            <Text style={styles.label}>{item.name}</Text>
            <Text style={styles.muted}>{item.usedOn}</Text>
            {manual ? (
              <Pressable
                testID={`devices-manual-${item.key}`}
                accessibilityRole="button"
                style={styles.chip}
                onPress={() => router.push(manual.href)}
              >
                <Text style={styles.chipText}>{manual.label}</Text>
              </Pressable>
            ) : (
              <Text testID={`devices-no-manual-${item.key}`} style={styles.muted}>
                Руками это ввести негде — и выдумывать приложение не станет.
              </Text>
            )}
          </View>
          );
        })}
      </View>

      <View style={styles.card}>
        <Text style={styles.kicker}>HEALTH CONNECT</Text>
        {/* Единственный настоящий факт экрана о телефоне — версия системы. */}
        <Text testID="devices-health-connect-title" style={styles.label}>
          {availability.title}
        </Text>
        <Text testID="devices-health-connect-detail" style={styles.muted}>
          {availability.detail}
        </Text>
        <Text style={styles.muted}>
          Когда интеграцию сделают, здесь появится список разрешений — и каждое из них будет
          спрошено отдельно.
        </Text>
      </View>

      <Pressable
        testID="devices-back"
        accessibilityRole="button"
        style={styles.secondary}
        onPress={() => router.back()}
      >
        <Text style={styles.secondaryText}>Назад</Text>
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
  card: { padding: 20, borderRadius: 24, backgroundColor: "#E5ECE9", gap: 10 },
  block: { gap: 4 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    alignSelf: "flex-start",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: "#fff"
  },
  chipText: { fontWeight: "700", color: "#59615D" },
  secondary: { minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 16 },
  secondaryText: { fontWeight: "700", color: "#59615D" }
});
