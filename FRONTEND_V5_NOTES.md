# Algamon Frontend v5 draft

Changes: GPS device registration/linking/unlinking screen; truck linked status; fleet map with Leaflet markers and 15-second refresh; dashboard navigation. Existing authentication screens preserved.

IMPORTANT: The exact JSON shape of `/api/gps/fleet/` and `/api/gps/devices/` was not available in this ZIP; the client currently accepts fleet arrays under `trucks`, `fleet`, or `locations`, and devices under `devices`. Confirm actual backend responses before production release. Never expose device keys in shared screenshots.

Run `npm install`, `npx tsc --noEmit`, then `npx expo start --dev-client --clear`. Test with an approved manager account and real device data.
