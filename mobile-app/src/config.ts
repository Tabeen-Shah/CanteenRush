import { Platform } from "react-native";
import Constants from "expo-constants";

// The laptop address is found by itself, so nothing has to be changed when the Wi-Fi changes:
// - phone (Expo Go): Expo knows the laptop address it loaded the app from
// - laptop browser: the address of the page itself
// When the backend is deployed on the internet, write its address here (otherwise leave it empty).
const FIXED_HOST = "";

const PORT = 5000;

function findHost(): string {
  if (FIXED_HOST) return FIXED_HOST;
  if (Platform.OS === "web" && typeof window !== "undefined") return window.location.hostname;
  const hostUri = Constants.expoConfig?.hostUri; // e.g. "192.168.0.103:8081"
  return hostUri ? hostUri.split(":")[0] : "localhost";
}

export const SERVER_URL = `http://${findHost()}:${PORT}`;
export const API_URL = `${SERVER_URL}/api/v1`;

// Full address of a product or deal picture ("/uploads/menu/ab12.jpg")
export const imageUri = (path: string) => `${SERVER_URL}${path}`;

// Same shape that our backend always returns
export type ApiResponse = {
  success: boolean;
  data?: any;
  error?: {
    code: string;
    message: string;
    details?: { field: string; message: string }[];
  };
};

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

// The one place that sends every request. It never throws: it always returns an ApiResponse.
async function request(
  method: Method,
  path: string,
  body?: object | FormData | null,
  token?: string,
  timeoutMs = 10000
): Promise<ApiResponse> {
  // Give up if the server does not answer in time
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  // A file upload (FormData) gets its Content-Type from fetch itself, together with the file boundary
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body && !isForm) headers["Content-Type"] = "application/json";

  try {
    const response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body ? (isForm ? (body as FormData) : JSON.stringify(body)) : undefined,
      signal: controller.signal,
    });
    return (await response.json()) as ApiResponse;
  } catch {
    // No Wi-Fi, the backend is not running, or the phone and the laptop are not on the same network
    return {
      success: false,
      error: {
        code: "NETWORK_ERROR",
        message: "Cannot reach the server. Check that the phone and the laptop use the same Wi-Fi and that the backend is running.",
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

// The functions the screens already use (same names as before)
export const postJson = (path: string, body: object) => request("POST", path, body);
export const getJson = (path: string, token: string) => request("GET", path, null, token);
export const postAuth = (path: string, body: object, token: string) => request("POST", path, body, token);
export const sendAuth = (method: "POST" | "PUT" | "PATCH" | "DELETE", path: string, body: object | null, token: string) =>
  request(method, path, body, token);
export const uploadAuth = (path: string, form: FormData, token: string) =>
  request("POST", path, form, token, 30000);