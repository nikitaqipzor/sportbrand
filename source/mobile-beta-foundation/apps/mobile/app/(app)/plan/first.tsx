import { describeApiError } from "@athletica/api-client";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";

import { useExerciseCatalog } from "../../../src/features/catalog/use-catalog.ts";
import { planStyles as styles } from "../../../src/features/plan/styles.ts";
import { usePlan, usePlanTemplates } from "../../../src/features/plan/use-plan.ts";

/**
 * Экран 5 прототипа: «Первый план».
 *
 * В прототипе здесь был ИИ, который собрал неделю и оценил её баланс в 92%.
 * Такой модели нет, и выдуманный процент был бы той же ложью, что «готовность
 * 78». Экран честно говорит, что это готовые схемы, и показывает у каждой,
 * сколько дней она занимает и чем отличается от других.
 *
 * Упражнения берутся из каталога и показываются человеку до создания: он
 * должен видеть, что именно приложение собирается ему назначить.
 */
const EXERCISES_IN_PLAN = 5;

export default function FirstPlanScreen() {
  const router = useRouter();
  const templates = usePlanTemplates();
  const plan = usePlan();
  const catalogue = useExerciseCatalog({ section: undefined });
  const [picked, setPicked] = useState<string | null>(null);

  const exercises = catalogue.items.slice(0, EXERCISES_IN_PLAN);
  const chosen = templates.items.find((template) => template.key === picked) ?? null;

  const build = async () => {
    if (!chosen || exercises.length === 0) return;
    if (await plan.createFromTemplate(chosen.key, exercises.map((exercise) => exercise.id))) {
      router.replace("/plan");
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.kicker}>ПЕРВЫЙ ПЛАН</Text>
      <Text style={styles.title}>С чего начать</Text>
      <Text style={styles.lead}>
        Это готовые схемы недели, а не подбор под вас. Выберите ту, что помещается в вашу неделю, — потом любой день
        можно переписать.
      </Text>

      {templates.loading && templates.items.length === 0 ? <ActivityIndicator testID="first-plan-spinner" /> : null}

      {templates.goal ? (
        <Text testID="first-plan-goal" style={styles.muted}>
          Сверху — схемы под вашу цель. Остальные не спрятаны: выбирать вам.
        </Text>
      ) : null}

      {templates.items.map((template) => (
        <Pressable
          key={template.key}
          testID={`first-plan-template-${template.key}`}
          accessibilityRole="button"
          accessibilityState={{ selected: picked === template.key }}
          style={[styles.dayRow, picked === template.key ? { borderColor: "#151918" } : null]}
          onPress={() => setPicked(template.key)}
        >
          <Text style={styles.dayTitle}>{template.name}</Text>
          <Text style={styles.muted}>{template.days} тренировки в неделю</Text>
          {/* Объяснение обязательно: человеку предлагают программу, и он
              вправе знать, почему именно эту. */}
          <Text testID={`first-plan-why-${template.key}`} style={styles.muted}>
            {template.explanation}
          </Text>
        </Pressable>
      ))}

      <View style={styles.card}>
        <Text style={styles.kicker}>ЧТО ПОПАДЁТ В ПЛАН</Text>
        {catalogue.loading && exercises.length === 0 ? <ActivityIndicator testID="first-plan-catalog-spinner" /> : null}
        {!catalogue.loading && exercises.length === 0 ? (
          <Text testID="first-plan-no-exercises" style={styles.warn}>
            Каталог упражнений не загрузился — без него программу собрать не из чего.
          </Text>
        ) : null}
        {exercises.map((exercise) => (
          <Text key={exercise.id} testID={`first-plan-exercise-${exercise.id}`} style={styles.muted}>
            {exercise.nameRu}
          </Text>
        ))}
        {exercises.length > 0 ? (
          <Text style={styles.muted}>Любое из них можно заменить в конструкторе.</Text>
        ) : null}
      </View>

      {plan.error ? (
        <Text testID="first-plan-error" style={styles.warn}>
          {describeApiError(plan.error)}
        </Text>
      ) : null}

      <Pressable
        testID="first-plan-create"
        accessibilityRole="button"
        accessibilityState={{ disabled: !chosen || exercises.length === 0 || plan.saving, busy: plan.saving }}
        disabled={!chosen || exercises.length === 0 || plan.saving}
        style={[styles.action, (!chosen || exercises.length === 0 || plan.saving) && styles.actionDisabled]}
        onPress={() => void build()}
      >
        <Text style={styles.actionText}>{plan.saving ? "Собираем…" : "Начать с этой схемы"}</Text>
      </Pressable>

      <Pressable
        testID="first-plan-back"
        accessibilityRole="button"
        style={styles.secondary}
        onPress={() => router.back()}
      >
        <Text style={styles.secondaryText}>Назад</Text>
      </Pressable>
    </ScrollView>
  );
}
