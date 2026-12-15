import {
  recordFailedGuideAction,
  recordSuccessfulGuideAction,
} from "@/features/tutorial/live-actions";

const API = "/api/spice";

export type Session = { role: "OWNER" | "MANAGER" | "WAITER" | "ADMIN"; name: string; id?: string };

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function workspaceHeaders(): Record<string, string> {
  return typeof window !== "undefined" && window.location.pathname.startsWith("/waiter/")
    ? { "X-Workspace-Scope": "waiter" }
    : {};
}

async function ensureSuccess(response: Response): Promise<void> {
  if (response.ok) return;
  let message = `Request failed (${response.status})`;
  try {
    const body: unknown = await response.json();
    if (
      typeof body === "object" &&
      body !== null &&
      "message" in body &&
      typeof body.message === "string"
    ) {
      message = body.message;
    }
  } catch {
    // Non-JSON gateway errors retain the HTTP status message.
  }
  throw new ApiError(message, response.status);
}

export async function request<T>(
  path: string,
  _session?: string,
  method = "GET",
  body?: unknown,
  extraHeaders: Record<string, string> = {},
  signal?: AbortSignal,
): Promise<T> {
  const multipart = body instanceof FormData;
  try {
    const response = await fetch(API + path, {
      method,
      signal,
      credentials: "same-origin",
      headers: {
        ...(body === undefined || multipart ? {} : { "Content-Type": "application/json" }),
        ...extraHeaders,
        ...workspaceHeaders(),
      },
      ...(body === undefined ? {} : { body: multipart ? body : JSON.stringify(body) }),
      cache: "no-store",
    });
    await ensureSuccess(response);
    const result = (await response.json()) as T;
    recordSuccessfulGuideAction(path, method, body);
    return result;
  } catch (failure) {
    if (failure instanceof ApiError)
      recordFailedGuideAction(path, method, body, failure.status, failure.message);
    if (failure instanceof TypeError && !signal?.aborted)
      recordFailedGuideAction(path, method, body, 0, "");
    throw failure;
  }
}

export async function download(path: string, _session: string, filename: string) {
  const response = await fetch(API + path, {
    credentials: "same-origin",
    cache: "no-store",
    headers: workspaceHeaders(),
  });
  await ensureSuccess(response);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
