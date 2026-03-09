"use client";

import { useEffect, useRef, useState, useCallback } from "react";

const WS_BASE =
  typeof window !== "undefined"
    ? (process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:3001")
    : "ws://localhost:3001";

/** Path to WebSocket endpoint; backend typically serves at /ws */
const WS_PATH = typeof window !== "undefined" ? (process.env.NEXT_PUBLIC_WS_PATH ?? "ws") : "ws";

export type WebSocketStatus = "connecting" | "open" | "closing" | "closed" | "error";

export type UseWebSocketOptions = {
  path?: string;
  /** Optional token for backend auth (e.g. ?token=...) */
  token?: string | null;
  /** If false, do not connect (e.g. wait for token). Default true. */
  connect?: boolean;
  onMessage?: (data: unknown) => void;
  onOpen?: () => void;
  onClose?: (event: CloseEvent) => void;
  onError?: (event: Event) => void;
  reconnect?: boolean;
  reconnectInterval?: number;
  reconnectAttempts?: number;
};

/**
 * Hook to connect to backend WebSocket and read messages.
 * Pauses reconnect when tab is hidden to avoid reload/reset on tab switch.
 */
export function useWebSocket(options: UseWebSocketOptions = {}) {
  const {
    path = "",
    token,
    connect: shouldConnect = true,
    onMessage,
    onOpen,
    onClose,
    onError,
    reconnect = true,
    reconnectInterval = 3000,
    reconnectAttempts = 10,
  } = options;

  const [status, setStatus] = useState<WebSocketStatus>("closed");
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectCountRef = useRef(0);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const connectRef = useRef<() => void>(() => {});
  const shouldConnectRef = useRef(shouldConnect);
  shouldConnectRef.current = shouldConnect;
  const onMessageRef = useRef(onMessage);
  const onOpenRef = useRef(onOpen);
  const onCloseRef = useRef(onClose);
  const onErrorRef = useRef(onError);
  onMessageRef.current = onMessage;
  onOpenRef.current = onOpen;
  onCloseRef.current = onClose;
  onErrorRef.current = onError;

  const connect = useCallback(() => {
    if (typeof window === "undefined") return;
    if (document.visibilityState === "hidden") return;
    const base = WS_BASE.replace(/\/$/, "");
    const segment = path || WS_PATH;
    let url = segment ? `${base}/${segment.replace(/^\//, "")}` : base;
    if (token) {
      const sep = url.includes("?") ? "&" : "?";
      url = `${url}${sep}token=${encodeURIComponent(token)}`;
    }
    setStatus("connecting");
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      setStatus("open");
      reconnectCountRef.current = 0;
      onOpenRef.current?.();
    };

    ws.onmessage = (event: MessageEvent) => {
      let data: unknown;
      try {
        data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
      } catch {
        data = event.data;
      }
      onMessageRef.current?.(data);
    };

    ws.onclose = (event: CloseEvent) => {
      wsRef.current = null;
      setStatus("closed");
      onCloseRef.current?.(event);
      if (reconnect && reconnectCountRef.current < reconnectAttempts && document.visibilityState === "visible") {
        reconnectCountRef.current += 1;
        reconnectTimeoutRef.current = setTimeout(() => connectRef.current(), reconnectInterval);
      }
    };

    ws.onerror = (event: Event) => {
      setStatus("error");
      onErrorRef.current?.(event);
    };
  }, [path, token, reconnect, reconnectInterval, reconnectAttempts]);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    reconnectCountRef.current = reconnectAttempts;
    if (wsRef.current) {
      setStatus("closing");
      wsRef.current.close();
      wsRef.current = null;
    }
  }, [reconnectAttempts]);

  const send = useCallback((data: string | object) => {
    const ws = wsRef.current;
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(typeof data === "string" ? data : JSON.stringify(data));
    }
  }, []);

  useEffect(() => {
    connectRef.current = connect;
    return () => disconnect();
  }, [connect, disconnect]);

  useEffect(() => {
    if (shouldConnectRef.current) queueMicrotask(() => connectRef.current());
  }, [shouldConnect, token]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible" && wsRef.current?.readyState !== WebSocket.OPEN) {
        reconnectCountRef.current = 0;
        connectRef.current();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [connect]);

  return { status, send, connect, disconnect };
}
