import { describeApiError } from "@athletica/api-client";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";

import { onboardingStyles as styles } from "../../src/features/profile/onboarding-styles.ts";
import { StepBar } from "../../src/features/profile/steps.tsx";
import { useCodes, useGoal } from "../../src/features/profile/use-profile.ts";

/**
 * Экран 4 прототипа: цель тренировок.
 *
 * Список приходит из серверного словаря training_goal. Зашитый перечень
 * разъехался бы с базой при первой же миграции, и человек выбрал бы цель,
 * которой сервер не знает.
 */
export default function GoalScreen() {
  const router = useRouter();
  const goal = useGoal();
  const codes = useCodes("training_goal");
  const [picked, setPicked] = useState<string | null>(null);

  const selected = picked ?? goal.current?.code ?? null;

  const submit = async () => {
    if (!selected) return;
    if (await goal.choose(selected)) router.push("/sports");
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <StepBar step="goal" />
      <Text style={styles.kicker}>ШАГ 3 ИЗ 5</Text>
      <Text style={styles.title}>Цель тренировок</Text>
      <Text style={styles.lead}>Одна главная. Поменять можно в любой момент — прошлые цели останутся в истории.</Text>

      {codes.loading && codes.items.length === 0 ? <ActivityIndicator testID="goal-spinner" /> : null}

      {!codes.loading && codes.items.length === 0 ? (
        // Пустой словарь — это сбой связи или незасеянная база, а не выбор из
        // ничего. Молча показывать пустоту нельзя.
        <Text testID="goal-empty" style={styles.warn}>
          Список целей не загрузился. Проверьте связь и попробуйте ещё раз.
        </Text>
      ) : null}

      {codes.items.map((code) => (
        <Pressable
          key={code.code}
          testID={`goal-option-${code.code}`}
          accessibilityRole="button"
          accessibilityState={{ selected: selected === code.code }}
          style={[styles.option, selected === code.code && styles.optionActive]}
          onPress={() => setPicked(code.code)}
        >
          <Text style={styles.optionText}>{code.nameRu}</Text>
        </Pressable>
      ))}

      {goal.current ? (
        <View style={styles.card}>
          <Text style={styles.label}>Сейчас действует</Text>
          <Text testID="goal-current" style={styles.muted}>
            {codes.items.find((code) => code.code === goal.current?.code)?.nameRu ?? goal.current.code} · с{" "}
            {goal.current.startedAt.slice(0, 10)}
          </Text>
        </View>
      ) : null}

      {goal.error ? (
        <Text testID="goal-error" style={styles.warn}>
          {describeApiError(goal.error)}
        </Text>
      ) : null}

      <Pressable
        testID="goal-continue"
        accessibilityRole="button"
        accessibilityState={{ disabled: !selected || goal.saving, busy: goal.saving }}
        disabled={!selected || goal.saving}
        style={[styles.action, (!selected || goal.saving) && styles.actionDisabled]}
        onPress={() => void submit()}
      >
        <Text style={styles.actionText}>{goal.saving ? "Сохраняем…" : "Дальше"}</Text>
      </Pressable>

      <Pressable
        testID="goal-skip"
        accessibilityRole="button"
        style={styles.secondary}
        onPress={() => router.push("/sports")}
      >
        <Text style={styles.secondaryText}>Пропустить шаг</Text>
      </Pressable>
    </ScrollView>
  );
}
