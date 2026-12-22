import { useEffect, useRef, useState } from "react";
import {
  BriefcaseBusiness,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Eye,
  EyeOff,
  LayoutDashboard,
  Plus,
  Settings,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
  X
} from "lucide-react";
import "./App.css";
import { useReminders, ReminderToasts, ReminderPicker, ReminderSettings } from "./reminders.jsx";

const APP_NAME = "Schedix";
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const today = new Date();
const dateKey = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const TODAY = dateKey(today);
const money = (value) => `RM ${Number(value || 0).toFixed(2)}`;

const recordEarning = (record) =>
  record?.payMode === "session"
    ? Number(record.basePay || 0) + Number(record.students || 0) * Number(record.perStudent || 0)
    : Number(record.hours || 0) * Number(record.rate || 0);

const readStore = (key, fallback) => {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
};

const uid = () =>
  globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const defaultTypes = [
  { id: "job-default", name: "Part-time job", rate: 10, color: "teal" }
];

const API_BASE = import.meta.env.VITE_API_URL || "";

const EMPTY_SCHEDIX_DATA = {
  profile: { name: "", role: "Student", monthlyTarget: "1000" },
  workTypes: defaultTypes,
  workRecords: [],
  classes: [],
  attendance: {}
};

async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers
    }
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(
      result.error || result.message || "Request failed. Please try again."
    );
    error.status = response.status;
    throw error;
  }

  return result;
}

function hasLegacyData(data) {
  return Boolean(
    data?.profile?.name?.trim() ||
    data?.workRecords?.length ||
    data?.classes?.length ||
    Object.keys(data?.attendance || {}).length
  );
}

function eventOccursOn(item, dateString) {
  const date = new Date(`${dateString}T12:00:00`);

  if (!item.startDate) {
    return item.day === date.toLocaleDateString("en-US", { weekday: "long" });
  }

  if (
    dateString < item.startDate ||
    dateString > (item.endDate || item.startDate)
  ) {
    return false;
  }

  const start = new Date(`${item.startDate}T12:00:00`);
  const diffDays = Math.round((date - start) / 86400000);
  const diffMonths =
    (date.getFullYear() - start.getFullYear()) * 12 +
    date.getMonth() -
    start.getMonth();
  const diffYears = date.getFullYear() - start.getFullYear();

  const startDayInTargetMonth = Math.min(
    start.getDate(),
    new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
  );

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
      const targetDay = Math.min(
        start.getDate(),
        new Date(date.getFullYear(), start.getMonth() + 1, 0).getDate()
      );

      occurs =
        diffYears >= 0 &&
        date.getMonth() === start.getMonth() &&
        date.getDate() === targetDay;

      occurrenceNumber = diffYears + 1;
      break;
    }

    default:
      occurs = diffDays === 0;
  }

  if (!occurs) return false;

  if (
    item.repeatCount &&
    Number(item.repeatCount) > 0 &&
    occurrenceNumber > Number(item.repeatCount)
  ) {
    return false;
  }

  return true;
}

function App() {
  const [showPassword, setShowPassword] = useState(false);
  const [tab, setTab] = useState("today");

  const [workTypes, setWorkTypes] = useState(() =>
    readStore("timo-work-types", defaultTypes)
  );

  const [workRecords, setWorkRecords] = useState(() => {
    const current = readStore("timo-work-records", null);

    if (current) return current;

    return readStore("timo-sessions", []).map((item) => ({
      id: item.id || uid(),
      date: item.date || TODAY,
      typeId: "job-default",
      typeName: "Part-time job",
      hours: Number(item.hours || 0),
      rate: 12,
      notes: ""
    }));
  });

  const [classes, setClasses] = useState(() =>
    readStore("timo-timetable", [])
  );

  const [attendance, setAttendance] = useState(() =>
    readStore(
      "timo-calendar-attendance",
      readStore("timo-student-attendance", {})
    )
  );

  const [selectedDate, setSelectedDate] = useState(TODAY);

  const [calendarMonth, setCalendarMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  );

  const [workForm, setWorkForm] = useState({
    date: TODAY,
    typeId: "",
    hours: "",
    notes: ""
  });

  const [sessionForm, setSessionForm] = useState({
    date: TODAY,
    activity: "Assist",
    time: "10:00 - 11:00",
    students: "0",
    perStudent: "3",
    basePay: "8",
    notes: ""
  });

  const [insightMonth, setInsightMonth] = useState(
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`
  );

  const [selectedEarningDate, setSelectedEarningDate] = useState(TODAY);

  const [earningCalendarMonth, setEarningCalendarMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  );

  const [typeForm, setTypeForm] = useState({ name: "", rate: "" });

  const [classForm, setClassForm] = useState({
    type: "class",
    subject: "",
    startDate: TODAY,
    endDate: TODAY,
    repeat: "none",
    repeatCount: "",
    start: "09:00",
    end: "10:00",
    room: ""
  });

  const [editingClassId, setEditingClassId] = useState(null);

  const [profile, setProfile] = useState(() =>
    readStore("timo-profile", {
      name: "",
      role: "Student",
      monthlyTarget: "1000"
    })
  );

  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({
    name: "",
    email: "",
    password: ""
  });
  const [authError, setAuthError] = useState("");
  const [cloudReady, setCloudReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState("Not connected");
  const [migrationData, setMigrationData] = useState(null);
  const [authBusy, setAuthBusy] = useState(false);

  const saveTimer = useRef(null);
  const saveQueue = useRef(Promise.resolve());
  const legacySnapshot = useRef(null);

  const getLocalSnapshot = () => ({
    profile: readStore("timo-profile", EMPTY_SCHEDIX_DATA.profile),
    workTypes: readStore("timo-work-types", defaultTypes),

    workRecords:
      readStore("timo-work-records", null) ||
      readStore("timo-sessions", []).map((item) => ({
        id: item.id || uid(),
        date: item.date || TODAY,
        typeId: "job-default",
        typeName: "Part-time job",
        hours: Number(item.hours || 0),
        rate: 12,
        notes: ""
      })),

    classes: readStore("timo-timetable", []),

    attendance: readStore(
      "timo-calendar-attendance",
      readStore("timo-student-attendance", {})
    )
  });

  const hydrateData = (data) => {
    const next = { ...EMPTY_SCHEDIX_DATA, ...(data || {}) };

    setProfile({
      ...EMPTY_SCHEDIX_DATA.profile,
      ...(next.profile || {})
    });

    setWorkTypes(
      Array.isArray(next.workTypes) && next.workTypes.length
        ? next.workTypes
        : defaultTypes
    );

    setWorkRecords(
      Array.isArray(next.workRecords) ? next.workRecords : []
    );

    setClasses(Array.isArray(next.classes) ? next.classes : []);

    setAttendance(
      next.attendance && typeof next.attendance === "object"
        ? next.attendance
        : {}
    );
  };

  const loadAccountData = async (accountUser = user) => {
    setCloudReady(false);
    setMigrationData(null);
    setSyncStatus("Loading cloud data...");

    const result = await apiRequest("/api/data");
    const cloudData = result.data;

    const hasCloudData =
      cloudData &&
      typeof cloudData === "object" &&
      Object.keys(cloudData).length > 0;

    if (hasCloudData) {
      hydrateData(cloudData);
      setCloudReady(true);
      setSyncStatus("Cloud synced");
      return;
    }

    const localData = legacySnapshot.current || getLocalSnapshot();

    if (hasLegacyData(localData)) {
      setMigrationData(localData);
      setSyncStatus("Choose how to set up your account");
      return;
    }

    const freshData = {
      ...EMPTY_SCHEDIX_DATA,
      profile: {
        ...EMPTY_SCHEDIX_DATA.profile,
        name: accountUser?.name || ""
      }
    };

    hydrateData(freshData);

    await apiRequest("/api/data", {
      method: "PUT",
      body: JSON.stringify({ data: freshData })
    });

    setCloudReady(true);
    setSyncStatus("Cloud synced");
  };

  const handleAuth = async (event) => {
    event.preventDefault();
    setAuthError("");
    setAuthBusy(true);

    try {
      const path =
        authMode === "register"
          ? "/api/auth/register"
          : "/api/auth/login";

      const payload =
        authMode === "register"
          ? {
              name: authForm.name.trim(),
              email: authForm.email.trim(),
              password: authForm.password
            }
          : {
              email: authForm.email.trim(),
              password: authForm.password
            };

      const result = await apiRequest(path, {
        method: "POST",
        body: JSON.stringify(payload)
      });

      legacySnapshot.current = getLocalSnapshot();
      setUser(result.user);

      await loadAccountData(result.user);
    } catch (error) {
      setUser(null);
      setCloudReady(false);
      setAuthError(
        error.message || "Unable to sign in. Please try again."
      );
    } finally {
      setAuthBusy(false);
      setAuthLoading(false);
    }
  };

  const migrateExistingData = async () => {
    if (!migrationData) return;

    setAuthBusy(true);
    setAuthError("");

    try {
      await apiRequest("/api/data", {
        method: "PUT",
        body: JSON.stringify({ data: migrationData })
      });

      hydrateData(migrationData);
      setMigrationData(null);
      setCloudReady(true);
      setSyncStatus("Cloud synced");
      legacySnapshot.current = null;
    } catch (error) {
      setAuthError(
        error.message || "Unable to transfer your existing data."
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const startFresh = async () => {
    setAuthBusy(true);
    setAuthError("");

    try {
      await apiRequest("/api/data", {
        method: "PUT",
        body: JSON.stringify({ data: EMPTY_SCHEDIX_DATA })
      });

      hydrateData(EMPTY_SCHEDIX_DATA);
      setMigrationData(null);
      setCloudReady(true);
      setSyncStatus("Cloud synced");
      legacySnapshot.current = null;
    } catch (error) {
      setAuthError(
        error.message || "Unable to initialise your account."
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);

    try {
      await saveQueue.current.catch(() => {});

      if (user && cloudReady) {
        await apiRequest("/api/data", {
          method: "PUT",
          body: JSON.stringify({
            data: {
              profile,
              workTypes,
              workRecords,
              classes,
              attendance
            }
          })
        });
      }
    } catch {
      setSyncStatus("Some recent changes may not have synced");
    }

    try {
      await apiRequest("/api/auth/logout", { method: "POST" });
    } catch {}

    setUser(null);
    setCloudReady(false);
    setMigrationData(null);
    setAuthError("");
    setAuthForm({ name: "", email: "", password: "" });

    hydrateData(EMPTY_SCHEDIX_DATA);
    setSyncStatus("Not connected");
  };

  useEffect(() => {
    let active = true;

    legacySnapshot.current = getLocalSnapshot();

    apiRequest("/api/auth/me")
      .then(async (result) => {
        if (!active) return;

        setUser(result.user);
        await loadAccountData(result.user);
      })
      .catch((error) => {
        setUser(null);
        setCloudReady(false);

        if (error.status !== 401) {
          setAuthError(
            error.message || "Unable to connect to Schedix."
          );
        }
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user || !cloudReady) return undefined;

    const snapshot = {
      profile,
      workTypes,
      workRecords,
      classes,
      attendance
    };

    if (saveTimer.current) clearTimeout(saveTimer.current);

    setSyncStatus("Saving...");

    saveTimer.current = setTimeout(() => {
      saveQueue.current = saveQueue.current
        .catch(() => {})
        .then(() =>
          apiRequest("/api/data", {
            method: "PUT",
            body: JSON.stringify({ data: snapshot })
          })
        )
        .then(() => setSyncStatus("Cloud synced"))
        .catch(() =>
          setSyncStatus("Sync error — check connection")
        );
    }, 650);

    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [
    user,
    cloudReady,
    profile,
    workTypes,
    workRecords,
    classes,
    attendance
  ]);

  useEffect(() => {
    if (!workForm.typeId && workTypes.length) {
      setWorkForm((f) => ({
        ...f,
        typeId: workTypes[0].id
      }));
    }
  }, [workTypes, workForm.typeId]);

  const totalHours = workRecords.reduce(
    (sum, item) => sum + Number(item.hours || 0),
    0
  );

  const totalEarnings = workRecords.reduce(
    (sum, item) => sum + recordEarning(item),
    0
  );

  const attendanceClassIds = classes
    .filter((item) => (item.type || "class") === "class")
    .map((item) => item.id);

  const attendanceRows = Object.values(attendance).flatMap((day) =>
    attendanceClassIds.map((id) => day?.[id]).filter(Boolean)
  );

  const presentCount = attendanceRows.filter(
    (value) => value === "present"
  ).length;

  const attendanceRate = attendanceRows.length
    ? Math.round((presentCount / attendanceRows.length) * 100)
    : 0;

  const selectedDayClasses = classes.filter((item) =>
    eventOccursOn(item, selectedDate)
  );

  const monthlyRecords = workRecords.filter((record) =>
    String(record.date || "").startsWith(insightMonth)
  );

  const monthlyHourlyRecords = monthlyRecords.filter(
    (record) => record.payMode !== "session"
  );

  const monthlySessionRecords = monthlyRecords.filter(
    (record) => record.payMode === "session"
  );

  const monthlyHourly = monthlyHourlyRecords.reduce(
    (sum, record) => sum + recordEarning(record),
    0
  );

  const monthlySession = monthlySessionRecords.reduce(
    (sum, record) => sum + recordEarning(record),
    0
  );

  const monthlyTotal = monthlyHourly + monthlySession;

  const monthlyHours = monthlyHourlyRecords.reduce(
    (sum, record) => sum + Number(record.hours || 0),
    0
  );

  const monthlyStudents = monthlySessionRecords.reduce(
    (sum, record) => sum + Number(record.students || 0),
    0
  );

  const addWork = (event) => {
    event.preventDefault();

    const type = workTypes.find(
      (item) => item.id === workForm.typeId
    );

    const hours = Number(workForm.hours);

    if (!type || !workForm.date || !Number.isFinite(hours) || hours <= 0) {
      return;
    }

    setWorkRecords((rows) => [
      {
        id: uid(),
        date: workForm.date,
        typeId: type.id,
        typeName: type.name,
        hours,
        rate: Number(type.rate),
        notes: workForm.notes.trim()
      },
      ...rows
    ]);

    setWorkForm((f) => ({
      ...f,
      hours: "",
      notes: ""
    }));
  };

  const addSession = (event) => {
    event.preventDefault();

    const students = Number(sessionForm.students || 0);
    const perStudent = Number(sessionForm.perStudent || 0);
    const basePay = Number(sessionForm.basePay || 0);

    if (
      !sessionForm.date ||
      !sessionForm.activity.trim() ||
      students < 0 ||
      perStudent < 0 ||
      basePay < 0
    ) {
      return;
    }

    setWorkRecords((rows) => [
      {
        id: uid(),
        payMode: "session",
        date: sessionForm.date,
        typeName: sessionForm.activity.trim(),
        activity: sessionForm.activity.trim(),
        time: sessionForm.time,
        students,
        perStudent,
        basePay,
        total: basePay + students * perStudent,
        hours: 0,
        rate: 0,
        notes: sessionForm.notes.trim()
      },
      ...rows
    ]);

    setSessionForm((f) => ({
      ...f,
      students: "0",
      notes: ""
    }));
  };

  const addType = (event) => {
    event.preventDefault();

    const rate = Number(typeForm.rate);

    if (
      !typeForm.name.trim() ||
      !Number.isFinite(rate) ||
      rate < 0
    ) {
      return;
    }

    const item = {
      id: uid(),
      name: typeForm.name.trim(),
      rate
    };

    setWorkTypes((rows) => [...rows, item]);

    setWorkForm((f) => ({
      ...f,
      typeId: item.id
    }));

    setTypeForm({ name: "", rate: "" });
  };

  const addClass = (event) => {
    event.preventDefault();

    if (
      !classForm.subject.trim() ||
      !classForm.startDate ||
      !classForm.endDate ||
      classForm.endDate < classForm.startDate
    ) {
      return;
    }

    const savedEvent = {
      ...classForm,
      type: classForm.type || "class",
      subject: classForm.subject.trim(),
      repeatCount: classForm.repeatCount
        ? Math.max(1, Number(classForm.repeatCount))
        : "",
      day: new Date(`${classForm.startDate}T12:00:00`)
        .toLocaleDateString("en-US", { weekday: "long" })
    };

    setClasses((rows) => {
      const updated = editingClassId
        ? rows.map((item) =>
            item.id === editingClassId
              ? { ...savedEvent, id: editingClassId }
              : item
          )
        : [...rows, { ...savedEvent, id: uid() }];

      return updated.sort(
        (a, b) =>
          (a.startDate || "").localeCompare(b.startDate || "") ||
          a.start.localeCompare(b.start)
      );
    });

    setClassForm({
      type: "class",
      subject: "",
      startDate: TODAY,
      endDate: TODAY,
      repeat: "none",
      repeatCount: "",
      start: "09:00",
      end: "10:00",
      room: ""
    });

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
      start: item.start,
      end: item.end,
      room: item.room || "",
      remind: item.remind ?? ""
    });

    setEditingClassId(item.id);
    setSheet(item.type === "event" || item.type === "work" ? "event" : "class");
  };

  const [sheet, setSheet] = useState(null);
  const [earnView, setEarnView] = useState("log");
  const reminders = useReminders({
    active: Boolean(user && cloudReady),
    items: classes,
    records: workRecords,
    settings: profile.reminders,
    isOn: eventOccursOn
  });

  const mark = (date, id, status) =>
    setAttendance((current) => ({
      ...current,
      [date]: {
        ...(current[date] || {}),
        [id]: status
      }
    }));

  const todayName = today.toLocaleDateString("en-US", {
    weekday: "long"
  });

  const todayClasses = classes
    .filter((item) => eventOccursOn(item, TODAY))
    .sort((a, b) => a.start.localeCompare(b.start));

  const monthNow = workRecords
    .filter((record) => String(record.date).startsWith(TODAY.slice(0, 7)))
    .reduce((sum, record) => sum + recordEarning(record), 0);

  const currentMonthKey = TODAY.slice(0, 7);

  const currentMonthRecords = workRecords.filter((record) =>
    String(record.date || "").startsWith(currentMonthKey)
  );

  const currentMonthHours = currentMonthRecords.reduce(
    (sum, record) => sum + Number(record.hours || 0),
    0
  );

  const monthAttendanceRows = Object.entries(attendance)
    .filter(([date]) => date.startsWith(insightMonth))
    .flatMap(([, day]) => Object.values(day));

  const monthPresentCount = monthAttendanceRows.filter(
    (value) => value === "present"
  ).length;

  const monthAttendanceRate = monthAttendanceRows.length
    ? Math.round((monthPresentCount / monthAttendanceRows.length) * 100)
    : 0;

  const earningDateRecords = monthlyRecords.filter(
    (record) => record.date === selectedEarningDate
  );

  const earningDateTotal = earningDateRecords.reduce(
    (sum, record) => sum + recordEarning(record),
    0
  );

  const earningCalendarTotal = (date) =>
    monthlyRecords
      .filter((record) => record.date === date)
      .reduce((sum, record) => sum + recordEarning(record), 0);

  const changeInsightMonth = (value) => {
    if (!value) return;

    setInsightMonth(value);

    const [year, month] = value.split("-").map(Number);

    setEarningCalendarMonth(new Date(year, month - 1, 1));
    setSelectedEarningDate(`${value}-01`);
  };

  const weekdayIndex = (date) =>
    (new Date(`${date}T12:00:00`).getDay() + 6) % 7;

  const upcomingClasses = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(`${TODAY}T12:00:00`);
    date.setDate(date.getDate() + index);

    const key = dateKey(date);

    return classes
      .filter((item) => eventOccursOn(item, key))
      .map((item) => ({
        ...item,
        occurrenceDate: key,
        daysAway: index
      }));
  })
    .flat()
    .sort(
      (a, b) =>
        a.occurrenceDate.localeCompare(b.occurrenceDate) ||
        a.start.localeCompare(b.start)
    )
    .slice(0, 4);

  const base = new Date(`${selectedDate}T12:00:00`);

  const shiftWeek = (amount) => {
    const date = new Date(base);
    date.setDate(date.getDate() + amount * 7);
    setSelectedDate(dateKey(date));
  };

  const delRec = (id) =>
    setWorkRecords((records) =>
      records.filter((record) => record.id !== id)
    );

  const tabs = [
    ["today", "Overview", LayoutDashboard],
    ["attendance", "Attendance", ShieldCheck],
    ["timetable", "Timetable", CalendarDays],
    ["earn", "Work log", Wallet],
    ["month", "Monthly Earnings", ChartNoAxesCombined],
    ["settings", "Account", Settings]
  ];

  const done = (fn) => (event) => {
    fn(event);
    setSheet(null);
  };

  const Chips = ({ date, c }) => (
    <div className="chips">
      {["present", "late", "absent"].map((value) => (
        <button
          key={value}
          className={
            (attendance[date] || {})[c.id] === value
              ? `on ${value}`
              : ""
          }
          onClick={() => mark(date, c.id, value)}
        >
          {value}
        </button>
      ))}
    </div>
  );

  const ClassRow = ({ c, date }) => (
    <article className="row">
      <span className="time">
        {c.start}
        <small>{c.end}</small>
      </span>

      <div className="grow">
        <b>{c.subject}</b>
        <small>
          {c.room || "No room set"} ·{" "}
          {(c.type || "class") === "class" ? "Class" : "Event"}
        </small>
      </div>

      {(c.type || "class") === "class" ? (
        <Chips date={date} c={c} />
      ) : (
        <span className="record-count">Event</span>
      )}
    </article>
  );

  if (authLoading) {
    return (
      <div className="schedix-auth-screen">
        <div className="schedix-auth-card">
          <img src="/schedix-logo.svg" alt="" />
          <h1>Schedix<span>.</span></h1>
          <p>Checking your secure account...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="schedix-auth-screen">
        <style>{`
          .schedix-auth-screen {
            min-height: 100vh;
            display: grid;
            place-items: center;
            padding: 24px;
            background: radial-gradient(circle at 50% 0%,#1b2d4b 0%,#0a1424 48%,#070d17 100%);
            color: #f4f6fb;
            box-sizing: border-box;
          }
          .schedix-auth-card {
            width: min(430px,100%);
            padding: 34px;
            border: 1px solid rgba(217,173,80,.25);
            border-radius: 22px;
            background: rgba(13,25,43,.94);
            box-shadow: 0 24px 70px rgba(0,0,0,.35);
            box-sizing: border-box;
          }
          .schedix-auth-card>img {
            width: 52px;
            height: 52px;
            object-fit: contain;
          }
          .schedix-auth-card h1 {
            font-size: 30px;
            margin: 12px 0 4px;
          }
          .schedix-auth-card h1 span {
            color: #d9ad50;
          }
          .schedix-auth-card>p {
            color: #9eabc0;
            margin: 0 0 26px;
          }
          .schedix-auth-card form {
            display: grid;
            gap: 15px;
          }
          .schedix-auth-card label {
            display: grid;
            gap: 7px;
            font-size: 13px;
            color: #bdc7d7;
          }
          .schedix-auth-card input {
            width: 100%;
            box-sizing: border-box;
            padding: 13px 14px;
            border: 1px solid #34445d;
            border-radius: 10px;
            background: #0b1728;
            color: #fff;
            font: inherit;
          }
          .schedix-auth-card button {
            border: 0;
            border-radius: 10px;
            padding: 13px 16px;
            background: #d9ad50;
            color: #101827;
            font-weight: 700;
            cursor: pointer;
          }
          .schedix-auth-card button:disabled {
            opacity: .6;
            cursor: wait;
          }
          .schedix-password-wrap {
            position: relative;
            width: 100%;
          }
          .schedix-password-wrap input {
            padding-right: 46px !important;
          }
          .schedix-auth-card .schedix-password-toggle {
            position: absolute;
            right: 8px;
            top: 50%;
            transform: translateY(-50%);
            width: 32px;
            height: 32px;
            padding: 0;
            display: grid;
            place-items: center;
            background: transparent;
            color: #9eabc0;
            border: none;
            border-radius: 6px;
          }
          .schedix-auth-card .schedix-password-toggle:hover {
            color: #e5bd69;
            background: rgba(217, 173, 80, 0.08);
          }
          .schedix-auth-error {
            padding: 11px 13px;
            border-radius: 9px;
            background: rgba(190,65,65,.14);
            color: #ffb4b4;
            font-size: 13px;
          }
          .schedix-auth-switch {
            text-align: center;
            color: #aab6c8;
            font-size: 13px;
            margin-top: 20px;
          }
          .schedix-auth-switch button {
            padding: 0;
            background: none;
            color: #e5bd69;
            font-weight: 700;
          }
          .schedix-auth-note {
            margin-top: 18px;
            color: #7f8da3;
            font-size: 11px;
            line-height: 1.5;
            text-align: center;
          }
        `}</style>

        <section className="schedix-auth-card">
          <img src="/schedix-logo.svg" alt="Schedix" />
          <h1>Schedix<span>.</span></h1>

          <p>
            {authMode === "register"
              ? "Create your private Schedix account."
              : "Sign in to access your timetable and records."}
          </p>

          <form onSubmit={handleAuth}>
            {authMode === "register" && (
              <label>
                Display name
                <input
                  autoComplete="name"
                  value={authForm.name}
                  onChange={(e) =>
                    setAuthForm((f) => ({
                      ...f,
                      name: e.target.value
                    }))
                  }
                  maxLength={60}
                  required
                  placeholder="Your name"
                />
              </label>
            )}

            <label>
              Email address
              <input
                type="email"
                autoComplete="email"
                value={authForm.email}
                onChange={(e) =>
                  setAuthForm((f) => ({
                    ...f,
                    email: e.target.value
                  }))
                }
                required
                placeholder="you@example.com"
              />
            </label>

            <label>
              Password
              <div className="schedix-password-wrap">
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete={
                    authMode === "register"
                      ? "new-password"
                      : "current-password"
                  }
                  value={authForm.password}
                  onChange={(e) =>
                    setAuthForm((f) => ({
                      ...f,
                      password: e.target.value
                    }))
                  }
                  minLength={10}
                  maxLength={128}
                  required
                  placeholder="At least 10 characters"
                />
                <button
                  type="button"
                  className="schedix-password-toggle"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((value) => !value)}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </label>

            {authError && (
              <div className="schedix-auth-error">{authError}</div>
            )}

            <button type="submit" disabled={authBusy}>
              {authBusy
                ? "Please wait..."
                : authMode === "register"
                  ? "Create account"
                  : "Sign in"}
            </button>
          </form>

          <div className="schedix-auth-switch">
            {authMode === "register"
              ? "Already have an account? "
              : "New to Schedix? "}

            <button
              type="button"
              onClick={() => {
                setAuthMode(
                  authMode === "register" ? "login" : "register"
                );
                setAuthError("");
              }}
            >
              {authMode === "register"
                ? "Sign in"
                : "Create an account"}
            </button>
          </div>

          <div className="schedix-auth-note">
            Your timetable, attendance and earnings are private to your account.
          </div>
        </section>
      </div>
    );
  }

  if (user && !cloudReady && !migrationData) {
    return (
      <div className="schedix-auth-screen">
        <div className="schedix-auth-card">
          <img src="/schedix-logo.svg" alt="" />
          <h1>Schedix<span>.</span></h1>
          <p>{authError || "Loading your private account data..."}</p>
          <button type="button" onClick={handleLogout}>
            Return to sign in
          </button>
        </div>
      </div>
    );
  }

  if (migrationData) {
    return (
      <div className="schedix-auth-screen">
        <style>{`
          .schedix-migration-card {
            width: min(500px,100%);
            padding: 30px;
            border: 1px solid rgba(217,173,80,.25);
            border-radius: 20px;
            background: #0d192b;
            color: #f4f6fb;
            box-sizing: border-box;
          }
          .schedix-migration-card p {
            color: #aab6c8;
            line-height: 1.6;
          }
          .schedix-migration-card button {
            width: 100%;
            padding: 13px;
            border: 0;
            border-radius: 10px;
            margin-top: 10px;
            font-weight: 700;
            cursor: pointer;
          }
          .schedix-migration-card .primary {
            background: #d9ad50;
            color: #101827;
          }
          .schedix-migration-card .secondary {
            background: #24344c;
            color: #f4f6fb;
          }
        `}</style>

        <section className="schedix-migration-card">
          <img src="/schedix-logo.svg" alt="" width="42" />
          <h2>Existing data found</h2>

          <p>
            This browser contains Schedix records that are not yet linked to an account.
            You can transfer them into this account, or start with an empty account.
            Your browser copy will not be deleted.
          </p>

          <p>
            <b>{migrationData.workRecords?.length || 0}</b> work records ·{" "}
            <b>{migrationData.classes?.length || 0}</b> timetable entries
          </p>

          {authError && (
            <div className="schedix-auth-error">{authError}</div>
          )}

          <button
            className="primary"
            disabled={authBusy}
            onClick={migrateExistingData}
          >
            {authBusy ? "Transferring..." : "Transfer my existing data"}
          </button>

          <button
            className="secondary"
            disabled={authBusy}
            onClick={startFresh}
          >
            Start with an empty account
          </button>
        </section>
      </div>
    );
  }

  return (
    <div className="app">
      <style>{`
        .attendance-subject-list {
          display: grid !important;
          grid-template-columns: repeat(2,minmax(0,1fr)) !important;
          gap: 18px;
          align-items: stretch;
          width: 100%;
          box-sizing: border-box;
        }

        @media (max-width:520px) {
          .attendance-subject-list {
            grid-template-columns: minmax(0,1fr) !important;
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

      <header className="top">
        <div className="timo-brand">
          <div
            className="timo-brand-line"
            style={{ display: "flex", alignItems: "center" }}
          >
            <img
              className="timo-logo"
              src="/schedix-logo.svg"
              alt=""
              style={{
                width: 34,
                height: 34,
                objectFit: "contain",
                verticalAlign: "middle",
                marginRight: 8
              }}
            />
            <h1>
              {APP_NAME}<i>.</i>
            </h1>
          </div>
        </div>

        <button
          className="round"
          aria-label="Settings"
          onClick={() => setTab("settings")}
        >
          <Settings size={19} />
        </button>
      </header>

      <ReminderToasts toasts={reminders.toasts} onDismiss={reminders.dismissToast} />
      <nav className="dock">
        {tabs.map(([id, label, Icon]) => (
          <button
            key={id}
            className={tab === id ? "on" : ""}
            onClick={() => setTab(id)}
          >
            <Icon size={20} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <button
        className="fab"
        aria-label="Add"
        onClick={() => {
          if (tab === "attendance" || tab === "timetable") {
            setEditingClassId(null);
            setClassForm({
              type: "class",
              subject: "",
              startDate: TODAY,
              endDate: TODAY,
              repeat: "none",
              repeatCount: "",
              start: "09:00",
              end: "10:00",
              room: ""
            });
            setSheet("class");
          } else {
            setSheet("hourly");
          }
        }}
      >
        <Plus size={26} />
      </button>

      <main>
        {tab === "today" && (
          <>
            <section className="hero overview-hero">
              <small>
                MONTHLY EARNINGS ·{" "}
                {today.toLocaleDateString("en-MY", { month: "long" })}
              </small>
              <b>{money(monthNow)}</b>
              <p>
                {currentMonthRecords.length} work records saved this month
              </p>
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
                  <button onClick={() => setTab("timetable")}>
                    View timetable <ChevronRight size={15} />
                  </button>
                </div>

                {upcomingClasses.length ? (
                  upcomingClasses.map((c) => (
                    <article
                      className="row"
                      key={`${c.id}-${c.occurrenceDate}`}
                    >
                      <span className="dot">
                        <CalendarDays size={17} />
                      </span>

                      <div className="grow">
                        <b>{c.subject}</b>
                        <small>
                          {c.daysAway === 0
                            ? "Today"
                            : c.daysAway === 1
                              ? "Tomorrow"
                              : DAYS[
                                  (weekdayIndex(TODAY) + c.daysAway) % 7
                                ]}
                          {" · "}
                          {c.start}–{c.end}
                        </small>
                      </div>

                      <small>{c.room || "No room"}</small>
                    </article>
                  ))
                ) : (
                  <p className="empty">
                    No activities yet. Add events in Schedule.
                  </p>
                )}
              </section>

              <section>
                <div className="section-heading">
                  <h2>Today's schedule</h2>
                  <button onClick={() => setTab("attendance")}>
                    View attendance <ChevronRight size={15} />
                  </button>
                </div>

                {todayClasses.length ? (
                  todayClasses.map((c) => (
                    <ClassRow key={c.id} c={c} date={TODAY} />
                  ))
                ) : (
                  <p className="empty">Nothing scheduled today.</p>
                )}
              </section>
            </div>
          </>
        )}

        {tab === "earn" && (
          <>
            <div className="seg">
              <button
                className={earnView === "log" ? "on" : ""}
                onClick={() => setEarnView("log")}
              >
                Work log
              </button>
              <button
                className={earnView === "jobs" ? "on" : ""}
                onClick={() => setEarnView("jobs")}
              >
                Jobs & rates
              </button>
            </div>

            {earnView === "log" ? (
              <>
                <section className="trio">
                  <div>
                    <small>Hours tracked</small>
                    <b>{totalHours.toFixed(1)}</b>
                  </div>
                  <div>
                    <small>Total earnings</small>
                    <b>{money(totalEarnings)}</b>
                  </div>
                  <div>
                    <small>Entries</small>
                    <b>{workRecords.length}</b>
                  </div>
                </section>

                <Feed rows={workRecords} onDelete={delRec} grouped />
              </>
            ) : (
              <>
                <div className="cards">
                  {workTypes.map((t) => (
                    <article className="card" key={t.id}>
                      <button
                        className="x"
                        aria-label="Delete job"
                        onClick={() => {
                          if (
                            confirm(
                              `Delete ${t.name}? Existing records stay saved.`
                            )
                          ) {
                            setWorkTypes((items) =>
                              items.filter((item) => item.id !== t.id)
                            );
                          }
                        }}
                      >
                        <Trash2 size={15} />
                      </button>

                      <BriefcaseBusiness size={20} />
                      <h3>{t.name}</h3>
                      <b>
                        {money(t.rate)}
                        <small>/hr</small>
                      </b>
                    </article>
                  ))}
                </div>

                <button className="ghost" onClick={() => setSheet("job")}>
                  <Plus size={16} /> New job type
                </button>
              </>
            )}
          </>
        )}

        {tab === "attendance" && (
          <>
            <div className="section-heading timetable-heading">
              <div>
                <small>SUBJECT OVERVIEW</small>
                <h2>Attendance records</h2>
                <p>
                  Review every class subject and the attendance you have recorded.
                </p>
              </div>
            </div>

            <section
              className="attendance-subject-list"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(2,minmax(0,1fr))",
                gap: 18,
                alignItems: "stretch",
                width: "100%",
                boxSizing: "border-box"
              }}
            >
              {classes.filter((item) => (item.type || "class") === "class").length ? (
                classes
                  .filter((item) => (item.type || "class") === "class")
                  .map((subject) => {
                    const records = Object.entries(attendance)
                      .filter(([, day]) => day && day[subject.id])
                      .map(([date, day]) => ({
                        date,
                        status: day[subject.id]
                      }))
                      .sort((a, b) => b.date.localeCompare(a.date));

                    const attended = records.filter(
                      (record) =>
                        record.status === "present" ||
                        record.status === "late"
                    ).length;

                    const total = records.length;

                    const subjectRate = total
                      ? Math.round((attended / total) * 100)
                      : 0;

                    return (
                      <article
                        className="card attendance-subject-card"
                        key={subject.id}
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          width: "100%",
                          minWidth: 0,
                          minHeight: 250,
                          height: "auto",
                          aspectRatio: "auto",
                          boxSizing: "border-box",
                          padding: 24,
                          overflow: "visible",
                          justifySelf: "stretch"
                        }}
                      >
                        <div
                          className="section-heading"
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "flex-start",
                            gap: 6,
                            marginBottom: 8
                          }}
                        >
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <h3
                              style={{
                                fontSize: 21,
                                lineHeight: 1.15,
                                margin: "0 0 5px",
                                fontWeight: 750
                              }}
                            >
                              {subject.subject}
                            </h3>

                            <p
                              style={{
                                fontSize: 11,
                                lineHeight: 1.3,
                                margin: 0,
                                opacity: 0.72
                              }}
                            >
                              {subject.room || "Location not set"} ·{" "}
                              {subject.start}–{subject.end}
                            </p>

                            <p
                              style={{
                                fontSize: 12,
                                lineHeight: 1.3,
                                margin: "7px 0 0",
                                fontWeight: 600,
                                color: "#b68b3c"
                              }}
                            >
                              {attended}/{total} classes attended{" "}
                              <span style={{ opacity: 0.65 }}>·</span>{" "}
                              Attendance rate {subjectRate}%
                            </p>
                          </div>

                          <button
                            className="ghost"
                            style={{
                              display: "inline-flex",
                              width: "auto",
                              minWidth: 0,
                              maxWidth: "fit-content",
                              flex: "0 0 auto",
                              whiteSpace: "nowrap",
                              fontSize: 10,
                              lineHeight: 1,
                              padding: "4px 8px",
                              minHeight: 22,
                              color: "#b68b3c",
                              borderColor: "rgba(182,139,60,.35)"
                            }}
                            onClick={() => openClassEditor(subject)}
                          >
                            Edit
                          </button>
                        </div>

                        {records.length ? (
                          <div
                            className="attendance-history"
                            style={{
                              flex: "0 0 auto",
                              minHeight: "auto",
                              overflow: "visible",
                              marginTop: 8
                            }}
                          >
                            {records.map((record) => (
                              <div
                                className="row"
                                key={`${subject.id}-${record.date}`}
                                style={{
                                  padding: "5px 0",
                                  minHeight: 0
                                }}
                              >
                                <div className="grow">
                                  <b
                                    style={{
                                      fontSize: 10,
                                      fontWeight: 550,
                                      color: "#8b8b8b"
                                    }}
                                  >
                                    {new Date(
                                      `${record.date}T12:00:00`
                                    ).toLocaleDateString("en-MY", {
                                      weekday: "short",
                                      day: "numeric",
                                      month: "short",
                                      year: "numeric"
                                    })}
                                  </b>
                                </div>

                                <span
                                  className={`attendance-status ${record.status}`}
                                  style={{
                                    textTransform: "capitalize",
                                    fontSize: 10,
                                    fontWeight: 650,
                                    padding: "4px 7px",
                                    borderRadius: 999,
                                    background:
                                      record.status === "present"
                                        ? "#e5f3e9"
                                        : record.status === "late"
                                          ? "#fff1d9"
                                          : "#f9e5e3",
                                    color:
                                      record.status === "present"
                                        ? "#287447"
                                        : record.status === "late"
                                          ? "#94600b"
                                          : "#a33c35"
                                  }}
                                >
                                  {record.status}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p
                            className="empty"
                            style={{ fontSize: 11, marginTop: 9 }}
                          >
                            No attendance recorded yet.
                          </p>
                        )}
                      </article>
                    );
                  })
              ) : (
                <p className="empty">
                  No classes added yet. Tap + and choose Class to add your first subject.
                </p>
              )}
            </section>
          </>
        )}

        {tab === "timetable" && (
          <>
            <div className="section-heading timetable-heading">
              <div>
                <small>YOUR DAILY PLAN</small>
                <h2>Timetable & events</h2>
                <p>
                  Plan your classes and events, then select a date to review your schedule.
                </p>
              </div>
            </div>

            <section className="weekly-timetable-panel">
              <div className="weekly-timetable-heading">
                <div>
                  <h2>Upcoming week</h2>
                  <p>
                    Your next 7 days at a glance. Select a date below to manage its activities.
                  </p>
                </div>
                <span>
                  {classes.length} {classes.length === 1 ? "event" : "events"}
                </span>
              </div>

              <div className="weekly-timetable-scroll">
                {Array.from({ length: 7 }, (_, index) => {
                  const date = new Date(`${TODAY}T12:00:00`);
                  date.setDate(date.getDate() + index);

                  const key = dateKey(date);

                  const dayEvents = classes
                    .filter((item) => eventOccursOn(item, key))
                    .sort((a, b) => a.start.localeCompare(b.start));

                  return (
                    <section
                      className={`weekly-day-card ${key === TODAY ? "is-today" : ""} ${key === selectedDate ? "is-selected" : ""}`}
                      key={key}
                    >
                      <button
                        className="weekly-day-title"
                        onClick={() => {
                          setSelectedDate(key);
                          setCalendarMonth(
                            new Date(date.getFullYear(), date.getMonth(), 1)
                          );
                        }}
                      >
                        <span>
                          <b>
                            {date.toLocaleDateString("en-MY", {
                              weekday: "short"
                            })}
                          </b>
                          <strong>{date.getDate()}</strong>
                        </span>

                        <small>
                          {dayEvents.length}{" "}
                          {dayEvents.length === 1 ? "event" : "events"}
                        </small>
                      </button>

                      {dayEvents.length ? (
                        dayEvents.map((item) => (
                          <div
                            className="weekly-class-item"
                            key={`${item.id}-${key}`}
                          >
                            <b>{item.subject}</b>
                            <small>
                              {(item.type || "class") === "class"
                                ? "Class"
                                : "Event"}{" "}
                              · {item.start}–{item.end}
                            </small>
                            <small>{item.room || "Location not set"}</small>
                          </div>
                        ))
                      ) : (
                        <span className="weekly-day-empty">No events</span>
                      )}
                    </section>
                  );
                })}
              </div>
            </section>

            <div className="timetable-layout">
              <section className="calendar-panel">
                <div className="calendar-top">
                  <b>
                    {calendarMonth.toLocaleDateString("en-MY", {
                      month: "long",
                      year: "numeric"
                    })}
                  </b>

                  <div>
                    <button
                      className="round"
                      aria-label="Previous month"
                      onClick={() =>
                        setCalendarMonth(
                          (month) =>
                            new Date(
                              month.getFullYear(),
                              month.getMonth() - 1,
                              1
                            )
                        )
                      }
                    >
                      <ChevronLeft size={17} />
                    </button>

                    <button
                      className="round"
                      aria-label="Next month"
                      onClick={() =>
                        setCalendarMonth(
                          (month) =>
                            new Date(
                              month.getFullYear(),
                              month.getMonth() + 1,
                              1
                            )
                        )
                      }
                    >
                      <ChevronRight size={17} />
                    </button>
                  </div>
                </div>

                <div className="calendar-grid calendar-weekdays">
                  {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(
                    (day) => (
                      <span key={day}>{day}</span>
                    )
                  )}
                </div>

                <div className="calendar-grid">
                  {calendarCells(calendarMonth).map(({ date, current }) => {
                    const key = dateKey(date);
                    const dayName = date.toLocaleDateString("en-US", {
                      weekday: "long"
                    });

                    const hasClass = classes.some(
                      (item) => item.day === dayName
                    );

                    const statuses = Object.values(
                      attendance[key] || {}
                    );

                    return (
                      <button
                        key={key}
                        className={[
                          "calendar-day",
                          !current ? "outside" : "",
                          key === TODAY ? "calendar-today" : "",
                          key === selectedDate ? "selected" : ""
                        ].join(" ")}
                        onClick={() => {
                          setSelectedDate(key);
                          setCalendarMonth(
                            new Date(date.getFullYear(), date.getMonth(), 1)
                          );
                        }}
                      >
                        <span>{date.getDate()}</span>

                        {(hasClass || statuses.length > 0) && (
                          <i
                            className={
                              statuses.includes("absent")
                                ? "attendance-dot-bad"
                                : "attendance-dot-ok"
                            }
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="calendar-legend">
                  <span>
                    <i /> Scheduled / attendance marked
                  </span>
                  <span>
                    <i className="today-legend" /> Today
                  </span>
                </div>
              </section>

              <section className="day-activities">
                <div className="day-activities-heading">
                  <div>
                    <small>
                      {selectedDate === TODAY
                        ? "TODAY'S ACTIVITIES"
                        : "SELECTED DATE"}
                    </small>

                    <h2>
                      {base.toLocaleDateString("en-MY", {
                        weekday: "long",
                        day: "numeric",
                        month: "long"
                      })}
                    </h2>
                  </div>

                  <button
                    className="round"
                    aria-label="Go to today"
                    onClick={() => {
                      setSelectedDate(TODAY);
                      setCalendarMonth(
                        new Date(today.getFullYear(), today.getMonth(), 1)
                      );
                    }}
                  >
                    <CalendarDays size={17} />
                  </button>
                </div>

                {selectedDayClasses.length ? (
                  [...selectedDayClasses]
                    .sort((a, b) => a.start.localeCompare(b.start))
                    .map((c) => (
                      <article className="attendance-event" key={c.id}>
                        <div className="attendance-event-info">
                          <span className="time">
                            {c.start}
                            <small>{c.end}</small>
                          </span>

                          <div className="grow">
                            <b>{c.subject}</b>
                            <small>
                              {c.room || "Location not set"} ·{" "}
                              {(c.type || "class") === "class"
                                ? "Class"
                                : "Event"}
                            </small>
                          </div>
                        </div>

                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 10,
                            flexWrap: "wrap"
                          }}
                        >
                          {(c.type || "class") === "class" ? (
                            <div className="attendance-marking">
                              <span>Mark attendance</span>
                              <Chips date={selectedDate} c={c} />
                            </div>
                          ) : (
                            <span className="record-count">Event</span>
                          )}

                          <button
                            type="button"
                            className="ghost"
                            onClick={() => openClassEditor(c, selectedDate)}
                            style={{
                              fontSize: 11,
                              lineHeight: 1,
                              padding: "5px 9px",
                              minHeight: 26,
                              flexShrink: 0
                            }}
                          >
                            Edit
                          </button>
                        </div>
                      </article>
                    ))
                ) : (
                  <p className="empty">
                    Nothing scheduled for this date. Add a class or event to build your timetable.
                  </p>
                )}
              </section>
            </div>
          </>
        )}

        {/* UPDATED SETTINGS PAGE */}
        {tab === "settings" && (
          <>
            <div className="account-heading">
              <small>YOUR ACCOUNT</small>
              <h2>Account & profile</h2>
              <p>
                Manage your personal information and account security.
              </p>
            </div>

            <section className="account-profile">
              <div className="profile-avatar">
                {(profile.name.trim()[0] || user.name?.[0] || "S").toUpperCase()}
              </div>

              <div>
                <b>
                  {profile.name.trim() || user.name || "Schedix user"}
                </b>
                <small>Schedix member</small>
              </div>
            </section>

            <section className="account-panel">
              <h2>Profile details</h2>
              <p>Your personal information.</p>

              <div className="form account-form">
                <Field label="Display name">
                  <input
                    value={profile.name}
                    onChange={(e) =>
                      setProfile((p) => ({
                        ...p,
                        name: e.target.value
                      }))
                    }
                    placeholder="Enter your display name"
                    maxLength={40}
                  />
                </Field>
              </div>

              <div className="account-info-row">
                <span>Email address</span>
                <b>{user.email}</b>
              </div>

              <div className="account-info-row">
                <span>Account status</span>
                <b>Active</b>
              </div>
            </section>

            <section className="account-panel">
              <h2>Account information</h2>

              <div className="account-info-row">
                <span>Signed in as</span>
                <b>{user.email}</b>
              </div>
            </section>

            <ReminderSettings
              value={profile.reminders}
              onChange={(r) => setProfile((p) => ({ ...p, reminders: r }))}
              permission={reminders.permission}
              onEnable={reminders.enableNotifications}
              onTest={reminders.testReminder}
            />

            <section className="account-panel account-actions">
              <h2>Account security</h2>
              <p>
                Your timetable, attendance and earnings are protected by your account.
              </p>

              <button
                className="danger-action account-action-button"
                onClick={handleLogout}
              >
                <Settings size={16} /> Sign out
              </button>
            </section>

            <div className="note">
              <ShieldCheck size={18} />
              <p>
                <b>Your account is private.</b> Your work records, timetable
                and attendance are synced to your personal Schedix account.
                Sign in on another device to access your information.
              </p>
            </div>
          </>
        )}

        {tab === "month" && (
          <>
            <div className="analytics-heading">
              <div>
                <small>YOUR INCOME OVERVIEW</small>
                <h2>Monthly earnings</h2>
                <p>
                  Track how much you earn from work and sessions.
                </p>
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
                TOTAL EARNINGS ·{" "}
                {new Date(`${insightMonth}-02T12:00:00`).toLocaleDateString(
                  "en-MY",
                  { month: "long", year: "numeric" }
                )}
              </small>

              <b>{money(monthlyTotal)}</b>
              <p>
                {monthlyRecords.length} records ·{" "}
                {monthlyHours.toFixed(1)} hourly work hours
              </p>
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
                <div className="calendar-top">
                  <b>
                    {earningCalendarMonth.toLocaleDateString("en-MY", {
                      month: "long",
                      year: "numeric"
                    })}
                  </b>

                  <div>
                    <button
                      className="round"
                      aria-label="Previous month"
                      onClick={() => {
                        const date = new Date(
                          earningCalendarMonth.getFullYear(),
                          earningCalendarMonth.getMonth() - 1,
                          1
                        );

                        setEarningCalendarMonth(date);

                        changeInsightMonth(
                          `${date.getFullYear()}-${String(
                            date.getMonth() + 1
                          ).padStart(2, "0")}`
                        );
                      }}
                    >
                      <ChevronLeft size={17} />
                    </button>

                    <button
                      className="round"
                      aria-label="Next month"
                      onClick={() => {
                        const date = new Date(
                          earningCalendarMonth.getFullYear(),
                          earningCalendarMonth.getMonth() + 1,
                          1
                        );

                        setEarningCalendarMonth(date);

                        changeInsightMonth(
                          `${date.getFullYear()}-${String(
                            date.getMonth() + 1
                          ).padStart(2, "0")}`
                        );
                      }}
                    >
                      <ChevronRight size={17} />
                    </button>
                  </div>
                </div>

                <div className="calendar-grid calendar-weekdays">
                  {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(
                    (day) => (
                      <span key={day}>{day}</span>
                    )
                  )}
                </div>

                <div className="calendar-grid">
                  {calendarCells(earningCalendarMonth).map(
                    ({ date, current }) => {
                      const key = dateKey(date);
                      const total = earningCalendarTotal(key);

                      return (
                        <button
                          key={key}
                          className={[
                            "calendar-day",
                            "earning-calendar-day",
                            !current ? "outside" : "",
                            key === selectedEarningDate ? "selected" : ""
                          ].join(" ")}
                          onClick={() => {
                            if (key.slice(0, 7) !== insightMonth) {
                              changeInsightMonth(key.slice(0, 7));
                            }

                            setSelectedEarningDate(key);
                          }}
                        >
                          <span>{date.getDate()}</span>
                          {total > 0 && <i />}
                        </button>
                      );
                    }
                  )}
                </div>

                <div className="calendar-legend">
                  <span>
                    <i /> Earnings recorded
                  </span>
                  <span>
                    <i className="today-legend" /> Selected date
                  </span>
                </div>
              </section>

              <section className="day-activities earning-day-panel">
                <div className="day-activities-heading">
                  <div>
                    <small>SELECTED DAY</small>
                    <h2>
                      {new Date(
                        `${selectedEarningDate}T12:00:00`
                      ).toLocaleDateString("en-MY", {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                        year: "numeric"
                      })}
                    </h2>
                  </div>
                </div>

                <div className="earning-day-total">
                  <small>Total earned</small>
                  <b>{money(earningDateTotal)}</b>
                  <span>
                    {earningDateRecords.length}{" "}
                    {earningDateRecords.length === 1 ? "record" : "records"}
                  </span>
                </div>

                {earningDateRecords.length ? (
                  <Feed rows={earningDateRecords} onDelete={delRec} />
                ) : (
                  <p className="empty">
                    No earnings recorded for this date.
                  </p>
                )}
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
                  <span>
                    <i className="income-dot hourly-dot" />
                    Hourly work
                  </span>
                  <b>{money(monthlyHourly)}</b>
                </div>

                <div className="breakdown-track">
                  <span
                    style={{
                      width: `${
                        monthlyTotal
                          ? (monthlyHourly / monthlyTotal) * 100
                          : 0
                      }%`
                    }}
                  />
                </div>

                <div className="breakdown-row">
                  <span>
                    <i className="income-dot session-dot" />
                    Sessions
                  </span>
                  <b>{money(monthlySession)}</b>
                </div>

                <div className="breakdown-track">
                  <span
                    style={{
                      width: `${
                        monthlyTotal
                          ? (monthlySession / monthlyTotal) * 100
                          : 0
                      }%`
                    }}
                  />
                </div>
              </div>
            </section>

            <div className="section-heading">
              <h2>Monthly work records</h2>
              <span className="record-count">
                {monthlyRecords.length} entries
              </span>
            </div>

            <Feed rows={monthlyRecords} onDelete={delRec} grouped />
          </>
        )}
      </main>

      {sheet && (
        <div
          className="scrim"
          onMouseDown={() => setSheet(null)}
        >
          <section
            className="sheet"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="sheet-head">
              <b>
                {sheet === "class"
                  ? editingClassId
                    ? "Edit class"
                    : "Add class"
                  : sheet === "event"
                    ? editingClassId
                      ? "Edit event"
                      : "Add event"
                    : "Add"}
              </b>

              <button
                className="round"
                aria-label="Close"
                onClick={() => {
                  setSheet(null);
                  setEditingClassId(null);
                }}
              >
                <X size={18} />
              </button>
            </div>

            <>
              {sheet !== "job" && (
                <div className="seg">
                  {[
                    ["hourly", "Hourly"],
                    ["session", "Session"],
                    ["event", "Event"],
                    ["class", "Class"]
                  ].map(([id, label]) => (
                    <button
                      key={id}
                      className={sheet === id ? "on" : ""}
                      onClick={() => {
                        setEditingClassId(null);

                        if (id === "class" || id === "event") {
                          setClassForm((form) => ({
                            ...form,
                            type: id,
                            subject: ""
                          }));
                        }

                        setSheet(id);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}

              {sheet === "hourly" && (
                <form className="form" onSubmit={done(addWork)}>
                  <Field label="Job">
                    <select
                      value={workForm.typeId}
                      onChange={(e) =>
                        setWorkForm({
                          ...workForm,
                          typeId: e.target.value
                        })
                      }
                      required
                    >
                      {workTypes.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} · {money(t.rate)}/hr
                        </option>
                      ))}
                    </select>
                  </Field>

                  <div className="two">
                    <Field label="Date">
                      <input
                        type="date"
                        value={workForm.date}
                        onChange={(e) =>
                          setWorkForm({
                            ...workForm,
                            date: e.target.value
                          })
                        }
                        required
                      />
                    </Field>

                    <Field label="Hours">
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        placeholder="4.5"
                        value={workForm.hours}
                        onChange={(e) =>
                          setWorkForm({
                            ...workForm,
                            hours: e.target.value
                          })
                        }
                        required
                      />
                    </Field>
                  </div>

                  <Field label="Notes">
                    <input
                      value={workForm.notes}
                      onChange={(e) =>
                        setWorkForm({
                          ...workForm,
                          notes: e.target.value
                        })
                      }
                    />
                  </Field>

                  <p className="calc">
                    Estimated{" "}
                    <b>
                      {money(
                        Number(workForm.hours || 0) *
                          Number(
                            workTypes.find(
                              (t) => t.id === workForm.typeId
                            )?.rate || 0
                          )
                      )}
                    </b>
                  </p>

                  <button className="primary">Save record</button>
                </form>
              )}

              {sheet === "session" && (
                <form className="form" onSubmit={done(addSession)}>
                  <div className="two">
                    <Field label="Date">
                      <input
                        type="date"
                        value={sessionForm.date}
                        onChange={(e) =>
                          setSessionForm({
                            ...sessionForm,
                            date: e.target.value
                          })
                        }
                        required
                      />
                    </Field>

                    <Field label="Activity">
                      <input
                        value={sessionForm.activity}
                        onChange={(e) =>
                          setSessionForm({
                            ...sessionForm,
                            activity: e.target.value
                          })
                        }
                        required
                      />
                    </Field>
                  </div>

                  <Field label="Time slot">
                    <input
                      value={sessionForm.time}
                      onChange={(e) =>
                        setSessionForm({
                          ...sessionForm,
                          time: e.target.value
                        })
                      }
                    />
                  </Field>

                  <div className="three">
                    <Field label="Students">
                      <input
                        type="number"
                        min="0"
                        value={sessionForm.students}
                        onChange={(e) =>
                          setSessionForm({
                            ...sessionForm,
                            students: e.target.value
                          })
                        }
                      />
                    </Field>

                    <Field label="Per student">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={sessionForm.perStudent}
                        onChange={(e) =>
                          setSessionForm({
                            ...sessionForm,
                            perStudent: e.target.value
                          })
                        }
                      />
                    </Field>

                    <Field label="Base pay">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={sessionForm.basePay}
                        onChange={(e) =>
                          setSessionForm({
                            ...sessionForm,
                            basePay: e.target.value
                          })
                        }
                      />
                    </Field>
                  </div>

                  <p className="calc">
                    Total{" "}
                    <b>
                      {money(
                        Number(sessionForm.basePay || 0) +
                          Number(sessionForm.students || 0) *
                            Number(sessionForm.perStudent || 0)
                      )}
                    </b>
                  </p>

                  <button className="primary">Save session</button>
                </form>
              )}

              {(sheet === "class" || sheet === "event") && (
                <form className="form" onSubmit={done(addClass)}>
                  <Field
                    label={
                      sheet === "class" ? "Subject name" : "Event name"
                    }
                  >
                    <input
                      autoFocus
                      placeholder={
                        sheet === "class"
                          ? "e.g. Database Systems"
                          : "e.g. Meeting / Work shift"
                      }
                      value={classForm.subject}
                      onChange={(e) =>
                        setClassForm({
                          ...classForm,
                          subject: e.target.value,
                          type: sheet === "event" && classForm.type === "work" ? "work" : sheet
                        })
                      }
                      required
                    />
                  </Field>

                  <div className="two">
                    <Field label="Start date">
                      <input
                        type="date"
                        value={classForm.startDate}
                        onChange={(e) =>
                          setClassForm({
                            ...classForm,
                            startDate: e.target.value,
                            endDate:
                              classForm.repeat === "none"
                                ? e.target.value
                                : classForm.endDate < e.target.value
                                  ? e.target.value
                                  : classForm.endDate
                          })
                        }
                        required
                      />
                    </Field>

                    <Field label="End date">
                      <input
                        type="date"
                        min={classForm.startDate}
                        value={classForm.endDate}
                        onChange={(e) =>
                          setClassForm({
                            ...classForm,
                            endDate: e.target.value
                          })
                        }
                        required
                      />
                    </Field>
                  </div>

                  <Field label="Repeat">
                    <select
                      value={classForm.repeat}
                      onChange={(e) =>
                        setClassForm({
                          ...classForm,
                          repeat: e.target.value,
                          endDate:
                            e.target.value === "none"
                              ? classForm.startDate
                              : classForm.endDate
                        })
                      }
                    >
                      <option value="none">Does not repeat</option>
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                      <option value="yearly">Yearly</option>
                    </select>
                  </Field>

                  {classForm.repeat !== "none" && (
                    <Field label="Repeat for how many occurrences? (optional)">
                      <input
                        type="number"
                        min="1"
                        max="999"
                        placeholder="Leave blank to repeat until end date"
                        value={classForm.repeatCount}
                        onChange={(e) =>
                          setClassForm({
                            ...classForm,
                            repeatCount: e.target.value
                          })
                        }
                      />
                    </Field>
                  )}

                  <div className="two">
                    <Field label="Start time">
                      <input
                        type="time"
                        value={classForm.start}
                        onChange={(e) =>
                          setClassForm({
                            ...classForm,
                            start: e.target.value
                          })
                        }
                        required
                      />
                    </Field>

                    <Field label="End time">
                      <input
                        type="time"
                        value={classForm.end}
                        onChange={(e) =>
                          setClassForm({
                            ...classForm,
                            end: e.target.value
                          })
                        }
                        required
                      />
                    </Field>
                  </div>

                  {sheet === "event" && (
                    <label className="rem-work">
                      <input
                        type="checkbox"
                        checked={classForm.type === "work"}
                        onChange={(e) => setClassForm({ ...classForm, type: e.target.checked ? "work" : "event" })}
                      />
                      This is a work shift
                    </label>
                  )}

                  <ReminderPicker
                    value={classForm.remind ?? ""}
                    onChange={(v) => setClassForm({ ...classForm, remind: v })}
                  />

                  <Field label="Location / room">
                    <input
                      placeholder="e.g. APU, Room B-03"
                      value={classForm.room}
                      onChange={(e) =>
                        setClassForm({
                          ...classForm,
                          room: e.target.value
                        })
                      }
                    />
                  </Field>

                  <button className="primary">
                    {editingClassId
                      ? `Save ${sheet}`
                      : `Add ${sheet}`}
                  </button>

                  {editingClassId && (
                    <button
                      type="button"
                      className="danger-action"
                      onClick={() => {
                        setClasses((rows) =>
                          rows.filter(
                            (item) => item.id !== editingClassId
                          )
                        );

                        setEditingClassId(null);

                        setClassForm({
                          type: "class",
                          subject: "",
                          startDate: TODAY,
                          endDate: TODAY,
                          repeat: "none",
                          repeatCount: "",
                          start: "09:00",
                          end: "10:00",
                          room: ""
                        });

                        setSheet(null);
                      }}
                    >
                      Delete {sheet}
                    </button>
                  )}
                </form>
              )}

              {sheet === "job" && (
                <form className="form" onSubmit={done(addType)}>
                  <Field label="Job name">
                    <input
                      autoFocus
                      placeholder="Cafe assistant"
                      value={typeForm.name}
                      onChange={(e) =>
                        setTypeForm({
                          ...typeForm,
                          name: e.target.value
                        })
                      }
                      required
                    />
                  </Field>

                  <Field label="Hourly rate (RM)">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="12.00"
                      value={typeForm.rate}
                      onChange={(e) =>
                        setTypeForm({
                          ...typeForm,
                          rate: e.target.value
                        })
                      }
                      required
                    />
                  </Field>

                  <button className="primary">Save job type</button>
                </form>
              )}
            </>
          </section>
        </div>
      )}
    </div>
  );
}


function Feed({ rows, onDelete, grouped }) {
  if (!rows.length) {
    return (
      <p className="empty">
        Your completed work sessions will appear here. Tap + to add your first entry.
      </p>
    );
  }

  const groups = grouped
    ? [...new Set(rows.map((record) => record.date))].map((date) => [
        date,
        rows.filter((record) => record.date === date)
      ])
    : [[null, rows]];

  return (
    <>
      {groups.map(([date, list]) => (
        <div key={date || "all"}>
          {date && (
            <h4>
              {new Date(`${date}T12:00:00`).toLocaleDateString("en-MY", {
                weekday: "short",
                day: "numeric",
                month: "short"
              })}
            </h4>
          )}

          {list.map((record) => (
            <article className="row" key={record.id}>
              <span className="dot">
                {record.payMode === "session" ? (
                  <Users size={16} />
                ) : (
                  <Clock3 size={16} />
                )}
              </span>

              <div className="grow">
                <b>
                  {record.activity || record.typeName || "Work"}
                </b>

                <small>
                  {record.payMode === "session"
                    ? `${record.students || 0} students · ${record.time || ""}`
                    : `${Number(record.hours || 0).toFixed(2)} hrs × ${money(record.rate)}`}
                  {record.notes ? ` · ${record.notes}` : ""}
                </small>
              </div>

              <strong>{money(recordEarning(record))}</strong>

              <button
                className="x"
                aria-label="Delete record"
                onClick={() => onDelete(record.id)}
              >
                <Trash2 size={14} />
              </button>
            </article>
          ))}
        </div>
      ))}
    </>
  );
}

function calendarCells(month) {
  const first = new Date(
    month.getFullYear(),
    month.getMonth(),
    1
  );

  const offset = (first.getDay() + 6) % 7;

  const start = new Date(first);
  start.setDate(first.getDate() - offset);

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);

    return {
      date,
      current: date.getMonth() === month.getMonth()
    };
  });
}

function Field({ label, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export default App;
