import type { AuthUser, Role } from "./types";

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080/api";

const TOKEN_KEY = "learnzy_v2_token";
const USER_KEY = "learnzy_v2_user";

export class ApiClientError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
  }
}

export function roleHomePath(role: Role): string {
  switch (role) {
    case "SYSTEM_ADMIN":
      return "/system-admin";
    case "SCHOOL_ADMIN":
      return "/school";
    case "TEACHER":
      return "/teacher";
    case "STUDENT":
      return "/student";
  }
}

export function roleLabelTh(role: Role): string {
  switch (role) {
    case "SYSTEM_ADMIN":
      return "ผู้ดูแลระบบกลาง";
    case "SCHOOL_ADMIN":
      return "ผู้ดูแลโรงเรียน";
    case "TEACHER":
      return "คุณครู";
    case "STUDENT":
      return "นักเรียน";
  }
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  const raw = window.sessionStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function saveSession(token: string, user: AuthUser): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(TOKEN_KEY, token);
  window.sessionStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function updateStoredUser(user: AuthUser): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession(): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(TOKEN_KEY);
  window.sessionStorage.removeItem(USER_KEY);
}

function buildUrl(path: string): string {
  return path.startsWith("http")
    ? path
    : `${API_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

function parseFilenameFromDisposition(disposition: string | null): string | null {
  if (!disposition) return null;
  const utf8Match = disposition.match(/filename\*\s*=\s*UTF-8''([^;\r\n]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim().replace(/^"|"$/g, ""));
    } catch {
      return utf8Match[1].trim().replace(/^"|"$/g, "");
    }
  }
  const plainMatch = disposition.match(/filename\s*=\s*"([^"]+)"|filename\s*=\s*([^;\r\n]+)/i);
  const raw = plainMatch?.[1] || plainMatch?.[2];
  return raw ? raw.trim().replace(/^"|"$/g, "") : null;
}

export async function authFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers = new Headers(options.headers);
  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const url = buildUrl(path);

  let res: Response;
  try {
    res = await fetch(url, { ...options, headers });
  } catch {
    throw new ApiClientError(
      0,
      "NETWORK_ERROR",
      "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาตรวจสอบว่า API Gateway กำลังทำงานอยู่"
    );
  }

  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { message: text };
    }
  }

  if (!res.ok) {
    if (res.status === 401 && path !== "/auth/login") {
      clearSession();
    }
    const errObj = (parsed ?? {}) as { code?: string; message?: string; error?: string };
    throw new ApiClientError(
      res.status,
      errObj.code || `HTTP_${res.status}`,
      errObj.message || errObj.error || `เกิดข้อผิดพลาด (${res.status})`
    );
  }

  return (parsed ?? undefined) as T;
}

export async function authUpload<T>(
  path: string,
  formData: FormData,
  method = "POST"
): Promise<T> {
  const token = getToken();
  const headers = new Headers();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const url = buildUrl(path);

  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: formData,
    });
  } catch {
    throw new ApiClientError(
      0,
      "NETWORK_ERROR",
      "ไม่สามารถอัปโหลดไฟล์ได้ กรุณาตรวจสอบการเชื่อมต่อเซิร์ฟเวอร์"
    );
  }

  const text = await res.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { message: text };
    }
  }

  if (!res.ok) {
    if (res.status === 401) {
      clearSession();
    }
    const errObj = (parsed ?? {}) as { code?: string; message?: string; error?: string };
    throw new ApiClientError(
      res.status,
      errObj.code || `HTTP_${res.status}`,
      errObj.message || errObj.error || `อัปโหลดไฟล์ไม่สำเร็จ (${res.status})`
    );
  }

  return (parsed ?? undefined) as T;
}

export async function authFetchBlob(path: string): Promise<{
  blob: Blob;
  contentType: string;
  fileName: string | null;
}> {
  const token = getToken();
  const headers = new Headers();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const url = buildUrl(path);

  let res: Response;
  try {
    res = await fetch(url, { method: "GET", headers });
  } catch {
    throw new ApiClientError(
      0,
      "NETWORK_ERROR",
      "ไม่สามารถดาวน์โหลดไฟล์ได้ กรุณาตรวจสอบการเชื่อมต่อเซิร์ฟเวอร์"
    );
  }

  if (!res.ok) {
    if (res.status === 401) {
      clearSession();
    }
    const text = await res.text();
    let parsed: { code?: string; message?: string; error?: string } = {};
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = { message: text };
      }
    }
    throw new ApiClientError(
      res.status,
      parsed.code || `HTTP_${res.status}`,
      parsed.message || parsed.error || `ไม่สามารถดึงไฟล์ได้ (${res.status})`
    );
  }

  const blob = await res.blob();
  const contentType = res.headers.get("content-type") || blob.type || "application/octet-stream";
  const fileName = parseFilenameFromDisposition(res.headers.get("content-disposition"));
  return { blob, contentType, fileName };
}

export async function authDownload(
  path: string,
  fallbackFilename: string
): Promise<void> {
  const { blob, fileName } = await authFetchBlob(path);
  const objectUrl = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = fileName || fallbackFilename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(objectUrl), 1000);
}

export function formatFileSize(bytes?: number | null): string {
  if (bytes == null || Number.isNaN(bytes) || bytes < 0) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDateTimeTh(iso?: string | null): string {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
