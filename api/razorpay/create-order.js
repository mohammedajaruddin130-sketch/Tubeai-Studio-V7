import Razorpay from "razorpay";
import { PLANS } from "../../lib/plans.js";

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: { message: "Method not allowed" } });

  const { planId, uid } = req.body || {};
  const plan = PLANS[planId];
  if (!plan) return res.status(400).json({ error: { message: "Unknown plan" } });
  if (!uid) return res.status(400).json({ error: { message: "Missing uid" } });

  try {
    if (plan.razorpayPlanId) {
      // Recurring subscription
      const subscription = await razorpay.subscriptions.create({
        plan_id: plan.razorpayPlanId,
        customer_notify: 1,
        total_count: 120, // ~10 years of monthly cycles; effectively "until cancelled"
        notes: { uid, planId },
      });
      return res.status(200).json({ type: "subscription", subscriptionId: subscription.id, keyId: process.env.RAZORPAY_KEY_ID });
    } else {
      // Fallback: one-time order (e.g. if you haven't set up a Razorpay Plan yet)
      const order = await razorpay.orders.create({
        amount: plan.priceINR,
        currency: "INR",
        notes: { uid, planId },
      });
      return res.status(200).json({ type: "order", orderId: order.id, amount: order.amount, keyId: process.env.RAZORPAY_KEY_ID });
    }
  } catch (err) {
    res.status(500).json({ error: { message: err.message } });
  }
}
