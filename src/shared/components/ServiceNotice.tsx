import { useEffect, useState } from "react";
import { API_BASE_URL } from "../config/api";

type ServiceNoticeProps = {
  // Modulo del backend que responde /<appPath>/notice (distribuidora, eme, gaby, joker).
  appPath: string;
  // Apps con login mandan su token; las que no tienen login (eme, gaby) no.
  token?: string;
};

type NoticeKind = "reminder" | "overdue";
type NoticeResponse = { active?: boolean; kind?: NoticeKind | null; dueDate?: string | null };

// Avisos de cuota (11/12/2026, pedido explicito): se activan desde Scrum
// (Clientes) con "Recordar" (faltan 2 dias) o "Vencido". Ventana en el medio
// de la pantalla con los datos de Prex y un solo boton, "Aceptar": al
// tocarlo se apaga en el servidor y no vuelve a salir (hasta que se active
// otro desde Scrum). Si el servidor no responde, no pasa nada.
// Este archivo es IGUAL en frontend-distribuidora, -eme, -gaby y -joker.
const PREX = { holder: "Juan Suarez", account: "1853924" };

function parseDay(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function shortDate(iso: string) {
  const date = parseDay(iso);
  return `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function daysLeft(iso: string) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((parseDay(iso).getTime() - today.getTime()) / 86400000);
}

function headline(kind: NoticeKind | null | undefined, dueDate: string | null | undefined) {
  if (kind === "reminder" && dueDate) {
    const left = daysLeft(dueDate);
    const when = left <= 0 ? "hoy" : left === 1 ? "mañana" : `en ${left} días`;
    return `Estimado cliente, le recordamos que la cuota de su servicio vence ${when} (${shortDate(dueDate)}).`;
  }
  if (kind === "reminder") return "Estimado cliente, le recordamos que la cuota de su servicio está próxima a vencer.";
  return dueDate
    ? `Estimado cliente, según nuestros registros la cuota de su servicio se encuentra vencida desde el ${shortDate(dueDate)}.`
    : "Estimado cliente, según nuestros registros la cuota de su servicio se encuentra vencida.";
}

export function ServiceNotice({ appPath, token }: ServiceNoticeProps) {
  const [notice, setNotice] = useState<NoticeResponse | null>(null);

  useEffect(() => {
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
    let cancelled = false;
    fetch(`${API_BASE_URL}/api/v1/${appPath}/notice`, { headers, cache: "no-store" })
      .then((response) => (response.ok ? (response.json() as Promise<NoticeResponse>) : null))
      .then((data) => {
        if (cancelled || !data?.active) return;
        setNotice(data);
        void fetch(`${API_BASE_URL}/api/v1/${appPath}/notice/seen`, { method: "POST", headers }).catch(() => undefined);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [appPath, token]);

  function accept() {
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
    void fetch(`${API_BASE_URL}/api/v1/${appPath}/notice/accept`, { method: "POST", headers }).catch(() => undefined);
    setNotice(null);
  }

  if (!notice) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Aviso sobre su servicio"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        display: "grid",
        placeItems: "center",
        padding: 16,
        background: "rgba(15, 23, 42, 0.6)",
        fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif"
      }}
    >
      <div
        style={{
          width: "min(440px, 100%)",
          display: "grid",
          gap: 14,
          padding: 22,
          borderRadius: 18,
          background: "#ffffff",
          color: "#0f172a",
          boxShadow: "0 20px 50px rgba(0, 0, 0, 0.3)",
          fontSize: 16,
          lineHeight: 1.45
        }}
      >
        <p style={{ margin: 0 }}>
          {headline(notice.kind, notice.dueDate)} <span aria-hidden="true">📅</span>
        </p>
        <p style={{ margin: 0 }}>Para abonar, le dejamos los datos de nuestra cuenta Prex:</p>
        <p style={{ margin: 0, display: "grid", gap: 4, padding: "12px 14px", borderRadius: 12, background: "#f1f5f9" }}>
          <span>
            Titular: <strong>{PREX.holder}</strong>
          </span>
          <span>
            Cuenta Prex: <strong>{PREX.account}</strong>
          </span>
        </p>
        <p style={{ margin: 0 }}>Muchas gracias.</p>
        <button
          type="button"
          onClick={accept}
          style={{
            minHeight: 48,
            border: "none",
            borderRadius: 12,
            background: "#0f172a",
            color: "#ffffff",
            font: "inherit",
            fontWeight: 800,
            cursor: "pointer"
          }}
        >
          Aceptar
        </button>
      </div>
    </div>
  );
}
