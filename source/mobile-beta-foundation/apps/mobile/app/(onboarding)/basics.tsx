import { describeApiError } from "@athletica/api-client";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";

import {
  basicsFromProfile,
  basicsToPatch,
  emptyBasics,
  SEX_ANSWERS,
  SEX_LABELS,
  type BasicsErrors,
  type BasicsForm
} from "../../src/features/profile/basics-form.ts";
import { onboardingStyles as styles } from "../../src/features/profile/onboarding-styles.ts";
import { StepBar } from "../../src/features/profile/steps.tsx";
import { useProfile } from "../../src/features/profile/use-profile.ts";

/**
 * Экран 3 прототипа: «О себе».
 *
 * Каждое поле можно оставить пустым. Приложение не считает по этим числам
 * ничего, чего не может посчитать честно: ни «идеального веса», ни «типа
 * телосложения» — только то, что человек сам ввёл.
 */
export default function BasicsScreen() {
  const router = useRouter();
  const { profile, loading, saving, error, save } = useProfile();
  const [form, setForm] = useState<BasicsForm>(emptyBasics);
  const [errors, setErrors] = useState<BasicsErrors>({});
  const [loaded, setLoaded] = useState(false);

  // Заполняем форму один раз: перечитывание профиля не вправе затирать то,
  // что человек уже набрал.
  useEffect(() => {
    if (loaded || loading) return;
    setForm(basicsFromProfile(profile));
    setLoaded(true);
  }, [loaded, loading, profile]);

  const set = (field: keyof BasicsForm, value: string) => setForm((prev) => ({ ...prev, [field]: value }));

  const submit = async () => {
    const parsed = basicsToPatch(form);
    if (!parsed.ok) {
      setErrors(parsed.errors);
      return;
    }
    setErrors({});
    if (await save(parsed.patch)) router.push("/goal");
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <StepBar step="basics" />
      <Text style={styles.kicker}>ШАГ 2 ИЗ 5</Text>
      <Text style={styles.title}>О себе</Text>
      <Text style={styles.lead}>Любое поле можно оставить пустым и заполнить потом.</Text>

      {loading ? <ActivityIndicator testID="basics-spinner" /> : null}

      <View style={{ gap: 8 }}>
        <Text style={styles.label}>Как к вам обращаться</Text>
        <TextInput
          testID="basics-name"
          style={styles.input}
          value={form.displayName}
          onChangeText={(value) => set("displayName", value)}
          placeholder="Имя"
          accessibilityLabel="Имя"
        />
        {errors.displayName ? (
          <Text testID="basics-name-error" style={styles.warn}>
            {errors.displayName}
          </Text>
        ) : null}
      </View>

      <View style={{ gap: 8 }}>
        <Text style={styles.label}>Год рождения</Text>
        <TextInput
          testID="basics-birth-year"
          style={styles.input}
          value={form.birthYear}
          onChangeText={(value) => set("birthYear", value)}
          keyboardType="number-pad"
          placeholder="1994"
          accessibilityLabel="Год рождения"
        />
        {errors.birthYear ? (
          <Text testID="basics-birth-year-error" style={styles.warn}>
            {errors.birthYear}
          </Text>
        ) : null}
      </View>

      <View style={{ gap: 8 }}>
        <Text style={styles.label}>Пол</Text>
        <View style={styles.row}>
          {SEX_ANSWERS.map((answer) => (
            <Pressable
              key={answer}
              testID={`basics-sex-${answer}`}
              accessibilityRole="button"
              accessibilityState={{ selected: form.sex === answer }}
              style={[styles.chip, form.sex === answer && styles.chipActive]}
              // Повторное нажатие снимает ответ: «не хочу отвечать» и «ответ
              // стёрт» — разные вещи, и обе должны быть достижимы.
              onPress={() => setForm((prev) => ({ ...prev, sex: prev.sex === answer ? null : answer }))}
            >
              <Text style={[styles.chipText, form.sex === answer && styles.chipTextActive]}>{SEX_LABELS[answer]}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <Text style={styles.label}>Рост, см</Text>
        <TextInput
          testID="basics-height"
          style={styles.input}
          value={form.heightCm}
          onChangeText={(value) => set("heightCm", value)}
          keyboardType="decimal-pad"
          placeholder="178"
          accessibilityLabel="Рост в сантиметрах"
        />
        {errors.heightCm ? (
          <Text testID="basics-height-error" style={styles.warn}>
            {errors.heightCm}
          </Text>
        ) : null}
      </View>

      <View style={{ gap: 8 }}>
        <Text style={styles.label}>Вес, кг</Text>
        <TextInput
          testID="basics-weight"
          style={styles.input}
          value={form.weightKg}
          onChangeText={(value) => set("weightKg", value)}
          keyboardType="decimal-pad"
          placeholder="74"
          accessibilityLabel="Вес в килограммах"
        />
        {errors.weightKg ? (
          <Text testID="basics-weight-error" style={styles.warn}>
            {errors.weightKg}
          </Text>
        ) : null}
      </View>

      {error ? (
        <Text testID="basics-error" style={styles.warn}>
          {describeApiError(error)}
        </Text>
      ) : null}

      <Pressable
        testID="basics-continue"
        accessibilityRole="button"
        accessibilityState={{ disabled: saving, busy: saving }}
        disabled={saving}
        style={[styles.action, saving && styles.actionDisabled]}
        onPress={() => void submit()}
      >
        <Text style={styles.actionText}>{saving ? "Сохраняем…" : "Дальше"}</Text>
      </Pressable>

      <Pressable
        testID="basics-skip"
        accessibilityRole="button"
        style={styles.secondary}
        onPress={() => router.push("/goal")}
      >
        <Text style={styles.secondaryText}>Пропустить шаг</Text>
      </Pressable>
    </ScrollView>
  );
}
