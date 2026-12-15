import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";

const API_URL = "https://api.testingkurt.site/api/auth/register/";

export default function RegisterScreen() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleRegister() {
    if (loading) return;

    const cleanUsername = username.trim();

    if (!cleanUsername || !password || !confirm) {
      Alert.alert("Missing Information", "Complete all fields.");
      return;
    }

    if (cleanUsername.length > 150) {
      Alert.alert(
        "Invalid Username",
        "Username must be 150 characters or fewer.",
      );
      return;
    }

    if (password !== confirm) {
      Alert.alert("Password Mismatch", "Your passwords do not match.");
      return;
    }

    const controller = new AbortController();
    let timeout: ReturnType<typeof setTimeout> | undefined;

    setLoading(true);

    try {
      timeout = setTimeout(() => controller.abort(), 15000);

      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username: cleanUsername,
          password,
        }),
        signal: controller.signal,
      });

      const responseText = await response.text();

      let result: {
        success?: boolean;
        error?: string | string[];
        message?: string;
      };

      try {
        result = JSON.parse(responseText);
      } catch {
        throw new Error(
          `Server returned HTTP ${response.status} instead of JSON.`,
        );
      }

      if (!response.ok || !result.success) {
        const message = Array.isArray(result.error)
          ? result.error.join("\n")
          : result.error;

        throw new Error(message || "Registration failed.");
      }

      Alert.alert(
        "Registration Submitted",
        "Your account is awaiting manager approval. You can sign in once approved.",
        [
          {
            text: "OK",
            onPress: () => router.replace("/login"),
          },
        ],
      );
    } catch (error) {
      let message = "Please try again.";

      if (error instanceof Error) {
        message =
          error.name === "AbortError"
            ? "Connection timed out after 15 seconds. Check your internet connection and server."
            : error.message;
      }

      Alert.alert("Registration Failed", message);
    } finally {
      if (timeout !== undefined) clearTimeout(timeout);
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
        >
          <Pressable
            onPress={() => router.replace("/login")}
            style={styles.back}
          >
            <Text style={styles.backText}>‹ Back to Sign In</Text>
          </Pressable>

          <View style={styles.logo}>
            <Text style={styles.logoText}>A</Text>
          </View>

          <Text style={styles.title}>Create Account</Text>

          <Text style={styles.subtitle}>
            Register for GPS GPS Fleet Tracker
          </Text>

          <TextInput
            style={styles.input}
            placeholder="Username"
            placeholderTextColor="#94A3B8"
            autoCapitalize="none"
            autoCorrect={false}
            value={username}
            onChangeText={setUsername}
            editable={!loading}
            maxLength={150}
          />

          <TextInput
            style={styles.input}
            placeholder="Password"
            placeholderTextColor="#94A3B8"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            editable={!loading}
          />

          <TextInput
            style={styles.input}
            placeholder="Confirm Password"
            placeholderTextColor="#94A3B8"
            secureTextEntry
            value={confirm}
            onChangeText={setConfirm}
            editable={!loading}
          />

          <Pressable
            style={[styles.button, loading && styles.disabledButton]}
            disabled={loading}
            onPress={handleRegister}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.buttonText}>Create Account</Text>
            )}
          </Pressable>

          <Text style={styles.note}>
            New accounts require manager approval before accessing the fleet.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#101B30",
  },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 28,
    paddingVertical: 30,
  },
  back: {
    marginBottom: 24,
  },
  backText: {
    color: "#93C5FD",
    fontSize: 15,
    fontWeight: "700",
  },
  logo: {
    width: 65,
    height: 65,
    borderRadius: 18,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  logoText: {
    color: "#FFFFFF",
    fontSize: 36,
    fontWeight: "900",
  },
  title: {
    color: "#FFFFFF",
    fontSize: 30,
    fontWeight: "900",
  },
  subtitle: {
    color: "#CBD5E1",
    fontSize: 14,
    marginTop: 8,
    marginBottom: 28,
  },
  input: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    height: 54,
    paddingHorizontal: 16,
    color: "#0F172A",
    fontSize: 16,
    marginBottom: 14,
  },
  button: {
    backgroundColor: "#2563EB",
    height: 54,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
  },
  disabledButton: {
    opacity: 0.6,
  },
  buttonText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 16,
  },
  note: {
    color: "#94A3B8",
    textAlign: "center",
    marginTop: 22,
    lineHeight: 20,
    fontSize: 12,
  },
});
