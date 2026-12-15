import { File } from "expo-file-system";
import { fetch as expoFetch } from "expo/fetch";
import { getSession } from "./session";

export const API_BASE = "https://api.testingkurt.site";

// ========================================
// TYPES
// ========================================

export type Truck = {
  truck_id: string;
  gps_linked?: boolean;
  name: string;
  plate_number: string;
  tank_capacity_liters: string;
  fuel_efficiency_km_per_liter: string;
  estimated_fuel_liters: string | null;
  estimated_range_km: string | null;
};

export type FuelEntry = {
  id: number;
  truck_id: string;
  driver: string;
  liters: string;
  total_cost: string;
  receipt_url: string | null;
  created_at: string;
};

export type GPSDevice = {
  device_id: string;
  truck_id?: string | null;
  linked_truck_id?: string | null;
  truck_name?: string | null;
  plate_number?: string | null;
  is_active?: boolean;
  linked?: boolean;
  online?: boolean;
  last_seen_at?: string | null;
};

export type FleetPosition = {
  truck_id: string;
  name?: string;
  latitude: number | string;
  longitude: number | string;
  timestamp?: string;
  speed?: number;
  online?: boolean;
  status?: string;
};

export type VehicleAssignment = {
  id: number;
  truck_id: string;
  truck_name: string;
  plate_number: string;
  employee_id: number;
  employee: string;
  claimed_at: string;
  finished_at: string | null;
  status: "in_use" | "finished";
};

export type AvailableVehicle = {
  truck_id: string;
  name: string;
  plate_number: string;
};

export type GPSHistoryEntry = {
  truck_id: string;
  latitude: number;
  longitude: number;
  speed: number | null;
  satellites: number | null;
  hdop: number | null;
  timestamp: string;
  recorded_at?: string | null;
  received_at?: string | null;
  recovered_from_storage?: boolean;
};

// ========================================
// POWER EVENT TYPES
// ========================================

export type PowerEventType =
  | "USB_POWER_ON"
  | "USB_POWER_OFF"
  | "BATTERY_POWER_ON"
  | "BATTERY_POWER_OFF";

export type PowerEvent = {
  id: number;
  event: PowerEventType;
  message: string;
  received_at: string;
  uptime_ms: number | null;
  initial_state: boolean;
};

// ========================================
// REMOTE PORTAL TYPES
// ========================================

export type PortalCommandStatus =
  | "pending"
  | "delivered"
  | "opened"
  | "expired"
  | "failed"
  | "cancelled";

export type PortalCommand = {
  command_id: number;
  device_id: string;
  status: PortalCommandStatus;
  portal_password: string | null;
  duration: number;
  created_at: string;
  expires_at: string;
  delivered_at: string | null;
  opened_at: string | null;
};

export type PortalResponse = {
  success: boolean;
  device_id: string;
  online: boolean;
  command: PortalCommand | null;
};

// ========================================
// GENERAL API REQUEST
// ========================================

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const session = await getSession();

  if (!session?.token) {
    throw new Error("Session expired. Please sign in again.");
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Token ${session.token}`,
      ...(options.body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      ...options.headers,
    },
  });

  const result = await response.json().catch(() => null);

  if (!response.ok || result?.success === false) {
    throw new Error(result?.error || `Request failed (${response.status})`);
  }

  return result as T;
}

// ========================================
// TRUCK MANAGEMENT
// ========================================

export async function getTrucks() {
  const result = await request<{
    success: boolean;
    trucks: Truck[];
  }>("/api/trucks/");

  return result.trucks;
}

export async function addTruck(data: {
  truck_id: string;
  name: string;
  plate_number: string;
  tank_capacity_liters: number;
  estimated_fuel_liters?: number;
}) {
  return request<{
    success: boolean;
    truck: Truck;
  }>("/api/trucks/", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

// ========================================
// FUEL MANAGEMENT
// ========================================

export async function getFuelHistory(truckId?: string) {
  const query = truckId ? `?truck_id=${encodeURIComponent(truckId)}` : "";

  const result = await request<{
    success: boolean;
    entries: FuelEntry[];
  }>(`/api/fuel/${query}`);

  return result.entries;
}

// Kept for compatibility with existing imports.
// The backend requires a receipt, so this request
// should not be used for new fuel submissions.

export async function addFuel(data: {
  truck_id: string;
  liters: number;
  total_cost: number;
}) {
  return request<{
    success: boolean;
    entry_id: number;
  }>("/api/fuel/", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

// ========================================
// FUEL RECEIPT UPLOAD
// ========================================

export async function addFuelWithReceipt(
  data: {
    truck_id: string;
    liters: number;
    total_cost: number;
  },
  photo: {
    uri: string;
    mimeType?: string | null;
    fileName?: string | null;
  },
) {
  const session = await getSession();

  if (!session?.token) {
    throw new Error("Session expired. Please sign in again.");
  }

  if (!photo?.uri) {
    throw new Error("A fuel receipt photo is required.");
  }

  const mimeType = photo.mimeType || "image/jpeg";

  const extension =
    mimeType === "image/png"
      ? "png"
      : mimeType === "image/webp"
        ? "webp"
        : "jpg";

  const fileName = photo.fileName || `receipt.${extension}`;

  // Expo File handles native file URIs.
  const receiptFile = new File(photo.uri);

  if (!receiptFile.exists) {
    throw new Error("Receipt image could not be found.");
  }

  if (receiptFile.size > 5 * 1024 * 1024) {
    throw new Error("Receipt image must be 5 MB or smaller.");
  }

  const formData = new FormData();

  formData.append("truck_id", data.truck_id);
  formData.append("liters", String(data.liters));
  formData.append("total_cost", String(data.total_cost));

  formData.append("receipt", receiptFile, fileName);

  // Do not manually set Content-Type.
  // Expo generates the multipart boundary.

  const response = await expoFetch(`${API_BASE}/api/fuel/`, {
    method: "POST",
    headers: {
      Authorization: `Token ${session.token}`,
    },
    body: formData,
  });

  const result = await response.json().catch(() => null);

  if (!response.ok || result?.success === false) {
    throw new Error(
      result?.error || `Receipt upload failed (${response.status})`,
    );
  }

  return result as {
    success: boolean;
    entry_id: number;
  };
}

// ========================================
// GPS FLEET TRACKING
// ========================================

export async function getGPSFleet() {
  return request<{
    success: boolean;
    count: number;
    trucks?: FleetPosition[];
    fleet?: FleetPosition[];
    locations?: FleetPosition[];
  }>("/api/gps/fleet/");
}

// ========================================
// GPS DEVICE MANAGEMENT
// ========================================

export async function getGPSDevices() {
  return request<{
    success: boolean;
    devices?: GPSDevice[];
  }>("/api/gps/devices/");
}

export async function registerGPSDevice(device_id: string) {
  return request<{
    success: boolean;
    device_key: string;
  }>("/api/gps/devices/", {
    method: "POST",
    body: JSON.stringify({ device_id }),
  });
}

export async function linkGPSDevice(device_id: string, truck_id: string) {
  return request<{
    success: boolean;
  }>("/api/gps/devices/link/", {
    method: "POST",
    body: JSON.stringify({
      device_id,
      truck_id,
    }),
  });
}

export async function unlinkGPSDevice(device_id: string) {
  return request<{
    success: boolean;
  }>("/api/gps/devices/unlink/", {
    method: "POST",
    body: JSON.stringify({ device_id }),
  });
}

// ========================================
// REMOTE GPS CONFIGURATION PORTAL
// ========================================

export async function openGPSPortal(device_id: string) {
  return request<PortalResponse>("/api/gps/devices/portal/", {
    method: "POST",
    body: JSON.stringify({ device_id }),
  });
}

export async function getGPSPortalStatus(deviceId: string, commandId?: number) {
  const commandQuery =
    commandId !== undefined ? `&command_id=${commandId}` : "";

  return request<PortalResponse>(
    `/api/gps/devices/portal/?device_id=${encodeURIComponent(deviceId)}${commandQuery}`,
  );
}

// ========================================
// VEHICLE ASSIGNMENTS
// ========================================

export async function getAvailableVehicles() {
  const result = await request<{
    success: boolean;
    trucks: AvailableVehicle[];
  }>("/api/vehicles/available/");

  return result.trucks;
}

export async function getMyAssignment() {
  const result = await request<{
    success: boolean;
    assignment: VehicleAssignment | null;
  }>("/api/vehicles/my-assignment/");

  return result.assignment;
}

export async function getVehicleStatus() {
  const result = await request<{
    success: boolean;
    assignments: VehicleAssignment[];
  }>("/api/vehicles/status/");

  return result.assignments;
}

export async function getVehicleHistory(truckId?: string) {
  const query = truckId ? `?truck_id=${encodeURIComponent(truckId)}` : "";

  const result = await request<{
    success: boolean;
    assignments: VehicleAssignment[];
  }>(`/api/vehicles/history/${query}`);

  return result.assignments;
}

export async function claimVehicle(truck_id: string) {
  const result = await request<{
    success: boolean;
    assignment: VehicleAssignment;
  }>("/api/vehicles/claim/", {
    method: "POST",
    body: JSON.stringify({ truck_id }),
  });

  return result.assignment;
}

export async function finishVehicle() {
  const result = await request<{
    success: boolean;
    assignment: VehicleAssignment;
  }>("/api/vehicles/finish/", {
    method: "POST",
    body: JSON.stringify({}),
  });

  return result.assignment;
}

// ========================================
// GPS LOCATION HISTORY
// ========================================

export async function getGPSHistory(
  truckId: string,
  limit = 100,
  offset = 0,
  date?: string,
) {
  const dateQuery = date ? `&date=${encodeURIComponent(date)}` : "";
  return request<{
    success: boolean;
    truck_id: string;
    total: number;
    limit: number;
    offset: number;
    has_more: boolean;
    locations: GPSHistoryEntry[];
  }>(
    `/api/gps/history/?truck_id=${encodeURIComponent(truckId)}&limit=${limit}&offset=${offset}${dateQuery}`,
  );
}

// ========================================
// GPS POWER EVENT HISTORY
// ========================================

export async function getPowerEvents(
  truckId: string,
  limit = 100,
  offset = 0,
  date?: string,
) {
  const dateQuery = date ? `&date=${encodeURIComponent(date)}` : "";
  return request<{
    success: boolean;
    truck_id: string;
    has_more: boolean;
    events: PowerEvent[];
  }>(
    `/api/gps/power-events/?truck_id=${encodeURIComponent(truckId)}&limit=${limit}&offset=${offset}${dateQuery}`,
  );
}

// Available timeline dates (Philippine time).
export async function getTimelineDates(truckId: string) {
  return request<{
    success: boolean;
    truck_id: string;
    dates: string[];
  }>(`/api/gps/timeline-dates/?truck_id=${encodeURIComponent(truckId)}`);
}

// Automatic GPS pairing (manager-only).
export type GPSPairingStatus =
  | "pending"
  | "approved"
  | "confirmed"
  | "registered";
export type GPSPairingResponse = {
  success: boolean;
  device_id: string;
  status: GPSPairingStatus;
  last_poll_at?: string | null;
};

export function approveGPSPairing(pairing_code: string) {
  return request<GPSPairingResponse>("/api/gps/pairing/approve/", {
    method: "POST",
    body: JSON.stringify({ pairing_code }),
  });
}

export function getGPSPairingStatus(deviceId: string) {
  return request<GPSPairingResponse>(
    `/api/gps/pairing/status/?device_id=${encodeURIComponent(deviceId)}`,
  );
}
