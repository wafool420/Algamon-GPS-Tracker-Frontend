// @ts-nocheck

import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import WebView, { type WebViewMessageEvent } from "react-native-webview";

const MAP_HTML = `
<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link
    rel="stylesheet"
    href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
  />
  <style>
    html, body, #map {
      width: 100%;
      height: 100%;
      margin: 0;
      padding: 0;
    }
    .truck-marker {
      font-size: 32px;
      text-align: center;
    }

    .leaflet-control-attribution {
      font-size: 8px !important;
      line-height: 12px !important;
      padding: 1px 4px !important;
      background: rgba(255, 255, 255, 0.75) !important;
      border-radius: 4px;
    }

    .leaflet-control-attribution a {
      font-size: 8px !important;
    }
  </style>
</head>
<body>
  <div id="map"></div>

  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    const map = L.map("map", {
      zoomControl: false,
      attributionControl: false
    }).setView([9.789, 125.495], 14);

    L.control.attribution({
      prefix: false,
      position: "bottomright"
    }).addTo(map);

    L.tileLayer(
      "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19
      }
    ).addTo(map);

    const truckIcon = L.divIcon({
      html: '<div class="truck-marker">🚛</div>',
      className: "",
      iconSize: [40, 40],
      iconAnchor: [20, 20]
    });

    const marker = L.marker([9.789, 125.495], { icon: truckIcon });

    let firstLocationReceived = false;

    marker.on("click", function() {
      map.flyTo(marker.getLatLng(), Math.max(map.getZoom(), 16), {
        animate: true,
        duration: 0.7
      });
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: "TRUCK_SELECTED" }));
      }
    });

    function updateLocation(latitude, longitude) {
      const position = [latitude, longitude];

      marker.setLatLng(position);
      if (!map.hasLayer(marker)) marker.addTo(map);

      // Center only when the first GPS location arrives
      if (!firstLocationReceived) {
        map.setView(position, 15);
        firstLocationReceived = true;
      }
    }

    // Map controls
    window.recenterTruck = function() {
      if (firstLocationReceived) {
        map.setView(marker.getLatLng(), Math.max(map.getZoom(), 15));
      }
    };

    window.zoomInMap = function() {
      map.zoomIn();
    };

    window.zoomOutMap = function() {
      map.zoomOut();
    };

    // Receive GPS updates from React Native
    window.addEventListener("message", function(event) {
      try {
        const data = JSON.parse(event.data);

        if (data.type === "GPS_UPDATE") {
          updateLocation(data.latitude, data.longitude);
        }
      } catch (error) {
        console.error(error);
      }
    });
  </script>
</body>
</html>
`;

type GPSData = {
  success: boolean;
  truck_id: string;
  latitude: number;
  longitude: number;
  speed: number | null;
  satellites: number | null;
  timestamp: string;
};

type GPSMapProps = {
  onOpenSettings?: () => void;
};

export default function GPSMap({ onOpenSettings }: GPSMapProps) {
  const webViewRef = useRef<WebView>(null);

  const [gps, setGps] = useState<GPSData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [now, setNow] = useState(Date.now());

  React.useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 3000);
    return () => clearInterval(timer);
  }, []);

  // The timestamp must represent when the device sent its GPS reading,
  // and should include timezone information (e.g. 2026-10-29T10:00:00Z).
  const recordedAt = gps?.timestamp ? Date.parse(gps.timestamp) : NaN;
  const ageSeconds = Number.isFinite(recordedAt)
    ? Math.max(0, (now - recordedAt) / 1000)
    : Infinity;
  const gpsStatus = error
    ? "API Error"
    : !gps
      ? "No Data"
      : ageSeconds <= 15
        ? "Live"
        : ageSeconds <= 60
          ? "Delayed"
          : "Offline";
  const statusColor =
    gpsStatus === "Live"
      ? "#15803d"
      : gpsStatus === "Delayed"
        ? "#b45309"
        : gpsStatus === "No Data"
          ? "#64748b"
          : "#b91c1c";
  const statusBackground =
    gpsStatus === "Live"
      ? "#dcfce7"
      : gpsStatus === "Delayed"
        ? "#fef3c7"
        : gpsStatus === "No Data"
          ? "#f1f5f9"
          : "#fee2e2";
  const isLive = gpsStatus === "Live";

  function runMapCommand(command: string) {
    webViewRef.current?.injectJavaScript(`
    if (typeof window.${command} === "function") {
      window.${command}();
    }
    true;
  `);
  }

  React.useEffect(() => {
    let active = true;

    async function fetchGPS() {
      try {
        const response = await fetch(
          "https://api.testingkurt.site/api/gps/latest/",
        );

        if (!response.ok) {
          throw new Error("GPS API error");
        }

        const data: GPSData = await response.json();

        if (
          !active ||
          !data.success ||
          !Number.isFinite(Number(data.latitude)) ||
          !Number.isFinite(Number(data.longitude))
        ) {
          return;
        }

        setGps(data);
        setError(false);

        const message = JSON.stringify({
          type: "GPS_UPDATE",
          latitude: Number(data.latitude),
          longitude: Number(data.longitude),
        });

        const script = `
  window.dispatchEvent(
    new MessageEvent("message", {
      data: ${JSON.stringify(message)}
    })
  );
  true;
`;

        webViewRef.current?.injectJavaScript(script);
      } catch (err) {
        if (active) setError(true);
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchGPS();
    const interval = setInterval(fetchGPS, 3000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.brand}>ALGAMON</Text>
          <Text style={styles.subtitle}>Fleet Tracking</Text>
        </View>

        <Pressable
          style={styles.headerIcon}
          onPress={onOpenSettings}
          accessibilityRole="button"
          accessibilityLabel="Open Settings"
        >
          <Text style={styles.headerIconText}>⚙️</Text>
        </Pressable>
      </View>

      {/* Map */}
      <View style={styles.mapContainer}>
        <WebView
          originWhitelist={["*"]}
          source={{
            html: MAP_HTML,
            baseUrl: "https://appassets.androidplatform.net/",
          }}
          javaScriptEnabled
          domStorageEnabled
          onMessage={(event: WebViewMessageEvent) => {
            try {
              const data = JSON.parse(event.nativeEvent.data);
              if (data.type === "TRUCK_SELECTED") {
                setPanelOpen(true);
              }
            } catch (err) {
              console.warn("Invalid map message", err);
            }
          }}
          style={styles.map}
        />

        {/* Floating Map Controls */}
        <View style={styles.mapControls}>
          <Pressable
            style={styles.mapButton}
            onPress={() => {
              runMapCommand("recenterTruck");
              setPanelOpen(true);
            }}
          >
            <Text style={styles.recenterIcon}>◎</Text>
          </Pressable>

          <Pressable
            style={styles.mapButton}
            onPress={() => runMapCommand("zoomInMap")}
          >
            <Text style={styles.mapButtonText}>+</Text>
          </Pressable>

          <Pressable
            style={styles.mapButton}
            onPress={() => runMapCommand("zoomOutMap")}
          >
            <Text style={styles.mapButtonText}>−</Text>
          </Pressable>
        </View>

        {loading && (
          <View style={styles.loading}>
            <ActivityIndicator size="large" color="#2563eb" />
          </View>
        )}
      </View>

      {/* Collapsible Truck Information */}
      <View style={styles.infoPanel}>
        <Pressable
          style={styles.panelToggle}
          accessibilityRole="button"
          accessibilityLabel={
            panelOpen ? "Close truck details" : "Open truck details"
          }
          onPress={() => setPanelOpen((open) => !open)}
        >
          <View style={styles.handle} />
          <View style={styles.collapsedHeader}>
            <View style={styles.vehicleTitle}>
              <Text style={styles.sectionLabel}>SELECTED VEHICLE</Text>
              <Text style={styles.truckName}>
                {gps?.truck_id ?? "No Truck Detected"}
              </Text>
            </View>
            <View
              style={[
                styles.statusBadge,
                { backgroundColor: statusBackground },
              ]}
            >
              <View
                style={[styles.statusDot, { backgroundColor: statusColor }]}
              />
              <Text style={[styles.statusText, { color: statusColor }]}>
                {gpsStatus}
              </Text>
            </View>
            <Text style={styles.expandIcon}>{panelOpen ? "⌄" : "⌃"}</Text>
          </View>
        </Pressable>

        {panelOpen && (
          <View style={styles.stats}>
            <View style={styles.statItem}>
              <Text style={styles.statLabel}>SPEED</Text>
              <Text style={styles.statValue}>
                {isLive ? (gps?.speed ?? "--") : "--"}
              </Text>
              <Text style={styles.statUnit}>km/h</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statLabel}>SATELLITES</Text>
              <Text style={styles.statValue}>
                {isLive ? (gps?.satellites ?? "--") : "--"}
              </Text>
              <Text style={styles.statUnit}>GPS satellites</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statLabel}>LATITUDE</Text>
              <Text style={styles.statValue}>
                {gps?.latitude?.toFixed(4) ?? "--"}
              </Text>
              <Text style={styles.statUnit}>degrees</Text>
            </View>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },

  header: {
    height: 76,
    backgroundColor: "#172033",
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  brand: {
    fontSize: 22,
    fontWeight: "800",
    color: "#ffffff",
    letterSpacing: 2,
  },

  subtitle: {
    fontSize: 12,
    color: "#94a3b8",
    marginTop: 3,
  },

  headerIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#25344f",
    justifyContent: "center",
    alignItems: "center",
  },

  headerIconText: {
    fontSize: 24,
  },

  mapContainer: {
    flex: 1,
    backgroundColor: "#e2e8f0",
  },

  map: {
    flex: 1,
  },

  loading: {
    position: "absolute",
    top: 16,
    right: 16,
  },

  infoPanel: {
    backgroundColor: "#ffffff",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 12,
    elevation: 8,
  },

  handle: {
    width: 32,
    height: 4,
    backgroundColor: "#cbd5e1",
    borderRadius: 4,
    alignSelf: "center",
    marginBottom: 8,
  },

  panelToggle: {
    paddingBottom: 4,
  },

  collapsedHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 6,
  },

  vehicleTitle: {
    flex: 1,
  },

  expandIcon: {
    fontSize: 26,
    color: "#64748b",
    fontWeight: "600",
    marginLeft: 4,
  },

  sectionLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: "#94a3b8",
    letterSpacing: 1,
    marginBottom: 5,
  },

  truckName: {
    fontSize: 18,
    fontWeight: "800",
    color: "#172033",
  },

  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },

  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 6,
  },

  statusText: {
    fontSize: 11,
    fontWeight: "700",
  },

  stats: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  statItem: {
    flex: 1,
    alignItems: "center",
  },

  statDivider: {
    height: 42,
    width: 1,
    backgroundColor: "#e2e8f0",
  },

  statLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: "#94a3b8",
    marginBottom: 8,
  },

  statValue: {
    fontSize: 17,
    fontWeight: "800",
    color: "#172033",
  },

  statUnit: {
    fontSize: 10,
    color: "#94a3b8",
    marginTop: 3,
  },

  mapControls: {
    position: "absolute",
    right: 16,
    bottom: 20,
    gap: 10,
  },

  mapButton: {
    width: 44,
    height: 44,
    backgroundColor: "#ffffff",
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    elevation: 5,
  },

  mapButtonText: {
    fontSize: 26,
    fontWeight: "600",
    color: "#172033",
  },

  recenterIcon: {
    fontSize: 29,
    fontWeight: "600",
    color: "#2563eb",
  },
});
