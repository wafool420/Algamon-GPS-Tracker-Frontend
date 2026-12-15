import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRouter, type Href } from "expo-router";
import { WebView } from "react-native-webview";
import {
  getGPSFleet,
  getMyAssignment,
  type FleetPosition,
} from "../services/fleetApi";
import { getSession } from "../services/session";
import { s } from "../components/FleetStyles";
import BottomTabs from "../components/BottomTabs";

const MAP_HTML = `
<!doctype html>
<html>
<head>
<meta name="viewport"
 content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">

<link rel="stylesheet"
 href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">

<style>
html,body,#map{
  width:100%;
  height:100%;
  margin:0;
  padding:0;
}

.truck-marker{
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
}

.history-marker{
  width:22px;
  height:22px;
  background:#F59E0B;
  border:4px solid white;
  border-radius:50%;
  box-shadow:0 2px 10px #0005;
}
</style>
</head>
<body>
<div id="map"></div>

<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>

<script>
const map=L.map("map",{zoomControl:false})
  .setView([9.79,125.49],10);

L.tileLayer(
  "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
  {attribution:"&copy; OpenStreetMap contributors"}
).addTo(map);

L.control.zoom({position:"topright"}).addTo(map);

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

const historyIcon=L.divIcon({
  className:"",
  iconSize:[22,22],
  iconAnchor:[11,11],
  html:'<div class="history-marker"></div>'
});

const markers={};
let firstView=true;


function notify(data){
  if(window.ReactNativeWebView){
    window.ReactNativeWebView.postMessage(JSON.stringify(data));
  }
}

window.updateFleet=function(points,defaultId){
  const seen={};

  points.forEach(function(p){
    if(
      !Number.isFinite(p.lat) ||
      !Number.isFinite(p.lng) ||
      Math.abs(p.lat)>90 ||
      Math.abs(p.lng)>180
    ) return;

    seen[p.id]=true;

    if(!markers[p.id]){
      markers[p.id]=L.marker([p.lat,p.lng],{
        icon:truckIcon
      }).addTo(map);

      const id=p.id;

      markers[p.id].on("click",function(){
        notify({type:"select",id:id});
      });
    }else{
      markers[p.id].setLatLng([p.lat,p.lng]);
    }

    const popup=document.createElement("div");
    const name=document.createElement("strong");

    name.textContent=p.name||p.id;
    popup.appendChild(name);
    popup.appendChild(document.createElement("br"));

    popup.appendChild(document.createTextNode(
      p.online===true
        ? "Device Online"
        : p.online===false
          ? "Device Offline"
          : "Status unknown"
    ));

    markers[p.id].bindPopup(popup);
  });

  Object.keys(markers).forEach(function(id){
    if(!seen[id]){
      map.removeLayer(markers[id]);
      delete markers[id];
    }
  });

  if(firstView){
    if(defaultId && markers[defaultId]){
      map.setView(markers[defaultId].getLatLng(),16);
      firstView=false;
    }else if(Object.keys(markers).length){
      map.fitBounds(
        L.featureGroup(Object.values(markers))
          .getBounds().pad(0.2),
        {maxZoom:15}
      );
      firstView=false;
    }
  }
};

window.focusTruck=function(id){
  if(markers[id]){
    map.setView(
      markers[id].getLatLng(),
      16,
      {animate:true}
    );
  }
};

notify({type:"ready"});
</script>
</body>
</html>
`;

function validCoords(p: { latitude: unknown; longitude: unknown }): boolean {
  if (
    p.latitude === null ||
    p.latitude === undefined ||
    p.latitude === "" ||
    p.longitude === null ||
    p.longitude === undefined ||
    p.longitude === ""
  ) {
    return false;
  }

  const lat = Number(p.latitude);
  const lng = Number(p.longitude);

  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

export default function FleetMapScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [ownId, setOwnId] = useState<string | null>(null);
  const [positions, setPositions] = useState<FleetPosition[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const web = useRef<React.ComponentRef<typeof WebView>>(null);
  const ready = useRef(false);
  const latestFleet = useRef("");
  const send = useCallback((code: string) => {
    if (ready.current) web.current?.injectJavaScript(code + ";true;");
  }, []);
  const selectTruck = useCallback(
    (id: string) => {
      setSelectedId(id);
      send("window.focusTruck(" + JSON.stringify(id) + ")");
    },
    [send],
  );
  const loadFleet = useCallback(async () => {
    try {
      const [fleet, assignment, session] = await Promise.all([
        getGPSFleet(),
        getMyAssignment(),
        getSession(),
      ]);

      const all: FleetPosition[] =
        fleet.trucks || fleet.fleet || fleet.locations || [];

      const valid = all.filter(validCoords);

      const isManager =
        session?.role === "manager" || session?.role === "admin";

      const id = isManager ? null : assignment?.truck_id || null;

      setOwnId(id);
      setPositions(valid);

      const safe = valid.map((p: FleetPosition) => ({
        id: p.truck_id,
        name: p.name || p.truck_id,
        lat: Number(p.latitude),
        lng: Number(p.longitude),
        online: p.online,
      }));

      latestFleet.current =
        "window.updateFleet(" +
        JSON.stringify(safe) +
        "," +
        JSON.stringify(id) +
        ")";

      send(latestFleet.current);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load fleet");
    } finally {
      setLoading(false);
    }
  }, [send]);

  useEffect(() => {
    loadFleet();

    const timer = setInterval(loadFleet, 15000);

    return () => {
      clearInterval(timer);
    };
  }, [loadFleet]);

  const current = positions.find((p) => p.truck_id === selectedId);
  return (
    <View style={s.page}>
      <View style={s.header}>
        <Text style={s.title}>{ownId ? "Your vehicle" : "Fleet map"}</Text>
        <Text style={s.subtitle}>
          Live positions · updated every 15 seconds
        </Text>
      </View>
      <View style={{ flex: 1 }}>
        <WebView
          ref={web}
          originWhitelist={["*"]}
          source={{ html: MAP_HTML, baseUrl: "https://localhost/" }}
          javaScriptEnabled
          onLoadStart={() => {
            ready.current = false;
          }}
          onMessage={(event) => {
            try {
              const message = JSON.parse(event.nativeEvent.data);
              if (message.type === "ready") {
                ready.current = true;
                if (latestFleet.current) send(latestFleet.current);
              }
              if (message.type === "select" && typeof message.id === "string")
                selectTruck(message.id);
            } catch {}
          }}
          style={{ flex: 1 }}
        />
        {loading && (
          <ActivityIndicator
            style={{ position: "absolute", top: 20, alignSelf: "center" }}
          />
        )}
        {!!error && (
          <View style={styles.error}>
            <Text style={{ color: "#B91C1C" }}>{error}</Text>
          </View>
        )}
        {selectedId && (
          <View style={styles.sheet}>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{current?.name || selectedId}</Text>
                <Text style={styles.status}>
                  {selectedId} ·{" "}
                  {current?.online === true
                    ? "Device Online"
                    : current?.online === false
                      ? "Device Offline"
                      : "Status unknown"}
                </Text>
              </View>
              <Pressable
                accessibilityLabel="Close truck details"
                onPress={() => setSelectedId(null)}
              >
                <Text style={styles.close}>✕</Text>
              </Pressable>
            </View>
            <Pressable
              style={styles.button}
              onPress={() =>
                router.push({
                  pathname: "/timeline",
                  params: {
                    truckId: selectedId,
                    truckName: current?.name || selectedId,
                  },
                } as Href)
              }
            >
              <Text style={styles.buttonText}>View Timeline →</Text>
            </Pressable>
          </View>
        )}
      </View>
      <BottomTabs active="/fleet-map" />
    </View>
  );
}
const styles = StyleSheet.create({
  sheet: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "white",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 16,
    elevation: 10,
    borderColor: "#E2E8F0",
    borderWidth: 1,
  },
  row: { flexDirection: "row", alignItems: "center", marginBottom: 14 },
  name: { fontSize: 17, fontWeight: "800", color: "#172033" },
  status: { fontSize: 12, color: "#64748B", marginTop: 4 },
  close: { fontSize: 20, color: "#64748B", padding: 8 },
  button: {
    backgroundColor: "#2563EB",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
  },
  buttonText: { color: "white", fontWeight: "800", fontSize: 14 },
  error: {
    position: "absolute",
    top: 12,
    left: 12,
    right: 12,
    backgroundColor: "white",
    padding: 12,
    borderRadius: 10,
  },
});
