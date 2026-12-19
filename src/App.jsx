import { useEffect, useState } from "react";
import { BriefcaseBusiness, CalendarDays, ChartNoAxesCombined, ChevronLeft, ChevronRight, Clock3, LayoutDashboard, Plus, Settings, ShieldCheck, Trash2, Users, Wallet, X } from "lucide-react";
import "./App.css";

const APP_NAME = "Schedix";
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const today = new Date();
const dateKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const TODAY = dateKey(today);
const money = (value) => `RM ${Number(value || 0).toFixed(2)}`;
const recordEarning = (record) => record?.payMode === "session"
  ? Number(record.basePay || 0) + Number(record.students || 0) * Number(record.perStudent || 0)
  : Number(record.hours || 0) * Number(record.rate || 0);
const readStore = (key, fallback) => {
  try { const value = localStorage.getItem(key); return value ? JSON.parse(value) : fallback; }
  catch { return fallback; }
};
const uid = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const defaultTypes = [{ id: "job-default", name: "Part-time job", rate: 10, color: "teal" }];

function eventOccursOn(item, dateString) {
  const date = new Date(`${dateString}T12:00:00`);
  if (!item.startDate) return item.day === date.toLocaleDateString("en-US", { weekday: "long" });
  if (dateString < item.startDate || dateString > (item.endDate || item.startDate)) return false;
  const start = new Date(`${item.startDate}T12:00:00`);
  const diffDays = Math.round((date - start) / 86400000);
  const diffMonths = (date.getFullYear() - start.getFullYear()) * 12 + date.getMonth() - start.getMonth();
  const diffYears = date.getFullYear() - start.getFullYear();
  const startDayInTargetMonth = Math.min(start.getDate(), new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate());
  let occurs = false;
  let occurrenceNumber = 1;
  switch (item.repeat || "none") {
    case "daily":
      occurs = diffDays >= 0;
      occurrenceNumber = diffDays + 1;
      break;
    case "weekly":
      occurs = diffDays >= 0 && diffDays % 7 === 0;
      occurrenceNumber = Math.floor(diffDays / 7) + 1;
      break;
    case "monthly":
      occurs = diffMonths >= 0 && date.getDate() === startDayInTargetMonth;
      occurrenceNumber = diffMonths + 1;
      break;
    case "yearly": {
      const targetDay = Math.min(start.getDate(), new Date(date.getFullYear(), start.getMonth() + 1, 0).getDate());
      occurs = diffYears >= 0 && date.getMonth() === start.getMonth() && date.getDate() === targetDay;
      occurrenceNumber = diffYears + 1;
      break;
    }
    default:
      occurs = diffDays === 0;
  }
  if (!occurs) return false;
  if (item.repeatCount && Number(item.repeatCount) > 0 && occurrenceNumber > Number(item.repeatCount)) return false;
  return true;
}

function App() {
  const [tab, setTab] = useState("today");
  const [workTypes, setWorkTypes] = useState(() => readStore("timo-work-types", defaultTypes));
  const [workRecords, setWorkRecords] = useState(() => {
    const current = readStore("timo-work-records", null);
    if (current) return current;
    return readStore("timo-sessions", []).map((item) => ({ id: item.id || uid(), date: item.date || TODAY, typeId: "job-default", typeName: "Part-time job", hours: Number(item.hours || 0), rate: 12, notes: "" }));
  });
  const [classes, setClasses] = useState(() => readStore("timo-timetable", []));
  const [attendance, setAttendance] = useState(() => readStore("timo-calendar-attendance", readStore("timo-student-attendance", {})));
  const [selectedDate, setSelectedDate] = useState(TODAY);
  const [calendarMonth, setCalendarMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [workForm, setWorkForm] = useState({ date: TODAY, typeId: "", hours: "", notes: "" });
  const [sessionForm, setSessionForm] = useState({ date: TODAY, activity: "Assist", time: "10:00 - 11:00", students: "0", perStudent: "3", basePay: "8", notes: "" });
  const [insightMonth, setInsightMonth] = useState(`${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`);
  const [selectedEarningDate, setSelectedEarningDate] = useState(TODAY);
  const [earningCalendarMonth, setEarningCalendarMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [typeForm, setTypeForm] = useState({ name: "", rate: "" });
  const [classForm, setClassForm] = useState({ type: "class", subject: "", startDate: TODAY, endDate: TODAY, repeat: "none", repeatCount: "", start: "09:00", end: "10:00", room: "" });
  const [editingClassId, setEditingClassId] = useState(null);
  const [profile, setProfile] = useState(() =>
  readStore("timo-profile", {
    name: "",
    role: "Student",
    monthlyTarget: "1000"
  })
);

useEffect(() => {
  localStorage.setItem("timo-profile", JSON.stringify(profile));
}, [profile]);

  useEffect(() => localStorage.setItem("timo-work-types", JSON.stringify(workTypes)), [workTypes]);
  useEffect(() => localStorage.setItem("timo-work-records", JSON.stringify(workRecords)), [workRecords]);
  useEffect(() => localStorage.setItem("timo-timetable", JSON.stringify(classes)), [classes]);
  useEffect(() => localStorage.setItem("timo-calendar-attendance", JSON.stringify(attendance)), [attendance]);
  useEffect(() => { if (!workForm.typeId && workTypes.length) setWorkForm((f) => ({ ...f, typeId: workTypes[0].id })); }, [workTypes, workForm.typeId]);

  const totalHours = workRecords.reduce((sum, item) => sum + Number(item.hours || 0), 0);
  const totalEarnings = workRecords.reduce((sum, item) => sum + recordEarning(item), 0);
  const attendanceClassIds = classes.filter((item) => (item.type || "class") === "class").map((item) => item.id);
  const attendanceRows = Object.values(attendance).flatMap((day) => attendanceClassIds.map((id) => day?.[id]).filter(Boolean));
  const presentCount = attendanceRows.filter((v) => v === "present").length;
  const attendanceRate = attendanceRows.length ? Math.round(presentCount / attendanceRows.length * 100) : 0;
  const selectedDayClasses = classes.filter((item) => eventOccursOn(item, selectedDate));

  // Monthly earnings are calculated from every saved work record for the selected month.
  const monthlyRecords = workRecords.filter((record) => String(record.date || "").startsWith(insightMonth));
  const monthlyHourlyRecords = monthlyRecords.filter((record) => record.payMode !== "session");
  const monthlySessionRecords = monthlyRecords.filter((record) => record.payMode === "session");
  const monthlyHourly = monthlyHourlyRecords.reduce((sum, record) => sum + recordEarning(record), 0);
  const monthlySession = monthlySessionRecords.reduce((sum, record) => sum + recordEarning(record), 0);
  const monthlyTotal = monthlyHourly + monthlySession;
  const monthlyHours = monthlyHourlyRecords.reduce((sum, record) => sum + Number(record.hours || 0), 0);
  const monthlyStudents = monthlySessionRecords.reduce((sum, record) => sum + Number(record.students || 0), 0);


  const addWork = (event) => {
    event.preventDefault();
    const type = workTypes.find((item) => item.id === workForm.typeId);
    const hours = Number(workForm.hours);
    if (!type || !workForm.date || !Number.isFinite(hours) || hours <= 0) return;
    setWorkRecords((rows) => [{ id: uid(), date: workForm.date, typeId: type.id, typeName: type.name, hours, rate: Number(type.rate), notes: workForm.notes.trim() }, ...rows]);
    setWorkForm((f) => ({ ...f, hours: "", notes: "" }));
  };
  const addSession = (event) => {
    event.preventDefault();
    const students = Number(sessionForm.students || 0), perStudent = Number(sessionForm.perStudent || 0), basePay = Number(sessionForm.basePay || 0);
    if (!sessionForm.date || !sessionForm.activity.trim() || students < 0 || perStudent < 0 || basePay < 0) return;
    setWorkRecords((rows) => [{ id: uid(), payMode: "session", date: sessionForm.date, typeName: sessionForm.activity.trim(), activity: sessionForm.activity.trim(), time: sessionForm.time, students, perStudent, basePay, total: basePay + students * perStudent, hours: 0, rate: 0, notes: sessionForm.notes.trim() }, ...rows]);
    setSessionForm((f) => ({ ...f, students: "0", notes: "" }));
  };
  const addType = (event) => {
    event.preventDefault(); const rate = Number(typeForm.rate);
    if (!typeForm.name.trim() || !Number.isFinite(rate) || rate < 0) return;
    const item = { id: uid(), name: typeForm.name.trim(), rate };
    setWorkTypes((rows) => [...rows, item]); setWorkForm((f) => ({ ...f, typeId: item.id }));
    setTypeForm({ name: "", rate: "" }); setShowTypeForm(false);
  };
  const addClass = (event) => {
    event.preventDefault();
    if (!classForm.subject.trim() || !classForm.startDate || !classForm.endDate || classForm.endDate < classForm.startDate) return;
    const savedEvent = {
      ...classForm,
      type: classForm.type || "class",
      subject: classForm.subject.trim(),
      repeatCount: classForm.repeatCount ? Math.max(1, Number(classForm.repeatCount)) : "",
      day: new Date(`${classForm.startDate}T12:00:00`).toLocaleDateString("en-US", { weekday: "long" })
    };
    setClasses((rows) => {
      const updated = editingClassId
        ? rows.map((item) => item.id === editingClassId ? { ...savedEvent, id: editingClassId } : item)
        : [...rows, { ...savedEvent, id: uid() }];
      return updated.sort((a, b) => (a.startDate || "").localeCompare(b.startDate || "") || a.start.localeCompare(b.start));
    });
    setClassForm({ subject: "", startDate: TODAY, endDate: TODAY, repeat: "none", repeatCount: "", start: "09:00", end: "10:00", room: "" });
    setEditingClassId(null);
  };
  const openClassEditor = (item, occurrenceDate = item.startDate || TODAY) => {
    const legacyEnd = new Date(`${occurrenceDate}T12:00:00`);
    legacyEnd.setFullYear(legacyEnd.getFullYear() + 1);
    setClassForm({
      type: item.type || "class",
      subject: item.subject,
      startDate: item.startDate || occurrenceDate,
      endDate: item.endDate || (item.startDate ? item.startDate : dateKey(legacyEnd)),
      repeat: item.repeat || (item.startDate ? "none" : "weekly"),
      repeatCount: item.repeatCount ? String(item.repeatCount) : "",
      start: item.start, end: item.end, room: item.room || ""
    });
    setEditingClassId(item.id); setSheet(item.type === "event" ? "event" : "class");
  };
  const [sheet, setSheet] = useState(null);
  const [earnView, setEarnView] = useState("log");
  const mark = (d, id, s) => setAttendance((c) => ({ ...c, [d]: { ...(c[d] || {}), [id]: s } }));
  const todayName = today.toLocaleDateString("en-US", { weekday: "long" });
  const todayClasses = classes.filter((c) => eventOccursOn(c, TODAY)).sort((a, b) => a.start.localeCompare(b.start));
  const monthNow = workRecords.filter((r) => String(r.date).startsWith(TODAY.slice(0, 7))).reduce((s, r) => s + recordEarning(r), 0);
  const currentMonthKey = TODAY.slice(0, 7);

  const currentMonthRecords = workRecords.filter(
    (r) => String(r.date || "").startsWith(currentMonthKey)
  );

  const currentMonthHours = currentMonthRecords.reduce(
    (sum, r) => sum + Number(r.hours || 0),
    0
  );

  const monthAttendanceRows = Object.entries(attendance)
    .filter(([date]) => date.startsWith(insightMonth))
    .flatMap(([, day]) => Object.values(day));

  const monthPresentCount = monthAttendanceRows.filter(
    (v) => v === "present"
  ).length;

  const monthAttendanceRate = monthAttendanceRows.length
    ? Math.round(monthPresentCount / monthAttendanceRows.length * 100)
    : 0;
  const earningDateRecords = monthlyRecords.filter((record) => record.date === selectedEarningDate);
  const earningDateTotal = earningDateRecords.reduce((sum, record) => sum + recordEarning(record), 0);
  const earningCalendarTotal = (date) => monthlyRecords
    .filter((record) => record.date === date)
    .reduce((sum, record) => sum + recordEarning(record), 0);
  const changeInsightMonth = (value) => {
    if (!value) return;
    setInsightMonth(value);
    const [year, month] = value.split("-").map(Number);
    setEarningCalendarMonth(new Date(year, month - 1, 1));
    setSelectedEarningDate(`${value}-01`);
  };
  const exportBackup = () => {
    const backup = {
      app: APP_NAME,
      exportedAt: new Date().toISOString(),
      profile,
      workTypes,
      workRecords,
      timetable: classes,
      attendance
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `schedix-backup-${TODAY}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };
  const resetSchedixData = () => {
    if (!window.confirm("Reset all Schedix data on this device? This cannot be undone. Export a backup first if you need one.")) return;
    ["timo-work-types", "timo-work-records", "timo-timetable", "timo-calendar-attendance", "timo-student-attendance", "timo-sessions", "timo-profile"].forEach((key) => localStorage.removeItem(key));
    window.location.reload();
  };

  const weekdayIndex = (date) =>
    (new Date(`${date}T12:00:00`).getDay() + 6) % 7;

  const upcomingClasses = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(`${TODAY}T12:00:00`);
    date.setDate(date.getDate() + index);
    const key = dateKey(date);
    return classes.filter((item) => eventOccursOn(item, key)).map((item) => ({ ...item, occurrenceDate: key, daysAway: index }));
  }).flat().sort((a, b) => a.occurrenceDate.localeCompare(b.occurrenceDate) || a.start.localeCompare(b.start)).slice(0, 4);
    const base = new Date(`${selectedDate}T12:00:00`);
    const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(base); d.setDate(base.getDate() - ((base.getDay() + 6) % 7) + i); return d; });
    const shiftWeek = (n) => { const d = new Date(base); d.setDate(d.getDate() + n * 7); setSelectedDate(dateKey(d)); };
    const delRec = (id) => setWorkRecords((r) => r.filter((x) => x.id !== id));
    const tabs = [
      ["today", "Overview", LayoutDashboard],
      ["attendance", "Attendance", ShieldCheck],
      ["timetable", "Timetable", CalendarDays],
      ["earn", "Work log", Wallet],
      ["month", "Monthly Earnings", ChartNoAxesCombined],
      ["settings", "Account", Settings]
    ];    
    const done = (fn) => (e) => { fn(e); setSheet(null); };
    const Chips = ({ date, c }) => <div className="chips">{["present", "late", "absent"].map((v) => <button key={v} className={(attendance[date] || {})[c.id] === v ? `on ${v}` : ""} onClick={() => mark(date, c.id, v)}>{v}</button>)}</div>;
    const ClassRow = ({ c, date }) => <article className="row"><span className="time">{c.start}<small>{c.end}</small></span><div className="grow"><b>{c.subject}</b><small>{c.room || "No room set"} · {(c.type || "class") === "class" ? "Class" : "Event"}</small></div>{(c.type || "class") === "class" ? <Chips date={date} c={c}/> : <span className="record-count">Event</span>}</article>;
    return <div className="app">
      <style>{`
        .attendance-subject-list {
          display: grid !important;
          grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          gap: 18px;
          align-items: stretch;
          width: 100%;
          box-sizing: border-box;
        }
        @media (max-width: 520px) {
          .attendance-subject-list {
            grid-template-columns: minmax(0, 1fr) !important;
          }
        }
        .attendance-subject-card {
          min-height: 250px;
          height: auto;
          aspect-ratio: auto;
          overflow: visible !important;
        }
        .attendance-subject-card .attendance-history {
          flex: 0 0 auto !important;
          min-height: auto !important;
          max-height: none !important;
          overflow: visible !important;
        }
      `}</style>
      <header className="top"><div className="timo-brand"><div className="timo-brand-line" style={{ display: "flex", alignItems: "center" }}><img className="timo-logo" src="/schedix-logo.svg" alt="" style={{ width: 34, height: 34, objectFit: "contain", verticalAlign: "middle", marginRight: 8 }}/><h1>{APP_NAME}<i>.</i></h1></div></div><button className="round" aria-label="Settings" onClick={() => setTab("settings")}><Settings size={19}/></button></header>
      <nav className="dock">{tabs.map(([id, label, Icon]) => <button key={id} className={tab === id ? "on" : ""} onClick={() => setTab(id)}><Icon size={20}/><span>{label}</span></button>)}</nav>
      <button className="fab" aria-label="Add" onClick={() => { if (tab === "attendance" || tab === "timetable") { setEditingClassId(null); setClassForm({ type: "class", subject: "", startDate: TODAY, endDate: TODAY, repeat: "none", repeatCount: "", start: "09:00", end: "10:00", room: "" }); setSheet("class"); } else setSheet("hourly"); }}><Plus size={26}/></button>
      <main>
        {tab === "today" && <>
          <section className="hero overview-hero">
            <small>MONTHLY EARNINGS · {today.toLocaleDateString("en-MY", { month: "long" })}</small>
            <b>{money(monthNow)}</b>
            <p>{currentMonthRecords.length} work records saved this month</p>
          </section>

          <section className="trio overview-stats">
            <div>
              <small>Hours this month</small>
              <b>{currentMonthHours.toFixed(1)}</b>
              <em>Hours worked</em>
            </div>
            <div>
              <small>All-time earnings</small>
              <b>{money(totalEarnings)}</b>
              <em>{workRecords.length} records</em>
            </div>
            <div>
              <small>Attendance rate</small>
              <b>{attendanceRate}%</b>
              <em>{presentCount} attended</em>
            </div>
          </section>

          <div className="overview-columns">
            <section>
              <div className="section-heading">
                <h2>Upcoming activities</h2>
                <button onClick={() => setTab("attendance")}>View timetable <ChevronRight size={15}/></button>
              </div>

              {upcomingClasses.length ? upcomingClasses.map((c) => (
                <article className="row" key={`${c.id}-${c.occurrenceDate}`}>
                  <span className="dot"><CalendarDays size={17}/></span>
                  <div className="grow">
                    <b>{c.subject}</b>
                    <small>
                      {c.daysAway === 0 ? "Today" : c.daysAway === 1 ? "Tomorrow" : DAYS[(weekdayIndex(TODAY) + c.daysAway) % 7]}
                      {" · "}{c.start}–{c.end}
                    </small>
                  </div>
                  <small>{c.room || "No room"}</small>
                </article>
              )) : (
                <p className="empty">No activities yet. Add events in Schedule.</p>
              )}
            </section>

            <section>
              <div className="section-heading">
                <h2>Today's schedule</h2>
                <button onClick={() => setTab("attendance")}>View attendance <ChevronRight size={15}/></button>
              </div>

              {todayClasses.length ? todayClasses.map((c) => (
                <ClassRow key={c.id} c={c} date={TODAY}/>
              )) : (
                <p className="empty">Nothing scheduled today.</p>
              )}
            </section>
          </div>

        </>}
        {tab === "earn" && <>
          <div className="seg"><button className={earnView === "log" ? "on" : ""} onClick={() => setEarnView("log")}>Work log</button><button className={earnView === "jobs" ? "on" : ""} onClick={() => setEarnView("jobs")}>Jobs & rates</button></div>
          {earnView === "log" ? <><section className="trio"><div><small>Hours tracked</small><b>{totalHours.toFixed(1)}</b></div><div><small>Total earnings</small><b>{money(totalEarnings)}</b></div><div><small>Entries</small><b>{workRecords.length}</b></div></section><Feed rows={workRecords} onDelete={delRec} grouped/></> :
          <><div className="cards">{workTypes.map((t) => <article className="card" key={t.id}><button className="x" aria-label="Delete job" onClick={() => { if (confirm(`Delete ${t.name}? Existing records stay saved.`)) setWorkTypes((a) => a.filter((x) => x.id !== t.id)); }}><Trash2 size={15}/></button><BriefcaseBusiness size={20}/><h3>{t.name}</h3><b>{money(t.rate)}<small>/hr</small></b></article>)}</div><button className="ghost" onClick={() => setSheet("job")}><Plus size={16}/> New job type</button></>}
        </>}
        {tab === "attendance" && <>
          <div className="section-heading timetable-heading">
            <div><small>SUBJECT OVERVIEW</small><h2>Attendance records</h2><p>Review every class subject and the attendance you have recorded.</p></div>
          </div>
          <section className="attendance-subject-list" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 18, alignItems: "stretch", width: "100%", boxSizing: "border-box" }}>
            {classes.filter((item) => (item.type || "class") === "class").length ? classes.filter((item) => (item.type || "class") === "class").map((subject) => {
              const records = Object.entries(attendance)
                .filter(([, day]) => day && day[subject.id])
                .map(([date, day]) => ({ date, status: day[subject.id] }))
                .sort((a, b) => b.date.localeCompare(a.date));
              const attended = records.filter((record) => record.status === "present" || record.status === "late").length;
              const total = records.length;
              const subjectRate = total ? Math.round(attended / total * 100) : 0;
              return <article className="card attendance-subject-card" key={subject.id} style={{ display: "flex", flexDirection: "column", width: "100%", minWidth: 0, minHeight: 250, height: "auto", aspectRatio: "auto", boxSizing: "border-box", padding: 24, overflow: "visible", justifySelf: "stretch" }}>
                <div className="section-heading" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 6, marginBottom: 8 }}><div style={{ minWidth: 0, flex: 1 }}><h3 style={{ fontSize: 21, lineHeight: 1.15, margin: "0 0 5px", fontWeight: 750 }}>{subject.subject}</h3><p style={{ fontSize: 11, lineHeight: 1.3, margin: 0, opacity: 0.72 }}>{subject.room || "Location not set"} · {subject.start}–{subject.end}</p><p style={{ fontSize: 12, lineHeight: 1.3, margin: "7px 0 0", fontWeight: 600, color: "#b68b3c" }}>{attended}/{total} classes attended <span style={{ opacity: 0.65 }}>·</span> Attendance rate {subjectRate}%</p></div><button className="ghost" style={{ display: "inline-flex", width: "auto", minWidth: 0, maxWidth: "fit-content", flex: "0 0 auto", whiteSpace: "nowrap", fontSize: 10, lineHeight: 1, padding: "4px 8px", minHeight: 22, color: "#b68b3c", borderColor: "rgba(182,139,60,.35)" }} onClick={() => openClassEditor(subject)}>Edit</button></div>
                {records.length ? <div className="attendance-history" style={{ flex: "0 0 auto", minHeight: "auto", overflow: "visible", marginTop: 8 }}>{records.map((record) => <div className="row" key={`${subject.id}-${record.date}`} style={{ padding: "5px 0", minHeight: 0 }}><div className="grow"><b style={{ fontSize: 10, fontWeight: 550, color: "#8b8b8b" }}>{new Date(`${record.date}T12:00:00`).toLocaleDateString("en-MY", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</b></div><span className={`attendance-status ${record.status}`} style={{ textTransform: "capitalize", fontSize: 10, fontWeight: 650, padding: "4px 7px", borderRadius: 999, background: record.status === "present" ? "#e5f3e9" : record.status === "late" ? "#fff1d9" : "#f9e5e3", color: record.status === "present" ? "#287447" : record.status === "late" ? "#94600b" : "#a33c35" }}>{record.status}</span></div>)}</div> : <p className="empty" style={{ fontSize: 11, marginTop: 9 }}>No attendance recorded yet.</p>}
              </article>;
            }) : <p className="empty">No classes added yet. Tap + and choose Class to add your first subject.</p>}
          </section>
        </>}
        {tab === "timetable" && <>
          <div className="section-heading timetable-heading">
            <div>
              <small>YOUR DAILY PLAN</small>
              <h2>Timetable & events</h2>
              <p>Plan your classes and events, then select a date to review your schedule.</p>
            </div>
          </div>

          <section className="weekly-timetable-panel">
            <div className="weekly-timetable-heading"><div><h2>Upcoming week</h2><p>Your next 7 days at a glance. Select a date below to manage its activities.</p></div><span>{classes.length} {classes.length === 1 ? "event" : "events"}</span></div>
            <div className="weekly-timetable-scroll">
              {Array.from({ length: 7 }, (_, index) => {
                const date = new Date(`${TODAY}T12:00:00`);
                date.setDate(date.getDate() + index);
                const key = dateKey(date);
                const dayEvents = classes.filter((item) => eventOccursOn(item, key)).sort((a, b) => a.start.localeCompare(b.start));
                return <section className={`weekly-day-card ${key === TODAY ? "is-today" : ""} ${key === selectedDate ? "is-selected" : ""}`} key={key}>
                  <button className="weekly-day-title" onClick={() => { setSelectedDate(key); setCalendarMonth(new Date(date.getFullYear(), date.getMonth(), 1)); }}><span><b>{date.toLocaleDateString("en-MY", { weekday: "short" })}</b><strong>{date.getDate()}</strong></span><small>{dayEvents.length} {dayEvents.length === 1 ? "event" : "events"}</small></button>
                  {dayEvents.length ? dayEvents.map((item) => <div className="weekly-class-item" key={`${item.id}-${key}`}><b>{item.subject}</b><small>{(item.type || "class") === "class" ? "Class" : "Event"} · {item.start}–{item.end}</small><small>{item.room || "Location not set"}</small></div>) : <span className="weekly-day-empty">No events</span>}
                </section>;
              })}
            </div>
          </section>

          <div className="timetable-layout">
            <section className="calendar-panel">
              <div className="calendar-top">
                <b>{calendarMonth.toLocaleDateString("en-MY", { month: "long", year: "numeric" })}</b>
                <div>
                  <button className="round" aria-label="Previous month" onClick={() => setCalendarMonth(m => new Date(m.getFullYear(), m.getMonth() - 1, 1))}><ChevronLeft size={17}/></button>
                  <button className="round" aria-label="Next month" onClick={() => setCalendarMonth(m => new Date(m.getFullYear(), m.getMonth() + 1, 1))}><ChevronRight size={17}/></button>
                </div>
              </div>

              <div className="calendar-grid calendar-weekdays">
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(d => <span key={d}>{d}</span>)}
              </div>

              <div className="calendar-grid">
                {calendarCells(calendarMonth).map(({ date, current }) => {
                  const key = dateKey(date);
                  const dayName = date.toLocaleDateString("en-US", { weekday: "long" });
                  const hasClass = classes.some(c => c.day === dayName);
                  const statuses = Object.values(attendance[key] || {});
                  return (
                    <button
                      key={key}
                      className={[
                        "calendar-day",
                        !current ? "outside" : "",
                        key === TODAY ? "calendar-today" : "",
                        key === selectedDate ? "selected" : ""
                      ].join(" ")}
                      onClick={() => { setSelectedDate(key); setCalendarMonth(new Date(date.getFullYear(), date.getMonth(), 1)); }}
                    >
                      <span>{date.getDate()}</span>
                      {(hasClass || statuses.length > 0) && <i className={statuses.includes("absent") ? "attendance-dot-bad" : "attendance-dot-ok"}/>}
                    </button>
                  );
                })}
              </div>

              <div className="calendar-legend">
                <span><i/> Scheduled / attendance marked</span>
                <span><i className="today-legend"/> Today</span>
              </div>
            </section>

            <section className="day-activities">
              <div className="day-activities-heading">
                <div>
                  <small>{selectedDate === TODAY ? "TODAY'S ACTIVITIES" : "SELECTED DATE"}</small>
                  <h2>{base.toLocaleDateString("en-MY", { weekday: "long", day: "numeric", month: "long" })}</h2>
                </div>
                <button className="round" aria-label="Go to today" onClick={() => {
                  setSelectedDate(TODAY);
                  setCalendarMonth(new Date(today.getFullYear(), today.getMonth(), 1));
                }}>
                  <CalendarDays size={17}/>
                </button>
              </div>

              {selectedDayClasses.length
                ? [...selectedDayClasses].sort((a, b) => a.start.localeCompare(b.start)).map(c => (
                  <article className="attendance-event" key={c.id}>
                    <div className="attendance-event-info">
                      <span className="time">{c.start}<small>{c.end}</small></span>
                      <div className="grow"><b>{c.subject}</b><small>{c.room || "Location not set"} · {(c.type || "class") === "class" ? "Class" : "Event"}</small></div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                      {(c.type || "class") === "class" ? <div className="attendance-marking"><span>Mark attendance</span><Chips date={selectedDate} c={c}/></div> : <span className="record-count">Event</span>}
                      <button type="button" className="ghost" onClick={() => openClassEditor(c, selectedDate)} style={{ fontSize: 11, lineHeight: 1, padding: "5px 9px", minHeight: 26, flexShrink: 0 }}>Edit</button>
                    </div>
                  </article>
                ))
                : <p className="empty">Nothing scheduled for this date. Add a class or event to build your timetable.</p>
              }
            </section>
          </div>

        </>}
        {tab === "settings" && <>
          <div className="account-heading"><small>PERSONALISE YOUR SPACE</small><h2>Account & settings</h2><p>Manage your profile, preferences and Schedix data.</p></div>
          <section className="account-profile"><div className="profile-avatar">{(profile.name.trim()[0] || "S").toUpperCase()}</div><div><b>{profile.name.trim() || "Your profile"}</b><small>{profile.role || "Schedix user"}</small></div></section>
          <section className="account-panel">
            <h2>Profile details</h2><p>Update the name and role shown in your Schedix account.</p>
            <div className="form account-form">
              <Field label="Username"><input value={profile.name} onChange={(e) => setProfile(p => ({ ...p, name: e.target.value }))} placeholder="Enter your username" maxLength={40}/></Field>
              <Field label="Role"><select value={profile.role} onChange={(e) => setProfile(p => ({ ...p, role: e.target.value }))}><option>Student</option><option>Working</option><option>Student & working</option><option>Other</option></select></Field>
              <Field label="Monthly earning target (RM)"><input type="number" min="0" step="1" value={profile.monthlyTarget} onChange={(e) => setProfile(p => ({ ...p, monthlyTarget: e.target.value }))}/></Field>
            </div>
          </section>
          <section className="account-panel">
            <h2>App preferences</h2><p>Your current Schedix experience and saved data.</p>
            <div className="account-info-row"><span>Currency</span><b>Malaysian Ringgit (RM)</b></div>
            <div className="account-info-row"><span>Data storage</span><b>This browser / device</b></div>
            <div className="account-info-row"><span>Work records</span><b>{workRecords.length}</b></div>
            <div className="account-info-row"><span>Timetable entries</span><b>{classes.length}</b></div>
          </section>
          <section className="account-panel account-actions">
            <h2>Data management</h2><p>Keep a copy of your information or clear this device.</p>
            <button className="primary account-action-button" onClick={exportBackup}><ShieldCheck size={17}/> Export data backup (JSON)</button>
            <button className="danger-action account-action-button" onClick={resetSchedixData}><Trash2 size={17}/> Reset all Schedix data</button>
          </section>
          <section className="account-panel">
            <h2>Sign out</h2><p>Schedix is currently using local device storage and does not have an account login connection.</p>
            <button className="disabled-action" disabled><Settings size={16}/> Sign out unavailable</button>
          </section>
          <div className="note"><ShieldCheck size={18}/><p><b>Your data stays on this device.</b> Work records, rates, timetable and attendance are saved in this browser. Export a JSON backup before clearing browser data or resetting Schedix.</p></div>
        </>}
        {tab === "month" && <>
          <div className="analytics-heading">
            <div>
              <small>YOUR INCOME OVERVIEW</small>
              <h2>Monthly earnings</h2>
              <p>Track how much you earn from work and sessions.</p>
            </div>
            <label className="monthpick">
              <input
                type="month"
                value={insightMonth}
                onChange={(e) => changeInsightMonth(e.target.value)}
              />
            </label>
          </div>

          <section className="hero">
            <small>
              TOTAL EARNINGS · {new Date(`${insightMonth}-02T12:00:00`).toLocaleDateString("en-MY", { month: "long", year: "numeric" })}
            </small>
            <b>{money(monthlyTotal)}</b>
            <p>{monthlyRecords.length} records · {monthlyHours.toFixed(1)} hourly work hours</p>
          </section>

          <section className="trio analytics-stats">
            <div>
              <small>Hourly income</small>
              <b>{money(monthlyHourly)}</b>
              <em>{monthlyHours.toFixed(1)} hours</em>
            </div>
            <div>
              <small>Session income</small>
              <b>{money(monthlySession)}</b>
              <em>{monthlyStudents} students</em>
            </div>
            <div>
              <small>Attendance</small>
              <b>{monthAttendanceRate}%</b>
              <em>{monthPresentCount} attended</em>
            </div>
          </section>

          <div className="earning-calendar-layout">
            <section className="calendar-panel">
              <div className="calendar-top"><b>{earningCalendarMonth.toLocaleDateString("en-MY", { month: "long", year: "numeric" })}</b><div>
                <button className="round" aria-label="Previous month" onClick={() => { const d = new Date(earningCalendarMonth.getFullYear(), earningCalendarMonth.getMonth() - 1, 1); setEarningCalendarMonth(d); changeInsightMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`); }}><ChevronLeft size={17}/></button>
                <button className="round" aria-label="Next month" onClick={() => { const d = new Date(earningCalendarMonth.getFullYear(), earningCalendarMonth.getMonth() + 1, 1); setEarningCalendarMonth(d); changeInsightMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`); }}><ChevronRight size={17}/></button>
              </div></div>
              <div className="calendar-grid calendar-weekdays">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(d => <span key={d}>{d}</span>)}</div>
              <div className="calendar-grid">{calendarCells(earningCalendarMonth).map(({ date, current }) => { const key = dateKey(date); const total = earningCalendarTotal(key); return <button key={key} className={["calendar-day earning-calendar-day", !current ? "outside" : "", key === selectedEarningDate ? "selected" : ""].join(" ")} onClick={() => { if (key.slice(0, 7) !== insightMonth) changeInsightMonth(key.slice(0, 7)); setSelectedEarningDate(key); }}><span>{date.getDate()}</span>{total > 0 && <i/>}</button>; })}</div>
              <div className="calendar-legend"><span><i/> Earnings recorded</span><span><i className="today-legend"/> Selected date</span></div>
            </section>
            <section className="day-activities earning-day-panel">
              <div className="day-activities-heading"><div><small>SELECTED DAY</small><h2>{new Date(`${selectedEarningDate}T12:00:00`).toLocaleDateString("en-MY", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</h2></div></div>
              <div className="earning-day-total"><small>Total earned</small><b>{money(earningDateTotal)}</b><span>{earningDateRecords.length} {earningDateRecords.length === 1 ? "record" : "records"}</span></div>
              {earningDateRecords.length ? <Feed rows={earningDateRecords} onDelete={delRec}/> : <p className="empty">No earnings recorded for this date.</p>}
            </section>
          </div>

          <section className="analytics-panel">
            <div className="section-heading">
              <div>
                <h2>Income breakdown</h2>
                <p>Compare your two earning sources.</p>
              </div>
            </div>
            <div className="income-breakdown">
              <div className="breakdown-row">
                <span><i className="income-dot hourly-dot"/>Hourly work</span>
                <b>{money(monthlyHourly)}</b>
              </div>
              <div className="breakdown-track">
                <span style={{ width: `${monthlyTotal ? monthlyHourly / monthlyTotal * 100 : 0}%` }}/>
              </div>
              <div className="breakdown-row">
                <span><i className="income-dot session-dot"/>Sessions</span>
                <b>{money(monthlySession)}</b>
              </div>
              <div className="breakdown-track">
                <span style={{ width: `${monthlyTotal ? monthlySession / monthlyTotal * 100 : 0}%` }}/>
              </div>
            </div>
          </section>

          <div className="section-heading">
            <h2>Monthly work records</h2>
            <span className="record-count">{monthlyRecords.length} entries</span>
          </div>
          <Feed rows={monthlyRecords} onDelete={delRec} grouped/>
        </>}
      </main>
      {sheet && <div className="scrim" onMouseDown={() => setSheet(null)}><section className="sheet" onMouseDown={(e) => e.stopPropagation()}>
        <div className="sheet-head"><b>{sheet === "class" ? (editingClassId ? "Edit class" : "Add class") : sheet === "event" ? (editingClassId ? "Edit event" : "Add event") : "Add"}</b><button className="round" aria-label="Close" onClick={() => { setSheet(null); setEditingClassId(null); }}><X size={18}/></button></div>
        <>
        {sheet !== "job" && <div className="seg">{[["hourly", "Hourly"], ["session", "Session"], ["event", "Event"], ["class", "Class"]].map(([id, l]) => <button key={id} className={sheet === id ? "on" : ""} onClick={() => { setEditingClassId(null); if (id === "class" || id === "event") setClassForm((form) => ({ ...form, type: id, subject: "" })); setSheet(id); }}>{l}</button>)}</div>}
        {sheet === "hourly" && <form className="form" onSubmit={done(addWork)}><Field label="Job"><select value={workForm.typeId} onChange={(e) => setWorkForm({ ...workForm, typeId: e.target.value })} required>{workTypes.map((t) => <option key={t.id} value={t.id}>{t.name} · {money(t.rate)}/hr</option>)}</select></Field><div className="two"><Field label="Date"><input type="date" value={workForm.date} onChange={(e) => setWorkForm({ ...workForm, date: e.target.value })} required/></Field><Field label="Hours"><input type="number" min="0.01" step="0.01" placeholder="4.5" value={workForm.hours} onChange={(e) => setWorkForm({ ...workForm, hours: e.target.value })} required/></Field></div><Field label="Notes"><input value={workForm.notes} onChange={(e) => setWorkForm({ ...workForm, notes: e.target.value })}/></Field><p className="calc">Estimated <b>{money(Number(workForm.hours || 0) * Number(workTypes.find((t) => t.id === workForm.typeId)?.rate || 0))}</b></p><button className="primary">Save record</button></form>}
        {sheet === "session" && <form className="form" onSubmit={done(addSession)}><div className="two"><Field label="Date"><input type="date" value={sessionForm.date} onChange={(e) => setSessionForm({ ...sessionForm, date: e.target.value })} required/></Field><Field label="Activity"><input value={sessionForm.activity} onChange={(e) => setSessionForm({ ...sessionForm, activity: e.target.value })} required/></Field></div><Field label="Time slot"><input value={sessionForm.time} onChange={(e) => setSessionForm({ ...sessionForm, time: e.target.value })}/></Field><div className="three"><Field label="Students"><input type="number" min="0" value={sessionForm.students} onChange={(e) => setSessionForm({ ...sessionForm, students: e.target.value })}/></Field><Field label="Per student"><input type="number" min="0" step="0.01" value={sessionForm.perStudent} onChange={(e) => setSessionForm({ ...sessionForm, perStudent: e.target.value })}/></Field><Field label="Base pay"><input type="number" min="0" step="0.01" value={sessionForm.basePay} onChange={(e) => setSessionForm({ ...sessionForm, basePay: e.target.value })}/></Field></div><p className="calc">Total <b>{money(Number(sessionForm.basePay || 0) + Number(sessionForm.students || 0) * Number(sessionForm.perStudent || 0))}</b></p><button className="primary">Save session</button></form>}
        {(sheet === "class" || sheet === "event") && <form className="form" onSubmit={done(addClass)}>
          <Field label={sheet === "class" ? "Subject name" : "Event name"}><input autoFocus placeholder={sheet === "class" ? "e.g. Database Systems" : "e.g. Meeting / Work shift"} value={classForm.subject} onChange={(e) => setClassForm({ ...classForm, subject: e.target.value, type: sheet })} required/></Field>
          <div className="two"><Field label="Start date"><input type="date" value={classForm.startDate} onChange={(e) => setClassForm({ ...classForm, startDate: e.target.value, endDate: classForm.repeat === "none" ? e.target.value : (classForm.endDate < e.target.value ? e.target.value : classForm.endDate) })} required/></Field><Field label="End date"><input type="date" min={classForm.startDate} value={classForm.endDate} onChange={(e) => setClassForm({ ...classForm, endDate: e.target.value })} required/></Field></div>
          <Field label="Repeat"><select value={classForm.repeat} onChange={(e) => setClassForm({ ...classForm, repeat: e.target.value, endDate: e.target.value === "none" ? classForm.startDate : classForm.endDate })}><option value="none">Does not repeat</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></Field>
          {classForm.repeat !== "none" && <Field label="Repeat for how many occurrences? (optional)"><input type="number" min="1" max="999" placeholder="Leave blank to repeat until end date" value={classForm.repeatCount} onChange={(e) => setClassForm({ ...classForm, repeatCount: e.target.value })}/></Field>}
          <div className="two"><Field label="Start time"><input type="time" value={classForm.start} onChange={(e) => setClassForm({ ...classForm, start: e.target.value })} required/></Field><Field label="End time"><input type="time" value={classForm.end} onChange={(e) => setClassForm({ ...classForm, end: e.target.value })} required/></Field></div>
          <Field label="Location / room"><input placeholder="e.g. APU, Room B-03" value={classForm.room} onChange={(e) => setClassForm({ ...classForm, room: e.target.value })}/></Field>
          <button className="primary">{editingClassId ? `Save ${sheet}` : `Add ${sheet}`}</button>
          {editingClassId && <button type="button" className="danger-action" onClick={() => { setClasses(rows => rows.filter(item => item.id !== editingClassId)); setEditingClassId(null); setClassForm({ type: "class", subject: "", startDate: TODAY, endDate: TODAY, repeat: "none", repeatCount: "", start: "09:00", end: "10:00", room: "" }); setSheet(null); }}>Delete {sheet}</button>}
        </form>}
        {sheet === "job" && <form className="form" onSubmit={done(addType)}><Field label="Job name"><input autoFocus placeholder="Cafe assistant" value={typeForm.name} onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })} required/></Field><Field label="Hourly rate (RM)"><input type="number" min="0" step="0.01" placeholder="12.00" value={typeForm.rate} onChange={(e) => setTypeForm({ ...typeForm, rate: e.target.value })} required/></Field><button className="primary">Save job type</button></form>}
        </>
      </section></div>}
    </div>;
  }

  function Feed({ rows, onDelete, grouped }) {
    if (!rows.length) return <p className="empty">Your completed work sessions will appear here. Tap + to add your first entry.</p>;
    const groups = grouped ? [...new Set(rows.map((r) => r.date))].map((d) => [d, rows.filter((r) => r.date === d)]) : [[null, rows]];
    return <>{groups.map(([d, list]) => <div key={d || "all"}>{d && <h4>{new Date(`${d}T12:00:00`).toLocaleDateString("en-MY", { weekday: "short", day: "numeric", month: "short" })}</h4>}{list.map((r) => <article className="row" key={r.id}><span className="dot">{r.payMode === "session" ? <Users size={16}/> : <Clock3 size={16}/>}</span><div className="grow"><b>{r.activity || r.typeName || "Work"}</b><small>{r.payMode === "session" ? `${r.students || 0} students · ${r.time || ""}` : `${Number(r.hours || 0).toFixed(2)} hrs × ${money(r.rate)}`}{r.notes ? ` · ${r.notes}` : ""}</small></div><strong>{money(recordEarning(r))}</strong><button className="x" aria-label="Delete record" onClick={() => onDelete(r.id)}><Trash2 size={14}/></button></article>)}</div>)}</>;
  }

  function calendarCells(month) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(first); start.setDate(first.getDate() - offset);
  return Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return { date: d, current: d.getMonth() === month.getMonth() }; });
}
function Field({ label, children }) { return <label className="field"><span>{label}</span>{children}</label>; }

export default App;
