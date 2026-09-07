import { describeApiError } from "@athletica/api-client";
import { useRouter } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";

import { planStyles as styles } from "../../../src/features/plan/styles.ts";
import { usePlan, useWeek } from "../../../src/features/plan/use-plan.ts";
import { shortDate, WEEKDAY_SHORT } from "../../../src/features/plan/weekdays.ts";
import { localDay } from "../../../src/features/readiness/local-day.ts";

/**
 * Экран 10 прототипа: «Неделя».
 *
 * План и журнал показаны раздельно, потому что раздельно и приходят. День с
 * планом и без тренировки — пропуск; день без плана — просто не запланирован.
 * Слив их в одно, экран показывал бы неделю такой, какой она сложилась, и
 * «в четверг пропустил» стало бы невидимым.
 *
 * Прототип рисовал здесь «НАГРУЗКА НЕДЕЛИ 312 / 420» и «оптимальная зона» —
 * числа без определения и без источника. Их нет. Есть два счётчика, которые
 * можно пересчитать глазами по этому же экрану.
 */
export default function WeekScreen() {
  const router = useRouter();
  const today = localDay();
  const { week, loading, error } = useWeek(today);
  const { plan } = usePlan();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.kicker}>ПЛАН</Text>
      <Text style={styles.title}>Неделя</Text>

      {loading && !week ? <ActivityIndicator testID="week-spinner" /> : null}

      {error ? (
        <Text testID="week-error" style={styles.warn}>
          {describeApiError(error)}
        </Text>
      ) : null}

      {week ? (
        <Text testID="week-range" style={styles.muted}>
          {shortDate(week.from)} — {shortDate(week.to)}
        </Text>
      ) : null}

      {week && !week.plan ? (
        <View style={styles.card}>
          <Text testID="week-no-plan" style={styles.lead}>
            Программы пока нет. Можно собрать первую неделю — приложение покажет, из чего она состоит.
          </Text>
          <Pressable
            testID="week-build-plan"
            accessibilityRole="button"
            style={styles.action}
            onPress={() => router.push("/plan/first")}
          >
            <Text style={styles.actionText}>Собрать программу</Text>
          </Pressable>
        </View>
      ) : null}

      {week && week.plan ? (
        <View style={styles.card}>
          <Text style={styles.kicker}>{week.plan.name.toUpperCase()}</Text>
          {/* Оба числа — счёт строк, а не оценка нагрузки. */}
          <Text testID="week-counters" style={styles.muted}>
            Запланировано тренировок: {week.plannedSessions} · выполнено: {week.completedSessions}
          </Text>
        </View>
      ) : null}

      {week?.days.map((day) => {
        const done = day.workouts.filter((workout) => workout.status === "completed").length;
        const planned = day.planned;
        const missed = planned !== null && !planned.rest && done === 0 && day.date < today;
        return (
          <Pressable
            key={day.date}
            testID={`week-day-${day.weekday}`}
            accessibilityRole="button"
            style={[styles.dayRow, planned?.rest ? styles.dayRest : null]}
            onPress={() => router.push(`/plan/day/${day.weekday}`)}
          >
            <Text style={styles.dayName}>
              {WEEKDAY_SHORT[day.weekday]} · {shortDate(day.date)}
            </Text>
            <Text style={styles.dayTitle}>
              {planned ? (planned.rest ? "Отдых" : planned.title || "Тренировка") : "Не запланирован"}
            </Text>
            {planned && !planned.rest ? (
              <Text style={styles.muted}>Упражнений: {planned.exercises.length}</Text>
            ) : null}
            {done > 0 ? (
              <View testID={`week-day-${day.weekday}-done`} style={styles.badge}>
                <Text style={styles.badgeText}>Тренировка записана</Text>
              </View>
            ) : null}
            {/* Пропуск называется пропуском: подменять его пустотой значит
                показывать неделю такой, какой она сложилась. */}
            {missed ? (
              <View testID={`week-day-${day.weekday}-missed`} style={[styles.badge, styles.badgeMissed]}>
                <Text style={styles.badgeText}>Пропущено</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}

      {plan ? (
        <Pressable
          testID="week-open-builder"
          accessibilityRole="button"
          style={styles.secondary}
          onPress={() => router.push("/plan/first")}
        >
          <Text style={styles.secondaryText}>Собрать другую программу</Text>
        </Pressable>
      ) : null}

      <Pressable
        testID="week-home"
        accessibilityRole="button"
        style={styles.secondary}
        onPress={() => router.replace("/")}
      >
        <Text style={styles.secondaryText}>На главную</Text>
      </Pressable>
    </ScrollView>
  );
}
