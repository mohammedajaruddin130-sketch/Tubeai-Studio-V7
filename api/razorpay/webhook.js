import crypto from "crypto";
import { getAdminDb } from "../../lib/firebaseAdmin.js";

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

  const rawBody = await readRawBody(req);
  const signature = req.headers["x-razorpay-signature"];
  const expected = crypto
    .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest("hex");

  if (signature !== expected) {
    console.error("Razorpay webhook signature mismatch");
    return res.status(400).json({ error: { message: "Invalid signature" } });
  }

  const event = JSON.parse(rawBody.toString("utf8"));
  const db = getAdminDb();

  try {
    const entity = event.payload?.subscription?.entity || event.payload?.payment?.entity;
    const uid = entity?.notes?.uid;

    if (uid) {
      const statusMap = {
        "subscription.activated": "active",
        "subscription.charged": "active",
        "subscription.completed": "active",
        "subscription.cancelled": "canceled",
        "subscription.halted": "past_due",
        "subscription.pending": "past_due",
      };
      const status = statusMap[event.event];
      if (status) {
        await db.doc(`users/${uid}/billing/subscription`).set({
          provider: "razorpay",
          status,
          planId: entity?.notes?.planId || null,
          razorpaySubscriptionId: entity?.id,
          updatedAt: new Date().toISOString(),
        }, { merge: true });
      }
    }
    res.status(200).json({ received: true });
  } catch (err) {
    console.error("Razorpay webhook handler error:", err);
    res.status(500).json({ error: { message: err.message } });
  }
}
