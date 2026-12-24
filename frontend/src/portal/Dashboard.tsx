// Portal home page. The middle column has four summary tiles, a bar chart, an attendance ring,
// the latest marks and quick links; the right column has a month calendar, upcoming events
// and the notice board (latest announcements).
//
// Admins and staff see school-wide figures; students and parents see her / their daughters'.
// The figures come from GET /api/dashboard/stats; the charts are plain HTML and SVG.
import { useEffect, useState, type ComponentType, type SVGProps } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { Announcement, AttendanceCounts, DashboardFees, DashboardMark, DashboardStats, SchoolEvent, Todo } from "../api/types";
import { useAuth } from "../auth/authContext";
import { formatDate } from "../utils/date";
import Avatar from "./profile/Avatar";
import { formatDay, ksh } from "./fees/feeOptions";
import { dateKey, eventWhen, eventsOn, monthGrid, monthTitle, todayKey, weekdayNames } from "./calendar/calendarOptions";
import {
  AlertIcon,
  BookIcon,
  CapIcon,
  ChartIcon,
  CheckCircleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  DoorIcon,
  GlobeIcon,
  ListIcon,
  MailIcon,
  MegaphoneIcon,
  PenIcon,
  TeacherIcon,
  UserIcon,
  UsersIcon,
  WalletIcon,
} from "./icons";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;
type TileColour = "lavender" | "pink" | "blue" | "peach";
type Tile = { label: string; value: string; note?: string; icon: Icon; colour: TileColour };

// ---------- Small building blocks ----------

const StatTile = ({ tile }: { tile: Tile }) => {
  const TileIcon = tile.icon;
  return (
    <div className={`dash-tile dash-tile--${tile.colour}`}>
      <span className="dash-tile__badge">
        <TileIcon />
      </span>
      <span className="dash-tile__label">{tile.label}</span>
      <strong className="dash-tile__value">{tile.value}</strong>
      {tile.note && <span className="dash-tile__note">{tile.note}</span>}
    </div>
  );
};

// A step for the chart's scale lines that gives about four lines: 1, 2, 5, 10, 20, 50...
function niceStep(max: number) {
  let step = 1;
  while (max / step > 4) {
    if (String(step).startsWith("1")) step *= 2;
    else if (String(step).startsWith("2")) step = (step / 2) * 5;
    else step *= 2;
  }
  return step;
}

// Vertical bars; the biggest one is highlighted, like the "current" bar in the design.
const BarChart = ({ bars, unit }: { bars: { label: string; title: string; value: number }[]; unit: string }) => {
  const biggest = Math.max(0, ...bars.map((b) => b.value));
  const step = niceStep(Math.max(biggest, 1));
  const top = Math.max(step, Math.ceil(biggest / step) * step);
  const lines: number[] = [];
  for (let v = top; v >= 0; v -= step) lines.push(v);

  return (
    <div className="bar-chart">
      <div className="bar-chart__plot">
        <div className="bar-chart__lines" aria-hidden="true">
          {lines.map((v) => (
            <span key={v}>{v}</span>
          ))}
        </div>
        <div className="bar-chart__bars">
          {bars.map((bar) => (
            <div key={bar.title} className="bar-chart__col" title={`${bar.title}: ${bar.value}${unit}`}>
              <span
                className={`bar-chart__bar${bar.value === biggest && biggest > 0 ? " is-top" : ""}`}
                style={{ height: `${(bar.value / top) * 100}%` }}
              >
                <span className="bar-chart__value">{bar.value}</span>
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="bar-chart__labels">
        {bars.map((bar) => (
          <span key={bar.title} title={bar.title}>
            {bar.label}
          </span>
        ))}
      </div>
    </div>
  );
};

// Attendance as a ring: present, late, excused and absent, with "% in school" in the middle
// (late counts as in school, as on the attendance reports).
const ringParts: { key: keyof AttendanceCounts; label: string }[] = [
  { key: "present", label: "Present" },
  { key: "late", label: "Late" },
  { key: "excused", label: "Excused" },
  { key: "absent", label: "Absent" },
];

const AttendanceRing = ({ counts, emptyText }: { counts: AttendanceCounts; emptyText: string }) => {
  const total = counts.present + counts.late + counts.absent + counts.excused;
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="ring">
      <div className="ring__chart">
        <svg viewBox="0 0 100 100" role="img" aria-label={total === 0 ? emptyText : `${counts.present} present, ${counts.late} late, ${counts.excused} excused, ${counts.absent} absent`}>
          <circle className="ring__track" cx="50" cy="50" r={radius} />
          {total > 0 &&
            ringParts.map((part) => {
              const length = (counts[part.key] / total) * circumference;
              const segment = (
                <circle
                  key={part.key}
                  className={`ring__part ring__part--${part.key}`}
                  cx="50"
                  cy="50"
                  r={radius}
                  strokeDasharray={`${length} ${circumference - length}`}
                  strokeDashoffset={-offset}
                />
              );
              offset += length;
              return counts[part.key] > 0 ? segment : null;
            })}
        </svg>
        <span className="ring__centre">
          {total === 0 ? "–" : `${Math.round(((counts.present + counts.late) / total) * 100)}%`}
          <small>in school</small>
        </span>
      </div>
      {total === 0 ? (
        <p className="portal-muted ring__empty">{emptyText}</p>
      ) : (
        <ul className="ring__legend">
          {ringParts.map((part) => (
            <li key={part.key}>
              <span className={`ring__swatch ring__swatch--${part.key}`} />
              {part.label} <strong>{counts[part.key]}</strong>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

// Colour of a mark's level pill, by percentage (works with any grading scale).
function levelTone(percent: number) {
  if (percent >= 75) return "great";
  if (percent >= 50) return "good";
  if (percent >= 30) return "fair";
  return "low";
}

const MarksTable = ({ marks, tabs }: { marks: DashboardMark[]; tabs: { label: string; match: (m: DashboardMark) => boolean }[] }) => {
  const [tab, setTab] = useState(0);
  const shown = tabs.length > 0 ? marks.filter(tabs[Math.min(tab, tabs.length - 1)].match) : marks;

  return (
    <>
      {tabs.length > 1 && (
        <div className="dash-tabs" role="tablist">
          {tabs.map((t, i) => (
            <button key={t.label} type="button" role="tab" aria-selected={tab === i} className={tab === i ? "is-active" : ""} onClick={() => setTab(i)}>
              {t.label}
            </button>
          ))}
        </div>
      )}
      {shown.length === 0 ? (
        <p className="portal-muted">No marks to show yet.</p>
      ) : (
        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Subject</th>
                <th>Score</th>
                <th>Assessment</th>
                <th>Level</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((m) => (
                <tr key={m.id}>
                  <td>
                    <span className="dash-person">
                      <span className="dash-person__avatar" aria-hidden="true">
                        {m.studentName.split(" ").map((w) => w[0]).slice(0, 2).join("")}
                      </span>
                      <span>
                        {m.studentName}
                        <small>Grade {m.grade}</small>
                      </span>
                    </span>
                  </td>
                  <td>{m.subject}</td>
                  <td>
                    {m.score}/{m.outOf}
                  </td>
                  <td>
                    {m.assessment}
                    {!m.released && <small className="dash-table__note">Not released</small>}
                  </td>
                  <td>
                    <span className={`level-pill level-pill--${levelTone(m.percent)}`} title={`${m.percent}%`}>
                      {m.level}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
};

// Finance users only: what is owed across the school and what has come in this term.
const FeesCard = ({ fees }: { fees: DashboardFees }) => {
  const term = fees.term;
  return (
    <section className="dash-card">
      <div className="dash-card__head">
        <h3>Fees</h3>
        <Link to="/portal/fees">Fee balances</Link>
      </div>
      <div className="dash-fees">
        <div className="dash-fees__figure">
          <span className="dash-fees__badge" aria-hidden="true">
            <WalletIcon />
          </span>
          <span>
            <small>Total owed</small>
            <strong>{ksh(fees.owing)}</strong>
            <small>
              {fees.studentsOwing === 1 ? "1 student owes" : `${fees.studentsOwing} students owe`}
              {fees.credit > 0 && ` · ${ksh(fees.credit)} in credit`}
            </small>
          </span>
        </div>
        <Link to="/portal/fees/payments" className="dash-fees__figure">
          <span className="dash-fees__badge dash-fees__badge--in" aria-hidden="true">
            <CheckCircleIcon />
          </span>
          <span>
            <small>{term ? `Received in Term ${term.term}, ${term.year}` : "Received this term"}</small>
            <strong>{term ? ksh(term.received) : "–"}</strong>
            <small>
              {term
                ? `${term.payments === 1 ? "1 payment" : `${term.payments} payments`} since ${formatDay(term.since)}` +
                  (term.billed > 0 ? ` · ${Math.round((term.received / term.billed) * 100)}% of ${ksh(term.billed)} billed` : "")
                : "No term billed yet"}
            </small>
          </span>
        </Link>
      </div>
    </section>
  );
};

// A small month calendar: today in a filled circle, a dot on days with events.
const MiniCalendar = () => {
  const now = new Date();
  const [month, setMonth] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const [events, setEvents] = useState<SchoolEvent[]>([]);
  const days = monthGrid(month.year, month.month);
  const from = days[0].key;
  const to = days[days.length - 1].key;
  const today = todayKey();

  useEffect(() => {
    api<{ events: SchoolEvent[] }>(`/events?from=${from}&to=${to}`)
      .then((data) => setEvents(data.events))
      .catch(() => setEvents([]));
  }, [from, to]);

  const move = (step: number) => {
    const d = new Date(month.year, month.month + step, 1, 12);
    setMonth({ year: d.getFullYear(), month: d.getMonth() });
  };

  return (
    <div className="mini-cal">
      <div className="mini-cal__head">
        <button type="button" onClick={() => move(-1)} aria-label="Previous month">
          <ChevronLeftIcon />
        </button>
        <Link to="/portal/calendar">{monthTitle(month.year, month.month)}</Link>
        <button type="button" onClick={() => move(1)} aria-label="Next month">
          <ChevronRightIcon />
        </button>
      </div>
      <div className="mini-cal__grid">
        {weekdayNames.map((name) => (
          <span key={name} className="mini-cal__weekday">
            {name.slice(0, 2)}
          </span>
        ))}
        {days.map((d) => {
          const onDay = eventsOn(events, d.key);
          const classes = ["mini-cal__day"];
          if (!d.inMonth) classes.push("is-other");
          if (d.key === today) classes.push("is-today");
          if (onDay.length > 0) classes.push("has-events");
          return (
            <span key={d.key} className={classes.join(" ")} title={onDay.map((e) => e.title).join(", ") || undefined}>
              {d.day}
            </span>
          );
        })}
      </div>
    </div>
  );
};

// ---------- The page ----------

const Dashboard = () => {
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [statsFailed, setStatsFailed] = useState(false);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [upcoming, setUpcoming] = useState<SchoolEvent[]>([]);
  const [openTodos, setOpenTodos] = useState<Todo[]>([]);
  // Parents with more than one daughter pick whose figures to show.
  const [childIndex, setChildIndex] = useState(0);

  useEffect(() => {
    api<DashboardStats>("/dashboard/stats")
      .then(setStats)
      .catch(() => setStatsFailed(true));
  }, []);

  // Events in the next 30 days, and the user's unfinished tasks.
  useEffect(() => {
    const in30Days = new Date();
    in30Days.setDate(in30Days.getDate() + 30);
    api<{ events: SchoolEvent[] }>(`/events?from=${todayKey()}&to=${dateKey(in30Days)}`)
      .then((data) => setUpcoming(data.events.slice(0, 6)))
      .catch(() => setUpcoming([]));
    api<{ open: Todo[] }>("/todos")
      .then((data) => setOpenTodos(data.open))
      .catch(() => setOpenTodos([]));
  }, []);

  useEffect(() => {
    api<{ announcements: Announcement[] }>("/announcements")
      .then((data) => setAnnouncements(data.announcements.slice(0, 4)))
      .catch(() => setAnnouncements([]));
  }, []);

  // Only admins can read website messages.
  useEffect(() => {
    if (user?.role !== "admin") return;
    api<{ unreadCount: number }>("/contact?unread=true")
      .then((data) => setUnreadMessages(data.unreadCount))
      .catch(() => setUnreadMessages(0));
  }, [user?.role]);

  if (!user) return null;
  const isSchool = user.role === "admin" || user.role === "staff";
  const today = todayKey();
  const dueNow = openTodos.filter((t) => t.dueDate && t.dueDate <= today).length;
  const blank = statsFailed ? "–" : "…"; // shown in tiles until figures arrive (or if they can't)

  // ----- Figures for this user's role -----
  let tiles: Tile[];
  let chartTitle: string;
  let chartNote: string;
  let bars: { label: string; title: string; value: number }[];
  let chartUnit = "";
  let ringTitle: string;
  let ringCounts: AttendanceCounts = { present: 0, late: 0, absent: 0, excused: 0 };
  let ringEmpty: string;
  let markTabs: { label: string; match: (m: DashboardMark) => boolean }[] = [];
  const marks = stats?.recentMarks ?? [];

  if (stats?.kind === "school" || (isSchool && !stats)) {
    const school = stats?.kind === "school" ? stats : null;
    tiles = [
      { label: "Students", value: school ? String(school.counts.students) : blank, icon: CapIcon, colour: "lavender" },
      { label: "Staff", value: school ? String(school.counts.staff) : blank, icon: TeacherIcon, colour: "pink" },
      { label: "Classes", value: school ? String(school.counts.classes) : blank, note: school ? `in ${school.year}` : undefined, icon: DoorIcon, colour: "blue" },
      { label: "Parents", value: school ? String(school.counts.parents) : blank, icon: UsersIcon, colour: "peach" },
    ];
    chartTitle = "Students per class";
    chartNote = school ? String(school.year) : "";
    bars = (school?.enrolment ?? []).map((c) => ({ label: c.label, title: c.name, value: c.count }));
    ringTitle = "Attendance today";
    if (school) ringCounts = school.attendance;
    ringEmpty = "No registers taken yet today.";
    const grades = [...new Set(marks.map((m) => m.grade))].sort();
    markTabs = [{ label: "All", match: () => true }, ...grades.map((g) => ({ label: `Grade ${g}`, match: (m: DashboardMark) => m.grade === g }))];
  } else {
    const family = stats?.kind === "family" ? stats : null;
    const children = family?.children ?? [];
    const child = children[Math.min(childIndex, Math.max(children.length - 1, 0))];
    const a = child?.attendance;
    const days = a ? a.present + a.late + a.absent + a.excused : 0;
    tiles = [
      {
        label: "Attendance",
        value: !family ? blank : days > 0 && a ? `${Math.round(((a.present + a.late) / days) * 100)}%` : "–",
        note: family ? `this year` : undefined,
        icon: CheckCircleIcon,
        colour: "lavender",
      },
      { label: "Days absent", value: !family ? blank : a ? String(a.absent) : "–", note: family ? `in ${family.year}` : undefined, icon: AlertIcon, colour: "pink" },
      {
        label: "Latest average",
        value: !family ? blank : child?.latest ? `${child.latest.percent}%` : "–",
        note: child?.latest ? `${child.latest.level ?? ""} · Term ${child.latest.term}, ${child.latest.year}` : family ? "No results released yet" : undefined,
        icon: ChartIcon,
        colour: "blue",
      },
      { label: "Tasks to do", value: String(openTodos.length), note: dueNow > 0 ? `${dueNow} due` : undefined, icon: ListIcon, colour: "peach" },
    ];
    chartTitle = "Latest results by subject";
    chartNote = child?.latest ? `Term ${child.latest.term}, ${child.latest.year}` : "";
    bars = (child?.latest?.subjects ?? []).map((s) => ({ label: s.name.length > 9 ? `${s.name.slice(0, 8)}…` : s.name, title: s.name, value: Math.round(s.percent) }));
    chartUnit = "%";
    ringTitle = family ? `Attendance ${family.year}` : "Attendance";
    if (a) ringCounts = a;
    ringEmpty = "No attendance recorded yet this year.";
    if (children.length > 1) markTabs = children.map((c) => ({ label: c.name.split(" ")[0], match: (m: DashboardMark) => m.studentId === c.id }));
  }

  const familyChildren = stats?.kind === "family" ? stats.children : [];

  // Shortcuts to the pages this role uses most (the same links as before the redesign).
  const quickLinks: { to: string; label: string; icon: Icon; badge?: string }[] = [
    { to: "/portal/todos", label: "My to-do list", icon: ListIcon, badge: dueNow > 0 ? `${dueNow} due` : undefined },
    { to: "/portal/announcements", label: "Announcements", icon: MegaphoneIcon },
  ];
  if (isSchool) {
    quickLinks.push(
      { to: "/portal/students", label: "Students", icon: CapIcon },
      { to: "/portal/marks", label: "Enter marks", icon: PenIcon },
      { to: "/portal/attendance", label: "Take attendance", icon: CheckCircleIcon },
      { to: "/portal/announcements/manage", label: "Post an announcement", icon: MegaphoneIcon },
    );
  } else {
    quickLinks.push(
      { to: "/portal/my-results", label: user.role === "parent" ? "Results" : "My results", icon: BookIcon },
      { to: "/portal/my-students", label: user.role === "parent" ? "My daughters" : "My details", icon: UserIcon },
      { to: "/portal/my-attendance", label: user.role === "parent" ? "Attendance" : "My attendance", icon: CheckCircleIcon },
    );
  }
  if (user.role === "admin") {
    quickLinks.push(
      { to: "/portal/messages", label: "Website messages", icon: MailIcon, badge: unreadMessages > 0 ? `${unreadMessages} new` : undefined },
      { to: "/portal/users", label: "Manage users", icon: UsersIcon },
      { to: "/portal/site", label: "Website pages", icon: GlobeIcon },
    );
  }

  return (
    <div className="dash">
      <div className="dash__main">
        <div className="dash__title">
          <Link to="/portal/profile" title="My Profile">
            <Avatar photo={user.photo} name={`${user.firstName} ${user.lastName}`} className="dash__avatar" />
          </Link>
          <div>
            <h2>Dashboard</h2>
            <p className="portal-muted">
              Welcome back, {user.lastName} ·{" "}
              {new Date().toLocaleDateString("en-KE", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
            </p>
          </div>
        </div>

        {statsFailed && <p className="portal-error">Could not load the dashboard figures. Try reloading the page.</p>}

        {familyChildren.length > 1 && (
          <div className="dash-tabs dash-tabs--pills" role="tablist" aria-label="Choose a daughter">
            {familyChildren.map((c, i) => (
              <button key={c.id} type="button" role="tab" aria-selected={childIndex === i} className={childIndex === i ? "is-active" : ""} onClick={() => setChildIndex(i)}>
                {c.name} <small>{c.className}</small>
              </button>
            ))}
          </div>
        )}
        {stats?.kind === "family" && familyChildren.length === 1 && (
          <p className="dash__subtitle">
            {familyChildren[0].name} · {familyChildren[0].className}
          </p>
        )}

        <div className="dash-tiles">
          {tiles.map((tile) => (
            <StatTile key={tile.label} tile={tile} />
          ))}
        </div>

        {stats?.kind === "school" && stats.fees && <FeesCard fees={stats.fees} />}

        <div className="dash-row">
          <section className="dash-card dash-card--chart">
            <div className="dash-card__head">
              <h3>{chartTitle}</h3>
              {chartNote && <span className="dash-chip">{chartNote}</span>}
            </div>
            {bars.length === 0 ? (
              <p className="portal-muted">{isSchool ? "No classes set up for this year yet." : "Results show here once the school releases them."}</p>
            ) : (
              <BarChart bars={bars} unit={chartUnit} />
            )}
          </section>

          <section className="dash-card dash-card--ring">
            <div className="dash-card__head">
              <h3>{ringTitle}</h3>
            </div>
            <AttendanceRing counts={ringCounts} emptyText={ringEmpty} />
          </section>
        </div>

        <section className="dash-card">
          <div className="dash-card__head">
            <h3>{isSchool ? "Latest marks entered" : "Latest results"}</h3>
            <Link to={isSchool ? "/portal/marks" : "/portal/my-results"}>{isSchool ? "Enter marks" : "Report cards"}</Link>
          </div>
          <MarksTable marks={marks} tabs={markTabs} />
        </section>

        <section className="dash-card">
          <div className="dash-card__head">
            <h3>Quick links</h3>
          </div>
          <div className="quick-links">
            {quickLinks.map((link) => {
              const LinkIcon = link.icon;
              return (
                <Link key={link.to} to={link.to} className="quick-link">
                  <LinkIcon />
                  {link.label}
                  {link.badge && <span className="portal-badge">{link.badge}</span>}
                </Link>
              );
            })}
          </div>
        </section>
      </div>

      <aside className="dash__side">
        <section className="dash-side-card">
          <MiniCalendar />
        </section>

        <section className="dash-side-card">
          <div className="dash-card__head">
            <h3>Coming up</h3>
            <Link to="/portal/calendar">Calendar</Link>
          </div>
          {upcoming.length === 0 ? (
            <p className="portal-muted">No events in the next 30 days.</p>
          ) : (
            <div className="event-cards">
              {upcoming.map((e) => {
                const start = new Date(`${e.startDate}T12:00:00`);
                return (
                  <div key={`${e.id}-${e.startDate}`} className="event-card">
                    <span className="event-card__date" aria-hidden="true">
                      <strong>{start.getDate()}</strong>
                      {start.toLocaleDateString("en-KE", { month: "short" })}
                    </span>
                    <span className="event-card__text">
                      <strong>{e.title}</strong>
                      <small>{eventWhen(e)}</small>
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="dash-side-card">
          <div className="dash-card__head">
            <h3>Notice board</h3>
            <Link to="/portal/announcements">See all</Link>
          </div>
          {announcements.length === 0 ? (
            <p className="portal-muted">There are no announcements right now.</p>
          ) : (
            <ul className="notices">
              {announcements.map((a) => (
                <li key={a.id}>
                  <Link to="/portal/announcements" className="notice">
                    <span className={`notice__thumb${a.pinned ? " is-pinned" : ""}`} aria-hidden="true">
                      {a.pinned ? <AlertIcon /> : <MegaphoneIcon />}
                    </span>
                    <span className="notice__text">
                      <strong>{a.title}</strong>
                      <small>
                        {a.authorName ? `By ${a.authorName} · ` : ""}
                        {formatDate(a.publishAt)}
                      </small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </aside>
    </div>
  );
};

export default Dashboard;
