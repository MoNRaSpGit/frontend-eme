import { useState } from "react";
import { SalesLineChart } from "../components/SalesLineChart";
import { useEme } from "../eme.store";
import { businessDate, money } from "../eme.format";
import { localTotal, SHIPPING_PRODUCT_ID } from "../eme.menu";
import type { Order, Payment } from "../eme.types";

// Igual que el "Mes" de Joker: selector de mes, total y ganancia, semanas
// desplegables con sus dias y, abajo, el grafico historico por mes.
const MONTH_NAMES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const MONTH_SHORT = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const WEEKDAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

// Total por dia, solo con pedidos reales entregados (18/11/2026: se sacaron los
// meses de ejemplo). La app trae los pedidos desde el 1ro del mes pasado.
function dayTotals(year: number, month: number, orders: Order[], now: Date, field: "total" | "profit" = "total"): number[] {
  const days = new Date(year, month + 1, 0).getDate();
  const totals = Array(days).fill(0) as number[];
  void now;
  for (const order of orders) {
    const created = businessDate(order.createdAt);
    if (order.status === "entregado" && created.getFullYear() === year && created.getMonth() === month)
      // 19/11/2026: ganancia real = venta - costo de los productos (no un %).
      totals[created.getDate() - 1] += field === "total" ? localTotal(order) : localTotal(order) - (order.cost ?? 0);
  }
  return totals;
}

const PAYMENT_LABELS: Record<Payment, string> = { efectivo: "Efectivo", tarjeta: "POS", transferencia: "Transferencia", cuenta: "Cuenta corriente" };

// Desglose de un dia (01/12/2026): con que se pago y que se vendio. Mismos pedidos
// que cuentan en el total del dia (entregados) y sin el costo de envio.
function dayDetail(year: number, month: number, day: number, orders: Order[]) {
  const byPayment = new Map<Payment, number>();
  const products = new Map<string, number>();
  let count = 0;
  for (const order of orders) {
    const created = businessDate(order.createdAt);
    if (order.status !== "entregado" || created.getFullYear() !== year || created.getMonth() !== month || created.getDate() !== day) continue;
    count += 1;
    byPayment.set(order.payment, (byPayment.get(order.payment) ?? 0) + localTotal(order));
    for (const line of order.lines) {
      if (line.productId === SHIPPING_PRODUCT_ID) continue;
      const name = line.baseName ?? line.name;
      products.set(name, (products.get(name) ?? 0) + line.qty);
    }
  }
  return {
    count,
    payments: [...byPayment.entries()].sort((a, b) => b[1] - a[1]),
    products: [...products.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  };
}

export function MesScreen() {
  const { orders } = useEme();
  const [openDay, setOpenDay] = useState<string | null>(null);
  const now = businessDate(); // dia comercial (corte 3 am)
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [openWeeks, setOpenWeeks] = useState<Set<number>>(new Set([1]));

  const totals = dayTotals(year, month, orders, now);
  const profits = dayTotals(year, month, orders, now, "profit");
  const monthTotal = totals.reduce((sum, value) => sum + value, 0);
  const monthProfit = profits.reduce((sum, value) => sum + value, 0);

  // Semana 1 = dias 1-7, 2 = 8-14, 3 = 15-21, 4 = 22 en adelante (como en Joker).
  const weeks = [1, 2, 3, 4].map((number) => {
    const days = totals
      .map((total, index) => ({ day: index + 1, total, profit: profits[index] }))
      .filter((item) => Math.min(4, Math.ceil(item.day / 7)) === number)
      .map((item) => ({
        ...item,
        weekday: WEEKDAYS[new Date(year, month, item.day).getDay()],
        date: String(item.day).padStart(2, "0") + "/" + String(month + 1).padStart(2, "0") + "/" + year
      }));
    return { number, days, total: days.reduce((sum, item) => sum + item.total, 0), profit: days.reduce((sum, item) => sum + item.profit, 0) };
  });

  const history = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
    const total = dayTotals(date.getFullYear(), date.getMonth(), orders, now).reduce((sum, value) => sum + value, 0);
    return { key: date.getFullYear() + "-" + date.getMonth(), label: MONTH_SHORT[date.getMonth()], total, highlight: index === 5 };
  });

  function toggleWeek(number: number) {
    setOpenWeeks((current) => {
      const next = new Set(current);
      if (next.has(number)) next.delete(number);
      else next.add(number);
      return next;
    });
  }

  function shiftMonth(delta: number) {
    const date = new Date(year, month + delta, 1);
    setYear(date.getFullYear());
    setMonth(date.getMonth());
    setOpenWeeks(new Set([1]));
  }

  return (
    <section>
      <div className="mes-head">
        <p className="hint">Mes</p>
        <div className="mes-selector">
          <button type="button" className="btn small" onClick={() => shiftMonth(-1)} aria-label="Mes anterior">
            ‹
          </button>
          <h2>
            {MONTH_NAMES[month]} {year}
          </h2>
          <button type="button" className="btn small" onClick={() => shiftMonth(1)} aria-label="Mes siguiente">
            ›
          </button>
        </div>
      </div>

      <div className="panel-top">
        <div className="stat hero">
          <span>Total del mes</span>
          <b>{money(monthTotal)}</b>
        </div>
        <div className="stat">
          <span>Ganancia</span>
          <b className="ok">{money(monthProfit)}</b>
        </div>
      </div>

      {weeks.map((week) => {
        const open = openWeeks.has(week.number);
        return (
          <div key={week.number} className="mes-week">
            <button type="button" className="mes-week-head" onClick={() => toggleWeek(week.number)} aria-expanded={open}>
              <span className="mes-arrow">{open ? "▾" : "▸"}</span>
              <h3>Semana {week.number}</h3>
              <span className="mes-week-totals">
                <b>{money(week.total)}</b>
                <small className="ok">+{money(week.profit)}</small>
              </span>
            </button>
            {open && (
              <table className="mes-table">
                <thead>
                  <tr>
                    <th>Día</th>
                    <th>Fecha</th>
                    <th className="num">Total</th>
                    <th className="num">Ganancia</th>
                  </tr>
                </thead>
                <tbody>
                  {week.days.map((item) => {
                    const dayKey = year + "-" + month + "-" + item.day;
                    const dayOpen = openDay === dayKey;
                    const detail = dayOpen ? dayDetail(year, month, item.day, orders) : null;
                    return [
                      <tr
                        key={item.day}
                        className={(item.total === 0 ? "empty-row" : "day-row") + (dayOpen ? " day-open" : "")}
                        onClick={item.total === 0 ? undefined : () => setOpenDay(dayOpen ? null : dayKey)}
                      >
                        <td>
                          {item.total === 0 ? "" : dayOpen ? "▾ " : "▸ "}
                          {item.weekday}
                        </td>
                        <td>{item.date}</td>
                        <td className="num">{money(item.total)}</td>
                        <td className="num ok">{item.total > 0 ? money(item.profit) : "-"}</td>
                      </tr>,
                      detail && (
                        <tr key={item.day + "-detail"} className="day-detail">
                          <td colSpan={4}>
                            <p className="hint">
                              {detail.count} {detail.count === 1 ? "pedido" : "pedidos"}
                            </p>
                            <h4>Cómo se pagó</h4>
                            {detail.payments.map(([payment, amount]) => (
                              <div key={payment} className="day-line">
                                <span>{PAYMENT_LABELS[payment] ?? payment}</span>
                                <b>{money(amount)}</b>
                              </div>
                            ))}
                            <h4>Qué se vendió</h4>
                            {detail.products.map(([name, qty]) => (
                              <div key={name} className="day-line">
                                <span>{name}</span>
                                <b>{qty}</b>
                              </div>
                            ))}
                          </td>
                        </tr>
                      )
                    ];
                  })}
                </tbody>
              </table>
            )}
          </div>
        );
      })}

      <div className="card">
        <h3>Ventas por mes</h3>
        <SalesLineChart points={history} ariaLabel="Ventas por mes" />
      </div>
      <p className="hint">Ganancia según lo que gana cada producto vendido.</p>
    </section>
  );
}
