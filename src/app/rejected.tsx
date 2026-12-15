import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";

const DELETE_URL = "https://api.testingkurt.site/api/auth/delete-rejected/";

export default function RejectedScreen() {
  const { deletionToken } = useLocalSearchParams<{ deletionToken?: string }>();
  const [busy, setBusy] = useState(false);

  function confirmDelete() {
    if (busy) return;
    Alert.alert(
      "Delete Account?",
      "Are you sure? This permanently deletes only your GPS  Tracker account. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: performDelete },
      ],
    );
  }

  async function performDelete() {
    if (busy) return;
    if (!deletionToken) {
      Alert.alert(
        "Session Expired",
        "Please return to login and sign in again before deleting your account.",
      );
      return;
    }
    setBusy(true);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(DELETE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deletion_token: deletionToken }),
        signal: controller.signal,
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || "Could not delete account.");
      }
      Alert.alert("Account Deleted", "Your GPS  Tracker account was deleted.", [
        { text: "OK", onPress: () => router.replace("/login") },
      ]);
    } catch (error) {
      Alert.alert(
        "Deletion Failed",
        error instanceof Error && error.name === "AbortError"
          ? "Request timed out. Please check whether the account was deleted before trying again."
          : error instanceof Error
            ? error.message
            : "Please try again.",
      );
    } finally {
      clearTimeout(timeout);
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <View style={styles.iconCircle}>
          <Text style={styles.icon}>✕</Text>
        </View>
        <Text style={styles.title}>Account Rejected</Text>
        <Text style={styles.description}>
          Your registration was not approved by a manager. You cannot access GPS
          Tracker with this account.
        </Text>
        <Pressable
          style={[styles.deleteButton, busy && styles.disabled]}
          onPress={confirmDelete}
          disabled={busy}
        >
          {busy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.deleteText}>Delete Account</Text>
          )}
        </Pressable>
        <Pressable
          style={[styles.backButton, busy && styles.disabled]}
          onPress={() => router.replace("/login")}
          disabled={busy}
        >
          <Text style={styles.backText}>Back to Login</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  content: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 28,
  },
  iconCircle: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: "#FEE2E2",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  icon: { fontSize: 48, color: "#DC2626", fontWeight: "800" },
  title: {
    fontSize: 27,
    fontWeight: "800",
    color: "#0F172A",
    textAlign: "center",
  },
  description: {
    fontSize: 15,
    lineHeight: 24,
    color: "#64748B",
    textAlign: "center",
    marginTop: 18,
    marginBottom: 40,
  },
  deleteButton: {
    backgroundColor: "#DC2626",
    width: "100%",
    height: 54,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  deleteText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  backButton: {
    backgroundColor: "#FFFFFF",
    width: "100%",
    height: 54,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  backText: { color: "#334155", fontSize: 15, fontWeight: "700" },
  disabled: { opacity: 0.6 },
});
