// Server-side only. Uses the Firebase Admin SDK, which BYPASSES
// firestore.rules entirely — this is intentional: webhook handlers are the
// one trusted writer of billing/subscription status. Never let client code
// write these fields directly (see firestore.rules: billing subcollection
// is read-only from the client).
import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

function getServiceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (!raw) throw new Error("Missing FIREBASE_SERVICE_ACCOUNT_KEY env var");
  // Accept either raw JSON or base64-encoded JSON (base64 is handy for
  // pasting a multi-line key into a single-line env var on some hosts).
  const json = raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
  return JSON.parse(json);
}

export function getAdminDb() {
  if (!getApps().length) {
    initializeApp({ credential: cert(getServiceAccount()) });
  }
  return getFirestore();
}
