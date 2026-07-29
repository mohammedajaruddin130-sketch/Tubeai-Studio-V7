// Client-side helpers: read-only subscription status, plus initiating
// checkout with either provider. Actual status writes only ever happen
// server-side (webhooks), never from this file.
import { db, auth } from "../firebase.js";
import { doc, onSnapshot } from "firebase/firestore";

export function subscribeSubscriptionStatus(uid, cb) {
  if (!uid) return () => {};
  return onSnapshot(doc(db, "users", uid, "billing", "subscription"), (snap) => {
    cb(snap.exists() ? snap.data() : { status: "free" });
  });
}

export async function startStripeCheckout(planId) {
  const user = auth.currentUser;
  if (!user) throw new Error("Not signed in");
  const res = await fetch("/api/stripe/create-checkout-session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ planId, uid: user.uid, email: user.email }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  window.location.href = data.url;
}

export async function startRazorpayCheckout(planId, onDone) {
  const user = auth.currentUser;
  if (!user) throw new Error("Not signed in");

  const res = await fetch("/api/razorpay/create-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ planId, uid: user.uid }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);

  // Razorpay Checkout.js must be loaded via <script src="https://checkout.razorpay.com/v1/checkout.js">
  if (!window.Razorpay) throw new Error("Razorpay Checkout script not loaded");

  const options = {
    key: data.keyId,
    name: "TubeAI Studio",
    ...(data.type === "subscription"
      ? { subscription_id: data.subscriptionId }
      : { order_id: data.orderId, amount: data.amount, currency: "INR" }),
    prefill: { email: user.email },
    handler: async (response) => {
      if (data.type === "order") {
        // One-time order flow needs explicit signature verification
        await fetch("/api/razorpay/verify-payment", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...response, uid: user.uid, planId }),
        });
      }
      // Subscription flow status arrives via webhook shortly after.
      onDone?.();
    },
  };
  new window.Razorpay(options).open();
}
