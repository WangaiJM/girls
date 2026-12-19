import { Link } from "react-router-dom";
import { useAuth } from "../auth/authContext";

const Dashboard = () => {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <div>
      <h2>Welcome, {user.firstName}</h2>
      <p className="portal-muted">
        This is your school portal. More features — announcements, results, timetable, fees and the
        school calendar — will appear here as they are added.
      </p>

      <div className="portal-cards">
        {user.role === "admin" && (
          <Link to="/portal/users" className="portal-card portal-card--link">
            <h3>Manage users</h3>
            <p>Create staff, student and parent accounts, reset passwords and deactivate accounts.</p>
          </Link>
        )}
        <Link to="/portal/change-password" className="portal-card portal-card--link">
          <h3>Change password</h3>
          <p>Keep your account safe with a strong password only you know.</p>
        </Link>
      </div>
    </div>
  );
};

export default Dashboard;
