import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import { getSession } from "../services/session";

const API_BASE = "https://api.testingkurt.site";

type PendingAccount = {
  id: number;
  username: string;
  email: string;
};

type PendingResponse = {
  success: boolean;
  accounts?: PendingAccount[];
  error?: string;
};

export default function ManagerScreen() {
  const [accounts, setAccounts] = useState<PendingAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAccounts = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);

    setError(null);

    try {
      const session = await getSession();

      if (!session?.token) {
        router.replace("/login");
        return;
      }

      if (session.role !== "manager" && session.role !== "admin") {
        router.replace("/fleet");
        return;
      }

      const response = await fetch(`${API_BASE}/api/auth/pending/`, {
        headers: {
          Authorization: `Token ${session.token}`,
        },
      });

      const result: PendingResponse = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || `Unable to load accounts (${response.status})`,
        );
      }

      setAccounts(result.accounts || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  async function reviewAccount(
    account: PendingAccount,
    decision: "approved" | "rejected",
  ) {
    if (reviewingId !== null) return;

    setReviewingId(account.id);

    try {
      const session = await getSession();

      if (!session?.token) {
        router.replace("/login");
        return;
      }

      const response = await fetch(
        `${API_BASE}/api/auth/review/${account.id}/`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Token ${session.token}`,
          },
          body: JSON.stringify({ decision }),
        },
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || `Review failed (${response.status})`);
      }

      setAccounts((current) =>
        current.filter((item) => item.id !== account.id),
      );

      Alert.alert(
        "Success",
        `${account.email || account.username} has been ${decision}.`,
      );
    } catch (err) {
      Alert.alert(
        "Review Failed",
        err instanceof Error ? err.message : "Please try again.",
      );
    } finally {
      setReviewingId(null);
    }
  }

  function confirmReview(
    account: PendingAccount,
    decision: "approved" | "rejected",
  ) {
    const action = decision === "approved" ? "Approve" : "Reject";

    Alert.alert(
      `${action} Account`,
      `Are you sure you want to ${action.toLowerCase()} ${
        account.email || account.username
      }?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: action,
          style: decision === "rejected" ? "destructive" : "default",
          onPress: () => reviewAccount(account, decision),
        },
      ],
    );
  }

  function renderAccount({ item }: { item: PendingAccount }) {
    const busy = reviewingId !== null;

    return (
      <View style={styles.accountCard}>
        <View style={styles.accountHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(item.email || item.username).charAt(0).toUpperCase()}
            </Text>
          </View>

          <View style={styles.accountInfo}>
            <Text style={styles.accountEmail}>
              {item.email || item.username}
            </Text>
            <Text style={styles.accountStatus}>Awaiting approval</Text>
          </View>
        </View>

        <View style={styles.actions}>
          <Pressable
            style={[
              styles.actionButton,
              styles.approveButton,
              busy && styles.disabledButton,
            ]}
            disabled={busy}
            onPress={() => confirmReview(item, "approved")}
          >
            {reviewingId === item.id ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.approveText}>Approve</Text>
            )}
          </Pressable>

          <Pressable
            style={[
              styles.actionButton,
              styles.rejectButton,
              busy && styles.disabledButton,
            ]}
            disabled={busy}
            onPress={() => confirmReview(item, "rejected")}
          >
            <Text style={styles.rejectText}>Reject</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />

      <View style={styles.header}>
        <Pressable onPress={() => router.replace("/fleet")}>
          <Text style={styles.backText}>‹ Back to Fleet</Text>
        </Pressable>

        <Text style={styles.title}>User Management</Text>
        <Text style={styles.subtitle}>
          Review new GPS Tracker registrations.
        </Text>
      </View>

      <View style={styles.summaryCard}>
        <Text style={styles.summaryLabel}>PENDING APPROVAL</Text>
        <Text style={styles.summaryCount}>{accounts.length}</Text>
        <Text style={styles.summaryDescription}>
          Accounts waiting for manager review
        </Text>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Pending Accounts</Text>

        <Pressable onPress={() => loadAccounts(true)}>
          <Text style={styles.refreshText}>Refresh</Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#2563EB" />
          <Text style={styles.helperText}>Loading accounts...</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable style={styles.retryButton} onPress={() => loadAccounts()}>
            <Text style={styles.retryText}>Try Again</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={accounts}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderAccount}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadAccounts(true)}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>✓</Text>
              <Text style={styles.emptyTitle}>All caught up!</Text>
              <Text style={styles.helperText}>
                There are no pending registrations right now.
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  header: {
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 18,
  },
  backText: {
    color: "#2563EB",
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 22,
  },
  title: {
    fontSize: 29,
    fontWeight: "800",
    color: "#0F172A",
  },
  subtitle: {
    fontSize: 14,
    color: "#64748B",
    marginTop: 8,
    lineHeight: 21,
  },
  summaryCard: {
    marginHorizontal: 24,
    backgroundColor: "#172033",
    borderRadius: 18,
    padding: 22,
    marginBottom: 26,
  },
  summaryLabel: {
    color: "#94A3B8",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.2,
  },
  summaryCount: {
    color: "#FFFFFF",
    fontSize: 40,
    fontWeight: "800",
    marginTop: 8,
  },
  summaryDescription: {
    color: "#CBD5E1",
    fontSize: 13,
    marginTop: 4,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginHorizontal: 24,
    marginBottom: 15,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
  },
  refreshText: {
    fontSize: 14,
    color: "#2563EB",
    fontWeight: "600",
  },
  listContent: {
    paddingHorizontal: 24,
    paddingBottom: 32,
    flexGrow: 1,
  },
  accountCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  accountHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 20,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#DBEAFE",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  avatarText: {
    fontSize: 18,
    fontWeight: "800",
    color: "#2563EB",
  },
  accountInfo: {
    flex: 1,
  },
  accountEmail: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
  },
  accountStatus: {
    fontSize: 12,
    color: "#D97706",
    marginTop: 5,
  },
  actions: {
    flexDirection: "row",
    gap: 12,
  },
  actionButton: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  approveButton: {
    backgroundColor: "#2563EB",
  },
  rejectButton: {
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  approveText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  rejectText: {
    color: "#DC2626",
    fontSize: 14,
    fontWeight: "700",
  },
  disabledButton: {
    opacity: 0.5,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  helperText: {
    color: "#64748B",
    fontSize: 14,
    textAlign: "center",
    marginTop: 10,
  },
  errorText: {
    color: "#DC2626",
    fontSize: 14,
    textAlign: "center",
    marginBottom: 18,
  },
  retryButton: {
    backgroundColor: "#2563EB",
    borderRadius: 10,
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  retryText: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    flex: 1,
    paddingVertical: 60,
  },
  emptyIcon: {
    fontSize: 46,
    color: "#16A34A",
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0F172A",
  },
});
