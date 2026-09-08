import { StyleSheet } from "react-native";

/** Общая палитра экранов плана: четыре экрана обязаны выглядеть одним разделом. */
export const planStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FCFBF8" },
  content: { padding: 24, gap: 12, paddingBottom: 48 },
  kicker: { fontSize: 12, fontWeight: "700", color: "#59615D" },
  title: { fontSize: 28, fontWeight: "800", color: "#151918" },
  lead: { fontSize: 15, lineHeight: 22, color: "#3A423E" },
  muted: { color: "#59615D" },
  warn: { fontWeight: "700", color: "#C64B2C" },
  card: { padding: 20, borderRadius: 24, backgroundColor: "#E5ECE9", gap: 6 },
  row: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  dayRow: {
    padding: 16,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: "#E5ECE9",
    backgroundColor: "#fff",
    gap: 4
  },
  dayRest: { backgroundColor: "#F2F5F4" },
  dayName: { fontSize: 12, fontWeight: "700", color: "#59615D" },
  dayTitle: { fontSize: 17, fontWeight: "800", color: "#151918" },
  chip: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    borderWidth: 2,
    borderColor: "#E5ECE9",
    backgroundColor: "#fff"
  },
  chipActive: { borderColor: "#151918", backgroundColor: "#151918" },
  chipText: { fontWeight: "700", color: "#59615D" },
  chipTextActive: { color: "#fff" },
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: "#E5ECE9",
    backgroundColor: "#fff",
    color: "#151918"
  },
  label: { fontSize: 13, fontWeight: "700", color: "#3A423E" },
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
  badge: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: "#151918"
  },
  badgeText: { fontSize: 11, fontWeight: "700", color: "#fff" },
  badgeMissed: { backgroundColor: "#C64B2C" }
});
