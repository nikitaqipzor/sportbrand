import { useRouter } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import {
  INCLUDED,
  NOT_BUILT,
  PAYMENT_FACTS,
  PLAN_NAME,
  PLAN_PRICE_RUB
} from "../../src/features/subscription/access.ts";

/**
 * Экран 26 прототипа: «Подписка».
 *
 * Три тарифа и «7 дней бесплатно» из прототипа — обещание списать деньги.
 * Платежей у приложения нет вовсе, поэтому экран отвечает на единственный
 * настоящий вопрос: что открыто и за что возьмут деньги. Ни за что.
 */
export default function SubscriptionScreen() {
  const router = useRouter();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.kicker}>ДОСТУП</Text>
      <Text style={styles.title}>Подписка</Text>

      <View style={styles.card}>
        <Text style={styles.kicker}>ВАШ ПЛАН</Text>
        <Text testID="subscription-plan" style={styles.total}>
          {PLAN_NAME}
        </Text>
        <Text testID="subscription-price" style={styles.label}>
          {PLAN_PRICE_RUB === 0 ? "0 ₽ — платить не за что" : `${PLAN_PRICE_RUB} ₽`}
        </Text>
        {/* Ни срока, ни обратного отсчёта: заканчиваться нечему. */}
        <Text style={styles.muted}>
          Срока у этого доступа нет. Всё, что в приложении работает, открыто целиком.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.kicker}>ОТКРЫТО ({INCLUDED.length})</Text>
        {INCLUDED.map((section) => (
          <Pressable
            key={section.key}
            testID={`subscription-open-${section.key}`}
            accessibilityRole="button"
            style={styles.rowButton}
            onPress={() => router.push(section.href)}
          >
            <Text style={styles.rowText}>{section.title}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.kicker}>ЧЕГО В ПРИЛОЖЕНИИ НЕТ</Text>
        {/* Не «появится в платной версии» — просто нет. */}
        {NOT_BUILT.map((item) => (
          <View key={item.key} testID={`subscription-missing-${item.key}`} style={styles.block}>
            <Text style={styles.label}>{item.title}</Text>
            <Text style={styles.muted}>{item.detail}</Text>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.kicker}>ПРО ДЕНЬГИ</Text>
        {PAYMENT_FACTS.map((fact, index) => (
          <Text key={fact} testID={`subscription-fact-${index}`} style={styles.muted}>
            · {fact}
          </Text>
        ))}
      </View>

      <Pressable
        testID="subscription-profile"
        accessibilityRole="button"
        style={styles.secondary}
        onPress={() => router.push("/profile")}
      >
        <Text style={styles.secondaryText}>Профиль и удаление аккаунта</Text>
      </Pressable>

      <Pressable
        testID="subscription-back"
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
  card: { padding: 20, borderRadius: 24, backgroundColor: "#E5ECE9", gap: 8 },
  block: { gap: 2 },
  rowButton: { minHeight: 44, justifyContent: "center" },
  rowText: { fontWeight: "700", color: "#151918" },
  secondary: { minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 16 },
  secondaryText: { fontWeight: "700", color: "#59615D" }
});
