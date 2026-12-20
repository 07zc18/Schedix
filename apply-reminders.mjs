// Run from your client folder:  node apply-reminders.mjs
import fs from "node:fs";

const file = "src/App.jsx";
if (!fs.existsSync(file)) { console.error("Run this inside your client folder (the one containing src/App.jsx)."); process.exit(1); }
const raw = fs.readFileSync(file, "utf8");
if (raw.includes("reminders.jsx")) { console.log("Reminders are already installed."); process.exit(0); }
const crlf = raw.includes("\r\n");
let s = raw.replace(/\r\n/g, "\n");

const edits = [
  ['import "./App.css";',
   'import "./App.css";\nimport { useReminders, ReminderToasts, ReminderPicker, ReminderSettings } from "./reminders.jsx";'],
  ['const [earnView, setEarnView] = useState("log");',
   'const [earnView, setEarnView] = useState("log");\n  const reminders = useReminders({\n    active: Boolean(user && cloudReady),\n    items: classes,\n    records: workRecords,\n    settings: profile.reminders,\n    isOn: eventOccursOn\n  });'],
  ['<nav className="dock">',
   '<ReminderToasts toasts={reminders.toasts} onDismiss={reminders.dismissToast} />\n      <nav className="dock">'],
  ['<section className="account-panel account-actions">',
   '<ReminderSettings\n              value={profile.reminders}\n              onChange={(r) => setProfile((p) => ({ ...p, reminders: r }))}\n              permission={reminders.permission}\n              onEnable={reminders.enableNotifications}\n              onTest={reminders.testReminder}\n            />\n\n            <section className="account-panel account-actions">'],
  ['<Field label="Location / room">',
   '{sheet === "event" && (\n                    <label className="rem-work">\n                      <input\n                        type="checkbox"\n                        checked={classForm.type === "work"}\n                        onChange={(e) => setClassForm({ ...classForm, type: e.target.checked ? "work" : "event" })}\n                      />\n                      This is a work shift\n                    </label>\n                  )}\n\n                  <ReminderPicker\n                    value={classForm.remind ?? ""}\n                    onChange={(v) => setClassForm({ ...classForm, remind: v })}\n                  />\n\n                  <Field label="Location / room">'],
  ['room: item.room || ""',
   'room: item.room || "",\n      remind: item.remind ?? ""'],
  ['setSheet(item.type === "event" ? "event" : "class");',
   'setSheet(item.type === "event" || item.type === "work" ? "event" : "class");'],
  ['type: sheet',
   'type: sheet === "event" && classForm.type === "work" ? "work" : sheet']
];

for (const [find, replace] of edits) {
  const n = s.split(find).length - 1;
  if (n !== 1) { console.error(`Nothing was changed. Expected 1 match but found ${n} for:\n  ${find}\nYour App.jsx differs from the version I patched.`); process.exit(1); }
  s = s.replace(find, () => replace);
}

fs.copyFileSync(file, `${file}.bak`);
fs.writeFileSync(file, crlf ? s.replace(/\n/g, "\r\n") : s);
console.log("Reminders installed. Backup saved as src/App.jsx.bak");
