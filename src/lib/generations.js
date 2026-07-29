// Firestore helpers for saving/loading a user's generated content.
// Layout: users/{uid}/generations/{docId}
import { db } from "../firebase.js";
import {
  collection, addDoc, query, orderBy, limit, onSnapshot, serverTimestamp,
} from "firebase/firestore";

export async function saveGeneration(uid, { view, label, content }) {
  if (!uid) throw new Error("Not signed in");
  return addDoc(collection(db, "users", uid, "generations"), {
    view, label: label || view, content, createdAt: serverTimestamp(),
  });
}

// Subscribes to the user's most recent generations; returns an unsubscribe fn.
export function subscribeRecentGenerations(uid, cb, max = 20) {
  const q = query(
    collection(db, "users", uid, "generations"),
    orderBy("createdAt", "desc"),
    limit(max)
  );
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  });
}
