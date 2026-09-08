import { describeApiError } from "@athletica/api-client";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { onboardingStyles as styles } from "../../src/features/profile/onboarding-styles.ts";
import {
  BODY_KINDS,
  BODY_KIND_LABELS,
  emptyRestriction,
  MAX_NOTE_LENGTH,
  restrictionToInput,
  SEVERITY_LABELS,
  SIDES,
  SIDE_LABELS,
  type RestrictionForm
} from "../../src/features/profile/restriction-form.ts";
import { StepBar } from "../../src/features/profile/steps.tsx";
import { useCodes, useRestrictions } from "../../src/features/profile/use-profile.ts";

/**
 * Экран 6 прототипа: травмы и ограничения.
 *
 * «Меня ничего не беспокоит» — это ответ, а не пропуск шага, поэтому кнопка
 * завершения доступна с пустым списком. Записанное здесь — слова самого
 * человека, а не диагноз; приложение их не толкует и никому не отправляет.
 */
export default function RestrictionsScreen() {
  const router = useRouter();
  const restrictions = useRestrictions();
  const muscles = useCodes("muscle");
  const joints = useCodes("joint");
  const [form, setForm] = useState<RestrictionForm>(emptyRestriction);
  const [formError, setFormError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const codes = form.bodyKind === "muscle" ? muscles : joints;

  const add = async () => {
    const parsed = restrictionToInput(form);
    if (!parsed.ok) {
      setFormError(parsed.error);
      return;
    }
    setFormError(null);
    if (await restrictions.add(parsed.input)) {
      // Форма очищается только после подтверждения сервера: иначе человек
      // потерял бы уже набранное описание из-за обрыва связи.
      setForm(emptyRestriction);
      setAdding(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <StepBar step="restrictions" />
      <Text style={styles.kicker}>ШАГ 5 ИЗ 5</Text>
      <Text style={styles.title}>Что беспокоит</Text>
      <Text style={styles.lead}>
        Расскажите про травмы и больные места. Приложение не ставит диагнозов — это ваши заметки, чтобы не предлагать
        то, что вам сейчас нельзя.
      </Text>

      {restrictions.loading ? <ActivityIndicator testID="restrictions-spinner" /> : null}

      {restrictions.active.length === 0 && !restrictions.loading ? (
        <Text testID="restrictions-empty" style={styles.muted}>
          Пока ничего не отмечено.
        </Text>
      ) : null}

      {restrictions.active.map((item) => (
        <View key={item.id} testID={`restriction-${item.id}`} style={styles.card}>
          <Text style={styles.optionText}>
            {[muscles, joints]
              .flatMap((dictionary) => dictionary.items)
              .find((code) => code.code === item.bodyCode)?.nameRu ?? item.bodyCode}
          </Text>
          <Text style={styles.muted}>
            {SIDE_LABELS[item.side as keyof typeof SIDE_LABELS] ?? item.side} ·{" "}
            {SEVERITY_LABELS[item.severity] ?? `оценка ${item.severity}`}
          </Text>
          {item.note ? <Text style={styles.muted}>{item.note}</Text> : null}
          <Pressable
            testID={`restriction-close-${item.id}`}
            accessibilityRole="button"
            style={styles.secondary}
            onPress={() => void restrictions.close(item.id)}
          >
            <Text style={styles.secondaryText}>Больше не беспокоит</Text>
          </Pressable>
        </View>
      ))}

      {adding ? (
        <View style={styles.card}>
          <Text style={styles.label}>Что именно</Text>
          <View style={styles.row}>
            {BODY_KINDS.map((kind) => (
              <Pressable
                key={kind}
                testID={`restriction-kind-${kind}`}
                accessibilityRole="button"
                accessibilityState={{ selected: form.bodyKind === kind }}
                style={[styles.chip, form.bodyKind === kind && styles.chipActive]}
                // Смена вида сбрасывает код: код мышцы в списке суставов
                // сервер отвергнет, и лучше это не отправлять вовсе.
                onPress={() => setForm((prev) => ({ ...prev, bodyKind: kind, bodyCode: null }))}
              >
                <Text style={[styles.chipText, form.bodyKind === kind && styles.chipTextActive]}>
                  {BODY_KIND_LABELS[kind]}
                </Text>
              </Pressable>
            ))}
          </View>

          {codes.items.length === 0 ? (
            <Text testID="restriction-codes-empty" style={styles.warn}>
              Справочник не загрузился. Проверьте связь.
            </Text>
          ) : null}

          <View style={styles.row}>
            {codes.items.map((code) => (
              <Pressable
                key={code.code}
                testID={`restriction-code-${code.code}`}
                accessibilityRole="button"
                accessibilityState={{ selected: form.bodyCode === code.code }}
                style={[styles.chip, form.bodyCode === code.code && styles.chipActive]}
                onPress={() => setForm((prev) => ({ ...prev, bodyCode: code.code }))}
              >
                <Text style={[styles.chipText, form.bodyCode === code.code && styles.chipTextActive]}>
                  {code.nameRu}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>Сторона</Text>
          <View style={styles.row}>
            {SIDES.map((side) => (
              <Pressable
                key={side}
                testID={`restriction-side-${side}`}
                accessibilityRole="button"
                accessibilityState={{ selected: form.side === side }}
                style={[styles.chip, form.side === side && styles.chipActive]}
                onPress={() => setForm((prev) => ({ ...prev, side }))}
              >
                <Text style={[styles.chipText, form.side === side && styles.chipTextActive]}>{SIDE_LABELS[side]}</Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>Насколько мешает</Text>
          <View style={styles.row}>
            {[1, 2, 3, 4, 5].map((severity) => (
              <Pressable
                key={severity}
                testID={`restriction-severity-${severity}`}
                accessibilityRole="button"
                accessibilityState={{ selected: form.severity === severity }}
                style={[styles.chip, form.severity === severity && styles.chipActive]}
                onPress={() => setForm((prev) => ({ ...prev, severity }))}
              >
                <Text style={[styles.chipText, form.severity === severity && styles.chipTextActive]}>{severity}</Text>
              </Pressable>
            ))}
          </View>
          {/* Число без слов человек толкует как угодно — подпись обязательна. */}
          <Text testID="restriction-severity-label" style={styles.muted}>
            {SEVERITY_LABELS[form.severity]}
          </Text>

          <Text style={styles.label}>Своими словами</Text>
          <TextInput
            testID="restriction-note"
            style={styles.input}
            value={form.note}
            onChangeText={(note) => setForm((prev) => ({ ...prev, note }))}
            placeholder="Например: болит после приседаний"
            maxLength={MAX_NOTE_LENGTH}
            accessibilityLabel="Заметка об ограничении"
          />

          {formError ? (
            <Text testID="restriction-form-error" style={styles.warn}>
              {formError}
            </Text>
          ) : null}

          <Pressable
            testID="restriction-save"
            accessibilityRole="button"
            accessibilityState={{ disabled: restrictions.saving, busy: restrictions.saving }}
            disabled={restrictions.saving}
            style={[styles.action, restrictions.saving && styles.actionDisabled]}
            onPress={() => void add()}
          >
            <Text style={styles.actionText}>{restrictions.saving ? "Сохраняем…" : "Добавить"}</Text>
          </Pressable>

          <Pressable
            testID="restriction-cancel"
            accessibilityRole="button"
            style={styles.secondary}
            onPress={() => {
              setForm(emptyRestriction);
              setFormError(null);
              setAdding(false);
            }}
          >
            <Text style={styles.secondaryText}>Отмена</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          testID="restrictions-add"
          accessibilityRole="button"
          style={styles.secondary}
          onPress={() => setAdding(true)}
        >
          <Text style={styles.secondaryText}>Добавить ограничение</Text>
        </Pressable>
      )}

      {restrictions.error ? (
        <Text testID="restrictions-error" style={styles.warn}>
          {describeApiError(restrictions.error)}
        </Text>
      ) : null}

      <Pressable
        testID="restrictions-finish"
        accessibilityRole="button"
        style={styles.action}
        onPress={() => router.replace("/")}
      >
        <Text style={styles.actionText}>
          {restrictions.active.length === 0 ? "Меня ничего не беспокоит" : "Готово"}
        </Text>
      </Pressable>
    </ScrollView>
  );
}
