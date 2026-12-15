import * as SecureStore from "expo-secure-store";
import { GoogleSignin } from "@react-native-google-signin/google-signin";

const PENDING_GOOGLE_TOKEN_KEY = "algamon_pending_google_id_token";

const WEB_CLIENT_ID =
  "278399219015-8vv61769ahjj1rc5ck4r84plkj5baoin.apps.googleusercontent.com";

GoogleSignin.configure({
  webClientId: WEB_CLIENT_ID,
  offlineAccess: false,
});

export async function signInWithGoogle() {
  await GoogleSignin.hasPlayServices();

  const response = await GoogleSignin.signIn();

  if (response.type !== "success") {
    return null;
  }

  const idToken = response.data.idToken;

  if (!idToken) {
    throw new Error("Google did not return an ID token.");
  }

  const apiResponse = await fetch(
    "https://api.testingkurt.site/api/auth/google/",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        id_token: idToken,
      }),
    },
  );

  const responseText = await apiResponse.text();

  console.log("Google Auth HTTP Status:", apiResponse.status);
  // Do not log authentication tokens or server responses containing them.

  let result;

  try {
    result = JSON.parse(responseText);
  } catch {
    throw new Error(
      `Server returned HTTP ${apiResponse.status} instead of JSON. ` +
        `Response: ${responseText.substring(0, 250)}`,
    );
  }

  if (apiResponse.ok && result.success && result.requires_profile) {
    await SecureStore.setItemAsync(PENDING_GOOGLE_TOKEN_KEY, idToken);
  } else {
    await SecureStore.deleteItemAsync(PENDING_GOOGLE_TOKEN_KEY);
  }

  return {
    ...result,
    httpStatus: apiResponse.status,
  };
}

export async function completeGoogleProfile(fullName: string) {
  const idToken = await SecureStore.getItemAsync(PENDING_GOOGLE_TOKEN_KEY);
  if (!idToken) {
    throw new Error(
      "Google verification expired or is missing. Please sign in again.",
    );
  }

  const response = await fetch(
    "https://api.testingkurt.site/api/auth/google/complete/",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id_token: idToken, full_name: fullName.trim() }),
    },
  );

  const raw = await response.text();
  let data: any;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error(`Server returned HTTP ${response.status} instead of JSON.`);
  }

  if (!response.ok || !data.success) {
    throw new Error(
      data.error ||
        data.detail ||
        `Registration failed (HTTP ${response.status}).`,
    );
  }

  await SecureStore.deleteItemAsync(PENDING_GOOGLE_TOKEN_KEY);
  return data;
}
