import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, X } from "lucide-react";
import "./reminders.css";

export const DEFAULT_REMINDERS = { enabled: true, lead: 15, classes: true, events: true, work: true, dailyLog: false, dailyTime: "20:00" };
export const LEADS = [0, 5, 10, 15, 30, 60, 120, 1440];
const FIRED_KEY = "schedix-reminders-fired";
const pad = (n) => String(n).padStart(2, "0");
const dKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const leadLabel = (m) => m === 0 ? "At start time" : m === 1440 ? "1 day before" : m >= 60 ? `${m / 60} hour${m > 60 ? "s" : ""} before` : `${m} min before`;
// helpers start
export const parseLeads = (v) => (v === "" || v === undefined || v === null || v === "off" ? [] : String(v).split(",").filter((x) => x !== "").map(Number).filter(Number.isFinite));
export const encodeLeads = (list) => [...new Set(list)].sort((a, b) => b - a).join(",");
// helpers end
const span = (m) => { if (m < 60) return `${m} min`; if (m < 1440) return `${Math.round((m / 60) * 10) / 10} hr`; const n = Math.round(m / 1440); return `${n} day${n > 1 ? "s" : ""}`; };
const readFired = () => { try { return JSON.parse(localStorage.getItem(FIRED_KEY)) || {}; } catch { return {}; } };
const canNotify = () => typeof Notification !== "undefined";

export function useReminders({ active, items, records, settings, isOn }) {
  const [toasts, setToasts] = useState([]);
  const [permission, setPermission] = useState(() => (canNotify() ? Notification.permission : "unsupported"));
  const live = useRef({});
  useEffect(() => { live.current = { items, records, isOn, settings: { ...DEFAULT_REMINDERS, ...(settings || {}) } }; });

  const dismissToast = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const notify = useCallback(async (id, title, body) => {
    setToasts((t) => [...t.filter((x) => x.id !== id), { id, title, body }]);
    setTimeout(() => dismissToast(id), 30000);
    if (!canNotify() || Notification.permission !== "granted") return;
    const opts = { body, tag: id, icon: "/schedix-logo.svg" };
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) await reg.showNotification(title, opts);
      else new Notification(title, opts);
    } catch { /* the in-app alert is still shown */ }
  }, [dismissToast]);

  useEffect(() => {
    if (!active) return undefined;
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});

    const tick = () => {
      const { items: list = [], records: recs = [], isOn: occurs, settings: s } = live.current;
      if (!s || !s.enabled || !occurs) return;
      const now = Date.now();
      const fired = readFired();
      let changed = false;

      for (let d = 0; d <= 2; d++) {
        const day = new Date();
        day.setDate(day.getDate() + d);
        const key = dKey(day);
        for (const it of list) {
          const kind = it.type || "class";
          if (!s[kind === "class" ? "classes" : kind === "work" ? "work" : "events"]) continue;
          const leads = it.remind === undefined || it.remind === "" ? [Number(s.lead)] : parseLeads(it.remind);
          if (!leads.length || !occurs(it, key)) continue;
          const start = new Date(`${key}T${it.start || "00:00"}:00`).getTime();
          const due = leads.filter((l) => now >= start - l * 60000).sort((a, b) => a - b);
          if (!due.length || now >= start + 60000) continue;
          const ids = due.map((l) => `${it.id}|${key}|${l}`);
          const fresh = !fired[ids[0]];
          for (const i of ids) if (!fired[i]) { fired[i] = now; changed = true; }
          if (!fresh) continue;
          const id = ids[0];
          const mins = Math.max(0, Math.round((start - now) / 60000));
          const label = kind === "class" ? "Class" : kind === "work" ? "Work shift" : "Event";
          notify(id, `${label}: ${it.subject}`, `${mins === 0 ? "Starting now" : `Starts in ${span(mins)}`} · ${it.start}–${it.end}${it.room ? ` · ${it.room}` : ""}`);
        }
      }

      const todayKey = dKey(new Date());
      const dailyId = `daily|${todayKey}`;
      if (s.dailyLog && !fired[dailyId] && now >= new Date(`${todayKey}T${s.dailyTime || "20:00"}:00`).getTime()) {
        fired[dailyId] = now;
        changed = true;
        if (!recs.some((r) => r.date === todayKey)) notify(dailyId, "Log your work hours", "You haven't recorded any work today. Add your hours in Schedix.");
      }

      if (changed) {
        const cutoff = now - 3 * 86400000;
        for (const k of Object.keys(fired)) if (fired[k] < cutoff) delete fired[k];
        localStorage.setItem(FIRED_KEY, JSON.stringify(fired));
      }
    };

    tick();
    const timer = setInterval(tick, 20000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", tick); };
  }, [active, notify]);

  const enableNotifications = async () => { if (canNotify()) setPermission(await Notification.requestPermission()); };
  const testReminder = () => notify(`test|${Date.now()}`, "Reminder test", "Schedix reminders are working.");
  return { toasts, dismissToast, permission, enableNotifications, testReminder };
}

export function ReminderToasts({ toasts, onDismiss }) {
  if (!toasts.length) return null;
  return <div className="rem-toasts" role="status" aria-live="polite">{toasts.map((t) => <div className="rem-toast" key={t.id}><BellRing size={18} /><div><b>{t.title}</b><small>{t.body}</small></div><button aria-label="Dismiss reminder" onClick={() => onDismiss(t.id)}><X size={15} /></button></div>)}</div>;
}

export function ReminderPicker({ value = "", onChange }) {
  const list = parseLeads(value);
  const add = (e) => {
    const v = e.target.value;
    if (v === "") return;
    onChange(v === "off" ? "off" : encodeLeads([...list, Number(v)]));
  };
  return <div className="field rem-picker">
    <span>Reminders</span>
    <div className="rem-chips">
      {value === "off" && <em className="rem-chip muted">No reminders</em>}
      {value !== "off" && !list.length && <em className="rem-chip muted">Default reminder</em>}
      {list.map((m) => <span className="rem-chip" key={m}>{leadLabel(m)}<button type="button" aria-label={`Remove ${leadLabel(m)}`} onClick={() => onChange(encodeLeads(list.filter((x) => x !== m)))}><X size={12} /></button></span>)}
    </div>
    <select value="" onChange={add}>
      <option value="">+ Add a reminder</option>
      {LEADS.filter((m) => !list.includes(m)).map((m) => <option key={m} value={m}>{leadLabel(m)}</option>)}
      <option value="off">No reminders for this item</option>
    </select>
  </div>;
}

export function ReminderSettings({ value, onChange, permission, onEnable, onTest }) {
  const s = { ...DEFAULT_REMINDERS, ...(value || {}) };
  const set = (patch) => onChange({ ...s, ...patch });
  const toggle = (k, label, hint) => <label className="rem-row"><span><b>{label}</b>{hint && <small>{hint}</small>}</span><input type="checkbox" checked={Boolean(s[k])} onChange={(e) => set({ [k]: e.target.checked })} /></label>;
  const status = permission === "granted" ? "Enabled on this device." : permission === "denied" ? "Blocked. Allow notifications for this site in your browser settings." : permission === "unsupported" ? "Not supported here. In-app alerts still work." : "Allow alerts while Schedix is open in the background.";
  return <section className="account-panel">
    <h2>Reminders</h2>
    <p>Get alerted before classes, events and work shifts.</p>
    <div className="rem-row"><span><b>Browser notifications</b><small>{status}</small></span>{permission === "default" && <button type="button" className="rem-btn" onClick={onEnable}>Enable</button>}</div>
    {toggle("enabled", "Reminders on", "Turn all reminders on or off.")}
    {toggle("classes", "Classes")}
    {toggle("events", "Events")}
    {toggle("work", "Work shifts", "Add shifts using Event, then tick “This is a work shift”.")}
    {toggle("dailyLog", "Daily work-log reminder", "Nudge me if I haven't logged work today.")}
    <div className="rem-grid">
      <label className="field"><span>Default reminder time</span><select value={s.lead} onChange={(e) => set({ lead: Number(e.target.value) })}>{LEADS.map((m) => <option key={m} value={m}>{leadLabel(m)}</option>)}</select></label>
      <label className="field"><span>Daily log reminder at</span><input type="time" value={s.dailyTime} onChange={(e) => set({ dailyTime: e.target.value })} /></label>
    </div>
    <button type="button" className="ghost" onClick={onTest}>Send a test reminder</button>
    <p className="rem-note">Reminders fire while Schedix is open in a browser tab or installed app. Alerts when the app is fully closed need a push service, which isn't included.</p>
  </section>;
}
