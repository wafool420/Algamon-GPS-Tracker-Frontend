import { StyleSheet } from "react-native";
export const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#F4F7FB" },
  header: { backgroundColor: "#172033", paddingHorizontal: 20, paddingTop: 18, paddingBottom: 18 },
  title: { fontSize: 23, fontWeight: "800", color: "white" },
  subtitle: { fontSize: 12, color: "#B8C4D9", marginTop: 3 },
  content: { padding: 16, paddingBottom: 40 },
  card: { backgroundColor: "white", borderRadius: 16, padding: 17, marginBottom: 12, borderWidth: 1, borderColor: "#E5EAF2" },
  heading: { fontSize: 17, fontWeight: "800", color: "#172033" },
  muted: { color: "#68758A", marginTop: 5 },
  label: { color: "#344156", fontSize: 13, fontWeight: "700", marginBottom: 6, marginTop: 13 },
  input: { backgroundColor: "#F7F9FC", borderWidth: 1, borderColor: "#DCE4EE", borderRadius: 10, padding: 13, color: "#172033" },
  button: { backgroundColor: "#2563EB", padding: 15, borderRadius: 12, alignItems: "center", marginTop: 15 },
  buttonText: { color: "white", fontWeight: "800" },
  link: { color: "#2563EB", fontWeight: "700" },
  error: { color: "#B91C1C", marginVertical: 10 },
  pill: { backgroundColor: "#EAF1FF", paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, marginRight: 8, marginBottom: 8 },
  pillActive: { backgroundColor: "#2563EB" },
});
