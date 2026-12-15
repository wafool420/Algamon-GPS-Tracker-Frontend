import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  View,
  RefreshControl,
} from "react-native";
import { router, useFocusEffect } from "expo-router";

import { clearSession, getSession } from "../services/session";
import {
  getTrucks,
  getGPSFleet,
  getAvailableVehicles,
  getMyAssignment,
  getVehicleStatus,
  claimVehicle,
  type AvailableVehicle,
  type VehicleAssignment,
} from "../services/fleetApi";
import type { Truck } from "../services/fleetApi";
import BottomTabs from "../components/BottomTabs";
import { s } from "../components/FleetStyles";

export default function FleetScreen() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [manager, setManager] = useState(false);

  const [trucks, setTrucks] = useState<Truck[]>([]);
  const [mapped, setMapped] = useState(0);
  const [error, setError] = useState("");
  const [available, setAvailable] = useState<AvailableVehicle[]>([]);
  const [mine, setMine] = useState<VehicleAssignment | null>(null);
  const [inUse, setInUse] = useState(0);
  const [claiming, setClaiming] = useState(false);

  const load = useCallback(async () => {
    try {
      const session = await getSession();

      if (!session) {
        router.replace("/login");
        return;
      }

      setManager(session.role === "manager" || session.role === "admin");

      const [t, f, a, m, busy] = await Promise.all([
        getTrucks(),
        getGPSFleet(),
        getAvailableVehicles(),
        getMyAssignment(),
        getVehicleStatus(),
      ]);
      setAvailable(a);
      setMine(m);
      setInUse(busy.length);

      setTrucks(t);
      setMapped(f.count);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load fleet");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  function confirmClaim(t: AvailableVehicle) {
    Alert.alert(
      "Claim vehicle",
      `Use ${t.name || t.truck_id}? This vehicle will be assigned to you until you finish using it.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Claim vehicle",
          onPress: async () => {
            setClaiming(true);
            try {
              await claimVehicle(t.truck_id);
              await load();
              router.push({
                pathname: "/vehicle-details",
                params: { truck_id: t.truck_id },
              });
            } catch (e) {
              Alert.alert(
                "Unable to claim",
                e instanceof Error ? e.message : "Please try again",
              );
              await load();
            } finally {
              setClaiming(false);
            }
          },
        },
      ],
    );
  }

  function signOut() {
    Alert.alert("Sign out", "Sign out of GPS  Tracker?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign out",
        style: "destructive",
        onPress: async () => {
          await clearSession();
          router.replace("/login");
        },
      },
    ]);
  }

  const linked = trucks.filter((t) => t.gps_linked).length;

  const stats = [
    { label: "Total trucks", value: trucks.length },
    { label: "Available", value: available.length },
    { label: "In use", value: inUse },
  ];

  return (
    <View style={s.page}>
      {/* Header */}
      <View
        style={{
          backgroundColor: "#172033",
          paddingHorizontal: 20,
          paddingTop: 22,
          paddingBottom: 24,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Text
            style={{
              color: "#AFC4E8",
              fontSize: 13,
              fontWeight: "700",
            }}
          >
            ALGAMON TRACKER
          </Text>

          <Pressable onPress={signOut}>
            <Text
              style={{
                color: "#D6E2F7",
                fontWeight: "700",
              }}
            >
              Sign out
            </Text>
          </Pressable>
        </View>

        <Text
          style={{
            color: "white",
            fontSize: 29,
            fontWeight: "800",
            marginTop: 12,
          }}
        >
          {manager ? "Fleet overview" : "Welcome back"}
        </Text>

        <Text
          style={{
            color: "#B8C4D9",
            marginTop: 5,
          }}
        >
          Your fleet at a glance
        </Text>
      </View>

      {/* Main content */}
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
          />
        }
        contentContainerStyle={{
          padding: 16,
          paddingBottom: 24,
        }}
      >
        {!!error && <Text style={s.error}>{error}</Text>}

        {loading ? (
          <ActivityIndicator style={{ margin: 28 }} />
        ) : (
          <>
            {/* Fleet statistics */}
            <View
              style={{
                flexDirection: "row",
                gap: 10,
              }}
            >
              {stats.map((item) => (
                <View
                  key={item.label}
                  style={{
                    flex: 1,
                    backgroundColor: "white",
                    borderRadius: 15,
                    padding: 13,
                    borderWidth: 1,
                    borderColor: "#E5EAF2",
                  }}
                >
                  <Text
                    style={{
                      fontSize: 25,
                      fontWeight: "800",
                      color: "#172033",
                    }}
                  >
                    {item.value}
                  </Text>

                  <Text
                    style={{
                      fontSize: 11,
                      color: "#68758A",
                      marginTop: 5,
                    }}
                  >
                    {item.label}
                  </Text>
                </View>
              ))}
            </View>

            {/* Quick actions */}
            <Text
              style={{
                fontSize: 18,
                fontWeight: "800",
                color: "#172033",
                marginTop: 24,
                marginBottom: 12,
              }}
            >
              Quick actions
            </Text>

            <View
              style={{
                flexDirection: "row",
                gap: 10,
              }}
            >
              <Pressable
                onPress={() => router.push("/fleet-map")}
                style={{
                  flex: 1,
                  backgroundColor: "#2563EB",
                  borderRadius: 15,
                  padding: 18,
                }}
              >
                <Text
                  style={{
                    color: "white",
                    fontSize: 24,
                  }}
                >
                  ◎
                </Text>

                <Text
                  style={{
                    color: "white",
                    fontWeight: "800",
                    marginTop: 8,
                  }}
                >
                  Map
                </Text>
              </Pressable>

              <Pressable
                onPress={() => router.push(manager ? "/gps-devices" : "/fuel")}
                style={{
                  flex: 1,
                  backgroundColor: "#E8F0FF",
                  borderRadius: 15,
                  padding: 18,
                }}
              >
                <Text style={{ fontSize: 24 }}>{manager ? "⚙️" : "⛽"}</Text>

                <Text
                  style={{
                    color: "#172033",
                    fontWeight: "800",
                    marginTop: 8,
                  }}
                >
                  {manager ? "Manage GPS" : "Record fuel"}
                </Text>
              </Pressable>
            </View>

            {mine && !manager && (
              <View
                style={{
                  backgroundColor: "#EFF6FF",
                  borderColor: "#BFDBFE",
                  borderWidth: 1,
                  borderRadius: 16,
                  padding: 16,
                  marginTop: 24,
                }}
              >
                <Text
                  style={{ fontSize: 12, color: "#2563EB", fontWeight: "800" }}
                >
                  YOUR ACTIVE VEHICLE
                </Text>
                <Text
                  style={{
                    fontSize: 19,
                    fontWeight: "800",
                    color: "#172033",
                    marginTop: 6,
                  }}
                >
                  {mine.truck_name || mine.truck_id}
                </Text>
                <Text style={{ color: "#64748B", marginTop: 3 }}>
                  {mine.truck_id} · In use
                </Text>
                <Pressable
                  style={{
                    marginTop: 13,
                    backgroundColor: "#2563EB",
                    padding: 13,
                    borderRadius: 11,
                    alignItems: "center",
                  }}
                  onPress={() =>
                    router.push({
                      pathname: "/vehicle-details",
                      params: { truck_id: mine.truck_id },
                    })
                  }
                >
                  <Text style={{ color: "white", fontWeight: "800" }}>
                    View vehicle details →
                  </Text>
                </Pressable>
              </View>
            )}
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                marginTop: 24,
                marginBottom: 10,
              }}
            >
              <Text
                style={{ fontSize: 18, fontWeight: "800", color: "#172033" }}
              >
                {manager ? "Vehicles" : "Available Vehicles"}
              </Text>
              <Pressable onPress={() => router.push("/trucks")}>
                <Text style={s.link}>View all →</Text>
              </Pressable>
            </View>
            {(manager ? trucks.slice(0, 3) : available.slice(0, 3)).map((t) => (
              <View
                key={t.truck_id}
                style={{
                  backgroundColor: "white",
                  padding: 16,
                  borderRadius: 15,
                  marginBottom: 9,
                  borderWidth: 1,
                  borderColor: "#E5EAF2",
                }}
              >
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: "/vehicle-details",
                      params: { truck_id: t.truck_id },
                    })
                  }
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        fontWeight: "800",
                        color: "#172033",
                        fontSize: 15,
                      }}
                    >
                      {t.name || t.truck_id}
                    </Text>
                    <Text
                      style={{ color: "#68758A", marginTop: 4, fontSize: 12 }}
                    >
                      {t.truck_id} · {manager ? "View details" : "Available"}
                    </Text>
                  </View>
                  <Text style={{ color: "#2563EB", fontSize: 20 }}>›</Text>
                </Pressable>
                {!manager && !mine && (
                  <Pressable
                    disabled={claiming}
                    onPress={() => confirmClaim(t)}
                    style={{
                      backgroundColor: "#2563EB",
                      borderRadius: 10,
                      padding: 11,
                      alignItems: "center",
                      marginTop: 12,
                    }}
                  >
                    <Text style={{ color: "white", fontWeight: "800" }}>
                      Claim Vehicle
                    </Text>
                  </Pressable>
                )}
              </View>
            ))}
            {!manager && available.length === 0 && (
              <Text style={s.muted}>No vehicles are currently available.</Text>
            )}
            {manager && trucks.length === 0 && (
              <Text style={s.muted}>No trucks registered yet.</Text>
            )}
            {/* Manager actions */}
            {manager && (
              <View
                style={{
                  marginTop: 14,
                  gap: 10,
                }}
              >
                <Pressable
                  onPress={() => router.push("/gps-devices")}
                  style={s.button}
                >
                  <Text style={s.buttonText}>Manage GPS devices</Text>
                </Pressable>

                <Pressable
                  onPress={() => router.push("/manager")}
                  style={[
                    s.button,
                    {
                      backgroundColor: "#344156",
                      marginTop: 0,
                    },
                  ]}
                >
                  <Text style={s.buttonText}>Manage users</Text>
                </Pressable>
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* Bottom navigation */}
      <BottomTabs active="/fleet" />
    </View>
  );
}
