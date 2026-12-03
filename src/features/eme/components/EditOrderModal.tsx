import { useState } from "react";
import { ProductPicker } from "./ProductPicker";
import { pizzaExtrasFor, SHIPPING_OPTIONS, SHIPPING_PRODUCT_ID, SURCHARGE_PRODUCT_ID, surchargePct } from "../eme.menu";
import { editOrder, productsOf, useEme } from "../eme.store";
import type { Order, OrderLine } from "../eme.types";

// Editar pedido (20/11/2026): se cambian los productos (sumar otra coca, sacar
// algo) y se recalculan total y ganancia. Cliente, pago y entrega no cambian.
export function EditOrderModal({ order, onClose }: { order: Order; onClose: () => void }) {
  const eme = useEme();
  const products = productsOf(eme);
  // El costo de los agregados de pizza no viene guardado en el renglon: se
  // recalcula con la lista de agregados de ese tamaño.
  // Costo de envio (20/11/2026): se edita aparte, no como un producto.
  const [shipping, setShipping] = useState<number>(() => order.lines.find((line) => line.productId === SHIPPING_PRODUCT_ID)?.price ?? 0);
  const [lines, setLines] = useState<OrderLine[]>(() =>
    order.lines.filter((line) => line.productId !== SHIPPING_PRODUCT_ID && line.productId !== SURCHARGE_PRODUCT_ID).map((line) => {
      const product = products.find((item) => item.id === line.productId);
      const extras = product ? pizzaExtrasFor(product) : [];
      const extraCost = (line.extras ?? []).reduce((sum, label) => sum + (extras.find((extra) => extra.label === label)?.cost ?? 0), 0);
      return { ...line, extraCost };
    })
  );
  const [saving, setSaving] = useState(false);
  // Recargo de tarjeta (02/12/2026): se recalcula con el mismo % sobre los productos nuevos.
  const surchargeOld = order.lines.find((line) => line.productId === SURCHARGE_PRODUCT_ID);
  const pct = surchargeOld ? surchargePct(surchargeOld.name) : null;
  const productsSubtotal = lines.reduce((sum, line) => sum + line.price * line.qty, 0);
  const surcharge = surchargeOld && pct ? { ...surchargeOld, price: Math.round((productsSubtotal * pct) / 100), qty: 1 } : null;
  const total = productsSubtotal + (surcharge?.price ?? 0) + shipping;

  async function save() {
    if (lines.length === 0 || saving) return;
    setSaving(true);
    const withShipping = [
      ...lines,
      ...(surcharge && surcharge.price > 0 ? [surcharge] : []),
      ...(shipping > 0 ? [{ productId: SHIPPING_PRODUCT_ID, name: "Costo de envío", price: shipping, qty: 1, extras: [], removed: [] }] : [])
    ];
    const ok = await editOrder(order.id, withShipping);
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal edit-order-modal" onClick={(event) => event.stopPropagation()}>
        <h2>Editar pedido #{order.number}</h2>
        <ProductPicker lines={lines} onChange={setLines} searchOnly />
        {lines.length === 0 && <p className="error">El pedido quedó vacío. Si no va más, usá "Anular pedido".</p>}
        {surcharge ? <p className="hint">💳 {surcharge.name}: $ {surcharge.price.toLocaleString("es-UY")} (se recalcula solo)</p> : null}
        <p className="hint">🛵 Costo de envío</p>
        <div className="shipping-options">
          {SHIPPING_OPTIONS.map((value) => (
            <button key={value} type="button" className={shipping === value ? "kind-toggle on" : "kind-toggle"} onClick={() => setShipping(value)}>
              {value === 0 ? "Sin envío" : "$ " + value}
            </button>
          ))}
        </div>
        <div className="modal-actions">
          <button type="button" className="btn primary" disabled={saving || lines.length === 0} onClick={() => void save()}>
            {saving ? "Guardando…" : "Guardar cambios · $ " + Math.round(total).toLocaleString("es-UY")}
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}
