import { Navigate, Route, Routes } from "react-router-dom";
import About from "../pages/About/About";
import Admission from "../pages/Admission/Admission";
import Contacts from "../pages/Contacts/Contacts";
import Donation from "../pages/Donation/Donation";
import Facilities from "../pages/Facilities/Facilities";
import Gallery from "../pages/Gallery/Gallery";
import Home from "../pages/Home/Home";
import Programs from "../pages/Programs/Programs";
import ChangePassword from "../portal/ChangePassword";
import Dashboard from "../portal/Dashboard";
import Login from "../portal/Login";
import PortalLayout from "../portal/PortalLayout";
import ProtectedRoute from "../portal/ProtectedRoute";
import EmailLog from "../portal/admin/EmailLog";
import Messages from "../portal/admin/Messages";
import Users from "../portal/admin/Users";
import Announcements from "../portal/announcements/Announcements";
import ManageAnnouncements from "../portal/announcements/ManageAnnouncements";

const AppRoutes = () => (
  <Routes>
    {/* Public website */}
    <Route path="/" element={<Home />} />
    <Route path="/about" element={<About />} />
    <Route path="/admission" element={<Admission />} />
    <Route path="/programmes" element={<Programs />} />
    <Route path="/facilities" element={<Facilities />} />
    <Route path="/gallery" element={<Gallery />} />
    <Route path="/donation" element={<Donation />} />
    <Route path="/contacts" element={<Contacts />} />
    <Route path="/login" element={<Login />} />

    {/* School portal: logged-in users only */}
    <Route
      path="/portal"
      element={
        <ProtectedRoute>
          <PortalLayout />
        </ProtectedRoute>
      }
    >
      <Route index element={<Dashboard />} />
      <Route path="change-password" element={<ChangePassword />} />
      <Route path="announcements" element={<Announcements />} />
      <Route
        path="announcements/manage"
        element={
          <ProtectedRoute roles={["admin", "staff"]}>
            <ManageAnnouncements />
          </ProtectedRoute>
        }
      />
      <Route
        path="messages"
        element={
          <ProtectedRoute roles={["admin"]}>
            <Messages />
          </ProtectedRoute>
        }
      />
      <Route
        path="email-log"
        element={
          <ProtectedRoute roles={["admin"]}>
            <EmailLog />
          </ProtectedRoute>
        }
      />
      <Route
        path="users"
        element={
          <ProtectedRoute roles={["admin"]}>
            <Users />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/portal" replace />} />
    </Route>

    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);

export default AppRoutes;
