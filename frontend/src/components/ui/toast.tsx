"use client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { CheckCircle, AlertCircle, X } from "lucide-react";

type Notify = (message: string, kind?: "success" | "error") => void;
const ToastContext = createContext<Notify>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<{ message: string; kind: "success" | "error" } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function notify(message: string, kind: "success" | "error" = "success") {
    if (timer.current) clearTimeout(timer.current);
    setNotice({ message, kind });
    timer.current = setTimeout(() => setNotice(null), 5000);
  }
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return (
    <ToastContext.Provider value={notify}>
      {children}
      {notice && (
        <div
          className={`app-toast ${notice.kind}`}
          role={notice.kind === "error" ? "alert" : "status"}
        >
          {notice.kind === "success" ? <CheckCircle size={20} /> : <AlertCircle size={20} />}
          <span>{notice.message}</span>
          <button
            className="icon-btn"
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setNotice(null)}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </ToastContext.Provider>
  );
}
