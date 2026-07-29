import Stripe from "stripe";
import { PLANS } from "../../lib/plans.js";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: { message: "Method not allowed" } });

  const { planId, uid, email } = req.body || {};
  const plan = PLANS[planId];
  if (!plan?.stripePriceId) return res.status(400).json({ error: { message: "Unknown or unconfigured plan" } });
  if (!uid) return res.status(400).json({ error: { message: "Missing uid" } });

  try {
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: plan.stripePriceId, quantity: 1 }],
      customer_email: email,
      client_reference_id: uid, // ties the Stripe session back to the Firebase user
      metadata: { uid, planId },
      subscription_data: { metadata: { uid, planId } },
      success_url: `${process.env.PUBLIC_APP_URL}/?checkout=success`,
      cancel_url: `${process.env.PUBLIC_APP_URL}/?checkout=cancelled`,
    });
    res.status(200).json({ url: session.url });
  } catch (err) {
    res.status(500).json({ error: { message: err.message } });
  }
}
