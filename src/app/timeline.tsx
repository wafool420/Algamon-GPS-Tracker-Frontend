import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { WebView } from "react-native-webview";
import {
  getGPSHistory,
  getTimelineDates,
  getPowerEvents,
  type GPSHistoryEntry,
  type PowerEvent,
} from "../services/fleetApi";
import { s } from "../components/FleetStyles";

const PAGE = 1000;
const CACHE_LIMIT = 7;
const EMPTY_RECORDS: GPSHistoryEntry[] = [];
const EMPTY_EVENTS: PowerEvent[] = [];
const HTML = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"><style>html,body,#map{height:100%;width:100%;margin:0}.truck-marker{
  width:44px;
  height:44px;
  display:flex;
  align-items:center;
  justify-content:center;
  background:#172033;
  border:3px solid white;
  border-radius:13px;
  box-shadow:0 3px 10px #0005;
}

.truck-marker svg{
  width:34px;
  height:34px;
}</style></head><body><div id="map"></div><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script><script>
const map=L.map('map').setView([9.79,125.49],10);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'&copy; OpenStreetMap contributors'}).addTo(map);
const truckIcon=L.divIcon({
  className:"",
  iconSize:[44,44],
  iconAnchor:[22,22],
  html:'<div class="truck-marker">' +
    '<svg viewBox="0 0 64 64" fill="none">' +
    '<rect x="12" y="8" width="40" height="45" rx="7" fill="#F8FAFC"/>' +
    '<rect x="16" y="14" width="32" height="22" rx="3" fill="#60A5FA"/>' +
    '<path d="M32 14V36" stroke="#172033" stroke-width="2"/>' +
    '<rect x="16" y="41" width="10" height="6" rx="2" fill="#FBBF24"/>' +
    '<rect x="38" y="41" width="10" height="6" rx="2" fill="#FBBF24"/>' +
    '<rect x="17" y="51" width="9" height="6" rx="2" fill="#0F172A"/>' +
    '<rect x="38" y="51" width="9" height="6" rx="2" fill="#0F172A"/>' +
    '</svg></div>'
});
let marker=null;const route=L.polyline([],{color:'#2563eb',weight:4}).addTo(map);
window.setRoute=function(points){route.setLatLngs(points);};
window.showRecord=function(point){if(!point){if(marker){map.removeLayer(marker);marker=null;}return;}if(!marker){marker=L.marker(point,{icon:truckIcon}).addTo(map);}else{marker.setLatLng(point);}map.setView(point,17,{animate:false});};
window.ReactNativeWebView.postMessage('ready');</script></body></html>`;
const mapSource = { html: HTML, baseUrl: "https://localhost/" };
function date(value?: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) return "Time unavailable";
  return new Date(value).toLocaleString("en-PH", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
}
function valid(p: GPSHistoryEntry) {
  return (
    p.latitude != null &&
    p.longitude != null &&
    Number.isFinite(Number(p.latitude)) &&
    Number.isFinite(Number(p.longitude)) &&
    Math.abs(Number(p.latitude)) <= 90 &&
    Math.abs(Number(p.longitude)) <= 180
  );
}
const labels: Record<PowerEvent["event"], string> = {
  USB_POWER_ON: "Car power connected",
  USB_POWER_OFF: "Car power disconnected",
  BATTERY_POWER_ON: "Backup battery connected",
  BATTERY_POWER_OFF: "Backup battery disconnected",
};
function message(e: unknown) {
  return e instanceof Error ? e.message : "Unable to load records";
}

export default function TimelineScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    truckId?: string;
    truckName?: string;
  }>();
  const truckId = typeof params.truckId === "string" ? params.truckId : "";
  const truckName =
    typeof params.truckName === "string" ? params.truckName : truckId;
  const [days, setDays] = useState<string[]>([]);
  const [selectedDay, setSelectedDay] = useState("");
  const [datesLoading, setDatesLoading] = useState(false);
  const [datesError, setDatesError] = useState("");
  const [index, setIndex] = useState(0);
  const [gps, setGPS] = useState<{ key: string; rows: GPSHistoryEntry[] }>({
    key: "",
    rows: [],
  });
  const [power, setPower] = useState<{ key: string; rows: PowerEvent[] }>({
    key: "",
    rows: [],
  });
  const [loading, setLoading] = useState(false);
  const [powerLoading, setPowerLoading] = useState(false);
  const [error, setError] = useState("");
  const [powerError, setPowerError] = useState("");
  const [mapReady, setMapReady] = useState(false);
  const web = useRef<React.ComponentRef<typeof WebView>>(null);
  const gpsRequest = useRef(0),
    powerRequest = useRef(0),
    datesRequest = useRef(0);
  const gpsCache = useRef(new Map<string, GPSHistoryEntry[]>());
  const powerCache = useRef(new Map<string, PowerEvent[]>());
  const activeDay = selectedDay;
  const key = JSON.stringify([truckId, activeDay]);
  const dailyRecords = gps.key === key ? gps.rows : EMPTY_RECORDS;
  const dailyEvents = power.key === key ? power.rows : EMPTY_EVENTS;
  const loadDates = useCallback(async () => {
    const id = ++datesRequest.current;
    setDatesLoading(true);
    setDatesError("");
    try {
      const result = await getTimelineDates(truckId);
      if (id !== datesRequest.current) return;
      const list = [...new Set(result.dates)].sort().reverse();
      setDays(list);
      setSelectedDay((old) => (list.includes(old) ? old : list[0] || ""));
    } catch (e) {
      if (id === datesRequest.current) setDatesError(message(e));
    } finally {
      if (id === datesRequest.current) setDatesLoading(false);
    }
  }, [truckId]);
  const loadGPS = useCallback(
    async (force = false) => {
      const id = ++gpsRequest.current;
      setError("");
      if (!truckId || !activeDay) {
        setLoading(false);
        return;
      }
      const cached = gpsCache.current.get(key);
      if (!force && cached) {
        setGPS({ key, rows: cached });
        setIndex(Math.max(0, cached.length - 1));
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const all: GPSHistoryEntry[] = [];
        let offset = 0;
        while (true) {
          const result = await getGPSHistory(truckId, PAGE, offset, activeDay);
          if (id !== gpsRequest.current) return;
          all.push(...result.locations);
          offset += result.locations.length;
          if (!result.has_more || !result.locations.length) break;
        }
        gpsCache.current.delete(key);
        gpsCache.current.set(key, all);
        if (gpsCache.current.size > CACHE_LIMIT)
          gpsCache.current.delete(gpsCache.current.keys().next().value!);
        setGPS({ key, rows: all });
        setIndex(Math.max(0, all.length - 1));
      } catch (e) {
        if (id === gpsRequest.current) setError(message(e));
      } finally {
        if (id === gpsRequest.current) setLoading(false);
      }
    },
    [truckId, activeDay, key],
  );
  const loadPower = useCallback(
    async (force = false) => {
      const id = ++powerRequest.current;
      setPowerError("");
      if (!truckId || !activeDay) {
        setPowerLoading(false);
        return;
      }
      const cached = powerCache.current.get(key);
      if (!force && cached) {
        setPower({ key, rows: cached });
        setPowerLoading(false);
        return;
      }
      setPowerLoading(true);
      try {
        const all: PowerEvent[] = [];
        let offset = 0;
        while (true) {
          const result = await getPowerEvents(truckId, PAGE, offset, activeDay);
          if (id !== powerRequest.current) return;
          all.push(...result.events);
          offset += result.events.length;
          if (!result.has_more || !result.events.length) break;
        }
        const rows = [...new Map(all.map((e) => [e.id, e])).values()];
        powerCache.current.delete(key);
        powerCache.current.set(key, rows);
        if (powerCache.current.size > CACHE_LIMIT)
          powerCache.current.delete(powerCache.current.keys().next().value!);
        setPower({ key, rows });
      } catch (e) {
        if (id === powerRequest.current) setPowerError(message(e));
      } finally {
        if (id === powerRequest.current) setPowerLoading(false);
      }
    },
    [truckId, activeDay, key],
  );
  useEffect(() => {
    setDays([]);
    setSelectedDay("");
    gpsCache.current.clear();
    powerCache.current.clear();
    if (truckId) void loadDates();
    return () => {
      datesRequest.current++;
    };
  }, [truckId, loadDates]);
  useEffect(() => {
    void loadGPS();
    void loadPower();
    return () => {
      gpsRequest.current++;
      powerRequest.current++;
    };
  }, [loadGPS, loadPower]);
  const current =
    dailyRecords[Math.min(index, Math.max(0, dailyRecords.length - 1))];
  useEffect(() => {
    if (!mapReady) return;
    const points = dailyRecords
      .filter(valid)
      .map((p) => [Number(p.latitude), Number(p.longitude)]);
    web.current?.injectJavaScript(
      `window.setRoute(${JSON.stringify(points)});true;`,
    );
  }, [dailyRecords, mapReady]);
  useEffect(() => {
    if (!mapReady) return;
    const point =
      current && valid(current)
        ? [Number(current.latitude), Number(current.longitude)]
        : null;
    web.current?.injectJavaScript(
      `window.showRecord(${JSON.stringify(point)});true;`,
    );
  }, [current, mapReady]);
  const previous = () => setIndex((i) => Math.max(0, i - 1));
  const next = () => setIndex((i) => Math.min(dailyRecords.length - 1, i + 1));
  return (
    <View style={s.page}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.back}>‹ Back to fleet</Text>
        </Pressable>
        <Text style={s.title}>Truck Timeline</Text>
        <Text style={s.subtitle}>
          {truckName} · {truckId}
        </Text>
      </View>
      {!truckId ? (
        <Text style={s.error}>No truck selected.</Text>
      ) : (
        <ScrollView contentContainerStyle={s.content}>
          <View style={s.card}>
            <View style={styles.row}>
              <Text style={[s.heading, { flex: 1, flexShrink: 1 }]}>
                Timeline date (PHT)
              </Text>
              <Pressable
                disabled={datesLoading}
                onPress={() => void loadDates()}
              >
                <Text style={s.link}>Refresh</Text>
              </Pressable>
            </View>
            {!!datesError && <Text style={s.error}>{datesError}</Text>}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {days.map((d) => (
                <Pressable
                  key={d}
                  onPress={() => {
                    if (d !== activeDay) {
                      gpsRequest.current++;
                      powerRequest.current++;
                      setIndex(0);
                      setSelectedDay(d);
                    }
                  }}
                  style={{
                    padding: 10,
                    borderRadius: 10,
                    backgroundColor: d === activeDay ? "#2563EB" : "#EFF6FF",
                  }}
                >
                  <Text
                    style={{
                      color: d === activeDay ? "white" : "#172033",
                      fontWeight: "700",
                    }}
                  >
                    {d}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            {!days.length && (
              <Text style={s.muted}>
                {datesLoading ? "Loading dates…" : "No recorded dates"}
              </Text>
            )}
          </View>
          <View style={styles.map}>
            <WebView
              ref={web}
              source={mapSource}
              originWhitelist={["*"]}
              javaScriptEnabled
              onLoadStart={() => setMapReady(false)}
              onMessage={(e) => {
                if (e.nativeEvent.data === "ready") setMapReady(true);
              }}
              nestedScrollEnabled
            />
          </View>
          <View style={s.card}>
            <View style={styles.row}>
              <Text style={[s.heading, { flex: 1, flexShrink: 1 }]}>
                Recorded location
              </Text>
              <Pressable
                style={{ flexShrink: 0 }}
                accessibilityLabel="Refresh and show latest location"
                disabled={loading || !activeDay}
                onPress={() => void loadGPS(true)}
              >
                <Text style={s.link}>Refresh</Text>
              </Pressable>
            </View>
            {loading && <ActivityIndicator style={{ margin: 10 }} />}
            {!!error && <Text style={s.error}>{error}</Text>}
            <View style={styles.row}>
              <Pressable
                accessibilityLabel="Previous recorded location"
                disabled={loading || !current || !index}
                onPress={previous}
                style={[
                  styles.arrow,
                  (loading || !current || !index) && styles.disabled,
                ]}
              >
                <Text style={styles.arrowText}>‹</Text>
              </Pressable>
              <View
                style={{ flex: 1, alignItems: "center", paddingHorizontal: 8 }}
              >
                <Text style={styles.time}>
                  {current
                    ? date(current.recorded_at || current.timestamp)
                    : "No GPS records"}
                </Text>
                <Text style={s.muted}>
                  {current
                    ? `Record ${index + 1} of ${dailyRecords.length}`
                    : ""}
                </Text>
              </View>
              <Pressable
                accessibilityLabel="Next recorded location"
                disabled={loading || index + 1 >= dailyRecords.length}
                onPress={next}
                style={[
                  styles.arrow,
                  (loading || index + 1 >= dailyRecords.length) &&
                    styles.disabled,
                ]}
              >
                <Text style={styles.arrowText}>›</Text>
              </Pressable>
            </View>
            {current && (
              <>
                <Text style={s.muted}>
                  {valid(current)
                    ? `${Number(current.latitude).toFixed(6)}, ${Number(current.longitude).toFixed(6)}`
                    : "Coordinates unavailable"}
                </Text>
                <Text style={s.muted}>
                  {current.speed == null
                    ? "Speed unavailable"
                    : `${Number(current.speed).toFixed(1)} km/h`}{" "}
                  ·{" "}
                  {current.satellites == null
                    ? "Satellites unknown"
                    : `${current.satellites} satellites`}
                </Text>
                {current.recovered_from_storage && (
                  <View style={styles.recovered}>
                    <Text style={styles.time}>
                      Recovered from offline storage
                    </Text>
                    <Text style={s.muted}>
                      Uploaded: {date(current.received_at)}
                    </Text>
                  </View>
                )}
              </>
            )}
          </View>
          <View style={s.card}>
            <View style={styles.row}>
              <Text style={[s.heading, { flex: 1, flexShrink: 1 }]}>
                Power history
              </Text>
              <Pressable
                style={{ flexShrink: 0 }}
                disabled={powerLoading || !activeDay}
                onPress={() => void loadPower(true)}
              >
                <Text style={s.link}>Refresh</Text>
              </Pressable>
            </View>
            <Text style={s.muted}>
              Times shown are server receipt times (PHT), not necessarily the
              actual switching time.
            </Text>
            {!!powerError && <Text style={s.error}>{powerError}</Text>}
            {powerLoading && <ActivityIndicator style={{ margin: 10 }} />}
            {!dailyEvents.length && !powerLoading && !powerError && (
              <Text style={s.muted}>
                No power events recorded for this date.
              </Text>
            )}
            {dailyEvents.map((e) => (
              <View key={e.id} style={styles.event}>
                <View
                  style={[
                    styles.dot,
                    {
                      backgroundColor: e.event.endsWith("_ON")
                        ? "#16a34a"
                        : "#dc2626",
                    },
                  ]}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.time}>{labels[e.event] || e.event}</Text>
                  <Text style={s.muted}>Received: {date(e.received_at)}</Text>
                  {e.initial_state && (
                    <Text style={s.muted}>Initial state at startup</Text>
                  )}
                </View>
              </View>
            ))}
          </View>
        </ScrollView>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  back: { color: "#BFDBFE", fontWeight: "700", marginBottom: 10 },
  map: { height: 280, borderRadius: 16, overflow: "hidden", marginBottom: 12 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 12,
  },
  arrow: {
    width: 44,
    height: 48,
    borderRadius: 12,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
  },
  arrowText: { fontSize: 32, color: "white", fontWeight: "700" },
  disabled: { opacity: 0.3 },
  time: {
    fontSize: 14,
    fontWeight: "700",
    color: "#172033",
    textAlign: "center",
  },
  recovered: {
    backgroundColor: "#EFF6FF",
    padding: 10,
    borderRadius: 10,
    marginTop: 10,
  },
  event: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderTopWidth: 1,
    borderColor: "#E2E8F0",
    paddingVertical: 12,
    marginTop: 8,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
