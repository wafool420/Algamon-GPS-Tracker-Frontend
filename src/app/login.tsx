import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  StatusBar,
  Alert,
  ActivityIndicator,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { signInWithGoogle } from "../services/googleAuth";
import { saveSession } from "../services/session";

export default function LoginScreen() {
  const [loading, setLoading] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  async function handlePasswordLogin() {
    if (loading) return;
    if (!username.trim() || !password) {
      Alert.alert("Missing Information", "Enter your username and password.");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch(
        "https://api.testingkurt.site/api/auth/login/",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: username.trim(), password }),
        },
      );
      const result = await response.json();
      if (result.approval_status === "rejected") {
        if (!result.deletion_token)
          throw new Error(
            "Missing deletion authorization. Update Django backend.",
          );
        router.replace({
          pathname: "/rejected",
          params: { deletionToken: result.deletion_token },
        });
        return;
      }
      if (result.approval_status === "pending") {
        router.replace("/pending");
        return;
      }
      if (!response.ok || !result.success || !result.token) {
        throw new Error(result.error || "Unable to sign in.");
      }
      await saveSession(result.token, result.role || "user");
      setPassword("");
      router.replace("/fleet");
    } catch (error) {
      Alert.alert(
        "Sign In Failed",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    if (loading) return;

    setLoading(true);

    try {
      const result = await signInWithGoogle();

      if (!result) return;

      // New Google user
      if (result.requires_profile) {
        Alert.alert(
          "Google Verified",
          "Your Google account was verified. Complete your profile to register.",
          [
            {
              text: "Continue",
              onPress: () => router.push("/complete-profile"),
            },
          ],
        );
        return;
      }

      // Account awaiting approval
      if (result.approval_status === "rejected") {
        if (!result.deletion_token)
          throw new Error(
            "Missing deletion authorization. Update Django backend.",
          );
        router.replace({
          pathname: "/rejected",
          params: { deletionToken: result.deletion_token },
        });
        return;
      }
      if (result.approval_status === "pending") {
        router.replace("/pending");
        return;
      }

      // Approved user
      if (result.success && result.token) {
        await saveSession(result.token, result.role || "user");
        router.replace("/fleet");
        return;
      }

      Alert.alert("Login Failed", result.error || "Unable to sign in.");
    } catch (error) {
      Alert.alert(
        "Google Sign-In Error",
        error instanceof Error ? error.message : "An unknown error occurred.",
      );
    } finally {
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
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.logo}>
            <Text style={styles.logoText}>A</Text>
          </View>

          <Text style={styles.title}>ALGAMON</Text>
          <Text style={styles.subtitle}>GPS Fleet Tracker</Text>

          <Text style={styles.description}>
            Manage your fleet, monitor vehicle locations, and stay connected
            with your operations.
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
          />
          <TextInput
            style={styles.input}
            placeholder="Password"
            placeholderTextColor="#94A3B8"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            editable={!loading}
            onSubmitEditing={handlePasswordLogin}
          />
          <Pressable
            style={[styles.signInButton, loading && styles.disabledButton]}
            disabled={loading}
            onPress={handlePasswordLogin}
          >
            <Text style={styles.signInText}>
              {loading ? "Please wait..." : "Sign In"}
            </Text>
          </Pressable>
          <Text style={styles.orText}>OR</Text>
          <Pressable
            style={[styles.googleButton, loading && styles.disabledButton]}
            onPress={handleGoogleLogin}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#2563EB" />
            ) : (
              <>
                <Text style={styles.googleIcon}>G</Text>
                <Text style={styles.googleText}>Continue with Google</Text>
              </>
            )}
          </Pressable>

          <Pressable
            disabled={loading}
            onPress={() => router.push("/register")}
          >
            <Text style={styles.registerText}>
              Don't have an account?{" "}
              <Text style={{ color: "#93C5FD", fontWeight: "800" }}>
                Create Account
              </Text>
            </Text>
          </Pressable>
          <Text style={styles.note}>
            Secure access for authorized personnel
          </Text>
        </ScrollView>
        <Text style={styles.footer}>ALGAMON CONSTRUCTION CORPORATION</Text>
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
    alignItems: "center",
    paddingHorizontal: 30,
    paddingVertical: 28,
  },
  logo: {
    width: 82,
    height: 82,
    borderRadius: 22,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  logoText: {
    fontSize: 46,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  title: {
    fontSize: 34,
    fontWeight: "900",
    color: "#FFFFFF",
    letterSpacing: 3,
  },
  subtitle: {
    fontSize: 15,
    color: "#94A3B8",
    marginTop: 5,
  },
  description: {
    color: "#CBD5E1",
    fontSize: 14,
    lineHeight: 23,
    textAlign: "center",
    marginTop: 18,
    marginBottom: 24,
  },
  input: {
    width: "100%",
    height: 54,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    color: "#0F172A",
    paddingHorizontal: 16,
    marginBottom: 12,
    fontSize: 16,
  },
  signInButton: {
    width: "100%",
    height: 54,
    borderRadius: 12,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  signInText: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  orText: { color: "#94A3B8", marginVertical: 17, fontWeight: "700" },
  registerText: { color: "#CBD5E1", fontSize: 14, marginTop: 22 },
  googleButton: {
    backgroundColor: "#FFFFFF",
    width: "100%",
    height: 56,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 15,
  },
  disabledButton: {
    opacity: 0.7,
  },
  googleIcon: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#4285F4",
  },
  googleText: {
    color: "#1E293B",
    fontSize: 16,
    fontWeight: "700",
  },
  note: {
    color: "#64748B",
    fontSize: 12,
    marginTop: 24,
  },
  footer: {
    color: "#64748B",
    fontSize: 10,
    letterSpacing: 1,
    textAlign: "center",
    paddingBottom: 20,
  },
});
