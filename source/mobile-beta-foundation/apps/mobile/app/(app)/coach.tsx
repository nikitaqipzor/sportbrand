import { useRouter } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { DISCLAIMER, EMPTY_TEXT, notesFor } from "../../src/features/coach/rules.ts";
import { useProgress } from "../../src/features/history/use-history.ts";
import { useWeek } from "../../src/features/plan/use-plan.ts";
import { useProfile } from "../../src/features/profile/use-profile.ts";
import { useToday } from "../../src/features/readiness/use-readiness.ts";

/**
 * Экран 23 прототипа: «AI-коуч».
 *
 * Прототип показывал переписку с тренером, который «заметил» падение объёма и
 * «советовал» снизить веса. Модели у продукта нет — ни своей, ни чужой.
 * Изобразить разговор значило бы выдать придуманный текст за мнение
 * специалиста, а по такому мнению человек тренируется.
 *
 * Здесь разбор: правила над теми же данными, что человек видел на других
 * экранах, и у каждой строки написано, из чего она следует.
 */
export default function CoachScreen() {
  const router = useRouter();
  const today = useToday();
  const week = useWeek();
  const profile = useProfile();
  const progress = useProgress();

  const loading = today.loading || week.loading || profile.loading || progress.loading;
  const notes = notesFor({
    today: today.today,
    week: week.week,
    profile: profile.profile,
    progress: progress.data
  });

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.kicker}>РАЗБОР</Text>
      <Text style={styles.title}>Что видно по вашим записям</Text>
      {/* Строка о природе экрана стоит до всего остального: она объясняет, чем
          это НЕ является, прежде чем человек начнёт читать выводы. */}
      <Text testID="coach-disclaimer" style={styles.muted}>
        {DISCLAIMER}
      </Text>

      {loading ? <ActivityIndicator testID="coach-spinner" /> : null}

      {!loading && notes.length === 0 ? (
        <View style={styles.card}>
          <Text testID="coach-empty" style={styles.muted}>
            {EMPTY_TEXT}
          </Text>
        </View>
      ) : null}

      {notes.map((note) => (
        <View
          key={note.id}
          testID={`coach-note-${note.id}`}
          style={[styles.card, note.tone === "attention" && styles.cardAttention]}
        >
          <Text style={styles.noteTitle}>{note.title}</Text>
          <Text>{note.text}</Text>
          {/* Основание — обязательная часть строки: без него правило
              неотличимо от мнения, а мнения у приложения нет. */}
          <Text testID={`coach-basis-${note.id}`} style={styles.basis}>
            {note.basis}
          </Text>
          {note.action ? (
            <Pressable
              testID={`coach-action-${note.id}`}
              accessibilityRole="button"
              style={styles.chip}
              onPress={() => router.push(note.action!.href)}
            >
              <Text style={styles.chipText}>{note.action.label}</Text>
            </Pressable>
          ) : null}
        </View>
      ))}

      <Pressable testID="coach-back" accessibilityRole="button" style={styles.secondary} onPress={() => router.back()}>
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
  muted: { color: "#59615D" },
  basis: { fontSize: 12, color: "#59615D" },
  noteTitle: { fontSize: 17, fontWeight: "800", color: "#151918" },
  card: { padding: 20, borderRadius: 24, backgroundColor: "#E5ECE9", gap: 6 },
  cardAttention: { backgroundColor: "#F2E7DE" },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    alignSelf: "flex-start",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: "#fff"
  },
  chipText: { fontWeight: "700", color: "#59615D" },
  secondary: { minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 16 },
  secondaryText: { fontWeight: "700", color: "#59615D" }
});
