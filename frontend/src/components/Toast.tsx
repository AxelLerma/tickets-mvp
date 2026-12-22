"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

type TipoToast = "exito" | "error" | "info";

interface ToastItem {
  id: number;
  texto: string;
  tipo: TipoToast;
}

interface ToastContexto {
  mostrarToast: (texto: string, tipo?: TipoToast) => void;
}

const ToastContext = createContext<ToastContexto | null>(null);

const ESTILO_TIPO: Record<TipoToast, string> = {
  exito: "border-institucional bg-institucional text-white",
  error: "border-error bg-error text-white",
  info: "border-ciruela bg-ciruela text-white",
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const mostrarToast = useCallback((texto: string, tipo: TipoToast = "exito") => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, texto, tipo }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  return (
    <ToastContext.Provider value={{ mostrarToast }}>
      {children}
      <div className="pointer-events-none fixed bottom-4 left-4 z-50 flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`animar-toast pointer-events-auto rounded-md border px-4 py-2.5 text-sm font-medium shadow-lg ${ESTILO_TIPO[t.tipo]}`}
          >
            {t.texto}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast debe usarse dentro de ToastProvider");
  }
  return ctx;
}