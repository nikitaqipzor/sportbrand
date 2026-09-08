import { describeApiError } from "@athletica/api-client";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import {
  cardHeading,
  coverageLabel,
  programmingRows,
  safetyBlocks,
  techniqueBlocks,
  whyEmpty,
  whyNoMedia,
  type Block
} from "../../../src/features/catalog/technique.ts";
import { useExerciseCard } from "../../../src/features/catalog/use-catalog.ts";

/**
 * Экран 15 прототипа: «Техника».
 *
 * В прототипе здесь были видео, разбор по фазам и уверенные абзацы о том, как
 * держать спину. Ни текста техники, ни съёмок в исходных данных нет — блоки C
 * и E мастер-шаблона пусты у всех записей.
 *
 * Поэтому экран показывает мастер-шаблон как он есть: каждое поле названо, у
 * заполненных — текст, у пустых — «нет данных» и причина из статусов записи.
 * Правдоподобный абзац про технику был бы опаснее пустоты: по нему человек
 * выполняет движение.
 */
function BlockList({ blocks, prefix }: { blocks: Block[]; prefix: string }) {
  return (
    <>
      {blocks.map((block) => (
        <View key={block.key} style={styles.block}>
          <Text style={styles.label}>{block.label}</Text>
          {block.lines.length === 0 ? (
            <Text testID={`${prefix}-${block.key}-absent`} style={styles.muted}>
              нет данных
            </Text>
          ) : (
            block.lines.map((line, index) => (
              <Text key={line} testID={`${prefix}-${block.key}-${index}`}>
                {block.lines.length > 1 ? `${index + 1}. ` : ""}
                {line}
              </Text>
            ))
          )}
        </View>
      ))}
    </>
  );
}

export default function TechniqueScreen() {
  const { exerciseId } = useLocalSearchParams<{ exerciseId: string }>();
  const router = useRouter();
  const { card, error, loading, reload } = useExerciseCard(exerciseId);

  const technique = card ? techniqueBlocks(card.technique) : [];
  const safety = card ? safetyBlocks(card.safety) : [];
  const programming = card ? programmingRows(card.programming) : [];

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.kicker}>ТЕХНИКА</Text>

      {loading ? <ActivityIndicator testID="technique-spinner" /> : null}

      {error ? (
        <View style={styles.card}>
          <Text testID="technique-error" style={styles.warn}>
            {describeApiError(error)}
          </Text>
          <Pressable
            testID="technique-retry"
            accessibilityRole="button"
            style={styles.secondary}
            onPress={() => void reload()}
          >
            <Text style={styles.secondaryText}>Повторить</Text>
          </Pressable>
        </View>
      ) : null}

      {card ? (
        <>
          <Text testID="technique-name" style={styles.title}>
            {card.nameRu}
          </Text>
          <Text testID="technique-heading" style={styles.kicker}>
            {cardHeading(card)}
          </Text>

          <View style={styles.card}>
            <Text style={styles.kicker}>ВЫПОЛНЕНИЕ</Text>
            {/* Единственное число экрана, и его можно пересчитать глазами. */}
            <Text testID="technique-coverage" style={styles.muted}>
              {coverageLabel(technique)}
            </Text>
            <BlockList blocks={technique} prefix="technique-c" />
            <Text testID="technique-why" style={styles.muted}>
              {whyEmpty(card.reviewStatus)}
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.kicker}>БЕЗОПАСНОСТЬ</Text>
            <Text testID="technique-safety-coverage" style={styles.muted}>
              {coverageLabel(safety)}
            </Text>
            {/* Придуманное противопоказание хуже отсутствующего: по нему
                человек решает, делать ли упражнение вообще. */}
            <BlockList blocks={safety} prefix="technique-e" />
          </View>

          <View style={styles.card}>
            <Text style={styles.kicker}>ДОЗИРОВКА ИЗ ИСТОЧНИКА</Text>
            {programming.length === 0 ? (
              <Text testID="technique-programming-absent" style={styles.muted}>
                Диапазонов подходов и повторений у этой записи нет.
              </Text>
            ) : (
              programming.map((row) => (
                <View key={row.label} style={styles.row}>
                  <Text style={styles.label}>{row.label}</Text>
                  <Text testID={`technique-programming-${row.label}`}>{row.value}</Text>
                </View>
              ))
            )}
            <Text style={styles.muted}>
              Это диапазон из энциклопедии, а не назначение вам: сколько делать именно вам, приложение не знает.
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.kicker}>ВИДЕО И РАЗБОР ПО ФАЗАМ</Text>
            <Text testID="technique-media-absent" style={styles.muted}>
              {whyNoMedia(card.mediaStatus)}
            </Text>
          </View>

          <Pressable
            testID="technique-open-card"
            accessibilityRole="button"
            style={styles.secondary}
            onPress={() => router.replace(`/exercise/${card.id}`)}
          >
            <Text style={styles.secondaryText}>Карточка упражнения</Text>
          </Pressable>
        </>
      ) : null}

      <Pressable testID="technique-back" accessibilityRole="button" style={styles.secondary} onPress={() => router.back()}>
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
  label: { fontSize: 13, fontWeight: "700", color: "#3A423E" },
  muted: { color: "#59615D" },
  warn: { fontWeight: "700", color: "#C64B2C" },
  card: { padding: 20, borderRadius: 24, backgroundColor: "#E5ECE9", gap: 10 },
  block: { gap: 2 },
  row: { gap: 2 },
  secondary: { minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 16 },
  secondaryText: { fontWeight: "700", color: "#59615D" }
});
