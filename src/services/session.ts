import * as SecureStore from "expo-secure-store";

const TOKEN_KEY = "algamon_django_token";
const ROLE_KEY = "algamon_user_role";

export async function saveSession(token: string, role: string = "user") {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
  await SecureStore.setItemAsync(ROLE_KEY, role);
}

export async function getSession() {
  const token = await SecureStore.getItemAsync(TOKEN_KEY);
  if (!token) return null;
  const role = (await SecureStore.getItemAsync(ROLE_KEY)) || "user";
  return { token, role };
}

export async function clearSession() {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  await SecureStore.deleteItemAsync(ROLE_KEY);
}
