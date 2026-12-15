import React, { useState } from "react";
import {
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { completeGoogleProfile } from "../services/googleAuth";

export default function CompleteProfileScreen() {
  const [fullName, setFullName] = useState("");

  const [submitting, setSubmitting] = useState(false);

  async function handleContinue() {
    if (fullName.trim().length < 2) {
      Alert.alert("Invalid name", "Please enter your full name.");
      return;
    }

    if (submitting) return;
    setSubmitting(true);
    try {
      await completeGoogleProfile(fullName);
      router.replace("/pending");
    } catch (error) {
      Alert.alert(
        "Registration failed",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.content}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Text style={styles.heading}>Complete Your Profile</Text>

        <Text style={styles.description}>
          Welcome to GPS Tracker! Please provide your full name to complete your
          account registration.
        </Text>

        <Text style={styles.label}>FULL NAME</Text>

        <TextInput
          style={styles.input}
          placeholder="e.g. Juan Dela Cruz"
          placeholderTextColor="#94A3B8"
          value={fullName}
          onChangeText={setFullName}
          autoCapitalize="words"
        />

        <Pressable
          style={[styles.button, submitting && { opacity: 0.65 }]}
          onPress={handleContinue}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.buttonText}>Submit Registration</Text>
          )}
        </Pressable>

        <Text style={styles.note}>
          Your account will require approval before you can access the tracking
          system.
        </Text>
      </KeyboardAvoidingView>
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
    paddingHorizontal: 28,
  },
  heading: {
    fontSize: 29,
    fontWeight: "800",
    color: "#0F172A",
    marginBottom: 14,
  },
  description: {
    fontSize: 15,
    lineHeight: 24,
    color: "#64748B",
    marginBottom: 38,
  },
  label: {
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
    letterSpacing: 1,
    marginBottom: 10,
  },
  input: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    height: 56,
    paddingHorizontal: 16,
    fontSize: 16,
    color: "#0F172A",
  },
  button: {
    backgroundColor: "#2563EB",
    height: 56,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 25,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  note: {
    color: "#64748B",
    fontSize: 13,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 25,
  },
});
