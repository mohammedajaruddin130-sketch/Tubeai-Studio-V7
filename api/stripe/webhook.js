import Stripe from "stripe";
import { getAdminDb } from "../../lib/firebaseAdmin.js";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// Stripe requires the RAW request body to verify the webhook signature —
// disable Vercel's automatic JSON body parsing for this route.
export const config = { api: { bodyParser: false } };

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();

  const sig = req.headers["stripe-signature"];
  let event;
  try {
    const rawBody = await readRawBody(req);
    event = stripe.webhooks.constructEvent(rawBody, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error("Stripe webhook signature verification failed:", err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  const db = getAdminDb();

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object;
        const uid = session.client_reference_id || session.metadata?.uid;
        if (uid) {
          await db.doc(`users/${uid}/billing/subscription`).set({
            provider: "stripe",
            status: "active",
            planId: session.metadata?.planId || null,
            stripeCustomerId: session.customer,
            stripeSubscriptionId: session.subscription,
            updatedAt: new Date().toISOString(),
          }, { merge: true });
        }
        break;
      }
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = event.data.object;
        const uid = sub.metadata?.uid;
        if (uid) {
          await db.doc(`users/${uid}/billing/subscription`).set({
            provider: "stripe",
            status: sub.status, // active, past_due, canceled, etc.
            planId: sub.metadata?.planId || null,
            stripeCustomerId: sub.customer,
            stripeSubscriptionId: sub.id,
            currentPeriodEnd: sub.current_period_end,
            updatedAt: new Date().toISOString(),
          }, { merge: true });
        }
        break;
      }
      default:
        break; // ignore other event types
    }
    res.status(200).json({ received: true });
  } catch (err) {
    console.error("Stripe webhook handler error:", err);
    res.status(500).json({ error: { message: err.message } });
  }
}
