"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useWebSocket, type WebSocketStatus } from "@/lib/websocket";
import { api } from "@/lib/api";

type WebSocketContextValue = {
  status: WebSocketStatus;
};

const WebSocketContext = createContext<WebSocketContextValue | null>(null);

export function WebSocketProvider({ children }: { children: ReactNode }) {
  const [wsToken, setWsToken] = useState<string | null>(null);

  useEffect(() => {
    api.getWsToken().then((r) => setWsToken(r.token)).catch(() => setWsToken(null));
  }, []);

  const handleMessage = useCallback((data: unknown) => {
    const msg = data as { type?: string };
    if (msg?.type === "user-update" && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("auth:login-success"));
    }
  }, []);

  const { status } = useWebSocket({
    token: wsToken,
    path: "ws",
    onMessage: handleMessage,
    connect: !!wsToken,
  });

  const value = useMemo<WebSocketContextValue>(() => ({ status }), [status]);

  return (
    <WebSocketContext.Provider value={value}>{children}</WebSocketContext.Provider>
  );
}

export function useWebSocketContext(): WebSocketContextValue {
  const ctx = useContext(WebSocketContext);
  if (!ctx) {
    throw new Error("useWebSocketContext must be used within WebSocketProvider");
  }
  return ctx;
}

/** Use when component might render outside WebSocketProvider; returns null if not available. */
export function useWebSocketContextOptional(): WebSocketContextValue | null {
  return useContext(WebSocketContext);
}
