import { useState, useEffect, useCallback, useRef } from "react";
import {
  onAuthStateChanged, signOut,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, signInWithPopup,
} from "firebase/auth";
import { auth, googleProvider, db } from "./firebase.js";
import { saveGeneration } from "./lib/generations.js";
import { subscribeSubscriptionStatus, startStripeCheckout, startRazorpayCheckout } from "./lib/billing.js";

/* ═══════════════════════════════════════════════════════════════════
   DESIGN TOKENS
   Palette: Obsidian (#0D0E14) · Ink (#161820) · Card (#1C1E28)
   Primary: Electric Indigo (#5B5FED) · Cyan spark (#22D3EE)
   Accents: Rose (#F43F5E) · Amber (#F59E0B) · Emerald (#10B981)
   Signature: Animated gradient aurora stripe behind the top header
═══════════════════════════════════════════════════════════════════ */

const T = {
  bg: "#0D0E14",
  ink: "#161820",
  card: "#1C1E28",
  cardHi: "#21243200",
  border: "#2A2D3E",
  borderHi: "#5B5FED66",
  primary: "#5B5FED",
  primaryDim: "#5B5FED22",
  cyan: "#22D3EE",
  cyanDim: "#22D3EE18",
  rose: "#F43F5E",
  roseDim: "#F43F5E18",
  amber: "#F59E0B",
  amberDim: "#F59E0B18",
  emerald: "#10B981",
  emeraldDim: "#10B98118",
  text: "#E8EAFF",
  muted: "#6B7280",
  subtle: "#374151",
  grad: "linear-gradient(135deg,#5B5FED,#22D3EE)",
  gradRose: "linear-gradient(135deg,#F43F5E,#F59E0B)",
};

/* ─── ANTHROPIC API CALL ─────────────────────────────────────────── */
// Routed through a local proxy (server/index.js) so the API key stays
// server-side rather than shipping in the browser bundle.
async function askClaude(prompt, systemPrompt = "") {
  const res = await fetch("/api/claude", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 1000,
      system: systemPrompt || "You are TubeAI Studio, a professional YouTube content strategy AI. Be specific, creative, and action-oriented. Format output clearly with sections when appropriate.",
      messages: [{ role: "user", content: prompt }],
    }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return data.content?.[0]?.text || "";
}

/* ─── ICONS ──────────────────────────────────────────────────────── */
const Ic = ({ n, s = 18, c = "currentColor" }) => {
  const paths = {
    home: "M3 12l9-9 9 9M5 10v9a1 1 0 001 1h4v-5h4v5h4a1 1 0 001-1v-9",
    fire: "M12 2c0 6-6 8-6 14a6 6 0 0012 0c0-6-6-8-6-14zM9 17a3 3 0 006 0c0-3-3-4-3-7-0 3-3 4-3 7z",
    news: "M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10l4 4v10a2 2 0 01-2 2zM9 12h6M9 16h4",
    bulb: "M9 18h6M10 22h4M12 2a7 7 0 017 7c0 2.5-1.3 4.7-3.3 6H8.3A7.1 7.1 0 015 9a7 7 0 017-7z",
    zap:  "M13 2L3 14h9l-1 8 10-12h-9l1-8z",
    search:"M21 21l-4.35-4.35M17 11A6 6 0 115 11a6 6 0 0112 0z",
    tag:  "M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82zM7 7h.01",
    file: "M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6zM14 2v6h6M16 13H8M16 17H8M10 9H8",
    img:  "M21 15l-5-5L5 21M21 3H3v18M9 3v18",
    film: "M2 8h20M2 16h20M6 2v20M18 2v20M2 2h20v20H2z",
    mic:  "M12 1a3 3 0 013 3v8a3 3 0 01-6 0V4a3 3 0 013-3zM19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8",
    cal:  "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z",
    bar:  "M18 20V10M12 20V4M6 20v-6",
    cloud:"M21 15a4 4 0 00-4-4H5.5a4.5 4.5 0 000 9H17a4 4 0 004-4z",
    user: "M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z",
    out:  "M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9",
    copy: "M8 4H6a2 2 0 00-2 2v12a2 2 0 002 2h8a2 2 0 002-2v-2M8 4h8l4 4v10a2 2 0 01-2 2h-2M8 4v10a2 2 0 002 2h8",
    down: "M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3",
    check:"M20 6L9 17l-5-5",
    spark:"M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z",
    x:    "M18 6L6 18M6 6l12 12",
    menu: "M3 12h18M3 6h18M3 18h18",
    play: "M5 3l14 9-14 9V3z",
    yt:   "M22.54 6.42a2.78 2.78 0 00-1.95-1.96C18.88 4 12 4 12 4s-6.88 0-8.59.46A2.78 2.78 0 001.46 6.42 29.1 29.1 0 001 12a29.1 29.1 0 00.46 5.58 2.78 2.78 0 001.95 1.96C5.12 20 12 20 12 20s6.88 0 8.59-.46a2.78 2.78 0 001.95-1.96A29.1 29.1 0 0023 12a29.1 29.1 0 00-.46-5.58z",
    strd: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
    ai:   "M12 2a2 2 0 012 2v1a2 2 0 002 2h1a2 2 0 010 4h-1a2 2 0 00-2 2v1a2 2 0 01-4 0v-1a2 2 0 00-2-2H7a2 2 0 010-4h1a2 2 0 002-2V4a2 2 0 012-2z",
    trend:"M22 7l-8.5 8.5-5-5L1 18M16 7h6v6",
  };
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[n] || ""} />
      {n === "yt" && <polygon points="10 15 15 12 10 9 10 15" fill={c} stroke="none" />}
    </svg>
  );
};

/* ─── UI PRIMITIVES ──────────────────────────────────────────────── */
const css = (obj) => Object.entries(obj).map(([k,v])=>`${k.replace(/([A-Z])/g,'-$1').toLowerCase()}:${v}`).join(';');

function Card({ children, glow, style = {} }) {
  const [hov, setHov] = useState(false);
  return (
    <div
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        background: T.card, borderRadius: 16,
        border: `1px solid ${hov && glow ? T.borderHi : T.border}`,
        boxShadow: hov && glow ? `0 0 24px ${T.primary}18` : "none",
        transition: "border-color .2s, box-shadow .2s",
        ...style,
      }}
    >{children}</div>
  );
}

function Btn({ children, onClick, v = "primary", size = "md", loading, icon, full, disabled }) {
  const styles = {
    primary: { background: T.grad, color: "#fff", border: "none" },
    ghost:   { background: T.primaryDim, color: T.primary, border: `1px solid ${T.borderHi}` },
    subtle:  { background: T.card, color: T.text, border: `1px solid ${T.border}` },
    rose:    { background: T.roseDim, color: T.rose, border: `1px solid ${T.rose}44` },
    cyan:    { background: T.cyanDim, color: T.cyan, border: `1px solid ${T.cyan}44` },
    emerald: { background: T.emeraldDim, color: T.emerald, border: `1px solid ${T.emerald}44` },
  };
  const sizes = { sm: "6px 14px", md: "10px 20px", lg: "13px 28px" };
  const fontSize = { sm: 12, md: 14, lg: 15 };
  return (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      style={{
        ...styles[v], padding: sizes[size], fontSize: fontSize[size],
        borderRadius: 10, fontWeight: 600, fontFamily: "inherit",
        cursor: disabled || loading ? "not-allowed" : "pointer",
        opacity: disabled ? 0.5 : 1,
        display: "inline-flex", alignItems: "center", gap: 7,
        width: full ? "100%" : undefined, justifyContent: full ? "center" : undefined,
        transition: "opacity .15s", whiteSpace: "nowrap",
      }}
    >
      {loading
        ? <span style={{ width: 14, height: 14, border: "2px solid currentColor", borderTopColor: "transparent", borderRadius: "50%", display: "inline-block", animation: "spin .7s linear infinite" }} />
        : icon && <Ic n={icon} s={15} c="currentColor" />}
      {children}
    </button>
  );
}

function Input({ label, value, onChange, placeholder, type = "text", rows, mono }) {
  const base = {
    background: T.ink, border: `1px solid ${T.border}`, color: T.text,
    borderRadius: 10, padding: "11px 14px", fontSize: 14, outline: "none",
    fontFamily: mono ? "monospace" : "inherit", width: "100%", boxSizing: "border-box",
    resize: rows ? "vertical" : undefined, colorScheme: "dark",
  };
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {label && <span style={{ fontSize: 11, fontWeight: 700, color: T.muted, letterSpacing: "0.08em", textTransform: "uppercase" }}>{label}</span>}
      {rows
        ? <textarea value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} rows={rows} style={base} />
        : <input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} style={base} />}
    </label>
  );
}

function Badge({ children, color = T.primary }) {
  return (
    <span style={{
      background: color + "22", color, border: `1px solid ${color}44`,
      borderRadius: 20, padding: "3px 10px", fontSize: 11, fontWeight: 700, letterSpacing: "0.04em",
    }}>{children}</span>
  );
}

function Spinner({ label = "Generating with AI…" }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, color: T.muted, padding: "24px 0" }}>
      <div style={{ width: 22, height: 22, border: `2px solid ${T.border}`, borderTop: `2px solid ${T.primary}`, borderRadius: "50%", animation: "spin .7s linear infinite", flexShrink: 0 }} />
      <span style={{ fontSize: 14 }}>{label}</span>
    </div>
  );
}

function CopyBtn({ text }) {
  const [done, setDone] = useState(false);
  const copy = () => { navigator.clipboard?.writeText(text); setDone(true); setTimeout(() => setDone(false), 2000); };
  return (
    <Btn v="subtle" size="sm" icon={done ? "check" : "copy"} onClick={copy}>
      {done ? "Copied!" : "Copy"}
    </Btn>
  );
}

function OutputBox({ content, label, view }) {
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  if (!content) return null;

  const save = async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) return; // signed out — Save button is hidden below anyway
    setSaving(true);
    try {
      await saveGeneration(uid, { view: view || label || "output", label, content });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      console.error("Failed to save generation:", e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card style={{ padding: 20, marginTop: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
        {label && <span style={{ fontSize: 13, fontWeight: 700, color: T.muted }}>{label}</span>}
        <div style={{ display: "flex", gap: 8, marginLeft: "auto" }}>
          {auth.currentUser && (
            <Btn v="subtle" size="sm" icon={saved ? "check" : "spark"} loading={saving} onClick={save}>
              {saved ? "Saved!" : "Save"}
            </Btn>
          )}
          <CopyBtn text={content} />
          <Btn v="subtle" size="sm" icon="down" onClick={() => {
            const blob = new Blob([content], { type: "text/plain" });
            const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `${label || "output"}.txt` });
            a.click();
          }}>Export</Btn>
        </div>
      </div>
      <pre style={{ color: T.text, fontSize: 13, lineHeight: 1.85, whiteSpace: "pre-wrap", margin: 0, fontFamily: "monospace", background: T.ink, padding: 18, borderRadius: 10, maxHeight: 480, overflowY: "auto" }}>
        {content}
      </pre>
    </Card>
  );
}

function SectionHeader({ title, subtitle }) {
  return (
    <div style={{ marginBottom: 28 }}>
      <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: T.text }}>{title}</h2>
      {subtitle && <p style={{ margin: "6px 0 0", color: T.muted, fontSize: 14 }}>{subtitle}</p>}
    </div>
  );
}

/* ─── MOCK / STATIC DATA ─────────────────────────────────────────── */
const TRENDING = [
  { name: "Sora", cat: "Video Gen", score: 98, chg: "+14%", desc: "OpenAI's video model redefining content creation" },
  { name: "Gemini 2.5 Pro", cat: "LLM", score: 96, chg: "+9%", desc: "Google's multimodal reasoning flagship" },
  { name: "Claude 4 Opus", cat: "LLM", score: 95, chg: "+18%", desc: "Anthropic's top-tier reasoning model" },
  { name: "Midjourney V7", cat: "Image Gen", score: 93, chg: "+12%", desc: "State-of-the-art cinematic image quality" },
  { name: "ElevenLabs v3", cat: "Voice AI", score: 91, chg: "+22%", desc: "Hyper-realistic AI voice & cloning" },
  { name: "Runway Gen-4", cat: "Video Gen", score: 89, chg: "+7%", desc: "Pro-grade AI video editing pipeline" },
  { name: "Cursor AI", cat: "Code AI", score: 87, chg: "+33%", desc: "The AI-first IDE sweeping dev teams" },
  { name: "Perplexity Pro", cat: "Search AI", score: 84, chg: "+6%", desc: "Real-time AI research engine" },
];

const NEWS = [
  { title: "OpenAI GPT-5 Launches with Native Video Understanding", src: "TechCrunch", ago: "1h", tag: "Breaking", views: "198K" },
  { title: "Anthropic Releases Claude 4 with 500K Context Window", src: "The Verge", ago: "3h", tag: "Product", views: "154K" },
  { title: "Google DeepMind Hits AGI Benchmark in Scientific Research", src: "MIT Tech Review", ago: "5h", tag: "Research", views: "112K" },
  { title: "YouTube Adds Native AI Auto-Dubbing for All Creators", src: "YouTube Blog", ago: "8h", tag: "YouTube", views: "321K" },
  { title: "Runway Gen-4 Achieves 4K 60fps Generation", src: "Runway AI", ago: "12h", tag: "Product", views: "67K" },
  { title: "Midjourney V7 Drops: Side-by-Side vs V6 Comparison", src: "AI Weekly", ago: "1d", tag: "Analysis", views: "89K" },
];

const STATS = [
  { label: "Total Views", val: "1.2M", chg: "+28%", icon: "bar", color: T.primary },
  { label: "Subscribers", val: "18.4K", chg: "+11%", icon: "user", color: T.cyan },
  { label: "Videos Published", val: "64", chg: "+8", icon: "film", color: T.emerald },
  { label: "Est. Revenue", val: "$4,280", chg: "+34%", icon: "trend", color: T.amber },
];

const MONTH_VIEWS = [14,22,19,31,27,38,35,44,41,59,54,72].map(v => v * 1000);
const MONTH_SUBS  = [120,198,165,280,242,395,421,368,510,634,589,812];
const MONTHS = ["J","F","M","A","M","J","J","A","S","O","N","D"];

const QUEUE = [
  { title: "Top 10 AI Tools Jan 2025", date: "Jan 15", time: "14:00", status: "scheduled", emoji: "🎯" },
  { title: "ChatGPT Prompts Masterclass", date: "Jan 18", time: "10:00", status: "scheduled", emoji: "🤖" },
  { title: "AI vs Human Content War", date: "Jan 22", time: "16:00", status: "draft", emoji: "⚡" },
  { title: "Free AI Tools You Need Now", date: "Jan 25", time: "12:00", status: "scheduled", emoji: "🚀" },
];

const TOP_VIDS = [
  { title: "10 AI Tools Replacing Entire Teams", views: "198K", ctr: "9.1%", avg: "9:12", rev: "$441" },
  { title: "ChatGPT vs Claude vs Gemini", views: "142K", ctr: "7.8%", avg: "11:44", rev: "$316" },
  { title: "I Automated My Channel With AI", views: "96K", ctr: "6.3%", avg: "13:02", rev: "$213" },
  { title: "Make $1K/Day With AI Content", views: "267K", ctr: "10.2%", avg: "8:31", rev: "$594" },
];

const tagColor = { Breaking: T.rose, Product: T.primary, Research: T.cyan, YouTube: "#FF0000", Analysis: T.amber };

/* ─── VIEWS ──────────────────────────────────────────────────────── */

/* DASHBOARD */
function Dashboard() {
  const maxV = Math.max(...MONTH_VIEWS);
  const maxS = Math.max(...MONTH_SUBS);
  return (
    <div>
      <SectionHeader title="Dashboard" subtitle="Your AI-powered YouTube command center" />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 14, marginBottom: 24 }}>
        {STATS.map(s => (
          <Card key={s.label} glow style={{ padding: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: T.muted, textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 8 }}>{s.label}</div>
                <div style={{ fontSize: 26, fontWeight: 900, color: T.text }}>{s.val}</div>
                <div style={{ fontSize: 12, color: T.emerald, marginTop: 5, fontWeight: 700 }}>↑ {s.chg} this month</div>
              </div>
              <div style={{ background: s.color + "22", padding: 11, borderRadius: 12 }}>
                <Ic n={s.icon} s={20} c={s.color} />
              </div>
            </div>
          </Card>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "3fr 2fr", gap: 18, marginBottom: 18 }}>
        <Card style={{ padding: 22 }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 20 }}>
            <span style={{ fontWeight: 700, color: T.text }}>Monthly Views</span>
            <Badge color={T.cyan}>Last 12 months</Badge>
          </div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 7, height: 110 }}>
            {MONTH_VIEWS.map((v, i) => {
              const h = Math.round((v / maxV) * 100);
              return (
                <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 5 }}>
                  <div style={{ width: "100%", height: h, background: i === 11 ? T.grad : T.primary + "55", borderRadius: "5px 5px 0 0", transition: "height .4s" }} />
                  <span style={{ fontSize: 9, color: T.muted }}>{MONTHS[i]}</span>
                </div>
              );
            })}
          </div>
        </Card>
        <Card style={{ padding: 22 }}>
          <div style={{ fontWeight: 700, color: T.text, marginBottom: 18 }}>Subscriber Growth</div>
          <svg width="100%" height="100" viewBox="0 0 300 80" preserveAspectRatio="none">
            <defs>
              <linearGradient id="sg" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={T.cyan} stopOpacity=".35" />
                <stop offset="100%" stopColor={T.cyan} stopOpacity="0" />
              </linearGradient>
            </defs>
            {(() => {
              const pts = MONTH_SUBS.map((v, i) => `${(i/11)*300},${80 - (v/maxS)*70}`).join(" ");
              return <>
                <polygon points={`0,80 ${pts} 300,80`} fill="url(#sg)" />
                <polyline points={pts} fill="none" stroke={T.cyan} strokeWidth="2" strokeLinejoin="round" />
              </>;
            })()}
          </svg>
        </Card>
      </div>
      <Card style={{ padding: 22 }}>
        <div style={{ fontWeight: 700, color: T.text, marginBottom: 16 }}>Top Performing Videos</div>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr>{["Title","Views","CTR","Avg Watch","Revenue"].map(h => (
              <th key={h} style={{ textAlign: "left", padding: "7px 12px", color: T.muted, fontWeight: 700, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em" }}>{h}</th>
            ))}</tr>
          </thead>
          <tbody>
            {TOP_VIDS.map((v,i) => (
              <tr key={i} style={{ borderTop: `1px solid ${T.border}` }}>
                <td style={{ padding: "13px 12px", color: T.text, fontWeight: 600 }}>{v.title}</td>
                <td style={{ padding: "13px 12px", color: T.primary, fontWeight: 800 }}>{v.views}</td>
                <td style={{ padding: "13px 12px", color: T.emerald }}>{v.ctr}</td>
                <td style={{ padding: "13px 12px", color: T.muted }}>{v.avg}</td>
                <td style={{ padding: "13px 12px", color: T.amber, fontWeight: 700 }}>{v.rev}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

/* TRENDING TOOLS */
function Trending() {
  const cats = ["All","Video Gen","LLM","Image Gen","Voice AI","Code AI","Search AI"];
  const [filter, setFilter] = useState("All");
  const filtered = filter === "All" ? TRENDING : TRENDING.filter(t => t.cat === filter);
  return (
    <div>
      <SectionHeader title="🔥 Trending AI Tools" subtitle="Popularity rankings updated every 6 hours from 40+ sources" />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 24 }}>
        {cats.map(c => (
          <button key={c} onClick={() => setFilter(c)} style={{
            padding: "7px 16px", borderRadius: 20, fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", border: "none",
            background: filter === c ? T.grad : T.card, color: filter === c ? "#fff" : T.muted,
            outline: filter === c ? "none" : `1px solid ${T.border}`,
          }}>{c}</button>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        {filtered.map((t, i) => (
          <Card key={i} glow style={{ padding: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 }}>
              <div>
                <div style={{ display: "flex", gap: 9, alignItems: "center", marginBottom: 6 }}>
                  <span style={{ fontSize: 17, fontWeight: 800, color: T.text }}>{t.name}</span>
                  <Badge color={T.cyan}>{t.cat}</Badge>
                </div>
                <p style={{ margin: 0, color: T.muted, fontSize: 13 }}>{t.desc}</p>
              </div>
              <div style={{ textAlign: "right", minWidth: 60 }}>
                <div style={{ fontSize: 26, fontWeight: 900, background: T.grad, WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>{t.score}</div>
                <div style={{ fontSize: 11, color: T.emerald, fontWeight: 700 }}>{t.chg}</div>
              </div>
            </div>
            <div style={{ background: T.ink, borderRadius: 6, height: 5, overflow: "hidden" }}>
              <div style={{ height: "100%", width: `${t.score}%`, background: T.grad, borderRadius: 6 }} />
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

/* AI NEWS */
function AINews() {
  return (
    <div>
      <SectionHeader title="📰 AI News Feed" subtitle="Curated breaking news to fuel your next video idea" />
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {NEWS.map((n, i) => (
          <Card key={i} glow style={{ padding: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div style={{ flex: 1 }}>
                <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 10 }}>
                  <Badge color={tagColor[n.tag] || T.primary}>{n.tag}</Badge>
                  <span style={{ color: T.muted, fontSize: 12 }}>{n.src} · {n.ago} ago</span>
                </div>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: T.text, lineHeight: 1.4 }}>{n.title}</h3>
              </div>
              <div style={{ marginLeft: 20, textAlign: "right", flexShrink: 0 }}>
                <div style={{ fontSize: 20, fontWeight: 900, color: T.primary }}>{n.views}</div>
                <div style={{ fontSize: 11, color: T.muted }}>views est.</div>
              </div>
            </div>
            <div style={{ marginTop: 14, display: "flex", gap: 8 }}>
              <Btn v="ghost" size="sm" icon="bulb">Generate Idea</Btn>
              <Btn v="subtle" size="sm" icon="file">Write Script</Btn>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

/* VIDEO IDEAS */
function Ideas() {
  const [topic, setTopic] = useState("");
  const [out, setOut] = useState("");
  const [loading, setLoading] = useState(false);

  const run = async () => {
    if (!topic.trim()) return;
    setLoading(true); setOut("");
    try {
      const txt = await askClaude(
        `Generate 8 highly viral YouTube video ideas about: "${topic}"\n\nFor each idea include:\n- 🎬 Video Title (click-bait but honest)\n- 📌 Format: Long-form OR Shorts (60s)\n- 🔥 Viral Score: X/100 with brief reason\n- 💡 Hook: Opening 10 seconds description\n- 🎯 Target Audience: Who will watch this\n\nMake titles genuinely compelling. Mix emotional hooks, curiosity gaps, and value promises.`,
        "You are a top YouTube strategist who has helped channels grow from 0 to 1M+ subscribers. Generate ideas that are realistic, specific, and highly clickable."
      );
      setOut(txt);
    } catch(e) { setOut("Error: " + e.message); }
    setLoading(false);
  };

  return (
    <div>
      <SectionHeader title="💡 Video Idea Generator" subtitle="AI-powered ideas tailored to trending topics in your niche" />
      <Card style={{ padding: 24, marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 12, alignItems: "flex-end" }}>
          <div style={{ flex: 1 }}>
            <Input label="Niche or topic" value={topic} onChange={setTopic} placeholder="e.g. ChatGPT automation, AI for beginners, Midjourney art…" />
          </div>
          <Btn icon="spark" onClick={run} loading={loading} disabled={!topic.trim()}>Generate Ideas</Btn>
        </div>
      </Card>
      {loading && <Spinner />}
      <OutputBox content={out} label="Video Ideas" />
    </div>
  );
}

/* VIRAL TITLES */
function Titles() {
  const [idea, setIdea] = useState("");
  const [out, setOut] = useState("");
  const [loading, setLoading] = useState(false);

  const run = async () => {
    if (!idea.trim()) return;
    setLoading(true); setOut("");
    try {
      const txt = await askClaude(
        `Generate 10 viral YouTube titles for this video idea: "${idea}"\n\nCreate titles using these proven frameworks:\n1. Curiosity Gap ("Nobody Talks About…")\n2. Specific Outcome ("I Made $X in 30 Days…")\n3. Challenge/Transformation ("I Tried X for 30 Days…")\n4. List + Superlative ("7 AI Tools That Actually…")\n5. Shocking Claim ("This AI Replaced My Entire Team")\n6. FOMO ("You're Losing Money Without…")\n7. Authority ("As Someone Who…")\n8. Contradiction ("Why Everyone Is WRONG About…")\n9. Emoji-led power title\n10. Shorts-optimized (under 60 chars)\n\nFor each title show: Title | Framework used | Estimated CTR potential`,
        "You are a YouTube title optimization expert. Your titles consistently achieve 8%+ CTR. Be specific and bold."
      );
      setOut(txt);
    } catch(e) { setOut("Error: " + e.message); }
    setLoading(false);
  };

  return (
    <div>
      <SectionHeader title="⚡ Viral Title Generator" subtitle="10 title variations engineered for maximum click-through rate" />
      <Card style={{ padding: 24, marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 12, alignItems: "flex-end" }}>
          <div style={{ flex: 1 }}>
            <Input label="Video idea or concept" value={idea} onChange={setIdea} placeholder="e.g. How I use AI tools to automate my YouTube channel…" />
          </div>
          <Btn icon="zap" onClick={run} loading={loading} disabled={!idea.trim()}>Generate Titles</Btn>
        </div>
      </Card>
      {loading && <Spinner />}
      <OutputBox content={out} label="Viral Titles" />
    </div>
  );
}

/* SEO */
function SEO() {
  const [title, setTitle] = useState("");
  const [niche, setNiche] = useState("");
  const [out, setOut] = useState(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState("desc");

  const run = async () => {
    if (!title.trim()) return;
    setLoading(true); setOut(null);
    try {
      const txt = await askClaude(
        `Create a complete YouTube SEO package for:\nTitle: "${title}"\nNiche: "${niche || "AI tools & technology"}"\n\nDeliver exactly this JSON structure (no markdown, just JSON):\n{\n  "description": "Full 800-char YouTube description with timestamps, links section, and CTAs. Use emojis sparingly. Include keyword-rich first 2 sentences.",\n  "tags": ["tag1","tag2",...20 tags],\n  "hashtags": ["#tag1","#tag2",...10 hashtags],\n  "keywords": ["keyword1",...10 primary keywords],\n  "seoScore": "X/100",\n  "tips": ["tip1","tip2","tip3"]\n}`,
        "Return only valid JSON. No markdown. No explanation."
      );
      try {
        const clean = txt.replace(/```json|```/g,"").trim();
        setOut(JSON.parse(clean));
      } catch { setOut({ description: txt, tags: [], hashtags: [], keywords: [], tips: [] }); }
    } catch(e) { setOut({ description: "Error: " + e.message }); }
    setLoading(false);
  };

  const tabs = ["desc","tags","hashtags","keywords","tips"];
  const tabLabels = { desc: "Description", tags: "Tags", hashtags: "Hashtags", keywords: "Keywords", tips: "SEO Tips" };

  return (
    <div>
      <SectionHeader title="🔍 SEO Optimizer" subtitle="YouTube-optimized description, tags, hashtags & keyword strategy" />
      <Card style={{ padding: 24, marginBottom: 16 }}>
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12, marginBottom: 12 }}>
          <Input label="Video title" value={title} onChange={setTitle} placeholder="Your exact YouTube video title…" />
          <Input label="Niche (optional)" value={niche} onChange={setNiche} placeholder="e.g. AI, finance, fitness…" />
        </div>
        <Btn icon="search" onClick={run} loading={loading} disabled={!title.trim()}>Generate SEO Package</Btn>
      </Card>
      {loading && <Spinner />}
      {out && (
        <Card style={{ padding: 24 }}>
          <div style={{ display: "flex", gap: 8, marginBottom: 20, flexWrap: "wrap" }}>
            {tabs.map(t => (
              <button key={t} onClick={() => setTab(t)} style={{
                padding: "7px 16px", borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
                background: tab === t ? T.primary : T.ink, color: tab === t ? "#fff" : T.muted,
                border: `1px solid ${tab === t ? "transparent" : T.border}`
              }}>{tabLabels[t]}</button>
            ))}
            {out.seoScore && <Badge color={T.emerald} style={{ marginLeft: "auto" }}>SEO Score: {out.seoScore}</Badge>}
          </div>
          {tab === "desc" && <pre style={{ margin: 0, color: T.text, fontSize: 13, lineHeight: 1.8, whiteSpace: "pre-wrap", fontFamily: "inherit" }}>{out.description}</pre>}
          {tab === "tags" && <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>{(out.tags||[]).map((tg,i) => <span key={i} style={{ background: T.primaryDim, color: T.primary, border: `1px solid ${T.borderHi}`, borderRadius: 20, padding: "5px 14px", fontSize: 12, fontWeight: 600 }}>{tg}</span>)}</div>}
          {tab === "hashtags" && <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>{(out.hashtags||[]).map((h,i) => <span key={i} style={{ background: T.cyanDim, color: T.cyan, border: `1px solid ${T.cyan}44`, borderRadius: 20, padding: "5px 14px", fontSize: 12, fontWeight: 700 }}>{h}</span>)}</div>}
          {tab === "keywords" && <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>{(out.keywords||[]).map((k,i) => <span key={i} style={{ background: T.amberDim, color: T.amber, border: `1px solid ${T.amber}44`, borderRadius: 20, padding: "5px 14px", fontSize: 12, fontWeight: 600 }}>{k}</span>)}</div>}
          {tab === "tips" && <ul style={{ margin: 0, paddingLeft: 20 }}>{(out.tips||[]).map((t,i) => <li key={i} style={{ color: T.text, fontSize: 14, marginBottom: 10, lineHeight: 1.6 }}>{t}</li>)}</ul>}
          <div style={{ marginTop: 16, paddingTop: 14, borderTop: `1px solid ${T.border}` }}>
            <CopyBtn text={tab === "desc" ? out.description : tab === "tags" ? (out.tags||[]).join(", ") : tab === "hashtags" ? (out.hashtags||[]).join(" ") : (out.keywords||[]).join(", ")} />
          </div>
        </Card>
      )}
    </div>
  );
}

/* SCRIPT */
function Script() {
  const [title, setTitle] = useState("");
  const [fmt, setFmt] = useState("Long-form");
  const [tone, setTone] = useState("Energetic & Educational");
  const [duration, setDuration] = useState("10-12 min");
  const [out, setOut] = useState("");
  const [loading, setLoading] = useState(false);

  const run = async () => {
    if (!title.trim()) return;
    setLoading(true); setOut("");
    try {
      const isShorts = fmt === "Shorts";
      const txt = await askClaude(
        isShorts
          ? `Write a YouTube Shorts script (45-60 seconds) for: "${title}"\nTone: ${tone}\n\nStructure:\n[HOOK — 0:00-0:04] Opening 1-2 punchy sentences that stop the scroll\n[CONTENT — 0:04-0:40] 3-4 rapid-fire points with visual cues [SHOW: ...]\n[CTA — 0:40-0:55] Follow + engagement prompt\n\nInclude: exact word count, pace notes (words/min), visual direction in [brackets], emoji sparingly.`
          : `Write a full ${duration} YouTube video script for: "${title}"\nTone: ${tone}\n\nInclude:\n▸ INTRO (hook + thesis + what viewer gains)\n▸ SECTION 1, 2, 3... (with B-roll notes [SHOW: ...] and on-screen text [TEXT: ...])\n▸ PATTERN INTERRUPTS every 2-3 minutes\n▸ OUTRO (CTA + subscribe + next video tease)\n\nAdd timestamps, talking-head vs screen-share notes, and retention hooks throughout. Word count target: ${duration === "10-12 min" ? "~1800" : "~2400"} words.`,
        "You are an elite YouTube scriptwriter. Your scripts average 65%+ audience retention. Write in natural spoken language, not essay style."
      );
      setOut(txt);
    } catch(e) { setOut("Error: " + e.message); }
    setLoading(false);
  };

  return (
    <div>
      <SectionHeader title="📝 Script Generator" subtitle="Full scripts for Long-form videos and 60-second Shorts with retention hooks" />
      <Card style={{ padding: 24, marginBottom: 16 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <Input label="Video title" value={title} onChange={setTitle} placeholder="Your video title…" />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: T.muted, letterSpacing: "0.08em", textTransform: "uppercase" }}>Format</span>
              <select value={fmt} onChange={e => setFmt(e.target.value)} style={{ background: T.ink, border: `1px solid ${T.border}`, color: T.text, borderRadius: 10, padding: "11px 14px", fontSize: 14, fontFamily: "inherit", outline: "none" }}>
                <option>Long-form</option><option>Shorts</option>
              </select>
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: T.muted, letterSpacing: "0.08em", textTransform: "uppercase" }}>Tone</span>
              <select value={tone} onChange={e => setTone(e.target.value)} style={{ background: T.ink, border: `1px solid ${T.border}`, color: T.text, borderRadius: 10, padding: "11px 14px", fontSize: 14, fontFamily: "inherit", outline: "none" }}>
                <option>Energetic & Educational</option><option>Professional & Authoritative</option><option>Casual & Conversational</option><option>Hype & Motivational</option><option>Calm & Informative</option>
              </select>
            </label>
            {fmt === "Long-form" && (
              <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: T.muted, letterSpacing: "0.08em", textTransform: "uppercase" }}>Duration</span>
                <select value={duration} onChange={e => setDuration(e.target.value)} style={{ background: T.ink, border: `1px solid ${T.border}`, color: T.text, borderRadius: 10, padding: "11px 14px", fontSize: 14, fontFamily: "inherit", outline: "none" }}>
                  <option>6-8 min</option><option>10-12 min</option><option>15-20 min</option>
                </select>
              </label>
            )}
          </div>
          <div>
            <Btn icon="file" onClick={run} loading={loading} disabled={!title.trim()}>Generate {fmt} Script</Btn>
          </div>
        </div>
      </Card>
      {loading && <Spinner label={`Writing ${fmt} script with AI…`} />}
      <OutputBox content={out} label={`${fmt} Script`} />
    </div>
  );
}

/* THUMBNAIL */
function Thumbnail() {
  const [title, setTitle] = useState("");
  const [style, setStyle] = useState("Shocked face + bold text");
  const [out, setOut] = useState("");
  const [loading, setLoading] = useState(false);
  const [engine, setEngine] = useState("midjourney");

  const run = async () => {
    if (!title.trim()) return;
    setLoading(true); setOut("");
    try {
      const txt = await askClaude(
        `Create optimized AI image generation prompts for a YouTube thumbnail.\n\nVideo title: "${title}"\nThumbnail style: "${style}"\n\nGenerate prompts for ALL THREE engines:\n\n## MIDJOURNEY PROMPT\n(Include: subject, scene, lighting, composition, style, color, aspect ratio --ar 16:9 --v 6.1)\n\n## DALL-E 3 PROMPT\n(Detailed scene description optimized for DALL-E's strengths, specify 1280x720)\n\n## STABLE DIFFUSION PROMPT\n(Positive prompt + Negative prompt: [what to avoid])\n\n## THUMBNAIL DESIGN NOTES\n- Color scheme recommendation\n- Text overlay placement\n- Font style suggestion\n- Eye-direction / composition advice\n- What makes this click-worthy`,
        "You are a professional thumbnail designer with expertise in AI image generation. Create prompts that produce stunning, click-worthy thumbnails."
      );
      setOut(txt);
    } catch(e) { setOut("Error: " + e.message); }
    setLoading(false);
  };

  return (
    <div>
      <SectionHeader title="🖼️ Thumbnail Prompt Generator" subtitle="Optimized prompts for Midjourney, DALL-E 3 & Stable Diffusion" />
      <Card style={{ padding: 24, marginBottom: 16 }}>
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12, marginBottom: 12 }}>
          <Input label="Video title" value={title} onChange={setTitle} placeholder="Enter your video title…" />
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: T.muted, letterSpacing: "0.08em", textTransform: "uppercase" }}>Thumbnail Style</span>
            <select value={style} onChange={e => setStyle(e.target.value)} style={{ background: T.ink, border: `1px solid ${T.border}`, color: T.text, borderRadius: 10, padding: "11px 14px", fontSize: 14, fontFamily: "inherit", outline: "none" }}>
              <option>Shocked face + bold text</option><option>Split comparison (before/after)</option><option>Minimal text + strong visual</option><option>Person pointing at stat</option><option>Cinematic scene</option><option>3D rendered concept</option>
            </select>
          </label>
        </div>
        <Btn icon="img" onClick={run} loading={loading} disabled={!title.trim()}>Generate Thumbnail Prompts</Btn>
      </Card>
      {loading && <Spinner label="Crafting thumbnail prompts…" />}
      <OutputBox content={out} label="Thumbnail Prompts" />
    </div>
  );
}

/* AI IMAGE PROMPT */
function AIImage() {
  const [concept, setConcept] = useState("");
  const [use, setUse] = useState("YouTube thumbnail");
  const [out, setOut] = useState("");
  const [loading, setLoading] = useState(false);

  const run = async () => {
    if (!concept.trim()) return;
    setLoading(true); setOut("");
    try {
      const txt = await askClaude(
        `Generate 5 highly detailed AI image generation prompts for:\nConcept: "${concept}"\nPrimary use: "${use}"\n\nFor each prompt provide:\n🎨 PROMPT (ready to paste into Midjourney/DALL-E/SD)\n📐 ASPECT RATIO recommendation\n🎭 STYLE NOTES (lighting, mood, camera angle)\n⚙️ NEGATIVE PROMPT (what to exclude)\n\nMake each prompt distinctly different — vary the visual approach, mood, and composition dramatically.`,
        "You are an expert AI art director specializing in YouTube and social media visuals. Create prompts that produce professional, eye-catching imagery."
      );
      setOut(txt);
    } catch(e) { setOut("Error: " + e.message); }
    setLoading(false);
  };

  return (
    <div>
      <SectionHeader title="🎨 AI Image Prompt Generator" subtitle="5 distinct image prompts for any concept — thumbnails, banners, B-roll" />
      <Card style={{ padding: 24, marginBottom: 16 }}>
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12, marginBottom: 12 }}>
          <Input label="Visual concept" value={concept} onChange={setConcept} placeholder="e.g. robot replacing human worker at desk, AI brain concept, futuristic studio…" />
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: T.muted, letterSpacing: "0.08em", textTransform: "uppercase" }}>Use Case</span>
            <select value={use} onChange={e => setUse(e.target.value)} style={{ background: T.ink, border: `1px solid ${T.border}`, color: T.text, borderRadius: 10, padding: "11px 14px", fontSize: 14, fontFamily: "inherit", outline: "none" }}>
              <option>YouTube thumbnail</option><option>Channel banner</option><option>B-roll footage prompt</option><option>Social media post</option><option>Video intro graphic</option>
            </select>
          </label>
        </div>
        <Btn icon="ai" onClick={run} loading={loading} disabled={!concept.trim()}>Generate Image Prompts</Btn>
      </Card>
      {loading && <Spinner label="Crafting image prompts…" />}
      <OutputBox content={out} label="AI Image Prompts" />
    </div>
  );
}

/* STORYBOARD */
function Storyboard() {
  const [title, setTitle] = useState("");
  const [out, setOut] = useState("");
  const [loading, setLoading] = useState(false);

  const run = async () => {
    if (!title.trim()) return;
    setLoading(true); setOut("");
    try {
      const txt = await askClaude(
        `Create a detailed video storyboard for: "${title}"\n\nFormat as a professional production document with 8-10 scenes:\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\nSCENE [N] | [TIMESTAMP] | [SHOT TYPE]\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n🎥 VISUAL: [Exactly what appears on screen — describe shot composition, camera angle, what's shown]\n🔊 AUDIO: [Narration excerpt / music direction / SFX]\n✏️ ON-SCREEN TEXT: [Lower thirds, callouts, captions]\n⚡ TRANSITION: [Cut / Fade / Zoom / Swipe]\n📝 PRODUCTION NOTE: [Talking head / Screen record / B-roll / Animation]\n\nInclude: Cold open hook, 3-4 content sections, pattern interrupt scenes, and strong CTA outro.`,
        "You are a professional YouTube video director. Create storyboards that are practical, detailed, and optimized for maximum viewer retention."
      );
      setOut(txt);
    } catch(e) { setOut("Error: " + e.message); }
    setLoading(false);
  };

  return (
    <div>
      <SectionHeader title="🎬 Video Storyboard" subtitle="Scene-by-scene production blueprint with visuals, audio, and transitions" />
      <Card style={{ padding: 24, marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 12, alignItems: "flex-end" }}>
          <div style={{ flex: 1 }}>
            <Input label="Video title" value={title} onChange={setTitle} placeholder="Your video title…" />
          </div>
          <Btn icon="strd" onClick={run} loading={loading} disabled={!title.trim()}>Generate Storyboard</Btn>
        </div>
      </Card>
      {loading && <Spinner label="Building your storyboard…" />}
      <OutputBox content={out} label="Video Storyboard" />
    </div>
  );
}

/* VOICEOVER */
function Voiceover() {
  const [topic, setTopic] = useState("");
  const [voice, setVoice] = useState("Energetic presenter");
  const [length, setLength] = useState("3-4 min");
  const [out, setOut] = useState("");
  const [loading, setLoading] = useState(false);

  const run = async () => {
    if (!topic.trim()) return;
    setLoading(true); setOut("");
    try {
      const txt = await askClaude(
        `Write a professional AI voiceover script for: "${topic}"\nVoice style: ${voice}\nTarget length: ${length}\n\nFormat for TTS/AI voice tools (ElevenLabs, etc.):\n\n- Use | for short pause (0.3s)\n- Use || for medium pause (0.6s)\n- Use ||| for long pause (1s)\n- Mark [EMPHASIS] on key words\n- Note [SPEED: faster/slower] for pacing changes\n- Include [MUSIC: description] cues\n- Natural, conversational sentences — not essay-style\n- Aim for ~${length === "3-4 min" ? "490" : length === "6-8 min" ? "980" : "300"} words\n\nBegin with a scroll-stopping opening line. End with a compelling CTA.`,
        "You are a professional voiceover writer and audio director. Write scripts that sound natural when spoken aloud, not read. Optimize for AI TTS tools."
      );
      setOut(txt);
    } catch(e) { setOut("Error: " + e.message); }
    setLoading(false);
  };

  return (
    <div>
      <SectionHeader title="🎙️ AI Voiceover Script" subtitle="Formatted scripts with pace guides for ElevenLabs, Murf & AI voice tools" />
      <Card style={{ padding: 24, marginBottom: 16 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <Input label="Topic or video title" value={topic} onChange={setTopic} placeholder="e.g. The 5 AI tools every creator needs in 2025…" />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: T.muted, letterSpacing: "0.08em", textTransform: "uppercase" }}>Voice Style</span>
              <select value={voice} onChange={e => setVoice(e.target.value)} style={{ background: T.ink, border: `1px solid ${T.border}`, color: T.text, borderRadius: 10, padding: "11px 14px", fontSize: 14, fontFamily: "inherit", outline: "none" }}>
                <option>Energetic presenter</option><option>Calm & authoritative</option><option>Conversational friend</option><option>Documentary narrator</option><option>Hype & motivational</option>
              </select>
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: T.muted, letterSpacing: "0.08em", textTransform: "uppercase" }}>Length</span>
              <select value={length} onChange={e => setLength(e.target.value)} style={{ background: T.ink, border: `1px solid ${T.border}`, color: T.text, borderRadius: 10, padding: "11px 14px", fontSize: 14, fontFamily: "inherit", outline: "none" }}>
                <option>60 sec (Shorts)</option><option>3-4 min</option><option>6-8 min</option>
              </select>
            </label>
          </div>
          <div>
            <Btn icon="mic" onClick={run} loading={loading} disabled={!topic.trim()}>Generate Voiceover Script</Btn>
          </div>
        </div>
      </Card>
      {loading && <Spinner label="Writing voiceover script…" />}
      <OutputBox content={out} label="Voiceover Script" />
    </div>
  );
}

/* CONTENT CALENDAR */
function CalendarView() {
  const [channel, setChannel] = useState("");
  const [freq, setFreq] = useState("3x per week");
  const [out, setOut] = useState("");
  const [loading, setLoading] = useState(false);

  const now = new Date();
  const yr = now.getFullYear(), mo = now.getMonth();
  const fd = new Date(yr, mo, 1).getDay();
  const dm = new Date(yr, mo+1, 0).getDate();
  const today = now.getDate();
  const MN = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const scheduled = {5:"🎯",10:"🤖",15:"⚡",20:"🚀",25:"💡",28:"🔥"};
  const cells = [...Array(fd).fill(null), ...Array.from({length:dm},(_,i)=>i+1)];

  const genCalendar = async () => {
    if (!channel.trim()) return;
    setLoading(true); setOut("");
    try {
      const txt = await askClaude(
        `Create a 30-day YouTube content calendar for a channel about: "${channel}"\nPosting frequency: ${freq}\n\nFor each upload slot provide:\n📅 DATE | 🎬 VIDEO TITLE | 📌 FORMAT (Long/Shorts) | ⏱️ IDEAL POST TIME | 🎯 PRIMARY KEYWORD | 💡 HOOK IDEA\n\nMix video types: tutorials, listicles, comparisons, behind-the-scenes, trending topics, evergreen content.\nInclude strategic notes about why certain dates work for specific content types.`,
        "You are a YouTube content strategist. Create realistic, varied, and algorithmically-optimized content calendars."
      );
      setOut(txt);
    } catch(e) { setOut("Error: " + e.message); }
    setLoading(false);
  };

  return (
    <div>
      <SectionHeader title="📅 Content Calendar" subtitle="30-day strategic upload plan with AI-optimized timing" />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 320px", gap: 18 }}>
        <div>
          <Card style={{ padding: 22, marginBottom: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
              <span style={{ fontWeight: 700, color: T.text, fontSize: 16 }}>{MN[mo]} {yr}</span>
              <div style={{ display: "flex", gap: 8 }}>
                <Btn v="subtle" size="sm">‹ Prev</Btn>
                <Btn v="subtle" size="sm">Next ›</Btn>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 4 }}>
              {["Su","Mo","Tu","We","Th","Fr","Sa"].map(d => (
                <div key={d} style={{ textAlign: "center", fontSize: 11, fontWeight: 700, color: T.muted, padding: "6px 0" }}>{d}</div>
              ))}
              {cells.map((d, i) => (
                <div key={i} style={{
                  minHeight: 56, borderRadius: 8, padding: 6,
                  background: d === today ? T.primaryDim : scheduled[d] ? T.cyanDim : "transparent",
                  border: `1px solid ${d === today ? T.borderHi : scheduled[d] ? T.cyan+"33" : T.border}`,
                  cursor: d ? "pointer" : "default",
                }}>
                  {d && <>
                    <div style={{ fontSize: 12, fontWeight: d === today ? 800 : 500, color: d === today ? T.primary : T.text }}>{d}</div>
                    {scheduled[d] && <div style={{ fontSize: 20, textAlign: "center", marginTop: 2 }}>{scheduled[d]}</div>}
                  </>}
                </div>
              ))}
            </div>
          </Card>
          <Card style={{ padding: 22 }}>
            <div style={{ marginBottom: 14 }}>
              <p style={{ margin: "0 0 14px", color: T.muted, fontSize: 13 }}>Generate a complete 30-day content plan for your channel</p>
              <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12, marginBottom: 12 }}>
                <Input label="Channel niche" value={channel} onChange={setChannel} placeholder="e.g. AI tools for creators, Python tutorials…" />
                <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: T.muted, letterSpacing: "0.08em", textTransform: "uppercase" }}>Frequency</span>
                  <select value={freq} onChange={e => setFreq(e.target.value)} style={{ background: T.ink, border: `1px solid ${T.border}`, color: T.text, borderRadius: 10, padding: "11px 14px", fontSize: 14, fontFamily: "inherit", outline: "none" }}>
                    <option>Daily</option><option>3x per week</option><option>2x per week</option><option>Weekly</option>
                  </select>
                </label>
              </div>
              <Btn icon="cal" onClick={genCalendar} loading={loading} disabled={!channel.trim()}>Generate 30-Day Plan</Btn>
            </div>
            {loading && <Spinner />}
            {out && <pre style={{ margin: 0, color: T.text, fontSize: 12, lineHeight: 1.8, whiteSpace: "pre-wrap", fontFamily: "monospace", background: T.ink, padding: 16, borderRadius: 10, maxHeight: 360, overflowY: "auto" }}>{out}</pre>}
          </Card>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <Card style={{ padding: 20 }}>
            <div style={{ fontWeight: 700, color: T.text, marginBottom: 14 }}>Scheduled Uploads</div>
            {QUEUE.map((v, i) => (
              <div key={i} style={{ padding: "12px 0", borderBottom: i < QUEUE.length-1 ? `1px solid ${T.border}` : "none" }}>
                <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                  <span style={{ fontSize: 22, flexShrink: 0 }}>{v.emoji}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: T.text, marginBottom: 4, lineHeight: 1.3 }}>{v.title}</div>
                    <div style={{ fontSize: 11, color: T.muted }}>{v.date} · {v.time}</div>
                    <div style={{ marginTop: 4 }}>
                      <Badge color={v.status === "scheduled" ? T.emerald : T.amber}>{v.status}</Badge>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </Card>
          <Card style={{ padding: 20 }}>
            <div style={{ fontWeight: 700, color: T.text, marginBottom: 12 }}>This Week</div>
            {[["Mon","AI Tools Comparison"],["Wed","Tutorial Video"],["Fri","Trending Topic Short"]].map(([d,t]) => (
              <div key={d} style={{ display: "flex", gap: 12, marginBottom: 10, alignItems: "center" }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: T.primary, minWidth: 30 }}>{d}</span>
                <span style={{ fontSize: 13, color: T.muted }}>{t}</span>
              </div>
            ))}
          </Card>
        </div>
      </div>
    </div>
  );
}

/* ANALYTICS */
function Analytics() {
  const maxV = Math.max(...MONTH_VIEWS);
  return (
    <div>
      <SectionHeader title="📊 YouTube Analytics" subtitle="Connected via YouTube Data API — channel performance overview" />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 14, marginBottom: 24 }}>
        {STATS.map(s => (
          <Card key={s.label} glow style={{ padding: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: T.muted, textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 8 }}>{s.label}</div>
                <div style={{ fontSize: 26, fontWeight: 900, color: T.text }}>{s.val}</div>
                <div style={{ fontSize: 12, color: T.emerald, marginTop: 5, fontWeight: 700 }}>↑ {s.chg}</div>
              </div>
              <div style={{ background: s.color + "22", padding: 11, borderRadius: 12 }}>
                <Ic n={s.icon} s={20} c={s.color} />
              </div>
            </div>
          </Card>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18, marginBottom: 18 }}>
        <Card style={{ padding: 22 }}>
          <div style={{ fontWeight: 700, color: T.text, marginBottom: 18 }}>Monthly Views</div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 7, height: 130 }}>
            {MONTH_VIEWS.map((v, i) => (
              <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 5 }}>
                <div style={{ fontSize: 9, color: T.muted }}>{Math.round(v/1000)}K</div>
                <div style={{ width: "100%", height: Math.round((v/maxV)*100), background: i===11 ? T.grad : i%2===0 ? T.primary+"77" : T.cyan+"66", borderRadius: "4px 4px 0 0" }} />
                <span style={{ fontSize: 9, color: T.muted }}>{MONTHS[i]}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card style={{ padding: 22 }}>
          <div style={{ fontWeight: 700, color: T.text, marginBottom: 10 }}>Audience Breakdown</div>
          {[["18–24","28%",T.primary],["25–34","41%",T.cyan],["35–44","19%",T.emerald],["45+","12%",T.amber]].map(([ag,pct,col]) => (
            <div key={ag} style={{ marginBottom: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
                <span style={{ fontSize: 12, color: T.muted }}>{ag}</span>
                <span style={{ fontSize: 12, fontWeight: 700, color: col }}>{pct}</span>
              </div>
              <div style={{ background: T.ink, borderRadius: 4, height: 6 }}>
                <div style={{ width: pct, height: "100%", background: col, borderRadius: 4 }} />
              </div>
            </div>
          ))}
        </Card>
      </div>
      <Card style={{ padding: 22 }}>
        <div style={{ fontWeight: 700, color: T.text, marginBottom: 16 }}>Top Videos Performance</div>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr>{["Title","Views","CTR","Avg Watch","Revenue"].map(h => (
              <th key={h} style={{ textAlign:"left", padding:"7px 12px", color:T.muted, fontWeight:700, fontSize:11, textTransform:"uppercase", letterSpacing:"0.06em" }}>{h}</th>
            ))}</tr>
          </thead>
          <tbody>
            {TOP_VIDS.map((v,i) => (
              <tr key={i} style={{ borderTop:`1px solid ${T.border}` }}>
                <td style={{ padding:"13px 12px", color:T.text, fontWeight:600 }}>{v.title}</td>
                <td style={{ padding:"13px 12px", color:T.primary, fontWeight:800 }}>{v.views}</td>
                <td style={{ padding:"13px 12px", color:T.emerald }}>{v.ctr}</td>
                <td style={{ padding:"13px 12px", color:T.muted }}>{v.avg}</td>
                <td style={{ padding:"13px 12px", color:T.amber, fontWeight:700 }}>{v.rev}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

/* SCHEDULER */
function Scheduler() {
  const [list, setList] = useState(QUEUE.map(q => ({ ...q })));
  const [t, setT] = useState(""); const [d, setD] = useState(""); const [tm, setTm] = useState("14:00");

  const add = () => {
    if (!t || !d) return;
    setList(p => [...p, { title:t, date:d, time:tm, status:"scheduled", emoji:"🎬" }]);
    setT(""); setD("");
  };

  return (
    <div>
      <SectionHeader title="⬆️ Upload Scheduler" subtitle="Schedule videos to publish automatically via YouTube Data API" />
      <Card style={{ padding: 24, marginBottom: 18 }}>
        <div style={{ fontWeight: 700, color: T.text, marginBottom: 16 }}>Schedule New Upload</div>
        <div style={{ display: "grid", gridTemplateColumns: "3fr 1fr 1fr auto", gap: 12, alignItems: "flex-end" }}>
          <Input label="Video title" value={t} onChange={setT} placeholder="Video title…" />
          <Input label="Date" value={d} onChange={setD} type="date" />
          <Input label="Time" value={tm} onChange={setTm} type="time" />
          <Btn icon="cloud" onClick={add} disabled={!t || !d}>Schedule</Btn>
        </div>
      </Card>
      <Card style={{ padding: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <div style={{ fontWeight: 700, color: T.text }}>Upload Queue — {list.length} videos</div>
          <Badge color={T.emerald}>{list.filter(v=>v.status==="scheduled").length} scheduled</Badge>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {list.map((v, i) => (
            <div key={i} style={{ display:"flex", alignItems:"center", gap:16, padding:"14px 18px", background:T.ink, borderRadius:12, border:`1px solid ${T.border}` }}>
              <span style={{ fontSize:26 }}>{v.emoji}</span>
              <div style={{ flex:1 }}>
                <div style={{ fontWeight:600, color:T.text, marginBottom:4 }}>{v.title}</div>
                <div style={{ fontSize:12, color:T.muted }}>📅 {v.date} · 🕐 {v.time}</div>
              </div>
              <Badge color={v.status==="scheduled" ? T.emerald : T.amber}>{v.status}</Badge>
              <Btn v="rose" size="sm" onClick={() => setList(p => p.filter((_,idx) => idx!==i))}>Remove</Btn>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/* ─── NAV ────────────────────────────────────────────────────────── */
/* ─── BILLING ────────────────────────────────────────────────────── */
function Billing() {
  const [sub, setSub] = useState({ status: "free" });
  const [loading, setLoading] = useState(null); // "stripe" | "razorpay" | null
  const [error, setError] = useState("");

  useEffect(() => {
    if (!auth.currentUser) return;
    const unsub = subscribeSubscriptionStatus(auth.currentUser.uid, setSub);
    return () => unsub();
  }, []);

  const isActive = sub.status === "active";

  const withStripe = async () => {
    setError(""); setLoading("stripe");
    try { await startStripeCheckout("pro_monthly"); }
    catch (e) { setError(e.message); setLoading(null); }
  };

  const withRazorpay = async () => {
    setError(""); setLoading("razorpay");
    try { await startRazorpayCheckout("pro_monthly", () => setLoading(null)); }
    catch (e) { setError(e.message); setLoading(null); }
  };

  return (
    <div>
      <SectionHeader title="Billing" subtitle="Manage your TubeAI Studio subscription" />
      <Card style={{ padding: 24, marginBottom: 20, maxWidth: 520 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div style={{ fontSize: 13, color: T.muted, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>Current plan</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: T.text, marginTop: 4 }}>{isActive ? "Pro" : "Free"}</div>
          </div>
          <Badge color={isActive ? T.emerald : T.muted}>{isActive ? "● Active" : "Free tier"}</Badge>
        </div>
      </Card>

      {!isActive && (
        <Card style={{ padding: 24, maxWidth: 520 }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: T.text, marginBottom: 4 }}>Upgrade to Pro</div>
          <div style={{ fontSize: 13, color: T.muted, marginBottom: 18 }}>₹999/mo or $19/mo — unlimited AI generations, full analytics, priority support.</div>
          {error && <div style={{ color: T.rose, fontSize: 12.5, fontWeight: 600, marginBottom: 12 }}>{error}</div>}
          <div style={{ display: "flex", gap: 10 }}>
            <Btn v="primary" loading={loading === "stripe"} onClick={withStripe} icon="zap">Pay with Stripe</Btn>
            <Btn v="cyan" loading={loading === "razorpay"} onClick={withRazorpay} icon="zap">Pay with Razorpay</Btn>
          </div>
          <div style={{ fontSize: 11, color: T.muted, marginTop: 14 }}>Razorpay recommended for Indian cards/UPI. Stripe recommended for international cards.</div>
        </Card>
      )}
    </div>
  );
}


const NAV = [
  { id:"dashboard",  label:"Dashboard",       icon:"home",   section:null },
  { id:"trending",   label:"Trending Tools",   icon:"fire",   section:"Research" },
  { id:"news",       label:"AI News",          icon:"news",   section:"Research" },
  { id:"ideas",      label:"Video Ideas",      icon:"bulb",   section:"Create" },
  { id:"titles",     label:"Viral Titles",     icon:"zap",    section:"Create" },
  { id:"seo",        label:"SEO Optimizer",    icon:"search", section:"Create" },
  { id:"script",     label:"Script Writer",    icon:"file",   section:"Create" },
  { id:"thumbnail",  label:"Thumbnails",       icon:"img",    section:"Create" },
  { id:"aiimage",    label:"AI Image Prompts", icon:"ai",     section:"Create" },
  { id:"storyboard", label:"Storyboard",       icon:"strd",   section:"Create" },
  { id:"voice",      label:"Voiceover",        icon:"mic",    section:"Create" },
  { id:"calendar",   label:"Content Calendar", icon:"cal",    section:"Publish" },
  { id:"analytics",  label:"Analytics",        icon:"bar",    section:"Publish" },
  { id:"scheduler",  label:"Upload Scheduler", icon:"cloud",  section:"Publish" },
  { id:"billing",    label:"Billing",          icon:"spark",  section:"Account" },
];

/* ─── AUTH ───────────────────────────────────────────────────────── */
function Auth() {
  const [mode, setMode] = useState("signin"); // "signin" | "signup"
  const [email, setEmail] = useState(""); const [pass, setPass] = useState("");
  const [loading, setLoading] = useState(false); const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");

  const friendlyError = (err) => {
    const code = err?.code || "";
    if (code.includes("wrong-password") || code.includes("invalid-credential")) return "Incorrect email or password.";
    if (code.includes("user-not-found")) return "No account found with that email.";
    if (code.includes("email-already-in-use")) return "An account already exists with that email — try signing in instead.";
    if (code.includes("weak-password")) return "Password should be at least 6 characters.";
    if (code.includes("invalid-email")) return "That doesn't look like a valid email.";
    if (code.includes("popup-closed-by-user")) return "";
    return err?.message || "Something went wrong. Please try again.";
  };

  const submit = async () => {
    setError(""); setLoading(true);
    try {
      if (mode === "signin") await signInWithEmailAndPassword(auth, email, pass);
      else await createUserWithEmailAndPassword(auth, email, pass);
      // onAuthStateChanged in App() picks up the signed-in user from here.
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setLoading(false);
    }
  };

  const withGoogle = async () => {
    setError(""); setGoogleLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div style={{ minHeight:"100vh", background:T.bg, display:"flex", alignItems:"center", justifyContent:"center", fontFamily:"'Inter',-apple-system,sans-serif" }}>
      {/* aurora BG */}
      <div style={{ position:"fixed", inset:0, pointerEvents:"none",
        background:`radial-gradient(ellipse 80% 60% at 20% 40%, ${T.primary}14 0%, transparent 60%),radial-gradient(ellipse 60% 50% at 80% 60%, ${T.cyan}0d 0%, transparent 60%)` }} />
      <div style={{ width:420, position:"relative", zIndex:1 }}>
        <div style={{ textAlign:"center", marginBottom:36 }}>
          <div style={{ display:"inline-flex", alignItems:"center", gap:12, marginBottom:20 }}>
            <div style={{ background:T.grad, borderRadius:16, padding:12 }}><Ic n="yt" s={28} c="#fff" /></div>
            <div style={{ textAlign:"left" }}>
              <div style={{ fontSize:24, fontWeight:900, color:T.text, lineHeight:1 }}>TubeAI</div>
              <div style={{ fontSize:11, color:T.cyan, fontWeight:800, letterSpacing:"0.1em" }}>STUDIO PRO</div>
            </div>
          </div>
          <h1 style={{ margin:0, fontSize:26, fontWeight:800, color:T.text }}>{mode === "signin" ? "Welcome back" : "Create your account"}</h1>
          <p style={{ margin:"8px 0 0", color:T.muted }}>{mode === "signin" ? "Sign in to your AI content studio" : "Start your AI content studio"}</p>
        </div>
        <Card style={{ padding:32 }}>
          <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
            <Input label="Email" value={email} onChange={setEmail} placeholder="you@example.com" type="email" />
            <Input label="Password" value={pass} onChange={setPass} placeholder="••••••••" type="password" />
            {error && <div style={{ color:T.rose, fontSize:12.5, fontWeight:600 }}>{error}</div>}
            <Btn full onClick={submit} loading={loading} size="lg" disabled={!email || !pass}>
              {mode === "signin" ? "Sign In" : "Create Account"}
            </Btn>
          </div>
          <div style={{ margin:"22px 0 16px", display:"flex", alignItems:"center", gap:12 }}>
            <div style={{ flex:1, height:1, background:T.border }} />
            <span style={{ fontSize:11, color:T.muted, whiteSpace:"nowrap" }}>or continue with</span>
            <div style={{ flex:1, height:1, background:T.border }} />
          </div>
          <button onClick={withGoogle} disabled={googleLoading} style={{ width:"100%", padding:"10px 0", background:T.ink, border:`1px solid ${T.border}`, color:T.text, borderRadius:10, cursor: googleLoading ? "not-allowed" : "pointer", fontSize:13, fontWeight:700, fontFamily:"inherit", opacity: googleLoading ? 0.6 : 1 }}>
            {googleLoading ? "Connecting…" : "Continue with Google"}
          </button>
          <p style={{ textAlign:"center", color:T.muted, fontSize:12, marginTop:20, marginBottom:0 }}>
            {mode === "signin" ? (
              <>No account? <span onClick={() => { setMode("signup"); setError(""); }} style={{ color:T.primary, cursor:"pointer", fontWeight:700 }}>Create one →</span></>
            ) : (
              <>Already have an account? <span onClick={() => { setMode("signin"); setError(""); }} style={{ color:T.primary, cursor:"pointer", fontWeight:700 }}>Sign in →</span></>
            )}
          </p>
        </Card>
      </div>
    </div>
  );
}

/* ─── APP ────────────────────────────────────────────────────────── */
export default function App() {
  const [user, setUser] = useState(undefined); // undefined = checking, null = signed out
  const [view, setView] = useState("dashboard");
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(
        fbUser
          ? {
              uid: fbUser.uid,
              name: fbUser.displayName || fbUser.email?.split("@")[0] || "Creator",
              email: fbUser.email,
              plan: "Pro", // TODO: replace with a real plan lookup (e.g. Firestore users/{uid}.plan)
            }
          : null
      );
    });
    return () => unsub();
  }, []);

  if (user === undefined) {
    return (
      <div style={{ minHeight: "100vh", background: T.bg, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Spinner label="Loading…" />
      </div>
    );
  }

  if (!user) return <Auth />;

  const views = {
    dashboard: <Dashboard />, trending: <Trending />, news: <AINews />,
    ideas: <Ideas />, titles: <Titles />, seo: <SEO />, script: <Script />,
    thumbnail: <Thumbnail />, aiimage: <AIImage />, storyboard: <Storyboard />,
    voice: <Voiceover />, calendar: <CalendarView />, analytics: <Analytics />,
    scheduler: <Scheduler />, billing: <Billing />,
  };

  const sections = [...new Set(NAV.filter(n=>n.section).map(n=>n.section))];
  const current = NAV.find(n => n.id === view);

  return (
    <div style={{ minHeight:"100vh", background:T.bg, display:"flex", fontFamily:"'Inter',-apple-system,BlinkMacSystemFont,sans-serif", color:T.text }}>
      <style>{`
        @keyframes spin { to { transform:rotate(360deg) } }
        * { box-sizing:border-box }
        ::-webkit-scrollbar { width:4px }
        ::-webkit-scrollbar-track { background:${T.bg} }
        ::-webkit-scrollbar-thumb { background:${T.border}; border-radius:4px }
        input,textarea,select { color-scheme:dark }
        input::placeholder,textarea::placeholder { color:${T.muted}; opacity:.55 }
        button { transition:opacity .15s }
        button:hover:not(:disabled) { opacity:.88 }
        select option { background:${T.ink} }
      `}</style>

      {/* ── SIDEBAR ── */}
      <aside style={{
        width: collapsed ? 64 : 230, minHeight:"100vh", background:T.ink,
        borderRight:`1px solid ${T.border}`, display:"flex", flexDirection:"column",
        flexShrink:0, transition:"width .22s ease", position:"relative", zIndex:20,
      }}>
        {/* aurora top glow */}
        <div style={{ position:"absolute", top:0, left:0, right:0, height:200, background:`radial-gradient(ellipse at 50% 0%, ${T.primary}20 0%, transparent 70%)`, pointerEvents:"none" }} />

        {/* Logo */}
        <div style={{ padding:"18px 14px", display:"flex", alignItems:"center", gap:10, borderBottom:`1px solid ${T.border}`, position:"relative" }}>
          <div style={{ background:T.grad, borderRadius:11, padding:8, flexShrink:0 }}><Ic n="yt" s={20} c="#fff" /></div>
          {!collapsed && <div>
            <div style={{ fontSize:15, fontWeight:900, color:T.text, lineHeight:1 }}>TubeAI</div>
            <div style={{ fontSize:9, color:T.cyan, fontWeight:800, letterSpacing:"0.1em" }}>STUDIO PRO</div>
          </div>}
          <button onClick={() => setCollapsed(p=>!p)} style={{ marginLeft:"auto", background:"none", border:"none", color:T.muted, cursor:"pointer", padding:4, display:"flex", flexShrink:0 }}>
            <Ic n="menu" s={17} c={T.muted} />
          </button>
        </div>

        {/* Nav */}
        <nav style={{ flex:1, padding:"10px 8px", overflowY:"auto" }}>
          {/* Dashboard */}
          {(() => { const item = NAV[0]; const act = view === item.id; return (
            <button key={item.id} onClick={() => setView(item.id)} title={collapsed ? item.label : undefined} style={{
              width:"100%", padding: collapsed ? "11px" : "9px 12px", borderRadius:9,
              display:"flex", alignItems:"center", gap:10, cursor:"pointer", fontFamily:"inherit",
              marginBottom:2, border:`1px solid ${act ? T.borderHi : "transparent"}`,
              background: act ? T.primaryDim : "transparent",
              color: act ? T.primary : T.muted, justifyContent: collapsed ? "center" : "flex-start",
            }}>
              <Ic n={item.icon} s={16} c={act ? T.primary : T.muted} />
              {!collapsed && <span style={{ fontSize:13, fontWeight: act ? 700 : 500 }}>{item.label}</span>}
            </button>
          ); })()}

          {sections.map(sec => (
            <div key={sec}>
              {!collapsed && <div style={{ fontSize:10, fontWeight:800, color:T.subtle, letterSpacing:"0.1em", textTransform:"uppercase", padding:"14px 12px 6px" }}>{sec}</div>}
              {NAV.filter(n=>n.section===sec).map(item => {
                const act = view === item.id;
                return (
                  <button key={item.id} onClick={() => setView(item.id)} title={collapsed ? item.label : undefined} style={{
                    width:"100%", padding: collapsed ? "11px" : "9px 12px", borderRadius:9,
                    display:"flex", alignItems:"center", gap:10, cursor:"pointer", fontFamily:"inherit",
                    marginBottom:2, border:`1px solid ${act ? T.borderHi : "transparent"}`,
                    background: act ? T.primaryDim : "transparent",
                    color: act ? T.primary : T.muted, justifyContent: collapsed ? "center" : "flex-start",
                  }}>
                    <Ic n={item.icon} s={16} c={act ? T.primary : T.muted} />
                    {!collapsed && <span style={{ fontSize:13, fontWeight: act ? 700 : 500 }}>{item.label}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* User */}
        <div style={{ padding:"10px 8px", borderTop:`1px solid ${T.border}` }}>
          <div style={{ display:"flex", alignItems:"center", gap:10, padding:"10px", borderRadius:10, background:T.card }}>
            <div style={{ width:30, height:30, borderRadius:"50%", background:T.grad, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
              <span style={{ fontSize:13, fontWeight:800, color:"#fff" }}>{user.name[0]}</span>
            </div>
            {!collapsed && <>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:12, fontWeight:700, color:T.text, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{user.name}</div>
                <Badge color={T.cyan}>{user.plan}</Badge>
              </div>
              <button onClick={() => signOut(auth)} style={{ background:"none", border:"none", color:T.muted, cursor:"pointer", padding:4 }}>
                <Ic n="out" s={15} c={T.muted} />
              </button>
            </>}
          </div>
        </div>
      </aside>

      {/* ── MAIN ── */}
      <div style={{ flex:1, display:"flex", flexDirection:"column", minWidth:0, overflow:"hidden" }}>
        {/* Top bar with aurora stripe */}
        <header style={{ position:"relative", overflow:"hidden", background:T.ink, borderBottom:`1px solid ${T.border}` }}>
          {/* Aurora stripe */}
          <div style={{ position:"absolute", top:0, left:0, right:0, height:2, background:T.grad }} />
          <div style={{ padding:"14px 28px", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
            <div>
              <div style={{ fontSize:12, color:T.muted, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.07em" }}>
                {current?.section || "Overview"} / {current?.label}
              </div>
            </div>
            <div style={{ display:"flex", alignItems:"center", gap:12 }}>
              <Badge color={T.emerald}>● YT Connected</Badge>
              <Badge color={T.primary}>● Claude Active</Badge>
              <Badge color={T.cyan}>● OpenAI Active</Badge>
              <div style={{ width:34, height:34, borderRadius:"50%", background:T.grad, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", flexShrink:0 }}>
                <span style={{ fontSize:14, fontWeight:800, color:"#fff" }}>{user.name[0]}</span>
              </div>
            </div>
          </div>
        </header>

        {/* Content */}
        <main style={{ flex:1, overflowY:"auto", padding:"28px 32px" }}>
          {views[view] || <Dashboard />}
        </main>
      </div>
    </div>
  );
}
