// For one-off order flow: verifies the signature Razorpay Checkout returns
// client-side after a successful payment, then marks the user active.
// (Subscriptions are primarily confirmed via webhook.js instead, since
// subscription lifecycle events — renewals, failures, cancellations — only
// arrive there.)
import crypto from "crypto";
import { getAdminDb } from "../../lib/firebaseAdmin.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: { message: "Method not allowed" } });

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, uid, planId } = req.body || {};
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !uid) {
    return res.status(400).json({ error: { message: "Missing required fields" } });
  }

  const expected = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest("hex");

  if (expected !== razorpay_signature) {
    return res.status(400).json({ error: { message: "Invalid payment signature" } });
  }

  try {
    const db = getAdminDb();
    await db.doc(`users/${uid}/billing/subscription`).set({
      provider: "razorpay",
      status: "active",
      planId: planId || null,
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      updatedAt: new Date().toISOString(),
    }, { merge: true });
    res.status(200).json({ verified: true });
  } catch (err) {
    res.status(500).json({ error: { message: err.message } });
  }
}
