// Form for adding a student record, or editing one when `student` is passed in.
import { useEffect, useState, type FormEvent } from "react";
import { api, ApiRequestError } from "../../api/client";
import type { SchoolClass, Student, StudentStatus, Subject } from "../../api/types";
import { toDateInput } from "../../utils/date";
import { residenceNames } from "../fees/feeOptions";
import { grades, pathways, statusNames } from "./studentOptions";

type Props = {
  student?: Student;
  classes: SchoolClass[];
  onSaved: (student: Student, message: string) => void;
  onCancel: () => void;
};

const StudentForm = ({ student, classes, onSaved, onCancel }: Props) => {
  const [values, setValues] = useState({
    admissionNo: student?.admissionNo ?? "",
    firstName: student?.firstName ?? "",
    middleName: student?.middleName ?? "",
    lastName: student?.lastName ?? "",
    dateOfBirth: toDateInput(student?.dateOfBirth),
    grade: String(student?.grade ?? 10),
    classId: student?.classId ?? "",
    pathway: student?.pathway ?? "",
    status: student?.status ?? ("active" as StudentStatus),
    admissionYear: student?.admissionYear ? String(student.admissionYear) : "",
    residence: student?.residence ?? "day",
  });
  // Her electives, by name. Core subjects aren't ticked: every student takes them.
  const [chosenSubjects, setChosenSubjects] = useState<string[]>(student?.subjects ?? []);
  const [subjectList, setSubjectList] = useState<Subject[]>([]);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const update = (field: keyof typeof values, value: string) => {
    // A class belongs to one grade, so changing the grade clears the class.
    if (field === "grade") setValues({ ...values, grade: value, classId: "" });
    else setValues({ ...values, [field]: value });
  };

  useEffect(() => {
    api<{ subjects: Subject[] }>("/subjects")
      .then((data) => setSubjectList(data.subjects))
      .catch(() => setSubjectList([]));
  }, []);

  const coreSubjects = subjectList.filter((s) => s.isCore);
  const electives = subjectList.filter((s) => !s.isCore);
  // Names on her record that aren't on the list any more (shown so they can be unticked).
  const unknownSubjects = chosenSubjects.filter((name) => !electives.some((s) => s.name === name));

  const toggleSubject = (name: string) => {
    setChosenSubjects(chosenSubjects.includes(name) ? chosenSubjects.filter((n) => n !== name) : [...chosenSubjects, name]);
  };

  // Only classes for the chosen grade can be picked.
  const classChoices = classes.filter((c) => String(c.grade) === values.grade);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setFieldErrors([]);
    setSaving(true);

    const body = {
      ...values,
      grade: Number(values.grade),
      subjects: chosenSubjects,
      admissionYear: values.admissionYear ? Number(values.admissionYear) : null,
    };

    try {
      const data = student
        ? await api<{ student: Student; message?: string }>(`/students/${student.id}`, { method: "PATCH", body })
        : await api<{ student: Student; message?: string }>("/students", { method: "POST", body });
      // The server's message says when her login was switched off or on with the status.
      onSaved(data.student, student ? (data.message ?? "Changes saved.") : `${data.student.firstName} ${data.student.lastName} added.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
      if (err instanceof ApiRequestError) setFieldErrors(err.details.map((d) => d.message));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="portal-card portal-form portal-form--grid" onSubmit={handleSubmit}>
      <h3>{student ? `Edit ${student.firstName} ${student.lastName}` : "New student"}</h3>

      <label className="portal-field">
        Admission number
        <input value={values.admissionNo} onChange={(e) => update("admissionNo", e.target.value)} required />
      </label>
      <label className="portal-field">
        First name
        <input value={values.firstName} onChange={(e) => update("firstName", e.target.value)} required />
      </label>
      <label className="portal-field">
        Middle name (optional)
        <input value={values.middleName} onChange={(e) => update("middleName", e.target.value)} />
      </label>
      <label className="portal-field">
        Last name
        <input value={values.lastName} onChange={(e) => update("lastName", e.target.value)} required />
      </label>
      <label className="portal-field">
        Date of birth
        <input type="date" value={values.dateOfBirth} onChange={(e) => update("dateOfBirth", e.target.value)} />
      </label>
      <label className="portal-field">
        Grade
        <select value={values.grade} onChange={(e) => update("grade", e.target.value)}>
          {grades.map((g) => (
            <option key={g} value={g}>Grade {g}</option>
          ))}
        </select>
      </label>
      <label className="portal-field">
        Class / stream
        <select value={values.classId} onChange={(e) => update("classId", e.target.value)}>
          <option value="">Not placed yet</option>
          {classChoices.map((c) => (
            <option key={c.id} value={c.id}>{c.name} ({c.year})</option>
          ))}
        </select>
      </label>
      <label className="portal-field">
        Pathway
        <select value={values.pathway} onChange={(e) => update("pathway", e.target.value)}>
          <option value="">Not chosen yet</option>
          {pathways.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
      </label>
      <label className="portal-field">
        Day or boarding
        <select value={values.residence} onChange={(e) => update("residence", e.target.value)}>
          {Object.entries(residenceNames).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </label>
      <label className="portal-field">
        Year admitted
        <input
          type="number"
          value={values.admissionYear}
          onChange={(e) => update("admissionYear", e.target.value)}
        />
      </label>
      {student && (
        <label className="portal-field">
          Status
          <select value={values.status} onChange={(e) => update("status", e.target.value)}>
            {Object.entries(statusNames).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          {student.login && (
            <small className="portal-muted">Any status other than Active switches her login off; Active switches it back on.</small>
          )}
        </label>
      )}

      <fieldset className="portal-checkboxes portal-checkboxes--columns portal-form__note">
        <legend>Elective subjects</legend>
        {subjectList.length === 0 && <p className="portal-muted">No subjects yet: add them on the Subjects page.</p>}
        {coreSubjects.length > 0 && (
          <p className="portal-muted">Core (everyone takes these): {coreSubjects.map((s) => s.name).join(", ")}</p>
        )}
        {[...electives.map((s) => s.name), ...unknownSubjects].map((name) => (
          <label key={name}>
            <input type="checkbox" checked={chosenSubjects.includes(name)} onChange={() => toggleSubject(name)} />
            {name}
            {unknownSubjects.includes(name) && <small className="portal-muted"> (not on the Subjects list: untick it)</small>}
          </label>
        ))}
      </fieldset>

      {classes.length === 0 && (
        <p className="portal-muted portal-form__note">No classes yet: add them on the Classes page to place students in streams.</p>
      )}

      {error && (
        <div className="portal-error portal-form__note" role="alert">
          {error}
          {fieldErrors.length > 0 && (
            <ul>
              {fieldErrors.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="portal-form__actions">
        <button className="portal-button" type="submit" disabled={saving}>
          {saving ? "Saving…" : student ? "Save changes" : "Add student"}
        </button>
        <button className="portal-button portal-button--light" type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
};

export default StudentForm;
