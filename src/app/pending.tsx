import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

export default function PendingScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <View style={styles.iconCircle}>
          <Text style={styles.icon}>⏳</Text>
        </View>

        <Text style={styles.title}>Account Pending Approval</Text>

        <Text style={styles.description}>
          Your registration has been submitted.
          {"\n\n"}
          An authorized manager must approve your account before you can access
          GPS Tracker.
        </Text>

        <View style={styles.statusBox}>
          <View style={styles.dot} />
          <Text style={styles.statusText}>Awaiting Manager Approval</Text>
        </View>

        <Pressable
          style={styles.button}
          onPress={() => router.replace("/login")}
        >
          <Text style={styles.buttonText}>Back to Login</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  content: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 30,
  },
  iconCircle: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 28,
  },
  icon: {
    fontSize: 48,
  },
  title: {
    fontSize: 25,
    fontWeight: "800",
    color: "#0F172A",
    textAlign: "center",
  },
  description: {
    fontSize: 15,
    lineHeight: 24,
    color: "#64748B",
    textAlign: "center",
    marginTop: 20,
  },
  statusBox: {
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 35,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: "#D97706",
  },
  statusText: {
    color: "#92400E",
    fontSize: 13,
    fontWeight: "700",
  },
  button: {
    marginTop: 35,
    paddingVertical: 15,
  },
  buttonText: {
    color: "#2563EB",
    fontSize: 15,
    fontWeight: "700",
  },
});
