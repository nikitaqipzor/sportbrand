import { describeApiError } from "@athletica/api-client";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";

import { onboardingStyles as styles } from "../../src/features/profile/onboarding-styles.ts";
import { MAX_SPORTS, orderedCodes, priorityLabel, toggleSport } from "../../src/features/profile/sport-selection.ts";
import { StepBar } from "../../src/features/profile/steps.tsx";
import { useCodes, useSports } from "../../src/features/profile/use-profile.ts";

/**
 * Экран 5 прототипа: виды спорта.
 *
 * Приложение мультиспортивное, поэтому выбор множественный, а порядок выбора —
 * приоритет. Первый вид считается основным, и это подписано на экране: скрытый
 * смысл порядка человек угадывать не обязан.
 */
export default function SportsScreen() {
  const router = useRouter();
  const sports = useSports();
  const codes = useCodes("sport");
  const [selected, setSelected] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (loaded || sports.loading) return;
    setSelected(orderedCodes(sports.items));
    setLoaded(true);
  }, [loaded, sports.loading, sports.items]);

  const submit = async () => {
    if (selected.length === 0) return;
    if (await sports.replace(selected)) router.push("/restrictions");
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <StepBar step="sports" />
      <Text style={styles.kicker}>ШАГ 4 ИЗ 5</Text>
      <Text style={styles.title}>Виды спорта</Text>
      <Text style={styles.lead}>
        Выберите всё, чем занимаетесь. Порядок выбора — приоритет: первый вид считается основным.
      </Text>

      {codes.loading && codes.items.length === 0 ? <ActivityIndicator testID="sports-spinner" /> : null}

      {!codes.loading && codes.items.length === 0 ? (
        <Text testID="sports-empty" style={styles.warn}>
          Список видов спорта не загрузился. Проверьте связь и попробуйте ещё раз.
        </Text>
      ) : null}

      {codes.items.map((code) => {
        const position = selected.indexOf(code.code);
        const active = position >= 0;
        return (
          <Pressable
            key={code.code}
            testID={`sports-option-${code.code}`}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.option, active && styles.optionActive]}
            onPress={() => setSelected((prev) => toggleSport(prev, code.code))}
          >
            <Text style={styles.optionText}>{code.nameRu}</Text>
            {active ? (
              <Text testID={`sports-priority-${code.code}`} style={styles.optionHint}>
                {priorityLabel(position)}
              </Text>
            ) : null}
          </Pressable>
        );
      })}

      {selected.length >= MAX_SPORTS ? (
        <Text testID="sports-limit" style={styles.muted}>
          Больше {MAX_SPORTS} видов сохранить нельзя.
        </Text>
      ) : null}

      {sports.error ? (
        <Text testID="sports-error" style={styles.warn}>
          {describeApiError(sports.error)}
        </Text>
      ) : null}

      <Pressable
        testID="sports-continue"
        accessibilityRole="button"
        accessibilityState={{ disabled: selected.length === 0 || sports.saving, busy: sports.saving }}
        disabled={selected.length === 0 || sports.saving}
        style={[styles.action, (selected.length === 0 || sports.saving) && styles.actionDisabled]}
        onPress={() => void submit()}
      >
        <Text style={styles.actionText}>{sports.saving ? "Сохраняем…" : "Дальше"}</Text>
      </Pressable>

      <Pressable
        testID="sports-skip"
        accessibilityRole="button"
        style={styles.secondary}
        onPress={() => router.push("/restrictions")}
      >
        <Text style={styles.secondaryText}>Пропустить шаг</Text>
      </Pressable>

      <View style={styles.card}>
        <Text style={styles.muted}>
          Пока приложение умеет вести журнал силовых тренировок. Остальные виды сохранятся в профиле — разделы для них
          появятся позже.
        </Text>
      </View>
    </ScrollView>
  );
}
