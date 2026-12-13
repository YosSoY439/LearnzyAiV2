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

export interface SseHandlers {
  onMeta?: (data: unknown) => void;
  onChunk?: (delta: string) => void;
  onDone?: (data: unknown) => void;
  onError?: (err: Error) => void;
}

function parseSseData(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

/**
 * POST + อ่าน Server-Sent Events แบบ progressive
 * Events: `meta` (ข้อมูลเริ่มต้น), `chunk` (ข้อความที่ทยอยมา), `done` (ข้อมูลสรุป), `error`
 */
export async function authStreamSse(
  path: string,
  body: unknown,
  handlers: SseHandlers,
  signal?: AbortSignal
): Promise<void> {
  const token = getToken();
  const headers = new Headers({
    "Content-Type": "application/json",
    Accept: "text/event-stream",
  });
  if (token) headers.set("Authorization", `Bearer ${token}`);

  // ถ้ามี onError ให้รายงานผ่าน handler (ไม่ throw ซ้ำ) มิฉะนั้น throw ตามปกติ
  const fail = (err: Error): void => {
    if (handlers.onError) {
      handlers.onError(err);
      return;
    }
    throw err;
  };

  let res: Response;
  try {
    res = await fetch(buildUrl(path), {
      method: "POST",
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if (signal?.aborted) {
      throw e instanceof Error ? e : new Error("aborted");
    }
    return fail(
      new ApiClientError(
        0,
        "NETWORK_ERROR",
        "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาตรวจสอบการเชื่อมต่อ"
      )
    );
  }

  if (!res.ok) {
    if (res.status === 401) clearSession();
    const text = await res.text().catch(() => "");
    let parsed: { code?: string; message?: string; error?: string } = {};
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = { message: text };
      }
    }
    return fail(
      new ApiClientError(
        res.status,
        parsed.code || `HTTP_${res.status}`,
        parsed.message || parsed.error || `เกิดข้อผิดพลาด (${res.status})`
      )
    );
  }

  if (!res.body) {
    return fail(new ApiClientError(res.status, "NO_STREAM", "เซิร์ฟเวอร์ไม่ส่งสตรีมข้อมูลกลับมา"));
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let finished = false;
  let streamError: Error | null = null;

  const dispatchFrame = (frame: string) => {
    let event = "message";
    const dataLines: string[] = [];
    for (const rawLine of frame.split("\n")) {
      const line = rawLine.replace(/\r$/, "");
      if (!line || line.startsWith(":")) continue;
      if (line.startsWith("event:")) {
        event = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).replace(/^ /, ""));
      }
    }
    if (dataLines.length === 0) return;
    const raw = dataLines.join("\n");
    switch (event) {
      case "meta":
        handlers.onMeta?.(parseSseData(raw));
        break;
      case "chunk": {
        const parsed = parseSseData(raw);
        let delta = "";
        if (typeof parsed === "string") {
          delta = parsed;
        } else if (parsed && typeof parsed === "object") {
          const obj = parsed as { delta?: unknown; text?: unknown; content?: unknown };
          const v = obj.delta ?? obj.text ?? obj.content;
          delta = typeof v === "string" ? v : "";
        }
        if (delta) handlers.onChunk?.(delta);
        break;
      }
      case "done":
        finished = true;
        handlers.onDone?.(parseSseData(raw));
        break;
      case "error": {
        const parsed = parseSseData(raw);
        const msg =
          typeof parsed === "string"
            ? parsed
            : (parsed as { message?: string; error?: string })?.message ||
              (parsed as { error?: string })?.error ||
              "เกิดข้อผิดพลาดระหว่างรับข้อมูลสตรีม";
        finished = true;
        if (handlers.onError) handlers.onError(new Error(msg));
        else streamError = new Error(msg);
        break;
      }
      default:
        break;
    }
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      buffer = buffer.replace(/\r\n/g, "\n");
      let idx: number;
      while ((idx = buffer.indexOf("\n\n")) !== -1) {
        const frame = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);
        dispatchFrame(frame);
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) dispatchFrame(buffer.replace(/\r\n/g, "\n"));
    if (streamError) throw streamError;
  } catch (e) {
    if (e === streamError) throw e;
    if (signal?.aborted) {
      throw e instanceof Error ? e : new Error("aborted");
    }
    if (!finished) {
      return fail(e instanceof Error ? e : new Error("การเชื่อมต่อสตรีมขัดข้อง"));
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // ignore
    }
  }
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
