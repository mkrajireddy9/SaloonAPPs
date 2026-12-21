"use client";
import { useEffect, useState } from "react";
import { request } from "../../src/api";
type Order = {
  keyId: string;
  amount: number;
  currency: string;
  orderId: string;
};
export default function Checkout() {
  const [order, set] = useState<Order>(),
    [message, show] = useState("Checking invoice…");
  useEffect(() => {
    const id = location.hash.slice(1);
    if (!/^order_[a-zA-Z0-9]+$/.test(id)) {
      show("Invalid order.");
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onerror = () =>
      show("Could not load checkout. Return to Halo and try again.");
    script.onload = () =>
      void request<Order>("/payments/checkout/" + id)
        .then((r) => {
          set(r);
          show("Complete the payment below, then return to Halo.");
        })
        .catch(() =>
          show("Order unavailable. Return to Halo and refresh your invoice."),
        );
    document.body.appendChild(script);
    return () => script.remove();
  }, []);
  return (
    <main
      style={{
        padding: 32,
        maxWidth: 500,
        margin: "clamp(24px, 10vh, 120px) auto",
        width: "calc(100% - 32px)",
        background: "var(--dark)",
        color: "white",
        borderRadius: 22,
      }}
    >
      <h1>Halo Salon</h1>
      <p style={{ marginBlock: 24 }}>{message}</p>
      {order && (
        <button
          style={{
            background: "var(--halo-accent)",
            color: "var(--dark)",
            borderRadius: 12,
            padding: 16,
          }}
          onClick={() => {
            if (!window.Razorpay) return;
            new window.Razorpay({
              key: order.keyId,
              amount: order.amount,
              currency: order.currency,
              order_id: order.orderId,
              name: "Halo Salon",
              description: "Appointment payment",
              handler: () => {
                set(undefined);
                show(
                  "Payment submitted. Return to Halo to check the confirmed balance.",
                );
              },
              modal: {
                ondismiss: () =>
                  show("Checkout closed. You can retry this order."),
              },
            }).open();
          }}
        >
          Pay ₹{order.amount / 100}
        </button>
      )}
    </main>
  );
}
