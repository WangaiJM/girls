// Admin page: list, search, create, deactivate, reset password and delete user accounts.
import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../api/client";
import { useAuth, type Role, type User } from "../../auth/authContext";

type NewUserForm = {
  firstName: string;
  lastName: string;
  role: Role;
  email: string;
  admissionNo: string;
  phone: string;
  position: string;
  password: string;
};

const emptyForm: NewUserForm = {
  firstName: "",
  lastName: "",
  role: "staff",
  email: "",
  admissionNo: "",
  phone: "",
  position: "",
  password: "",
};

const roleOptions: { value: Role; label: string }[] = [
  { value: "staff", label: "Staff" },
  { value: "student", label: "Student" },
  { value: "parent", label: "Parent" },
  { value: "admin", label: "Administrator" },
];

const Users = () => {
  const { user: me } = useAuth();

  const [users, setUsers] = useState<User[]>([]);
  const [roleFilter, setRoleFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<NewUserForm>(emptyForm);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  // Fetch the user list. Pass the filter values in, so it can be called right after they change.
  const loadUsers = async (role = roleFilter, searchText = search) => {
    try {
      const params = new URLSearchParams();
      if (role) params.set("role", role);
      if (searchText.trim()) params.set("search", searchText.trim());
      const data = await api<{ users: User[] }>(`/users?${params.toString()}`);
      setUsers(data.users);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load users.");
    } finally {
      setLoading(false);
    }
  };

  // Load the full list once when the page opens.
  useEffect(() => {
    api<{ users: User[] }>("/users")
      .then((data) => setUsers(data.users))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load users."))
      .finally(() => setLoading(false));
  }, []);

  const changeRoleFilter = (role: string) => {
    setRoleFilter(role);
    loadUsers(role, search);
  };

  const updateForm = (field: keyof NewUserForm, value: string) => {
    setForm({ ...form, [field]: value });
  };

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    setFormError("");
    setSaving(true);
    try {
      await api("/users", { method: "POST", body: form });
      setMessage(`Account created for ${form.firstName} ${form.lastName}. Share the temporary password with them.`);
      setForm(emptyForm);
      setShowForm(false);
      await loadUsers();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not create the account.");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (user: User) => {
    setMessage("");
    try {
      await api(`/users/${user.id}`, { method: "PATCH", body: { isActive: !user.isActive } });
      setMessage(`${user.firstName} ${user.lastName} is now ${user.isActive ? "deactivated" : "active"}.`);
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the account.");
    }
  };

  const resetPassword = async (user: User) => {
    const password = window.prompt(
      `Enter a temporary password for ${user.firstName} ${user.lastName} (at least 8 characters):`,
    );
    if (!password) return;
    setMessage("");
    try {
      await api(`/users/${user.id}/reset-password`, { method: "POST", body: { password } });
      setMessage(`Password reset for ${user.firstName}. They must change it at next login.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset the password.");
    }
  };

  const deleteUser = async (user: User) => {
    if (!window.confirm(`Delete the account for ${user.firstName} ${user.lastName}? This cannot be undone.`)) {
      return;
    }
    setMessage("");
    try {
      await api(`/users/${user.id}`, { method: "DELETE" });
      setMessage("Account deleted.");
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the account.");
    }
  };

  return (
    <div>
      <div className="portal-heading">
        <h2>Users</h2>
        <button type="button" className="portal-button" onClick={() => setShowForm(!showForm)}>
          {showForm ? "Cancel" : "Add user"}
        </button>
      </div>

      {showForm && (
        <form className="portal-card portal-form portal-form--grid" onSubmit={handleCreate}>
          <h3>New account</h3>
          <label className="portal-field">
            First name
            <input value={form.firstName} onChange={(e) => updateForm("firstName", e.target.value)} required />
          </label>
          <label className="portal-field">
            Last name
            <input value={form.lastName} onChange={(e) => updateForm("lastName", e.target.value)} required />
          </label>
          <label className="portal-field">
            Role
            <select value={form.role} onChange={(e) => updateForm("role", e.target.value)}>
              {roleOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          {form.role === "staff" && (
            <label className="portal-field">
              Position (e.g. Teacher, Bursar)
              <input value={form.position} onChange={(e) => updateForm("position", e.target.value)} />
            </label>
          )}
          {form.role === "student" && (
            <label className="portal-field">
              Admission number
              <input value={form.admissionNo} onChange={(e) => updateForm("admissionNo", e.target.value)} />
            </label>
          )}
          <label className="portal-field">
            Email {form.role === "student" && "(optional)"}
            <input
              type="email"
              value={form.email}
              onChange={(e) => updateForm("email", e.target.value)}
              required={form.role !== "student"}
            />
          </label>
          <label className="portal-field">
            Phone
            <input value={form.phone} onChange={(e) => updateForm("phone", e.target.value)} />
          </label>
          <label className="portal-field">
            Temporary password
            <input
              type="text"
              value={form.password}
              onChange={(e) => updateForm("password", e.target.value)}
              minLength={8}
              required
            />
          </label>

          {formError && <p className="portal-error" role="alert">{formError}</p>}
          <div>
            <button className="portal-button" type="submit" disabled={saving}>
              {saving ? "Saving…" : "Create account"}
            </button>
          </div>
        </form>
      )}

      <form
        className="portal-toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          loadUsers();
        }}
      >
        <select value={roleFilter} onChange={(e) => changeRoleFilter(e.target.value)} aria-label="Filter by role">
          <option value="">All roles</option>
          {roleOptions.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
        <input
          type="search"
          placeholder="Search name, email or admission no."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button className="portal-button portal-button--light" type="submit">Search</button>
      </form>

      {error && <p className="portal-error" role="alert">{error}</p>}
      {message && <p className="portal-success">{message}</p>}

      {loading ? (
        <p className="portal-muted">Loading users…</p>
      ) : users.length === 0 ? (
        <p className="portal-muted">No users found.</p>
      ) : (
        <div className="portal-table-wrap">
          <table className="portal-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th>Login</th>
                <th>Phone</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>{user.firstName} {user.lastName}</td>
                  <td>
                    {user.role}
                    {user.position && <small> · {user.position}</small>}
                  </td>
                  <td>{user.email || user.admissionNo}</td>
                  <td>{user.phone}</td>
                  <td>{user.isActive ? "Active" : "Deactivated"}</td>
                  <td className="portal-table__actions">
                    {user.id !== me?.id && (
                      <>
                        <button type="button" onClick={() => toggleActive(user)}>
                          {user.isActive ? "Deactivate" : "Activate"}
                        </button>
                        <button type="button" onClick={() => resetPassword(user)}>Reset password</button>
                        <button type="button" className="danger" onClick={() => deleteUser(user)}>Delete</button>
                      </>
                    )}
                    {user.id === me?.id && <small>(you)</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default Users;
