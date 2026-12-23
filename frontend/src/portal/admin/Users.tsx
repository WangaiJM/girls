// Admin page: list, search, add, edit, deactivate, reset password and delete user accounts.
import { useEffect, useState } from "react";
import { api } from "../../api/client";
import { useAuth, type User } from "../../auth/authContext";
import Avatar from "../profile/Avatar";
import UserForm from "./UserForm";
import { roleOptions } from "./roleOptions";

const Users = () => {
  const { user: me, setUser: setMe } = useAuth();

  const [users, setUsers] = useState<User[]>([]);
  const [roleFilter, setRoleFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Which form is open: none, "new", or the user being edited.
  const [showNewForm, setShowNewForm] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);

  // Admin accounts are managed by the super admin only (the backend checks this too). Everyone may
  // edit their own account; nobody but the super admin touches the super admin's.
  const canManage = (user: User) =>
    user.id === me?.id || (!user.isSuperAdmin && (user.role !== "admin" || Boolean(me?.isSuperAdmin)));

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

  const openNewForm = () => {
    setEditingUser(null);
    setShowNewForm(true);
    setMessage("");
  };

  const openEditForm = (user: User) => {
    setShowNewForm(false);
    setEditingUser(user);
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const closeForms = () => {
    setShowNewForm(false);
    setEditingUser(null);
  };

  const handleSaved = async (savedUser: User, savedMessage: string) => {
    // If admins edit their own account, update the name shown in the top bar too.
    if (savedUser.id === me?.id) setMe(savedUser);
    closeForms();
    setMessage(savedMessage);
    await loadUsers();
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

  // The admin checked the address (e.g. the mailbox was only full): clear the warning.
  // Changing the address on the edit form clears it too.
  const clearBounce = async (user: User) => {
    setMessage("");
    try {
      await api(`/users/${user.id}`, { method: "PATCH", body: { clearEmailBounce: true } });
      setMessage(`The bounce warning for ${user.firstName} ${user.lastName} was cleared.`);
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

  // Emails a link to choose a password (a welcome email if they have never logged in).
  const sendPasswordLink = async (user: User) => {
    if (!window.confirm(`Email ${user.firstName} ${user.lastName} a link to choose a password, at ${user.email}?`)) return;
    setMessage("");
    setError("");
    try {
      const data = await api<{ message: string }>(`/users/${user.id}/password-link`, { method: "POST" });
      setMessage(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the link.");
    }
  };

  const deleteUser = async (user: User) => {
    if (!window.confirm(`Delete the account for ${user.firstName} ${user.lastName}? This cannot be undone.`)) {
      return;
    }
    setMessage("");
    try {
      await api(`/users/${user.id}`, { method: "DELETE" });
      if (editingUser?.id === user.id) closeForms();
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
        {!showNewForm && (
          <button type="button" className="portal-button" onClick={openNewForm}>
            Add user
          </button>
        )}
      </div>

      {showNewForm && <UserForm canMakeAdmin={Boolean(me?.isSuperAdmin)} onSaved={handleSaved} onCancel={closeForms} />}

      {editingUser && (
        <UserForm
          key={editingUser.id} // start fresh when switching to another user
          user={editingUser}
          isSelf={editingUser.id === me?.id}
          canMakeAdmin={Boolean(me?.isSuperAdmin)}
          onSaved={handleSaved}
          onCancel={closeForms}
        />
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
              {users.map((user) => {
                const isMe = user.id === me?.id;
                const manageable = canManage(user);
                return (
                  <tr key={user.id} className={editingUser?.id === user.id ? "is-selected" : undefined}>
                    <td>
                      <span className="user-name-cell">
                        <Avatar photo={user.photo} name={`${user.firstName} ${user.lastName}`} className="user-avatar" />
                        <span>
                          {user.firstName} {user.lastName}
                          {isMe && <small> (you)</small>}
                        </span>
                      </span>
                    </td>
                    <td>
                      {user.role}
                      {user.isSuperAdmin && <small> · super</small>}
                      {user.position && <small> · {user.position}</small>}
                    </td>
                    <td>
                      {user.email || user.admissionNo}
                      {user.emailBouncedAt && (
                        <div className="bounce-note">
                          <span className="portal-status portal-status--failed" title={user.emailBounceReason}>
                            Email bounced
                          </span>{" "}
                          {manageable && (
                            <button type="button" className="link-button" onClick={() => clearBounce(user)}>
                              Address is right
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                    <td>{user.phone}</td>
                    <td>{user.isActive ? "Active" : "Deactivated"}</td>
                    <td className="portal-table__actions">
                      {!manageable && <small className="portal-muted">Super admin only</small>}
                      {manageable && <button type="button" onClick={() => openEditForm(user)}>Edit</button>}
                      {!isMe && manageable && (
                        <>
                          <button type="button" onClick={() => toggleActive(user)}>
                            {user.isActive ? "Deactivate" : "Activate"}
                          </button>
                          <button type="button" onClick={() => resetPassword(user)}>Reset password</button>
                          {user.email && user.isActive && (
                            <button type="button" onClick={() => sendPasswordLink(user)}>Send password link</button>
                          )}
                          <button type="button" className="danger" onClick={() => deleteUser(user)}>Delete</button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default Users;
