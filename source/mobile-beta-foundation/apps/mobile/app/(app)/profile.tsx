import { describeApiError } from "@athletica/api-client";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { readApiConfig } from "../../src/config/env.ts";
import {
  checkDeleteForm,
  CONFIRMATION_WORD,
  describeDeleteFailure,
  WHAT_DISAPPEARS
} from "../../src/features/account/delete-account.ts";
import { useAuth } from "../../src/features/auth/auth-context.tsx";
import { orDash, SEX_LABELS, type SexAnswer } from "../../src/features/profile/basics-form.ts";
import { useCodes, useGoal, useProfile, useRestrictions, useSports } from "../../src/features/profile/use-profile.ts";
import { ConfirmDialog } from "../../src/features/workout/confirm-dialog.tsx";
import { useSyncStatus } from "../../src/features/workout/use-workout.ts";
import type { CrashRecord } from "../../src/platform/diagnostics/crash-log.ts";
import { getCrashReporter } from "../../src/platform/diagnostics/runtime.ts";

const api = readApiConfig();

export default function ProfileScreen() {
  const { session, signOut, deleteAccount } = useAuth();
  const router = useRouter();
  const sync = useSyncStatus();
  const { profile } = useProfile();
  const goal = useGoal();
  const sports = useSports();
  const restrictions = useRestrictions();
  const goalCodes = useCodes("training_goal");
  const sportCodes = useCodes("sport");
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteWord, setDeleteWord] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteProblem, setDeleteProblem] = useState<string | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [crashes, setCrashes] = useState<CrashRecord[]>([]);

  useEffect(() => {
    let alive = true;
    void getCrashReporter()
      .recent()
      .then((records) => {
        if (alive) setCrashes(records);
      });
    return () => {
      alive = false;
    };
  }, []);

  const email = session?.user.email ?? "";

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.kicker}>ПРОФИЛЬ</Text>
      <Text testID="profile-email" style={styles.title}>
        {email}
      </Text>

      {/* Состояние синхронизации живёт здесь, а не только на «Сегодня»:
          человек приходит сюда именно тогда, когда что-то пошло не так. */}
      <View style={styles.card}>
        <Text style={styles.kicker}>СИНХРОНИЗАЦИЯ</Text>
        <Text testID="profile-sync-pending">Ждут отправки: {sync.pending}</Text>
        {sync.dead > 0 ? (
          <Text testID="profile-sync-dead" style={styles.warn}>
            Отклонено сервером: {sync.dead}
          </Text>
        ) : null}
        {sync.paused ? (
          <Text testID="profile-sync-paused" style={styles.warn}>
            Отправка на паузе до входа
          </Text>
        ) : null}
        {sync.lastFailure ? (
          <Text testID="profile-sync-failure" style={styles.muted}>
            Последняя ошибка: {sync.lastFailure}
          </Text>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.kicker}>ПОДКЛЮЧЕНИЕ</Text>
        <Text testID="profile-api" style={styles.muted}>
          {api.environment.toUpperCase()} · {api.baseUrl}
        </Text>
      </View>

      {/* Разделы прототипа, которых пока нет. Названы честно: пустое место
          лучше кнопки, которая ничего не делает. */}
      {/* Журнал падений живёт здесь, потому что приёмника отчётов у проекта
          пока нет: отправить некуда, но показать человеку — можно и нужно. */}
      <View style={styles.card}>
        <Text style={styles.kicker}>ЖУРНАЛ ОШИБОК</Text>
        {crashes.length === 0 ? (
          <Text testID="profile-crashes-empty" style={styles.muted}>
            Падений не записано
          </Text>
        ) : (
          <>
            <Text testID="profile-crashes-count" style={styles.warn}>
              Записано падений: {crashes.length}
            </Text>
            {crashes.slice(0, 3).map((crash) => (
              <Text key={crash.id} testID={`profile-crash-${crash.id}`} style={styles.muted}>
                {crash.at.slice(0, 16).replace("T", " ")} · {crash.scope} · {crash.message}
              </Text>
            ))}
            <Pressable
              testID="profile-crashes-clear"
              accessibilityRole="button"
              style={styles.secondary}
              onPress={() => {
                void getCrashReporter()
                  .clear()
                  .then(() => setCrashes([]));
              }}
            >
              <Text style={styles.secondaryText}>Очистить журнал</Text>
            </Pressable>
          </>
        )}
      </View>

      {/* Всё, что человек рассказал о себе. Незаполненное показано прочерком:
          выдуманное значение здесь было бы враньём о его теле. */}
      <View style={styles.card}>
        <Text style={styles.kicker}>О СЕБЕ</Text>
        <Text testID="profile-display-name" style={styles.muted}>
          Имя: {orDash(profile?.displayName ?? null)}
        </Text>
        <Text testID="profile-age" style={styles.muted}>
          Возраст: {orDash(profile?.age ?? null)}
        </Text>
        <Text testID="profile-sex" style={styles.muted}>
          Пол: {profile?.sex ? (SEX_LABELS[profile.sex as SexAnswer] ?? profile.sex) : "—"}
        </Text>
        <Text testID="profile-height" style={styles.muted}>
          Рост: {orDash(profile?.heightCm ?? null, " см")}
        </Text>
        <Text testID="profile-weight" style={styles.muted}>
          Вес: {orDash(profile?.weightKg ?? null, " кг")}
        </Text>
        <Pressable
          testID="profile-edit-basics"
          accessibilityRole="button"
          style={styles.secondary}
          onPress={() => router.push("/basics")}
        >
          <Text style={styles.secondaryText}>Изменить</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.kicker}>ЦЕЛЬ</Text>
        <Text testID="profile-goal" style={styles.muted}>
          {goal.current
            ? (goalCodes.items.find((code) => code.code === goal.current?.code)?.nameRu ?? goal.current.code)
            : "Не выбрана"}
        </Text>
        {/* Прошлые цели — не мусор: по ним видно, как менялись задачи. */}
        {goal.history.length > 1 ? (
          <Text testID="profile-goal-history" style={styles.muted}>
            Целей за всё время: {goal.history.length}
          </Text>
        ) : null}
        <Pressable
          testID="profile-edit-goal"
          accessibilityRole="button"
          style={styles.secondary}
          onPress={() => router.push("/goal")}
        >
          <Text style={styles.secondaryText}>Изменить</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.kicker}>ВИДЫ СПОРТА</Text>
        <Text testID="profile-sports" style={styles.muted}>
          {sports.items.length === 0
            ? "Не выбраны"
            : sports.items
                .map((sport) => sportCodes.items.find((code) => code.code === sport.code)?.nameRu ?? sport.code)
                .join(" · ")}
        </Text>
        <Pressable
          testID="profile-edit-sports"
          accessibilityRole="button"
          style={styles.secondary}
          onPress={() => router.push("/sports")}
        >
          <Text style={styles.secondaryText}>Изменить</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.kicker}>ОГРАНИЧЕНИЯ</Text>
        <Text testID="profile-restrictions" style={styles.muted}>
          {restrictions.active.length === 0
            ? "Ничего не отмечено"
            : `Действующих: ${restrictions.active.length}`}
        </Text>
        <Pressable
          testID="profile-edit-restrictions"
          accessibilityRole="button"
          style={styles.secondary}
          onPress={() => router.push("/restrictions")}
        >
          <Text style={styles.secondaryText}>Изменить</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.kicker}>РАЗДЕЛЫ</Text>
        <Pressable
          testID="profile-open-nutrition"
          accessibilityRole="button"
          style={styles.secondary}
          onPress={() => router.push("/nutrition")}
        >
          <Text style={styles.secondaryText}>Питание</Text>
        </Pressable>
        <Pressable
          testID="profile-open-devices"
          accessibilityRole="button"
          style={styles.secondary}
          onPress={() => router.push("/devices")}
        >
          <Text style={styles.secondaryText}>Устройства</Text>
        </Pressable>
        <Pressable
          testID="profile-open-subscription"
          accessibilityRole="button"
          style={styles.secondary}
          onPress={() => router.push("/subscription")}
        >
          <Text style={styles.secondaryText}>Подписка</Text>
        </Pressable>
      </View>

      <Pressable
        testID="profile-open-history"
        accessibilityRole="button"
        style={styles.action}
        onPress={() => router.push("/history")}
      >
        <Text style={styles.actionText}>История тренировок</Text>
      </Pressable>

      <Pressable
        testID="profile-sign-out"
        accessibilityRole="button"
        style={styles.secondary}
        onPress={() => setConfirmSignOut(true)}
      >
        <Text style={styles.secondaryText}>Выйти из аккаунта</Text>
      </Pressable>

      {/* Удаление аккаунта. Единственная необратимая операция в продукте,
          поэтому она не прячется за галочкой и не описывается словами «все
          данные»: экран перечисляет, что именно исчезнет, и просит подтвердить
          двумя разными способами — словом и паролем. */}
      <View style={styles.card}>
        <Text style={styles.kicker}>УДАЛЕНИЕ АККАУНТА</Text>
        {!deleting ? (
          <>
            <Text testID="profile-delete-intro" style={styles.muted}>
              Удаление немедленное и необратимое. Восстановить данные будет нельзя — резервных копий,
              из которых их можно достать, у нас нет.
            </Text>
            <Pressable
              testID="profile-delete-open"
              accessibilityRole="button"
              style={styles.secondary}
              onPress={() => setDeleting(true)}
            >
              <Text style={styles.dangerText}>Удалить аккаунт</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={styles.label}>Что исчезнет</Text>
            {WHAT_DISAPPEARS.map((item) => (
              <Text key={item} testID={`profile-delete-item-${item.length}`} style={styles.muted}>
                • {item}
              </Text>
            ))}
            <Text testID="profile-delete-email-note" style={styles.muted}>
              Адрес {email} освободится: при желании вы сможете завести аккаунт заново, но уже пустой.
            </Text>

            <Text style={styles.label}>Наберите {CONFIRMATION_WORD}</Text>
            <TextInput
              testID="profile-delete-word"
              style={styles.input}
              value={deleteWord}
              onChangeText={setDeleteWord}
              autoCapitalize="characters"
              autoCorrect={false}
              accessibilityLabel={`Слово подтверждения ${CONFIRMATION_WORD}`}
            />

            <Text style={styles.label}>Пароль</Text>
            <TextInput
              testID="profile-delete-password"
              style={styles.input}
              value={deletePassword}
              onChangeText={setDeletePassword}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Пароль для подтверждения удаления"
            />

            {deleteProblem ? (
              <Text testID="profile-delete-problem" style={styles.warn}>
                {deleteProblem}
              </Text>
            ) : null}

            <Pressable
              testID="profile-delete-confirm"
              accessibilityRole="button"
              accessibilityState={{ disabled: deletePending, busy: deletePending }}
              disabled={deletePending}
              style={styles.secondary}
              onPress={() => {
                const ready = checkDeleteForm({ word: deleteWord, password: deletePassword });
                if (!ready.ready) {
                  setDeleteProblem(ready.reason);
                  return;
                }
                setDeleteProblem(null);
                setDeletePending(true);
                void deleteAccount(deletePassword).then((result) => {
                  setDeletePending(false);
                  if (result.ok) {
                    // Сессия закрывается внутри клиента: гейт авторизации
                    // сам уведёт на экран входа.
                    return;
                  }
                  const status = result.error.kind === "client" ? result.error.status : undefined;
                  setDeleteProblem(describeDeleteFailure(status, describeApiError(result.error)));
                });
              }}
            >
              <Text style={styles.dangerText}>
                {deletePending ? "Удаляем…" : "Удалить аккаунт навсегда"}
              </Text>
            </Pressable>

            <Pressable
              testID="profile-delete-cancel"
              accessibilityRole="button"
              style={styles.secondary}
              onPress={() => {
                setDeleting(false);
                setDeleteWord("");
                setDeletePassword("");
                setDeleteProblem(null);
              }}
            >
              <Text style={styles.secondaryText}>Не удалять</Text>
            </Pressable>
          </>
        )}
      </View>

      <Pressable
        testID="profile-home"
        accessibilityRole="button"
        style={styles.secondary}
        onPress={() => router.replace("/")}
      >
        <Text style={styles.secondaryText}>На главную</Text>
      </Pressable>

      <ConfirmDialog
        testIDPrefix="profile-sign-out-confirm"
        visible={confirmSignOut}
        title="Выйти из аккаунта?"
        message={
          sync.pending > 0
            ? `Неотправленных подходов: ${sync.pending}. Они будут удалены с устройства вместе с активной тренировкой.`
            : "Активная тренировка и очередь будут удалены с устройства."
        }
        confirmLabel="Выйти"
        onConfirm={() => {
          setConfirmSignOut(false);
          void signOut();
        }}
        onDismiss={() => setConfirmSignOut(false)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FCFBF8" },
  content: { padding: 24, gap: 12 },
  kicker: { fontSize: 12, fontWeight: "700", color: "#59615D" },
  title: { fontSize: 26, fontWeight: "800", color: "#151918" },
  muted: { color: "#59615D" },
  warn: { fontWeight: "700", color: "#C64B2C" },
  card: { padding: 20, borderRadius: 24, backgroundColor: "#E5ECE9", gap: 4 },
  action: { minHeight: 52, alignItems: "center", justifyContent: "center", borderRadius: 16, backgroundColor: "#151918" },
  actionText: { color: "#fff", fontWeight: "700" },
  secondary: { minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 16 },
  secondaryText: { fontWeight: "700", color: "#59615D" },
  dangerText: { fontWeight: "700", color: "#C64B2C" },
  label: { fontSize: 13, fontWeight: "700", color: "#3A423E" },
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: "#fff",
    backgroundColor: "#fff",
    color: "#151918"
  }
});
