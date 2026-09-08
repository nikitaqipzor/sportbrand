import { describeApiError } from "@athletica/api-client";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";

import { exerciseTitle } from "../../../../src/features/workout/exercise-catalog.ts";
import { planStyles as styles } from "../../../../src/features/plan/styles.ts";
import { usePlan } from "../../../../src/features/plan/use-plan.ts";
import { WEEKDAY_FULL } from "../../../../src/features/plan/weekdays.ts";
import { localDay } from "../../../../src/features/readiness/local-day.ts";
import { useToday } from "../../../../src/features/readiness/use-readiness.ts";
import { BAND_TITLES } from "../../../../src/features/readiness/wording.ts";
import { newWorkoutId } from "../../../../src/features/workout/new-workout-id.ts";

/**
 * Экран 11 прототипа: «День тренировки».
 *
 * Прототип писал здесь «Адаптировано под готовность 78 · рабочие веса −5%» при
 * несуществующем домене готовности. Теперь адаптация настоящая — и показана
 * только тогда, когда она есть: без утреннего чек-ина экран говорит, что план
 * не менялся, а не придумывает процент.
 */
export default function PlanDayScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ weekday?: string }>();
  const weekday = Number(params.weekday ?? "0");
  const { plan, loading, error } = usePlan();
  const { today } = useToday(localDay());

  const day = plan?.days.find((entry) => entry.weekday === weekday) ?? null;
  const readiness = today?.readiness ?? null;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.kicker}>{(WEEKDAY_FULL[weekday] ?? "День").toUpperCase()}</Text>
      <Text style={styles.title}>{day ? (day.rest ? "Отдых" : day.title || "Тренировка") : "Не запланирован"}</Text>

      {loading && !plan ? <ActivityIndicator testID="plan-day-spinner" /> : null}

      {error ? (
        <Text testID="plan-day-error" style={styles.warn}>
          {describeApiError(error)}
        </Text>
      ) : null}

      {!loading && !plan ? (
        <View style={styles.card}>
          <Text testID="plan-day-no-plan" style={styles.lead}>
            Программы ещё нет.
          </Text>
          <Pressable
            testID="plan-day-build"
            accessibilityRole="button"
            style={styles.action}
            onPress={() => router.push("/plan/first")}
          >
            <Text style={styles.actionText}>Собрать программу</Text>
          </Pressable>
        </View>
      ) : null}

      {plan && !day ? (
        <View style={styles.card}>
          <Text testID="plan-day-empty" style={styles.lead}>
            Этот день программа не описывает. Тренироваться можно и так — запись подходов от плана не зависит.
          </Text>
        </View>
      ) : null}

      {day?.rest ? (
        <Text testID="plan-day-rest" style={styles.lead}>
          Запланирован отдых. Это часть программы, а не пропуск.
        </Text>
      ) : null}

      {day && !day.rest ? (
        <>
          {/* Адаптация показывается, только когда она произошла. */}
          {readiness && today?.adjusted ? (
            <View style={styles.card}>
              <Text style={styles.kicker}>СЕГОДНЯ ИЗМЕНЕНО</Text>
              <Text testID="plan-day-adapted" style={styles.muted}>
                Готовность {readiness.score} · {BAND_TITLES[readiness.decision.band]}
              </Text>
              <Pressable
                testID="plan-day-open-readiness"
                accessibilityRole="button"
                style={styles.secondary}
                onPress={() => router.push("/readiness")}
              >
                <Text style={styles.secondaryText}>Что именно изменилось</Text>
              </Pressable>
            </View>
          ) : null}
          {readiness && !today?.adjusted ? (
            <Text testID="plan-day-not-adapted" style={styles.muted}>
              Готовность {readiness.score} — план не меняем.
            </Text>
          ) : null}
          {!readiness ? (
            <Text testID="plan-day-no-readiness" style={styles.muted}>
              Готовность сегодня не считалась: план показан как есть.
            </Text>
          ) : null}

          {day.exercises.map((exercise, index) => (
            <View key={exercise.exerciseId} testID={`plan-day-exercise-${exercise.exerciseId}`} style={styles.dayRow}>
              <Text style={styles.dayName}>{String(index + 1).padStart(2, "0")}</Text>
              <Text style={styles.dayTitle}>{exerciseTitle(exercise.exerciseId)}</Text>
              <Text style={styles.muted}>
                {exercise.targetSets} × {exercise.repMin}
                {exercise.repMax !== exercise.repMin ? `–${exercise.repMax}` : ""}
              </Text>
              {exercise.note ? <Text style={styles.muted}>{exercise.note}</Text> : null}
            </View>
          ))}

          <Pressable
            testID="plan-day-start"
            accessibilityRole="button"
            style={styles.action}
            onPress={() => router.push(`/workout/${newWorkoutId()}`)}
          >
            <Text style={styles.actionText}>Начать тренировку</Text>
          </Pressable>

          <Pressable
            testID="plan-day-edit"
            accessibilityRole="button"
            style={styles.secondary}
            onPress={() => router.push(`/plan/builder/${weekday}`)}
          >
            <Text style={styles.secondaryText}>Редактировать день</Text>
          </Pressable>
        </>
      ) : null}

      {plan && day?.rest ? (
        <Pressable
          testID="plan-day-edit-rest"
          accessibilityRole="button"
          style={styles.secondary}
          onPress={() => router.push(`/plan/builder/${weekday}`)}
        >
          <Text style={styles.secondaryText}>Сделать тренировочным</Text>
        </Pressable>
      ) : null}

      <Pressable
        testID="plan-day-back"
        accessibilityRole="button"
        style={styles.secondary}
        onPress={() => router.push("/plan")}
      >
        <Text style={styles.secondaryText}>К неделе</Text>
      </Pressable>
    </ScrollView>
  );
}
