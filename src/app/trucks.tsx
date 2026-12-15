import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";

import {
  addTruck,
  getTrucks,
  getVehicleStatus,
  getMyAssignment,
  claimVehicle,
  getGPSFleet,
  type Truck,
  type VehicleAssignment,
  type FleetPosition,
} from "../services/fleetApi";

import { getSession } from "../services/session";
import { s } from "../components/FleetStyles";
import BottomTabs from "../components/BottomTabs";

// ==========================================
// TYPES
// ==========================================

type Tracker = FleetPosition & {
  device_id?: string;
  gps_linked?: boolean;
  connection_status?: "online" | "offline";
  last_seen_seconds?: number | null;
  last_heartbeat?: string | null;
  gps_status?: string;
};

// ==========================================
// HELPERS
// ==========================================

function lastSeen(seconds?: number | null) {
  if (seconds == null) return "No heartbeat received";

  if (seconds < 60) {
    return `Last seen ${seconds}s ago`;
  }

  if (seconds < 3600) {
    return `Last seen ${Math.floor(seconds / 60)}m ago`;
  }

  if (seconds < 86400) {
    return `Last seen ${Math.floor(seconds / 3600)}h ago`;
  }

  return `Last seen ${Math.floor(seconds / 86400)}d ago`;
}

// ==========================================
// MAIN SCREEN
// ==========================================

export default function TrucksScreen() {
  const [trucks, setTrucks] = useState<Truck[]>([]);
  const [active, setActive] = useState<VehicleAssignment[]>([]);
  const [mine, setMine] = useState<VehicleAssignment | null>(null);

  const [trackers, setTrackers] = useState<Record<string, Tracker>>({});

  const [manager, setManager] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showRegister, setShowRegister] = useState(false);

  const [error, setError] = useState("");
  const [trackerError, setTrackerError] = useState("");

  const [form, setForm] = useState({
    truck_id: "",
    name: "",
    plate_number: "",
    capacity: "",
    fuel: "",
  });

  const update = (key: keyof typeof form, value: string) => {
    setForm((old) => ({
      ...old,
      [key]: value,
    }));
  };

  // ==========================================
  // LOAD GPS TRACKERS
  // ==========================================

  const loadTrackers = useCallback(async () => {
    try {
      const result = await getGPSFleet();

      const items = (result.trucks ||
        result.fleet ||
        result.locations ||
        []) as Tracker[];

      const next: Record<string, Tracker> = {};

      for (const item of items) {
        next[item.truck_id] = item;
      }

      setTrackers(next);
      setTrackerError("");
    } catch (e) {
      setTrackerError(
        e instanceof Error ? e.message : "Unable to load tracker status",
      );
    }
  }, []);

  // ==========================================
  // REFRESH VEHICLES
  // ==========================================

  const refresh = useCallback(async () => {
    try {
      const session = await getSession();

      if (!session) {
        router.replace("/login");
        return;
      }

      setManager(session.role === "manager" || session.role === "admin");

      const [t, a, m] = await Promise.all([
        getTrucks(),
        getVehicleStatus(),
        getMyAssignment(),
      ]);

      setTrucks(t);
      setActive(a);
      setMine(m);
      setError("");

      await loadTrackers();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load vehicles");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [loadTrackers]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  useEffect(() => {
    const timer = setInterval(loadTrackers, 15000);

    return () => clearInterval(timer);
  }, [loadTrackers]);

  // ==========================================
  // NAVIGATION
  // ==========================================

  function openDetails(truckId: string) {
    router.push({
      pathname: "/vehicle-details",
      params: {
        truck_id: truckId,
      },
    });
  }

  // ==========================================
  // CLAIM VEHICLE
  // ==========================================

  function confirmClaim(t: Truck) {
    Alert.alert("Claim vehicle", `Claim ${t.name || t.truck_id}?`, [
      {
        text: "Cancel",
        style: "cancel",
      },
      {
        text: "Claim",
        onPress: async () => {
          setSaving(true);

          try {
            await claimVehicle(t.truck_id);
            await refresh();
            openDetails(t.truck_id);
          } catch (e) {
            Alert.alert(
              "Unable to claim",
              e instanceof Error ? e.message : "Try again",
            );

            await refresh();
          } finally {
            setSaving(false);
          }
        },
      },
    ]);
  }

  // ==========================================
  // REGISTER TRUCK
  // ==========================================

  async function submit() {
    const capacity = Number(form.capacity);
    const fuel = Number(form.fuel);

    if (
      !form.truck_id.trim() ||
      !Number.isFinite(capacity) ||
      capacity <= 0 ||
      (form.fuel.trim() !== "" &&
        (!Number.isFinite(fuel) || fuel < 0 || fuel > capacity))
    ) {
      Alert.alert(
        "Invalid details",
        "Enter a truck ID, positive tank capacity and valid fuel level.",
      );

      return;
    }

    setSaving(true);

    try {
      await addTruck({
        truck_id: form.truck_id.trim(),
        name: form.name.trim(),
        plate_number: form.plate_number.trim(),
        tank_capacity_liters: capacity,
        ...(form.fuel.trim()
          ? {
              estimated_fuel_liters: fuel,
            }
          : {}),
      });

      setForm({
        truck_id: "",
        name: "",
        plate_number: "",
        capacity: "",
        fuel: "",
      });

      setShowRegister(false);

      await refresh();

      Alert.alert("Saved", "Truck registered successfully.");
    } catch (e) {
      Alert.alert(
        "Could not save",
        e instanceof Error ? e.message : "Try again",
      );
    } finally {
      setSaving(false);
    }
  }

  // ==========================================
  // VEHICLE LIST
  // ==========================================

  const myTruck = mine
    ? trucks.find((t) => t.truck_id === mine.truck_id)
    : undefined;

  const otherTrucks = trucks.filter((t) => t.truck_id !== mine?.truck_id);

  // ==========================================
  // NESTED GPS TRACKER PANEL
  // ==========================================

  function renderTracker(t: Truck) {
    const tracker = trackers[t.truck_id];

    const linked = !!tracker || !!t.gps_linked;

    const online = tracker?.online === true;

    const title = !linked
      ? "Not linked"
      : !tracker
        ? "Unavailable"
        : online
          ? "Online"
          : "Offline";

    const color =
      !linked || !tracker ? "#64748B" : online ? "#15803D" : "#B91C1C";

    const background =
      !linked || !tracker ? "#E2E8F0" : online ? "#DCFCE7" : "#FEE2E2";

    return (
      <View
        style={{
          marginTop: 15,
          backgroundColor: "#F1F5F9",
          borderRadius: 12,
          padding: 13,
        }}
      >
        {/* Tracker heading */}
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              flex: 1,
            }}
          >
            <Text
              style={{
                fontSize: 18,
                marginRight: 8,
              }}
            >
              📡
            </Text>

            <Text
              style={{
                color: "#334155",
                fontWeight: "800",
                fontSize: 13,
              }}
            >
              GPS Tracker
            </Text>
          </View>

          {/* Connection badge */}
          <View
            style={{
              backgroundColor: background,
              paddingHorizontal: 11,
              paddingVertical: 6,
              borderRadius: 20,
            }}
          >
            <Text
              style={{
                color,
                fontSize: 12,
                fontWeight: "800",
              }}
            >
              {linked ? "● " : "○ "}
              {title}
            </Text>
          </View>
        </View>

        {/* Tracker details */}
        {linked && tracker ? (
          <>
            {!!tracker.device_id && (
              <Text
                numberOfLines={1}
                style={{
                  color: "#64748B",
                  fontSize: 11,
                  marginTop: 9,
                }}
              >
                {tracker.device_id}
              </Text>
            )}

            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                flexWrap: "wrap",
                marginTop: 8,
              }}
            >
              <Text
                style={{
                  color: "#64748B",
                  fontSize: 11,
                }}
              >
                ◷ {lastSeen(tracker.last_seen_seconds)}
              </Text>

              {online && tracker.gps_status === "waiting_for_gps_fix" && (
                <Text
                  style={{
                    color: "#B45309",
                    fontSize: 11,
                    marginLeft: 8,
                  }}
                >
                  · Awaiting GPS fix
                </Text>
              )}

              {online && tracker.gps_status === "gps_fixed" && (
                <Text
                  style={{
                    color: "#15803D",
                    fontSize: 11,
                    marginLeft: 8,
                  }}
                >
                  · GPS fixed
                </Text>
              )}
            </View>
          </>
        ) : (
          <Text
            style={{
              color: "#64748B",
              fontSize: 11,
              marginTop: 8,
            }}
          >
            {!linked
              ? "No GPS device assigned"
              : "Connection status unavailable"}
          </Text>
        )}
      </View>
    );
  }

  // ==========================================
  // TRUCK CARD
  // ==========================================

  function renderTruck(t: Truck, isMine = false) {
    const assignment = active.find((a) => a.truck_id === t.truck_id);

    const isInUse = !!assignment || isMine;

    const isAvailable = !isInUse;

    const availabilityLabel = isMine
      ? "Your vehicle"
      : isAvailable
        ? "Available"
        : "In use";

    const availabilityBg = isMine
      ? "#DBEAFE"
      : isAvailable
        ? "#DCFCE7"
        : "#FEF3C7";

    const availabilityColor = isMine
      ? "#1D4ED8"
      : isAvailable
        ? "#15803D"
        : "#B45309";

    return (
      <View
        key={t.truck_id}
        style={[
          s.card,
          {
            borderRadius: 16,
            borderWidth: isMine ? 2 : 1,
            borderColor: isMine ? "#93C5FD" : "#E5EAF2",
            backgroundColor: isMine ? "#EFF6FF" : "#FFFFFF",
            marginBottom: 12,
            padding: 16,
          },
        ]}
      >
        <Pressable onPress={() => openDetails(t.truck_id)}>
          {/* Truck header */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
            }}
          >
            <View
              style={{
                width: 43,
                height: 43,
                borderRadius: 12,
                backgroundColor: "#E8EEF8",
                justifyContent: "center",
                alignItems: "center",
                marginRight: 11,
              }}
            >
              <Text style={{ fontSize: 23 }}>🚚</Text>
            </View>

            <View
              style={{
                flex: 1,
                marginRight: 6,
              }}
            >
              <Text
                numberOfLines={2}
                style={{
                  fontSize: 16,
                  fontWeight: "800",
                  color: "#172033",
                }}
              >
                {t.name || t.truck_id}
              </Text>

              <Text
                style={{
                  fontSize: 12,
                  color: "#64748B",
                  marginTop: 3,
                }}
              >
                {t.truck_id}
              </Text>
            </View>

            {/* Availability badge */}
            <View
              style={{
                backgroundColor: availabilityBg,
                borderRadius: 20,
                paddingHorizontal: 10,
                paddingVertical: 6,
              }}
            >
              <Text
                style={{
                  color: availabilityColor,
                  fontSize: 11,
                  fontWeight: "800",
                }}
              >
                {availabilityLabel}
              </Text>
            </View>
          </View>

          {/* Vehicle information */}
          {!!t.plate_number && (
            <Text
              style={{
                color: "#64748B",
                fontSize: 12,
                marginTop: 12,
              }}
            >
              {t.plate_number}
            </Text>
          )}

          {isMine && (
            <Text
              style={{
                color: "#2563EB",
                fontSize: 12,
                marginTop: 8,
              }}
            >
              Currently assigned to you
            </Text>
          )}

          {!isMine && assignment && manager && (
            <Text
              style={{
                color: "#64748B",
                fontSize: 12,
                marginTop: 8,
              }}
            >
              Assigned to {assignment.employee}
            </Text>
          )}

          {!isMine && isInUse && !manager && (
            <Text
              style={{
                color: "#64748B",
                fontSize: 12,
                marginTop: 8,
              }}
            >
              Currently in use
            </Text>
          )}

          {/* GPS nested inside truck */}
          {renderTracker(t)}

          {/* Details navigation */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              marginTop: 15,
            }}
          >
            <Text
              style={{
                color: "#2563EB",
                fontWeight: "800",
                fontSize: 13,
              }}
            >
              View truck details
            </Text>

            <Text
              style={{
                color: "#2563EB",
                fontSize: 20,
              }}
            >
              ›
            </Text>
          </View>
        </Pressable>

        {/* Driver claim button */}
        {!manager && isAvailable && !mine && (
          <Pressable
            disabled={saving}
            onPress={() => confirmClaim(t)}
            style={{
              backgroundColor: "#2563EB",
              borderRadius: 11,
              padding: 12,
              alignItems: "center",
              marginTop: 14,
              opacity: saving ? 0.6 : 1,
            }}
          >
            <Text
              style={{
                color: "#FFFFFF",
                fontWeight: "800",
              }}
            >
              Claim Vehicle
            </Text>
          </Pressable>
        )}

        {/* Assigned driver's button */}
        {isMine && (
          <Pressable
            onPress={() => openDetails(t.truck_id)}
            style={{
              backgroundColor: "#2563EB",
              borderRadius: 11,
              padding: 13,
              alignItems: "center",
              marginTop: 14,
            }}
          >
            <Text
              style={{
                color: "#FFFFFF",
                fontWeight: "800",
              }}
            >
              Manage My Vehicle →
            </Text>
          </Pressable>
        )}
      </View>
    );
  }

  // ==========================================
  // SCREEN
  // ==========================================

  return (
    <View style={s.page}>
      {/* Header */}
      <View style={s.header}>
        <Text style={s.title}>Trucks</Text>

        <Text style={s.subtitle}>
          Vehicle availability and GPS connection status
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={s.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              refresh();
            }}
          />
        }
      >
        {loading && <ActivityIndicator />}

        {!!error && <Text style={s.error}>{error}</Text>}

        {!!trackerError && (
          <Text style={[s.muted, { marginBottom: 12 }]}>
            GPS status: {trackerError}
          </Text>
        )}

        {!loading && (
          <>
            {/* Driver's current vehicle */}
            {mine && (
              <View
                style={{
                  marginBottom: 20,
                }}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "800",
                    color: "#2563EB",
                    letterSpacing: 1,
                    marginBottom: 10,
                  }}
                >
                  YOUR CURRENT VEHICLE
                </Text>

                {myTruck ? (
                  renderTruck(myTruck, true)
                ) : (
                  <Pressable
                    onPress={() => openDetails(mine.truck_id)}
                    style={[
                      s.card,
                      {
                        backgroundColor: "#EFF6FF",
                        borderColor: "#93C5FD",
                        borderWidth: 2,
                        borderRadius: 16,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 17,
                        fontWeight: "800",
                        color: "#172033",
                      }}
                    >
                      {mine.truck_name || mine.truck_id}
                    </Text>

                    <Text style={[s.muted, { marginTop: 5 }]}>
                      {mine.truck_id} · Currently assigned to you
                    </Text>

                    <Text style={[s.link, { marginTop: 12 }]}>
                      View details →
                    </Text>
                  </Pressable>
                )}
              </View>
            )}

            {/* All / Other Trucks heading */}
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 12,
              }}
            >
              <Text
                style={{
                  fontSize: 18,
                  fontWeight: "800",
                  color: "#172033",
                }}
              >
                {mine ? "Other Trucks" : "All Trucks"}
              </Text>

              <Text
                style={{
                  fontSize: 13,
                  fontWeight: "700",
                  color: "#64748B",
                }}
              >
                {otherTrucks.length}{" "}
                {otherTrucks.length === 1 ? "vehicle" : "vehicles"}
              </Text>
            </View>

            {otherTrucks.length === 0 && (
              <Text style={s.muted}>
                {trucks.length === 0
                  ? "No trucks registered yet."
                  : "No other trucks to display."}
              </Text>
            )}

            {/* Truck cards */}
            {otherTrucks.map((t) => renderTruck(t))}

            {/* Manager actions */}
            {manager && (
              <>
                <Pressable
                  style={s.button}
                  onPress={() => router.push("/gps-devices")}
                >
                  <Text style={s.buttonText}>Manage GPS devices</Text>
                </Pressable>

                <Pressable
                  style={[s.button, { marginTop: 12 }]}
                  onPress={() => setShowRegister(true)}
                >
                  <Text style={s.buttonText}>+ Register a Truck</Text>
                </Pressable>
              </>
            )}
          </>
        )}
      </ScrollView>

      {/* =====================================
          REGISTER TRUCK MODAL
         ===================================== */}

      <Modal
        visible={showRegister && manager}
        animationType="slide"
        onRequestClose={() => {
          if (!saving) {
            setShowRegister(false);
          }
        }}
      >
        <View style={s.page}>
          <View style={s.header}>
            <Text style={s.title}>Register a Truck</Text>

            <Text style={s.subtitle}>Add a vehicle to your fleet</Text>
          </View>

          <ScrollView
            contentContainerStyle={s.content}
            keyboardShouldPersistTaps="handled"
          >
            <View style={s.card}>
              <Text style={s.muted}>
                Manager access · initial fuel is optional
              </Text>

              {(
                [
                  ["truck_id", "Truck ID"],
                  ["name", "Truck name"],
                  ["plate_number", "Plate number"],
                  ["capacity", "Tank capacity (liters)"],
                  ["fuel", "Current fuel (liters, optional)"],
                ] as [keyof typeof form, string][]
              ).map(([key, label]) => (
                <View key={key}>
                  <Text style={s.label}>{label}</Text>

                  <TextInput
                    style={s.input}
                    value={form[key]}
                    onChangeText={(value) => update(key, value)}
                    keyboardType={
                      ["capacity", "fuel"].includes(key)
                        ? "decimal-pad"
                        : "default"
                    }
                    placeholder={label}
                    placeholderTextColor={"#8A96A7"}
                  />
                </View>
              ))}

              <Pressable
                style={[
                  s.button,
                  {
                    opacity: saving ? 0.6 : 1,
                  },
                ]}
                disabled={saving}
                onPress={submit}
              >
                <Text style={s.buttonText}>
                  {saving ? "Saving..." : "Register truck"}
                </Text>
              </Pressable>

              <Pressable
                disabled={saving}
                onPress={() => setShowRegister(false)}
                style={{
                  padding: 16,
                  alignItems: "center",
                }}
              >
                <Text
                  style={{
                    color: "#64748B",
                    fontWeight: "700",
                  }}
                >
                  Cancel
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </Modal>

      <BottomTabs active="/trucks" />
    </View>
  );
}
