// Change YOUR_LAPTOP_IP to the IPv4 address from "ipconfig" (Wi-Fi section).
// Example: "http://192.168.1.5:5000/api/v1". When the backend is deployed, only this line changes.
export const API_URL = "http://192.168.0.103:5000/api/v1";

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

// Sends a POST request and always returns an ApiResponse (it never throws)
export async function postJson(path: string, body: object): Promise<ApiResponse> {
  // Give up if the server does not answer within 10 seconds
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    return (await response.json()) as ApiResponse;
  } catch {
    // No Wi-Fi, wrong IP, or the backend is not running
    return {
      success: false,
      error: {
        code: "NETWORK_ERROR",
        message: "Cannot reach the server. Check the Wi-Fi and the IP in src/config.ts.",
      },
    };
  } finally {
    clearTimeout(timer);
  }
}
// Sends a GET request with the login token and always returns an ApiResponse (it never throws)
export async function getJson(path: string, token: string): Promise<ApiResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(`${API_URL}${path}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    });
    return (await response.json()) as ApiResponse;
  } catch {
    return {
      success: false,
      error: {
        code: "NETWORK_ERROR",
        message: "Cannot reach the server. Check the Wi-Fi and the IP in src/config.ts.",
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

// Sends a POST request together with the login token. Always returns an ApiResponse (never throws).
export async function postAuth(path: string, body: object, token: string): Promise<ApiResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    return (await response.json()) as ApiResponse;
  } catch {
    return {
      success: false,
      error: {
        code: "NETWORK_ERROR",
        message: "Cannot reach the server. Check the Wi-Fi and the IP in src/config.ts.",
      },
    };
  } finally {
    clearTimeout(timer);
  }
}
// Sends any request (PUT, PATCH, DELETE ...) with the login token. Always returns an ApiResponse (never throws).
export async function sendAuth(
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body: object | null,
  token: string
): Promise<ApiResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(`${API_URL}${path}`, {
      method,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    return (await response.json()) as ApiResponse;
  } catch {
    return {
      success: false,
      error: {
        code: "NETWORK_ERROR",
        message: "Cannot reach the server. Check the Wi-Fi and the IP in src/config.ts.",
      },
    };
  } finally {
    clearTimeout(timer);
  }
}