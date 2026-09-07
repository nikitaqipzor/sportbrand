import { useRouter } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";

import { onboardingStyles as styles } from "../../src/features/profile/onboarding-styles.ts";
import { StepBar } from "../../src/features/profile/steps.tsx";

/**
 * Экран 2 прототипа. Объясняет, зачем приложение спрашивает про тело и травмы,
 * до того как спросит. Обещаний, которых продукт пока не выполняет, здесь нет:
 * ни «персональный ИИ-тренер», ни «план на год» — этого ещё не существует.
 */
export default function WelcomeScreen() {
  const router = useRouter();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <StepBar step="welcome" />
      <Text style={styles.kicker}>ЗНАКОМСТВО</Text>
      <Text testID="welcome-title" style={styles.title}>
        Пара вопросов — и начнём
      </Text>
      <Text style={styles.lead}>
        Спросим о цели, видах спорта и о том, что вас беспокоит. Это нужно, чтобы
        приложение не предлагало упражнения, которые вам сейчас нельзя.
      </Text>

      <View style={styles.card}>
        <Text style={styles.label}>Что будет дальше</Text>
        <Text style={styles.muted}>1. Рост, вес и год рождения — по желанию</Text>
        <Text style={styles.muted}>2. Цель тренировок</Text>
        <Text style={styles.muted}>3. Виды спорта</Text>
        <Text style={styles.muted}>4. Травмы и ограничения</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Про данные</Text>
        <Text style={styles.muted}>
          Всё это хранится в вашем аккаунте и нужно только приложению. Любой ответ
          можно пропустить и изменить потом в профиле.
        </Text>
      </View>

      <Pressable
        testID="welcome-start"
        accessibilityRole="button"
        style={styles.action}
        onPress={() => router.push("/basics")}
      >
        <Text style={styles.actionText}>Начать</Text>
      </Pressable>

      <Pressable
        testID="welcome-skip"
        accessibilityRole="button"
        style={styles.secondary}
        onPress={() => router.replace("/")}
      >
        <Text style={styles.secondaryText}>Пропустить и заполнить позже</Text>
      </Pressable>
    </ScrollView>
  );
}
