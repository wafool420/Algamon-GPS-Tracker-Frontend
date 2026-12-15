import React, { useCallback, useState } from "react";
import Svg, { Path, Line, Circle, Text as SvgText } from "react-native-svg";
import { getSession } from "../services/session";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import * as ImagePicker from "expo-image-picker";

import {
  API_BASE,
  addFuelWithReceipt,
  getFuelHistory,
  getMyAssignment,
  getTrucks,
  type FuelEntry,
  type Truck,
  type VehicleAssignment,
} from "../services/fleetApi";

import { s } from "../components/FleetStyles";

function FuelGauge({
  capacity,
  liters,
  onChange,
  disabled,
  onDrag,
}: {
  capacity: number;
  liters: string;
  onChange: (value: string) => void;
  disabled: boolean;
  onDrag: (dragging: boolean) => void;
}) {
  const [width, setWidth] = useState(0);
  const size = Math.min(width, 300);
  const value = Math.max(0, Math.min(capacity, Number(liters) || 0));
  const point = (fraction: number, radius: number) => {
    const angle = ((135 + 270 * fraction) * Math.PI) / 180;
    return {
      x: 150 + radius * Math.cos(angle),
      y: 125 + radius * Math.sin(angle),
    };
  };
  const arc = (fraction: number) => {
    const a = point(0, 108),
      b = point(fraction, 108);
    return `M ${a.x} ${a.y} A 108 108 0 ${fraction > 2 / 3 ? 1 : 0} 1 ${b.x} ${b.y}`;
  };
  const update = (x: number, y: number) => {
    if (!size || disabled) return;
    const dx = (x * 300) / size - 150,
      dy = (y * 300) / size - 125;
    if (Math.hypot(dx, dy) < 20) return;
    const angle = ((Math.atan2(dy, dx) * 180) / Math.PI - 135 + 360) % 360;
    const fraction = angle <= 270 ? angle / 270 : angle < 315 ? 1 : 0;
    onChange(
      String(Math.min(capacity, Math.round(fraction * capacity * 10) / 10)),
    );
  };
  const needle = point(value / capacity, 80);
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ alignItems: "center", marginVertical: 12 }}
    >
      {size > 0 && (
        <View
          style={{ width: size, height: (size * 220) / 300 }}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Fuel liters"
          accessibilityValue={{ min: 0, max: capacity, now: value }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) => {
            if (!disabled)
              onChange(
                String(
                  Math.max(
                    0,
                    Math.min(
                      capacity,
                      value +
                        (e.nativeEvent.actionName === "increment" ? 1 : -1),
                    ),
                  ),
                ),
              );
          }}
          onStartShouldSetResponder={() => !disabled}
          onMoveShouldSetResponder={() => !disabled}
          onResponderGrant={(e) => {
            onDrag(true);
            update(e.nativeEvent.locationX, e.nativeEvent.locationY);
          }}
          onResponderMove={(e) =>
            update(e.nativeEvent.locationX, e.nativeEvent.locationY)
          }
          onResponderRelease={() => onDrag(false)}
          onResponderTerminate={() => onDrag(false)}
          onResponderTerminationRequest={() => false}
        >
          <View pointerEvents="none">
            <Svg width={size} height={(size * 220) / 300} viewBox="0 0 300 220">
              <Path
                d={arc(1)}
                stroke="#E2E8F0"
                strokeWidth={12}
                strokeLinecap="round"
                fill="none"
              />
              {value > 0 && (
                <Path
                  d={arc(value / capacity)}
                  stroke="#2563EB"
                  strokeWidth={12}
                  strokeLinecap="round"
                  fill="none"
                />
              )}
              {Array.from({ length: 21 }, (_, i) => {
                const a = point(i / 20, 94),
                  b = point(i / 20, i % 4 === 0 ? 82 : 88);
                return (
                  <Line
                    key={i}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke="#64748B"
                    strokeWidth={i % 4 === 0 ? 2 : 1}
                  />
                );
              })}
              {Array.from({ length: 6 }, (_, i) => {
                const p = point(i / 5, 67);
                return (
                  <SvgText
                    key={i}
                    x={p.x}
                    y={p.y + 4}
                    fontSize={11}
                    fill="#475569"
                    textAnchor="middle"
                  >
                    {Number(((capacity * i) / 5).toFixed(1))}
                  </SvgText>
                );
              })}
              <Line
                x1={150}
                y1={125}
                x2={needle.x}
                y2={needle.y}
                stroke="#EF4444"
                strokeWidth={4}
                strokeLinecap="round"
              />
              <Circle cx={150} cy={125} r={7} fill="#EF4444" />
              <SvgText
                x={150}
                y={195}
                fontSize={28}
                fontWeight="bold"
                fill="#172033"
                textAnchor="middle"
              >
                {value.toFixed(1)} L
              </SvgText>
            </Svg>
          </View>
        </View>
      )}
      <Text style={s.muted}>Tap or drag the gauge to set liters</Text>
    </View>
  );
}

export default function FuelScreen() {
  const [receiptToken, setReceiptToken] = useState<string | null>(null);
  const [trucks, setTrucks] = useState<Truck[]>([]);
  const [mine, setMine] = useState<VehicleAssignment | null>(null);
  const [entries, setEntries] = useState<FuelEntry[]>([]);

  const [liters, setLiters] = useState("");
  const [draggingGauge, setDraggingGauge] = useState(false);
  const [cost, setCost] = useState("");

  const [receipt, setReceipt] = useState<ImagePicker.ImagePickerAsset | null>(
    null,
  );

  const [selectedEntry, setSelectedEntry] = useState<FuelEntry | null>(null);

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const [assignment, truckList, fuelEntries] = await Promise.all([
        getMyAssignment(),
        getTrucks(),
        getFuelHistory(),
      ]);

      setMine(assignment);
      setTrucks(truckList);
      setEntries(fuelEntries);
      setError("");
    } catch (e) {
      setMine(null);
      setError(e instanceof Error ? e.message : "Could not load fuel data");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();

      getSession().then((session) => {
        setReceiptToken(session?.token ?? null);
      });
    }, [refresh]),
  );

  async function chooseReceipt() {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 0.7,
      });

      if (!result.canceled && result.assets.length) {
        const selected = result.assets[0];

        if (selected.fileSize && selected.fileSize > 5 * 1024 * 1024) {
          Alert.alert(
            "Image too large",
            "Please choose a receipt smaller than 5 MB.",
          );
          return;
        }

        setReceipt(selected);
      }
    } catch (e) {
      Alert.alert(
        "Could not select photo",
        e instanceof Error ? e.message : "Please retry.",
      );
    }
  }

  async function submit() {
    if (busy) return;

    const l = Number(liters);
    const c = Number(cost);

    if (!mine) {
      Alert.alert("No active vehicle", "Claim a truck before recording fuel.");
      return;
    }

    if (
      liters.trim() === "" ||
      cost.trim() === "" ||
      !Number.isFinite(l) ||
      l <= 0 ||
      (capacity > 0 && l > capacity) ||
      !Number.isFinite(c) ||
      c < 0
    ) {
      Alert.alert(
        "Invalid entry",
        "Enter valid liters within the tank capacity and a valid cost.",
      );
      return;
    }

    if (!receipt) {
      Alert.alert(
        "Receipt required",
        "Please attach a fuel receipt photo before saving.",
      );
      return;
    }

    setBusy(true);

    try {
      const current = await getMyAssignment();

      if (!current || current.truck_id !== mine.truck_id) {
        setMine(current);

        Alert.alert(
          "Assignment changed",
          "You no longer have this truck assigned.",
        );
        return;
      }

      await addFuelWithReceipt(
        {
          truck_id: current.truck_id,
          liters: l,
          total_cost: c,
        },
        receipt,
      );

      setLiters("");
      setCost("");
      setReceipt(null);

      await refresh();

      Alert.alert("Saved", "Fuel entry and receipt saved successfully.");
    } catch (e) {
      Alert.alert(
        "Could not save",
        e instanceof Error ? e.message : "Please retry.",
      );

      await refresh();
    } finally {
      setBusy(false);
    }
  }

  function getReceiptUrl(url: string | null) {
    if (!url) return null;

    if (/^https?:\/\//i.test(url)) {
      return url;
    }

    return `${API_BASE}/${url.replace(/^\/+/, "")}`;
  }

  const selected = mine?.truck_id ?? "";

  const truck = trucks.find((t) => t.truck_id === selected);

  const rawCapacity = Number(truck?.tank_capacity_liters);
  const capacity =
    Number.isFinite(rawCapacity) && rawCapacity > 0 ? rawCapacity : 0;
  const pricePerLiter =
    Number(liters) > 0 &&
    cost.trim() !== "" &&
    Number.isFinite(Number(cost)) &&
    Number(cost) >= 0
      ? Number(cost) / Number(liters)
      : null;

  const history = entries.filter((e) => e.truck_id === selected);

  const selectedReceiptUrl = selectedEntry
    ? getReceiptUrl(selectedEntry.receipt_url)
    : null;

  return (
    <View style={s.page}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()}>
          <Text
            style={{
              color: "#B8C4D9",
              marginBottom: 8,
            }}
          >
            ‹ Back
          </Text>
        </Pressable>

        <Text style={s.title}>Fuel Log</Text>

        <Text style={s.subtitle}>Record fuel for your assigned truck</Text>
      </View>

      <ScrollView
        contentContainerStyle={s.content}
        keyboardShouldPersistTaps="handled"
        scrollEnabled={!draggingGauge}
      >
        <Pressable onPress={refresh}>
          <Text style={[s.link, { marginBottom: 12 }]}>↻ Refresh</Text>
        </Pressable>

        {loading && <ActivityIndicator />}

        {!!error && <Text style={s.error}>{error}</Text>}

        {!loading && !mine && (
          <View style={s.card}>
            <Text style={s.heading}>No vehicle assigned</Text>

            <Text style={[s.muted, { marginTop: 8 }]}>
              Claim a truck before recording fuel.
            </Text>

            <Pressable style={s.button} onPress={() => router.push("/trucks")}>
              <Text style={s.buttonText}>Browse trucks</Text>
            </Pressable>
          </View>
        )}

        {!loading && mine && (
          <>
            <View
              style={[
                s.card,
                {
                  backgroundColor: "#EFF6FF",
                  borderWidth: 1,
                  borderColor: "#BFDBFE",
                },
              ]}
            >
              <Text
                style={{
                  color: "#2563EB",
                  fontSize: 12,
                  fontWeight: "800",
                }}
              >
                YOUR CURRENT VEHICLE
              </Text>

              <Text style={[s.heading, { marginTop: 8 }]}>
                {truck?.name || mine.truck_name || mine.truck_id}
              </Text>

              <Text style={[s.muted, { marginTop: 5 }]}>
                {mine.truck_id} · Assigned to you
              </Text>

              {truck && (
                <Text style={[s.muted, { marginTop: 5 }]}>
                  Tank capacity: {truck.tank_capacity_liters} liters
                </Text>
              )}
            </View>

            <View style={s.card}>
              <Text style={s.heading}>Add gasoline / diesel</Text>

              {capacity > 0 && (
                <FuelGauge
                  capacity={capacity}
                  liters={liters}
                  onChange={setLiters}
                  disabled={busy}
                  onDrag={setDraggingGauge}
                />
              )}
              <Text style={s.label}>Liters added</Text>

              <TextInput
                style={s.input}
                keyboardType="decimal-pad"
                value={liters}
                onChangeText={setLiters}
                placeholder="e.g. 20"
                placeholderTextColor="#8A96A7"
              />

              <Text style={s.label}>Cost (₱)</Text>

              <TextInput
                style={s.input}
                keyboardType="decimal-pad"
                value={cost}
                onChangeText={setCost}
                placeholder="e.g. 1200"
                placeholderTextColor="#8A96A7"
              />

              <Text style={[s.muted, { marginTop: 8 }]}>
                Price per liter:{" "}
                {pricePerLiter === null ? "—" : `₱${pricePerLiter.toFixed(2)}`}
              </Text>

              <Text style={[s.label, { marginTop: 14 }]}>
                Fuel receipt (required)
              </Text>

              <Pressable
                onPress={chooseReceipt}
                style={[
                  s.pill,
                  {
                    marginTop: 8,
                    alignSelf: "flex-start",
                  },
                ]}
              >
                <Text style={s.link}>
                  {receipt
                    ? `✓ Change receipt: ${receipt.fileName || "photo"}`
                    : "📷 Add receipt photo"}
                </Text>
              </Pressable>

              {receipt && (
                <View style={{ marginTop: 12 }}>
                  <Image
                    source={{ uri: receipt.uri }}
                    resizeMode="contain"
                    style={{
                      width: "100%",
                      height: 180,
                      backgroundColor: "#F1F5F9",
                      borderRadius: 12,
                    }}
                  />

                  <Pressable
                    onPress={() => setReceipt(null)}
                    style={{ marginTop: 8 }}
                  >
                    <Text
                      style={{
                        color: "#DC2626",
                        fontWeight: "700",
                      }}
                    >
                      Remove receipt
                    </Text>
                  </Pressable>
                </View>
              )}

              <Pressable style={s.button} onPress={submit} disabled={busy}>
                <Text style={s.buttonText}>
                  {busy ? "Saving..." : "Save fuel entry"}
                </Text>
              </Pressable>

              <Text style={s.muted}>
                JPEG, PNG, or WebP image under 5 MB. A receipt is required for
                every entry.
              </Text>
            </View>

            <Text style={[s.heading, { marginBottom: 12 }]}>
              Fuel history ({history.length})
            </Text>

            {history.length === 0 && (
              <Text style={s.muted}>No fuel entries for this truck yet.</Text>
            )}

            {history.map((entry) => (
              <Pressable
                key={entry.id}
                style={s.card}
                onPress={() => setSelectedEntry(entry)}
              >
                <Text style={s.heading}>
                  {Number(entry.liters).toFixed(2)} L{" · "}₱
                  {Number(entry.total_cost).toFixed(2)}
                </Text>

                <Text style={s.muted}>
                  {new Date(entry.created_at).toLocaleString()}
                </Text>

                <Text style={s.muted}>Driver: {entry.driver}</Text>

                <Text
                  style={{
                    color: entry.receipt_url ? "#2563EB" : "#64748B",
                    fontWeight: "700",
                    marginTop: 8,
                  }}
                >
                  {entry.receipt_url
                    ? "📷 View receipt and details ›"
                    : "View details ›"}
                </Text>
              </Pressable>
            ))}
          </>
        )}
      </ScrollView>

      {/* FUEL HISTORY DETAILS MODAL */}
      <Modal
        visible={selectedEntry !== null}
        animationType="slide"
        onRequestClose={() => setSelectedEntry(null)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "#F8FAFC",
          }}
        >
          <View
            style={{
              backgroundColor: "#172033",
              paddingHorizontal: 20,
              paddingTop: 54,
              paddingBottom: 20,
            }}
          >
            <Pressable onPress={() => setSelectedEntry(null)}>
              <Text
                style={{
                  color: "#FFFFFF",
                  fontSize: 16,
                }}
              >
                ‹ Close
              </Text>
            </Pressable>

            <Text
              style={{
                color: "#FFFFFF",
                fontSize: 24,
                fontWeight: "800",
                marginTop: 14,
              }}
            >
              Fuel Record Details
            </Text>
          </View>

          {selectedEntry && (
            <ScrollView
              contentContainerStyle={{
                padding: 20,
                paddingBottom: 40,
              }}
            >
              <View style={s.card}>
                <Text style={s.label}>Truck ID</Text>
                <Text style={s.heading}>{selectedEntry.truck_id}</Text>

                <Text style={s.label}>Driver</Text>
                <Text style={s.heading}>{selectedEntry.driver}</Text>

                <Text style={s.label}>Date and time</Text>
                <Text style={s.muted}>
                  {new Date(selectedEntry.created_at).toLocaleString()}
                </Text>

                <Text style={s.label}>Fuel added</Text>
                <Text style={s.heading}>
                  {Number(selectedEntry.liters).toFixed(2)} liters
                </Text>

                <Text style={s.label}>Cost</Text>
                <Text style={s.heading}>
                  ₱{Number(selectedEntry.total_cost).toFixed(2)}
                </Text>
              </View>

              <View style={s.card}>
                <Text style={s.heading}>Receipt Photo</Text>

                {selectedReceiptUrl && receiptToken ? (
                  <Image
                    source={{
                      uri: selectedReceiptUrl,
                      headers: {
                        Authorization: `Token ${receiptToken}`,
                      },
                    }}
                    resizeMode="contain"
                    style={{
                      width: "100%",
                      height: 380,
                      backgroundColor: "#F1F5F9",
                      borderRadius: 12,
                      marginTop: 12,
                    }}
                    onError={(event) => {
                      Alert.alert(
                        "Receipt image failed",
                        event.nativeEvent.error,
                      );
                    }}
                  />
                ) : (
                  <Text style={[s.muted, { marginTop: 12 }]}>
                    No receipt attached to this record.
                  </Text>
                )}
              </View>
            </ScrollView>
          )}
        </View>
      </Modal>
    </View>
  );
}
