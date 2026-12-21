// Student list with filters. Admins can add students and open the import page;
// staff can search and view. Click a name to see the full record.
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../../api/client";
import type { SchoolClass, Student } from "../../api/types";
import { useAuth } from "../../auth/authContext";
import StudentForm from "./StudentForm";
import { fullName, grades, statusNames } from "./studentOptions";

type Filters = { grade: string; classId: string; status: string; search: string };

function studentsUrl(filters: Filters) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value.trim()) params.set(key, value.trim());
  });
  return `/students?${params.toString()}`;
}

const StudentsPage = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  // A message passed from another page, e.g. after deleting a student.
  const message = (useLocation().state as { message?: string } | null)?.message;

  // Start from the address bar, e.g. /portal/students?classId=... from the Classes page.
  const [filters, setFilters] = useState<Filters>({
    grade: searchParams.get("grade") ?? "",
    classId: searchParams.get("classId") ?? "",
    status: searchParams.get("status") ?? "active",
    search: searchParams.get("search") ?? "", // e.g. from the search box at the top of the portal
  });
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);

  const loadStudents = async (newFilters = filters) => {
    try {
      const data = await api<{ students: Student[] }>(studentsUrl(newFilters));
      setStudents(data.students);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load students.");
    } finally {
      setLoading(false);
    }
  };

  // Load the list once when the page opens, with the starting filters.
  const [startUrl] = useState(() => studentsUrl(filters));
  useEffect(() => {
    api<{ students: Student[] }>(startUrl)
      .then((data) => setStudents(data.students))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load students."))
      .finally(() => setLoading(false));
  }, [startUrl]);

  useEffect(() => {
    api<{ classes: SchoolClass[] }>("/classes")
      .then((data) => setClasses(data.classes))
      .catch(() => setClasses([]));
  }, []);

  // Dropdowns reload at once; the search box waits for Enter / the Search button.
  const changeFilter = (field: keyof Filters, value: string) => {
    const newFilters = { ...filters, [field]: value };
    if (field === "grade") newFilters.classId = ""; // the class list depends on the grade
    setFilters(newFilters);
    if (field !== "search") loadStudents(newFilters);
  };

  const classChoices = filters.grade ? classes.filter((c) => String(c.grade) === filters.grade) : classes;

  // After adding a student, open her record so parents and a login can be added next.
  const handleSaved = (student: Student) => {
    navigate(`/portal/students/${student.id}`, { state: { message: "Student added. Now link her parents and create her login." } });
  };

  return (
    <div>
      <div className="portal-heading">
        <h2>Students</h2>
        {isAdmin && !showForm && (
          <div className="portal-heading__side">
            <Link to="/portal/students/import" className="portal-button portal-button--light">
              Import from spreadsheet
            </Link>
            <button type="button" className="portal-button" onClick={() => setShowForm(true)}>
              Add student
            </button>
          </div>
        )}
      </div>

      {showForm && <StudentForm classes={classes} onSaved={handleSaved} onCancel={() => setShowForm(false)} />}

      <form
        className="portal-toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          loadStudents();
        }}
      >
        <select value={filters.grade} onChange={(e) => changeFilter("grade", e.target.value)} aria-label="Filter by grade">
          <option value="">All grades</option>
          {grades.map((g) => (
            <option key={g} value={g}>Grade {g}</option>
          ))}
        </select>
        <select value={filters.classId} onChange={(e) => changeFilter("classId", e.target.value)} aria-label="Filter by class">
          <option value="">All classes</option>
          <option value="none">Not placed in a class</option>
          {classChoices.map((c) => (
            <option key={c.id} value={c.id}>{c.name} ({c.year})</option>
          ))}
        </select>
        <select value={filters.status} onChange={(e) => changeFilter("status", e.target.value)} aria-label="Filter by status">
          <option value="">Any status</option>
          {Object.entries(statusNames).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        <input
          type="search"
          placeholder="Search name or admission no."
          value={filters.search}
          onChange={(e) => changeFilter("search", e.target.value)}
        />
        <button className="portal-button portal-button--light" type="submit">Search</button>
      </form>

      {error && <p className="portal-error" role="alert">{error}</p>}
      {message && <p className="portal-success">{message}</p>}

      {loading ? (
        <p className="portal-muted">Loading students…</p>
      ) : students.length === 0 ? (
        <p className="portal-muted">No students found.</p>
      ) : (
        <>
          <p className="portal-muted">{students.length} student{students.length === 1 ? "" : "s"}</p>
          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead>
                <tr>
                  <th>Adm. no.</th>
                  <th>Name</th>
                  <th>Class</th>
                  <th>Pathway</th>
                  <th>Parents</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.id}>
                    <td>{s.admissionNo}</td>
                    <td>
                      <Link to={`/portal/students/${s.id}`}>{fullName(s)}</Link>
                    </td>
                    <td>{s.className ?? <span className="portal-muted">Grade {s.grade}, no class</span>}</td>
                    <td>{s.pathway}</td>
                    <td>{s.parents.map((p) => `${p.firstName} ${p.lastName}`).join(", ")}</td>
                    <td>{statusNames[s.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};

// Keyed by the address's ?search=, so searching again from the portal's top search box
// (while already on this page) starts the page afresh with the new search.
const Students = () => {
  const [searchParams] = useSearchParams();
  return <StudentsPage key={searchParams.get("search") ?? ""} />;
};

export default Students;
