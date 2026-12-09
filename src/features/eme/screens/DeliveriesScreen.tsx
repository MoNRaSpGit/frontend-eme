import { useState } from "react";
import { DAY_CUTOFF_HOUR, money } from "../eme.format";
import { localTotal } from "../eme.menu";
import { askConfirm } from "../../../shared/state/dialog";
import { markDelivered, useEme } from "../eme.store";
import type { Order } from "../eme.types";

// Pestaña "Deliveries" (09/12/2026, pedido de la clienta, EN LOCAL, sin subir):
// cada repartidor con los pedidos que lleva. Ella anota con cuánta plata sale
// (el cambio) y la pantalla dice cuánto tiene que traer de vuelta:
//   cambio + lo cobrado en efectivo de sus pedidos.
// - El costo de envío es plata del repartidor: no suma (localTotal lo descuenta).
// - Pedidos pagados con POS/transferencia no vuelven en efectivo: se ven, pero no suman.
// - "Volvió" cierra la salida: marca como entregado lo que siga en camino, esos
//   pedidos dejan de contar y el cambio se borra.
// El cambio y el cierre se guardan en este equipo (localStorage); si despues se
// quiere que lo vean todos los equipos, hay que pasarlo al servidor.

const CHANGE_KEY = "eme-delivery-change-";
const SETTLED_KEY = "eme-delivery-settled-"; // ids de pedido ya rendidos por ese repartidor (el numero se repite entre cajas)

const PAYMENT_LABEL = { efectivo: "Efectivo", tarjeta: "POS", cuenta: "Cuenta", transferencia: "Transferencia" } as const;

function readSettled(courierId: number): string[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(SETTLED_KEY + courierId) || "[]");
    return Array.isArray(parsed) ? parsed.filter((value) => typeof value === "string") : [];
  } catch {
    return [];
  }
}

function readNumber(key: string): number | null {
  try {
    const raw = window.localStorage.getItem(key);
    const value = raw === null ? NaN : Number(raw);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

function writeValue(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Sin storage: no se guarda, pero la cuenta se sigue viendo.
  }
}

// Inicio del dia comercial actual (corta a las 5 am): lo entregado antes de esto
// no se cuenta como parte de la salida de hoy.
function startOfBusinessDay() {
  const cutoffMs = DAY_CUTOFF_HOUR * 60 * 60 * 1000;
  const shifted = new Date(Date.now() - cutoffMs);
  shifted.setHours(0, 0, 0, 0);
  return shifted.getTime() + cutoffMs;
}

function cashOf(order: Order) {
  return order.payment === "efectivo" ? localTotal(order) : 0;
}

export function DeliveriesScreen() {
  const { orders, couriers } = useEme();
  // Se vuelve a leer del storage cada vez que cambia algo en esta pantalla.
  const [, bump] = useState(0);

  function setChange(courierId: number, text: string) {
    const clean = text.replace(/[^\d]/g, "");
    writeValue(CHANGE_KEY + courierId, clean === "" ? null : clean);
    bump((n) => n + 1);
  }

  async function finishTrip(courierId: number, trip: Order[]) {
    const pending = trip.filter((order) => order.status === "en_camino");
    const plural = pending.length === 1 ? "" : "s";
    if (pending.length > 0 && !(await askConfirm("Marcar " + pending.length + " pedido" + plural + " como entregado" + plural + " y cerrar la salida?", { confirmLabel: "Sí, volvió", cancelLabel: "Todavía no" }))) return;
    pending.forEach((order) => markDelivered(order.id));
    const settled = [...readSettled(courierId), ...trip.map((order) => order.id)].slice(-300);
    writeValue(SETTLED_KEY + courierId, JSON.stringify(settled));
    writeValue(CHANGE_KEY + courierId, null);
    bump((n) => n + 1);
  }

  return (
    <div className="deliv">
      <h2>Deliveries</h2>
      {couriers.length === 0 && <p className="empty">No hay repartidores cargados.</p>}
      <div className="deliv-grid">
        {couriers.map((courier) => {
          const settled = readSettled(courier.id);
          const dayStart = startOfBusinessDay();
          const trip = orders
            .filter((order) => order.courierId === courier.id)
            .filter((order) => !settled.includes(order.id))
            .filter((order) => order.status === "en_camino" || (order.status === "entregado" && order.deliveredAt !== null && new Date(order.deliveredAt).getTime() >= dayStart))
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.number - b.number);
          const change = readNumber(CHANGE_KEY + courier.id) ?? 0;
          const cash = trip.reduce((sum, order) => sum + cashOf(order), 0);
          const mustBring = change + cash;
          const onTheRoad = trip.some((order) => order.status === "en_camino");

          return (
            <section key={courier.id} className="deliv-card">
              <div className="row between">
                <h3>🛵 {courier.name}</h3>
                <span className={onTheRoad ? "deliv-pill road" : "deliv-pill home"}>{onTheRoad ? "En la calle" : "En el local"}</span>
              </div>

              {trip.length === 0 ? (
                <p className="hint">Sin pedidos. Mandale uno desde Pedidos (Delivery → Mandar con {courier.name}).</p>
              ) : (
                <>
                  <ul className="deliv-orders">
                    {trip.map((order) => (
                      <li key={order.id}>
                        <span>
                          <b>#{order.number}</b> {order.clientName || order.address || "Delivery"}
                          {order.status === "entregado" && <small> · entregado ✓</small>}
                        </span>
                        <span className="deliv-amount">
                          {money(localTotal(order))}
                          <small className={order.payment === "efectivo" ? "deliv-tag cash" : "deliv-tag other"}>
                            {PAYMENT_LABEL[order.payment]}
                          </small>
                        </span>
                      </li>
                    ))}
                  </ul>

                  <label className="deliv-change">
                    <span>Sale con</span>
                    <input
                      inputMode="numeric"
                      placeholder="$ 0"
                      value={change ? String(change) : ""}
                      onChange={(event) => setChange(courier.id, event.target.value)}
                    />
                  </label>

                  <div className="deliv-total">
                    <span>Tiene que traer</span>
                    <strong>{money(mustBring)}</strong>
                  </div>
                  <p className="hint">
                    {money(change)} de cambio + {money(cash)} de {trip.filter((order) => cashOf(order) > 0).length} pedido
                    {trip.filter((order) => cashOf(order) > 0).length === 1 ? "" : "s"} en efectivo
                    {trip.some((order) => order.payment !== "efectivo") ? " (POS y transferencia no suman)" : ""}
                  </p>

                  <button type="button" className="btn primary" onClick={() => void finishTrip(courier.id, trip)}>
                    Volvió ✓
                  </button>
                </>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
