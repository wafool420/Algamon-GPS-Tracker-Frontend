# Algamon frontend update

Added `src/app/trucks.tsx`, `src/app/fuel.tsx`, `src/services/fleetApi.ts`, and `src/components/FleetStyles.ts`; updated `src/app/fleet.tsx` to add a bottom navigation bar. Existing authentication and map logic were preserved.

## Test
1. Back up your existing frontend.
2. Extract this ZIP to a separate folder, or copy the changed files into your project.
3. Run `npm install` and `npx tsc --noEmit` then `npx expo start --dev-client`.
4. Sign in with an approved manager account. Register a truck in Trucks. Open Fuel and add a record. Verify history.

## Current limitations
- Truck assignment is not editable from the deployed backend API; driver accounts see only assigned trucks. Managers can create and fuel trucks.
- Receipt uploads are not wired into the mobile app yet. Backend accepts multipart receipt images, but serving those securely requires more backend work.
- Range is `estimated_fuel_liters * fuel_efficiency_km_per_liter`, and is NOT automatically reduced by travel.
- The API has not been integration-tested from this build; test against your deployed backend.
- Existing map shows only the last GPS record; multi-truck map and simulation are not yet implemented.
