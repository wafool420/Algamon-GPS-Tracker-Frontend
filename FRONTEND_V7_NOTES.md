Algamon Tracker Frontend v7 — Vehicle Claims

New: vehicle assignment API calls, employee Home available-vehicle cards, instant Claim confirmation, active vehicle card, Trucks availability/claim statuses, Vehicle Details screen with Finish Using confirmation and manager usage history, and Leaflet map focus/recenter for claimed truck. Managers retain truck registration and GPS device management. Existing fuel/auth screens unchanged.

Backend requirement: deployed v6 API /api/vehicles/*.

Run:
  npm ci
  npx tsc --noEmit
  npx expo start --dev-client --clear

Notes:
- The app polls map GPS positions every 15 seconds. Users can pan without forced re-centering; tap My truck to recenter.
- A GPS location is required to focus on the claimed truck. Without a GPS fix, an explanatory notice appears.
- Claim/finish operations are persisted by Django, not just locally.
- Expo dev-client build should not need rebuilding because no new native dependencies were added in v7.
