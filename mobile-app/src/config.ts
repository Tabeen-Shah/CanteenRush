import { Platform } from "react-native";
import Constants from "expo-constants";

// When the backend is deployed (or runs behind a tunnel), write its FULL address here,
// for example "https://canteenrush.onrender.com" (no slash at the end).
// Leave it empty ("") to find the laptop address by itself (home testing):
// - phone (Expo Go): Expo knows the laptop address it loaded the app from
// - laptop browser: the address of the page itself
// The type is written as "string" on purpose, so TypeScript does not treat the empty text as a fixed value.
const FIXED_URL: string = "";

const PORT = 5000;

function findServerUrl(): string {
  if (FIXED_URL) return FIXED_URL.replace(/\/+$/, "");
  if (Platform.OS === "web" && typeof window !== "undefined") {
    return `http://${window.location.hostname}:${PORT}`;
  }
  const hostUri = Constants.expoConfig?.hostUri; // e.g. "192.168.0.103:8081"
  const host = hostUri ? hostUri.split(":")[0] : "localhost";
  return `http://${host}:${PORT}`;
}

export const SERVER_URL = findServerUrl();
export const API_URL = `${SERVER_URL}/api/v1`;

// Full address of a product or deal picture.
// Cloudinary pictures are asked for in a smaller, lighter copy (max 1000px wide), so they load fast.
// Old pictures ("/uploads/...") still come from our own server.
export const imageUri = (path: string) => {
  if (!/^https?:\/\//.test(path)) return `${SERVER_URL}${path}`;
  return path.replace("/image/upload/", "/image/upload/c_limit,w_1000,q_auto,f_auto/");
};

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

// A free server sleeps when nobody uses it, and its first answer can take up to a minute
const DEFAULT_TIMEOUT_MS = 60000;

// ngrok shows a warning page to browsers; this header skips it (only added for ngrok addresses)
const IS_NGROK = SERVER_URL.includes("ngrok");

// The one place that sends every request. It never throws: it always returns an ApiResponse.
async function request(
  method: Method,
  path: string,
  body?: object | FormData | null,
  token?: string,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<ApiResponse> {
  // Give up if the server does not answer in time
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  // A file upload (FormData) gets its Content-Type from fetch itself, together with the file boundary
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body && !isForm) headers["Content-Type"] = "application/json";
  if (IS_NGROK) headers["ngrok-skip-browser-warning"] = "true";

  try {
    const response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body ? (isForm ? (body as FormData) : JSON.stringify(body)) : undefined,
      signal: controller.signal,
    });
    return (await response.json()) as ApiResponse;
  } catch {
    // No internet, the backend is not running, or the server is still waking up
    return {
      success: false,
      error: {
        code: "NETWORK_ERROR",
        message: "Cannot reach the server. Check your internet connection and try again. The server may take a minute to wake up.",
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
  request("POST", path, form, token, 60000);