import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { router } from "expo-router";
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
} from "expo-camera";
import * as Clipboard from "expo-clipboard";
import { getSession } from "../services/session";
import {
  getGPSDevices,
  approveGPSPairing,
  getGPSPairingStatus,
  type GPSPairingResponse,
  openGPSPortal,
  getGPSPortalStatus,
  type PortalCommand,
  getTrucks,
  linkGPSDevice,
  registerGPSDevice,
  unlinkGPSDevice,
  type GPSDevice,
  type Truck,
} from "../services/fleetApi";
import { s } from "../components/FleetStyles";

export default function GPSDevicesScreen() {
  const [devices, setDevices] = useState<GPSDevice[]>([]);
  const [trucks, setTrucks] = useState<Truck[]>([]);
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [newKey, setNewKey] = useState("");
  const [newDeviceId, setNewDeviceId] = useState("");

  const [pairingCode, setPairingCode] = useState("");
  const [pairing, setPairing] = useState<GPSPairingResponse | null>(null);
  const [pairingBusy, setPairingBusy] = useState(false);
  const [pairingError, setPairingError] = useState("");
  const [manual, setManual] = useState(false);
  const pairingLock = useRef(false);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [scannerOpen, setScannerOpen] = useState(false);
  const scanLock = useRef(true);

  async function openScanner() {
    if (
      pairingLock.current ||
      pairingBusy ||
      busy ||
      pairing?.status === "approved"
    )
      return;
    try {
      const permission = cameraPermission?.granted
        ? cameraPermission
        : await requestCameraPermission();
      if (!permission.granted) {
        Alert.alert(
          "Camera permission needed",
          "Allow camera access in phone settings, or enter the pairing code manually.",
        );
        return;
      }
      Keyboard.dismiss();
      setPairingError("");
      scanLock.current = false;
      setScannerOpen(true);
    } catch {
      Alert.alert(
        "Camera unavailable",
        "Enter the pairing code manually instead.",
      );
    }
  }

  function closeScanner() {
    scanLock.current = true;
    setScannerOpen(false);
  }

  function handleScan({ data }: BarcodeScanningResult) {
    if (scanLock.current || pairingLock.current) return;
    const code = data.trim().replace(/-/g, "").toUpperCase();
    closeScanner();
    if (!/^[0-9A-F]{32}$/.test(code)) {
      setPairingError(
        "Invalid GPS pairing QR. Scan the factory sticker or enter the code manually.",
      );
      return;
    }
    void pairDevice(code);
  }

  const [portalDevice, setPortalDevice] = useState<string | null>(null);
  const [portal, setPortal] = useState<PortalCommand | null>(null);
  const [portalError, setPortalError] = useState("");
  const [portalBusy, setPortalBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const requestGeneration = useRef(0);
  const posting = useRef(false);
  const polling = useRef(false);

  const closePortal = () => {
    requestGeneration.current++;
    setPortalDevice(null);
    setPortal(null);
    setPortalError("");
    setPortalBusy(false);
  };

  async function showPortal(deviceId: string) {
    if (posting.current) return;
    const generation = ++requestGeneration.current;
    setPortalDevice(deviceId);
    setPortal(null);
    setPortalError("");
    setPortalBusy(true);
    try {
      const result = await getGPSPortalStatus(deviceId);
      if (generation === requestGeneration.current) setPortal(result.command);
    } catch (e) {
      if (generation === requestGeneration.current)
        setPortalError(
          e instanceof Error ? e.message : "Could not check portal status.",
        );
    } finally {
      if (generation === requestGeneration.current) setPortalBusy(false);
    }
  }

  async function requestPortal() {
    if (!portalDevice || posting.current || portalBusy) return;
    posting.current = true;
    const generation = ++requestGeneration.current;
    setPortalBusy(true);
    setPortalError("");
    try {
      const result = await openGPSPortal(portalDevice);
      if (generation === requestGeneration.current) {
        setPortal(result.command);
        if (!result.command)
          setPortalError("No command returned. Check status before retrying.");
      }
    } catch (e) {
      if (generation === requestGeneration.current)
        setPortalError(
          (e instanceof Error ? e.message : "Request failed") +
            " Check status before retrying.",
        );
    } finally {
      posting.current = false;
      if (generation === requestGeneration.current) setPortalBusy(false);
    }
  }

  const commandId = portal?.command_id;
  const commandStatus = portal?.status;
  useEffect(() => {
    if (
      !portalDevice ||
      commandId === undefined ||
      (commandStatus !== "pending" && commandStatus !== "delivered")
    )
      return;
    const generation = requestGeneration.current;
    let cancelled = false;
    const timer = setInterval(async () => {
      if (polling.current || posting.current) return;
      polling.current = true;
      try {
        const result = await getGPSPortalStatus(portalDevice, commandId);
        if (!cancelled && generation === requestGeneration.current) {
          if (result.command?.command_id === commandId) {
            setPortal(result.command);
            setPortalError("");
          } else
            setPortalError(
              "Command status unavailable. Refresh to check again.",
            );
        }
      } catch (e) {
        if (!cancelled && generation === requestGeneration.current)
          setPortalError(
            e instanceof Error ? e.message : "Status check failed.",
          );
      } finally {
        polling.current = false;
      }
    }, 2500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [portalDevice, commandId, commandStatus]);

  useEffect(() => {
    if (!portalDevice) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [portalDevice]);

  useEffect(
    () => () => {
      requestGeneration.current++;
    },
    [],
  );

  const openedAt = portal?.opened_at ? Date.parse(portal.opened_at) : NaN;
  const remaining =
    portal?.status === "opened" && Number.isFinite(openedAt)
      ? Math.max(0, Math.ceil((openedAt + portal.duration * 1000 - now) / 1000))
      : 0;
  const waiting = commandStatus === "pending" || commandStatus === "delivered";
  const portalOpen = commandStatus === "opened" && remaining > 0;

  const load = useCallback(async () => {
    try {
      const session = await getSession();

      if (!session) {
        router.replace("/login");
        return;
      }

      if (session.role !== "manager" && session.role !== "admin") {
        router.replace("/fleet");
        return;
      }

      const [d, t] = await Promise.all([getGPSDevices(), getTrucks()]);

      setDevices(d.devices || []);
      setTrucks(t);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load devices");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function pairDevice(rawCode = pairingCode) {
    if (pairingLock.current || pairing?.status === "approved" || busy) return;
    const code = rawCode.trim().replace(/-/g, "").toUpperCase();
    if (!/^[0-9A-F]{32}$/.test(code)) {
      setPairingError(
        "Enter the 32-character pairing code printed on the tracker.",
      );
      return;
    }
    pairingLock.current = true;
    setPairingBusy(true);
    setPairingError("");
    try {
      const result = await approveGPSPairing(code);
      setPairing(result);
      setPairingCode("");
      Keyboard.dismiss();
      await load();
    } catch (e) {
      setPairingError(
        e instanceof Error ? e.message : "Pairing approval failed.",
      );
    } finally {
      pairingLock.current = false;
      setPairingBusy(false);
    }
  }

  const pairingId = pairing?.device_id;
  const pairingStatus = pairing?.status;
  useEffect(() => {
    if (!pairingId || pairingStatus !== "approved") return;
    let cancelled = false;
    let running = false;
    const refresh = async () => {
      if (cancelled || running) return;
      running = true;
      try {
        const result = await getGPSPairingStatus(pairingId);
        if (cancelled) return;
        setPairing(result);
        setPairingError("");
        // Refresh while awaiting confirmation: the issued device can be linked.
        await load();
      } catch (e) {
        if (!cancelled)
          setPairingError(
            e instanceof Error ? e.message : "Status check failed; retrying.",
          );
      } finally {
        running = false;
      }
    };
    void refresh();
    const timer = setInterval(refresh, 3000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [pairingId, pairingStatus, load]);

  async function act(fn: () => Promise<unknown>, success: string) {
    setBusy(true);

    try {
      await fn();
      await load();
      Alert.alert("Success", success);
    } catch (e) {
      Alert.alert("Error", e instanceof Error ? e.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }

  async function register() {
    if (!id.trim()) {
      return Alert.alert("Missing Device ID", "Enter a Device ID first.");
    }

    setBusy(true);

    try {
      const deviceId = id.trim().toUpperCase();
      const r = await registerGPSDevice(deviceId);

      Keyboard.dismiss();
      setId("");
      setNewDeviceId(deviceId);
      setNewKey(r.device_key);

      await load();
    } catch (e) {
      Alert.alert(
        "Error",
        e instanceof Error ? e.message : "Registration failed",
      );
    } finally {
      setBusy(false);
    }
  }

  async function copyDeviceKey() {
    try {
      // Copy ONLY the key, without the Device ID or labels.
      await Clipboard.setStringAsync(newKey);

      Alert.alert(
        "Device Key Copied",
        "Only the Device Key was copied. Paste it into your ESP32 setup portal.",
      );
    } catch {
      Alert.alert("Copy Failed", "Unable to copy the Device Key.");
    }
  }

  return (
    <View style={s.page}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()}>
          <Text style={{ color: "#B8C4D9" }}>‹ Back</Text>
        </Pressable>

        <Text style={s.title}>GPS devices</Text>
        <Text style={s.subtitle}>
          Manager-only registration, linking and configuration
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={s.content}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable onPress={load}>
          <Text style={s.link}>↻ Refresh</Text>
        </Pressable>

        {loading && <ActivityIndicator />}

        {!!error && <Text style={s.error}>{error}</Text>}

        <View style={s.card}>
          <Text style={s.heading}>Pair new GPS tracker</Text>
          <Text style={s.muted}>
            Power on the tracker and scan its factory QR sticker. Keep mobile
            internet connected; no hotspot connection is needed.
          </Text>
          <Pressable
            disabled={pairingBusy || pairingStatus === "approved" || busy}
            style={[
              s.button,
              (pairingBusy || pairingStatus === "approved" || busy) && {
                opacity: 0.5,
              },
            ]}
            onPress={() => void openScanner()}
          >
            <Text style={s.buttonText}>Scan QR Code</Text>
          </Pressable>
          <Text style={s.label}>Or enter pairing code manually</Text>
          <TextInput
            style={s.input}
            value={pairingCode}
            onChangeText={setPairingCode}
            placeholder="Enter pairing code"
            autoCapitalize="characters"
            autoCorrect={false}
            secureTextEntry
            editable={!pairingBusy}
            maxLength={80}
          />
          <Pressable
            disabled={pairingBusy || pairingStatus === "approved" || busy}
            style={[
              s.button,
              (pairingBusy || pairingStatus === "approved" || busy) && {
                opacity: 0.5,
              },
            ]}
            onPress={() => void pairDevice()}
          >
            <Text style={s.buttonText}>
              {pairingBusy ? "Approving..." : "Pair GPS Tracker"}
            </Text>
          </Pressable>
          {!!pairingError && <Text style={s.error}>{pairingError}</Text>}
          {pairing && (
            <>
              <Text style={s.label}>{pairing.device_id}</Text>
              <Text style={s.muted}>
                {pairing.status === "confirmed"
                  ? "Paired — tracker authenticated with its new key. Link it to a vehicle below."
                  : pairing.status === "approved"
                    ? "Approved — waiting for tracker to install and authenticate with its key. Keep it powered on."
                    : pairing.status === "registered"
                      ? "Registration exists, but installation is not confirmed. Check the tracker; enter the code again to retry if permitted."
                      : "Approval no longer active. Enter the pairing code again to retry."}
              </Text>
              {pairing.status === "approved" && <ActivityIndicator />}
              {pairing.last_poll_at && (
                <Text style={s.muted}>
                  Last pairing request:{" "}
                  {new Date(pairing.last_poll_at).toLocaleString()}
                </Text>
              )}
              <Pressable
                disabled={pairingBusy}
                onPress={() => {
                  setPairing(null);
                  setPairingError("");
                }}
              >
                <Text style={s.link}>
                  Dismiss status (does not cancel approval)
                </Text>
              </Pressable>
            </>
          )}
          <Pressable onPress={() => setManual((v) => !v)}>
            <Text style={s.link}>
              {manual
                ? "Hide manual registration"
                : "Manual registration (fallback)"}
            </Text>
          </Pressable>
        </View>

        {manual && (
          <View style={s.card}>
            <Text style={s.heading}>Register new device manually</Text>

            <Text style={s.label}>Device ID</Text>

            <TextInput
              style={s.input}
              value={id}
              onChangeText={setId}
              placeholder="ALG-GPS-XXXXXXXXXXXX"
              autoCapitalize="characters"
              autoCorrect={false}
            />

            <Pressable
              disabled={busy}
              style={[s.button, busy && { opacity: 0.5 }]}
              onPress={register}
            >
              <Text style={s.buttonText}>
                {busy ? "Registering..." : "Register device"}
              </Text>
            </Pressable>

            <Text style={s.muted}>
              Save the generated Device Key securely. Never put it in frontend
              source code.
            </Text>
          </View>
        )}

        {devices.map((d) => {
          const linked = d.linked_truck_id || d.truck_id;

          return (
            <View key={d.device_id} style={s.card}>
              <Text style={s.heading}>{d.device_id}</Text>

              <Text style={s.muted}>Linked truck: {linked || "None"}</Text>

              <Text style={s.muted}>
                Connection:{" "}
                {d.online === true
                  ? "Online"
                  : d.online === false
                    ? "Offline"
                    : "Unknown"}
              </Text>
              <Pressable
                disabled={busy || d.is_active === false}
                style={[
                  s.button,
                  { backgroundColor: "#087F75" },
                  (busy || d.is_active === false) && { opacity: 0.5 },
                ]}
                onPress={() => showPortal(d.device_id)}
              >
                <Text style={s.buttonText}>Open configuration portal</Text>
              </Pressable>

              <Text style={s.label}>Select a truck</Text>

              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {trucks.map((t) => (
                  <Pressable
                    key={t.truck_id}
                    onPress={() =>
                      setSelected((p) => ({
                        ...p,
                        [d.device_id]: t.truck_id,
                      }))
                    }
                    style={[
                      s.pill,
                      selected[d.device_id] === t.truck_id && s.pillActive,
                    ]}
                  >
                    <Text
                      style={{
                        color:
                          selected[d.device_id] === t.truck_id
                            ? "white"
                            : "#172033",
                      }}
                    >
                      {t.name || t.truck_id} ({t.truck_id})
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <Pressable
                disabled={busy || !selected[d.device_id]}
                style={[
                  s.button,
                  (busy || !selected[d.device_id]) && {
                    opacity: 0.5,
                  },
                ]}
                onPress={() =>
                  act(
                    () => linkGPSDevice(d.device_id, selected[d.device_id]),
                    "Device linked to truck.",
                  )
                }
              >
                <Text style={s.buttonText}>Link selected truck</Text>
              </Pressable>

              {!!linked && (
                <Pressable
                  disabled={busy}
                  style={[s.button, { backgroundColor: "#B91C1C" }]}
                  onPress={() =>
                    Alert.alert("Unlink GPS device", `Unlink ${d.device_id}?`, [
                      {
                        text: "Cancel",
                        style: "cancel",
                      },
                      {
                        text: "Unlink",
                        style: "destructive",
                        onPress: () =>
                          act(
                            () => unlinkGPSDevice(d.device_id),
                            "Device unlinked.",
                          ),
                      },
                    ])
                  }
                >
                  <Text style={s.buttonText}>Unlink device</Text>
                </Pressable>
              )}
            </View>
          );
        })}

        {!loading && devices.length === 0 && (
          <Text style={s.muted}>No registered GPS devices yet.</Text>
        )}
      </ScrollView>

      <Modal
        visible={scannerOpen}
        animationType="slide"
        onRequestClose={closeScanner}
      >
        <View style={{ flex: 1, backgroundColor: "#172033", paddingTop: 48 }}>
          <Text
            style={{
              color: "white",
              fontSize: 24,
              fontWeight: "700",
              textAlign: "center",
              margin: 16,
            }}
          >
            Scan GPS pairing QR
          </Text>
          <Text style={{ color: "#B8C4D9", textAlign: "center", margin: 12 }}>
            Point your camera at the factory sticker.
          </Text>
          {scannerOpen && cameraPermission?.granted && (
            <View
              style={{
                flex: 1,
                margin: 20,
                borderRadius: 20,
                overflow: "hidden",
              }}
            >
              <CameraView
                style={{ flex: 1 }}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                onBarcodeScanned={handleScan}
                onMountError={() => {
                  closeScanner();
                  setPairingError(
                    "Camera could not start. Enter the code manually.",
                  );
                }}
              />
              <View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  left: 0,
                  right: 0,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <View
                  style={{
                    width: 220,
                    height: 220,
                    borderWidth: 3,
                    borderColor: "white",
                    borderRadius: 20,
                  }}
                />
              </View>
            </View>
          )}
          <Pressable
            style={[s.button, { margin: 20, backgroundColor: "#526176" }]}
            onPress={closeScanner}
          >
            <Text style={s.buttonText}>Cancel</Text>
          </Pressable>
        </View>
      </Modal>

      <Modal
        visible={portalDevice !== null}
        transparent
        animationType="fade"
        onRequestClose={closePortal}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "#0C1728BB",
            justifyContent: "center",
            padding: 22,
          }}
        >
          <View
            style={{
              backgroundColor: "white",
              borderRadius: 22,
              padding: 22,
              maxHeight: "85%",
            }}
          >
            <ScrollView>
              <Text style={s.heading}>Remote configuration portal</Text>
              <Text style={s.muted}>{portalDevice}</Text>
              <Text style={s.label}>Command status</Text>
              <Text style={s.muted}>
                {portalBusy
                  ? "Checking / sending..."
                  : portalOpen
                    ? "Opened"
                    : commandStatus === "opened"
                      ? "Reported opened — access window elapsed or unknown"
                      : commandStatus || "No command"}
              </Text>
              {waiting && (
                <Text style={s.muted}>
                  Waiting for device acknowledgement. Keep the tracker powered
                  and connected to mobile data.
                </Text>
              )}
              {!!portalError && <Text style={s.error}>{portalError}</Text>}
              {portalBusy && <ActivityIndicator />}
              {portalOpen && (
                <>
                  <Text style={s.label}>
                    Maximum estimated time remaining: {remaining}s
                  </Text>
                  <Text style={s.muted}>
                    Connect to the tracker Wi-Fi in your phone settings, then
                    open the address in your browser. The tracker may close the
                    portal earlier if no client connects, it is inactive, or all
                    clients disconnect.
                  </Text>
                  <Text style={s.label}>Wi-Fi network</Text>
                  <Text selectable>
                    GPS-SETUP-{portalDevice?.slice(-6)}-{portal?.command_id}
                  </Text>
                  <Text style={s.label}>Wi-Fi password</Text>
                  <Text selectable>
                    {portal?.portal_password || "Not returned by server"}
                  </Text>
                  {!!portal?.portal_password && (
                    <Pressable
                      style={s.button}
                      onPress={async () => {
                        try {
                          await Clipboard.setStringAsync(
                            portal.portal_password!,
                          );
                          Alert.alert("Copied", "Wi-Fi password copied.");
                        } catch {
                          Alert.alert(
                            "Copy failed",
                            "Select the password to copy it manually.",
                          );
                        }
                      }}
                    >
                      <Text style={s.buttonText}>Copy Wi-Fi password</Text>
                    </Pressable>
                  )}
                  <Text style={s.label}>Portal address</Text>
                  <Text selectable>http://192.168.4.1/</Text>
                </>
              )}
              {!waiting && !portalOpen && !portalError && (
                <Pressable
                  disabled={portalBusy}
                  style={[s.button, portalBusy && { opacity: 0.5 }]}
                  onPress={() =>
                    Alert.alert(
                      "Open remote portal?",
                      "This sends a configuration command to the tracker.",
                      [
                        { text: "Cancel", style: "cancel" },
                        { text: "Send command", onPress: requestPortal },
                      ],
                    )
                  }
                >
                  <Text style={s.buttonText}>Ping GPS — Open portal</Text>
                </Pressable>
              )}
              <Pressable
                disabled={portalBusy}
                style={[
                  s.button,
                  { backgroundColor: "#526176" },
                  portalBusy && { opacity: 0.5 },
                ]}
                onPress={() => portalDevice && showPortal(portalDevice)}
              >
                <Text style={s.buttonText}>Refresh command status</Text>
              </Pressable>
              <Pressable
                style={[s.button, { backgroundColor: "#E9EFF8" }]}
                onPress={closePortal}
              >
                <Text style={[s.buttonText, { color: "#172033" }]}>Close</Text>
              </Pressable>
              <Text style={s.muted}>
                Closing this screen does not cancel a command or close the
                tracker hotspot.
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={!!newKey}
        transparent
        animationType="fade"
        onRequestClose={() => setNewKey("")}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "#0C1728BB",
            justifyContent: "center",
            padding: 22,
          }}
        >
          <View
            style={{
              backgroundColor: "white",
              borderRadius: 22,
              padding: 22,
              maxHeight: "85%",
            }}
          >
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text
                style={{
                  fontSize: 25,
                  fontWeight: "800",
                  color: "#172033",
                }}
              >
                GPS tracker registered!
              </Text>

              <Text
                style={{
                  color: "#526176",
                  marginTop: 12,
                  lineHeight: 22,
                }}
              >
                Turn on your GPS tracker and connect your phone to its Wi-Fi
                setup network. Open the setup portal and paste the Device Key
                below. Saving the device key closes the portal and restarts the
                tracker.
              </Text>

              <Text
                style={{
                  color: "#526176",
                  marginTop: 10,
                }}
              >
                Wi-Fi: GPS-SETUP-XXXXXX or GPS-RECOVERY-XXXXXX. Use the
                device-specific password on its enclosure.
              </Text>

              <Text style={s.label}>Device ID</Text>

              <Text
                selectable
                style={{
                  padding: 12,
                  backgroundColor: "#F4F7FB",
                  borderRadius: 10,
                  color: "#172033",
                }}
              >
                {newDeviceId}
              </Text>

              <Text style={s.label}>Device Key</Text>

              <Text
                selectable
                style={{
                  padding: 12,
                  backgroundColor: "#F4F7FB",
                  borderRadius: 10,
                  color: "#172033",
                  lineHeight: 23,
                }}
              >
                {newKey}
              </Text>

              <Pressable onPress={copyDeviceKey} style={s.button}>
                <Text style={s.buttonText}>Copy Device Key</Text>
              </Pressable>

              <Text
                style={{
                  color: "#9A3412",
                  fontSize: 12,
                  marginTop: 14,
                  lineHeight: 18,
                }}
              >
                Keep this key private. It may not be shown again. Do not share
                screenshots containing it.
              </Text>

              <Pressable
                onPress={() => {
                  setNewKey("");
                  setNewDeviceId("");
                }}
                style={[s.button, { backgroundColor: "#E9EFF8" }]}
              >
                <Text style={[s.buttonText, { color: "#172033" }]}>Done</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}
