"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useWebSocket, type WebSocketStatus } from "@/lib/websocket";
import { api } from "@/lib/api";

type WebSocketContextValue = {
  status: WebSocketStatus;
  lastMessage: unknown;
  messages: unknown[];
  clearMessages: () => void;
};

const WebSocketContext = createContext<WebSocketContextValue | null>(null);

const MAX_MESSAGES = 100;

export function WebSocketProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<unknown[]>([]);
  const [wsToken, setWsToken] = useState<string | null>(null);

  useEffect(() => {
    api.getWsToken().then((r) => setWsToken(r.token)).catch(() => setWsToken(null));
  }, []);

  const handleMessage = useCallback((data: unknown) => {
    const msg = data as { type?: string };
    if (msg?.type === "user-update" && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("auth:login-success"));
    }
    setMessages((prev) => [...prev.slice(-(MAX_MESSAGES - 1)), data]);
  }, []);

  const { status, lastMessage } = useWebSocket({
    token: wsToken,
    path: "ws",
    onMessage: handleMessage,
  });

  const clearMessages = useCallback(() => setMessages([]), []);

  const value = useMemo<WebSocketContextValue>(
    () => ({
      status,
      lastMessage,
      messages,
      clearMessages,
    }),
    [status, lastMessage, messages, clearMessages]
  );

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
