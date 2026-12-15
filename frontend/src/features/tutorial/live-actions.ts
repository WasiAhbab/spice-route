import { isGuideEnabled, recordGuideAction } from "./progress";

const postActions: Record<string, string> = {
  "/auth/register": "signup",
  "/auth/confirm-registration": "confirm",
  "/auth/login": "login",
  "/auth/waiter/login": "waiter-login",
  "/manage/restaurants": "restaurant",
  "/manage/branches": "branch",
  "/manage/tables": "table",
  "/manage/managers": "managers",
  "/staff": "staff",
  "/analytics/summary": "insights",
};

function guideAction(path: string, method: string, body: unknown) {
  if (method !== "POST" && method !== "PATCH") return;
  const [route] = path.split("?", 1);
  const waiter = typeof window !== "undefined" && window.location.pathname.startsWith("/waiter/");
  let id: string | undefined;
  if (method === "POST") {
    if (Object.hasOwn(postActions, route)) id = postActions[route];
    else if (/^\/menu\/restaurants\/[^/]+$/.test(route)) id = "menu";
    else if (/^\/orders\/branches\/[^/]+\/visits\/[^/]+$/.test(route))
      id = waiter ? "waiter-visit" : "visit";
    else if (/^\/orders\/branches\/[^/]+$/.test(route)) id = "waiter-order";
    else if (/^\/public\/orders\/table\/[^/]+$/.test(route)) id = "guest-menu";
    else if (/^\/public\/feedback\/order\/[^/]+$/.test(route)) id = "guest-review";
    else if (/^\/public\/feedback\/[^/]+$/.test(route)) id = "legacy-feedback";
  } else if (/^\/analytics\/feedback\/[^/]+\/review$/.test(route)) {
    id = "feedback";
  } else if (body && typeof body === "object") {
    if (/^\/orders\/[^/]+\/status$/.test(route) && "status" in body) {
      if (body.status === "READY") id = "kitchen";
      if (body.status === "SERVED" && waiter) id = "waiter-queue";
    }
    if (
      /^\/orders\/branches\/[^/]+\/visits\/[^/]+\/[^/]+$/.test(route) &&
      "action" in body &&
      body.action === "close"
    )
      id = "close-check";
  }
  return id;
}

export function recordSuccessfulGuideAction(path: string, method: string, body: unknown) {
  const id = guideAction(path, method, body);
  if (id) recordGuideAction(id);
}

export type QuestActionFailure = { id: string; message: string; status: number };

export function recordFailedGuideAction(
  path: string,
  method: string,
  body: unknown,
  status: number,
  message: string,
) {
  const id = guideAction(path, method, body);
  if (!id || typeof window === "undefined" || !isGuideEnabled()) return;
  const hint =
    status === 401
      ? "Your session expired. Sign in again and return to this page."
      : status === 402
        ? message + " An owner can check available capacity in Subscription."
        : status === 403
          ? message + " Check your role or branch assignment."
          : status === 0
            ? "Check your connection, then retry. For a guest order, use Check submission first."
            : message;
  window.dispatchEvent(
    new CustomEvent<QuestActionFailure>("spice-route:quest-failure", {
      detail: { id, message: hint, status },
    }),
  );
}
