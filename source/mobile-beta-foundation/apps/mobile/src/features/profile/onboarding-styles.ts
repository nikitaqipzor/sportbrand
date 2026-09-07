import { StyleSheet } from "react-native";

/**
 * Общая палитра онбординга. Пять экранов подряд обязаны выглядеть одним
 * потоком, а не пятью разными приложениями, поэтому стили здесь одни на всех.
 */
export const onboardingStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FCFBF8" },
  content: { padding: 24, gap: 16, paddingBottom: 48 },
  kicker: { fontSize: 12, fontWeight: "700", color: "#59615D" },
  title: { fontSize: 28, fontWeight: "800", color: "#151918" },
  lead: { fontSize: 15, lineHeight: 22, color: "#3A423E" },
  muted: { color: "#59615D" },
  warn: { fontWeight: "700", color: "#C64B2C" },
  card: { padding: 20, borderRadius: 24, backgroundColor: "#E5ECE9", gap: 8 },
  option: {
    minHeight: 60,
    paddingHorizontal: 20,
    justifyContent: "center",
    borderRadius: 20,
    borderWidth: 2,
    borderColor: "#E5ECE9",
    backgroundColor: "#fff",
    gap: 2
  },
  optionActive: { borderColor: "#151918", backgroundColor: "#E5ECE9" },
  optionText: { fontSize: 16, fontWeight: "700", color: "#151918" },
  optionHint: { fontSize: 12, color: "#59615D" },
  input: {
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: "#E5ECE9",
    backgroundColor: "#fff",
    color: "#151918"
  },
  label: { fontSize: 13, fontWeight: "700", color: "#3A423E" },
  row: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    justifyContent: "center",
    borderRadius: 14,
    borderWidth: 2,
    borderColor: "#E5ECE9",
    backgroundColor: "#fff"
  },
  chipActive: { borderColor: "#151918", backgroundColor: "#151918" },
  chipText: { fontWeight: "700", color: "#59615D" },
  chipTextActive: { color: "#fff" },
  action: {
    minHeight: 56,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
    backgroundColor: "#151918"
  },
  actionDisabled: { backgroundColor: "#9AA5A0" },
  actionText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  secondary: { minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 16 },
  secondaryText: { fontWeight: "700", color: "#59615D" },
  progress: { flexDirection: "row", gap: 6 },
  dot: { height: 4, flex: 1, borderRadius: 2, backgroundColor: "#E5ECE9" },
  dotActive: { backgroundColor: "#151918" }
});
