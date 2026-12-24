import { Navigate, Route, Routes } from "react-router-dom";
import About from "../pages/About/About";
import Admission from "../pages/Admission/Admission";
import Contacts from "../pages/Contacts/Contacts";
import Donation from "../pages/Donation/Donation";
import Facilities from "../pages/Facilities/Facilities";
import Gallery from "../pages/Gallery/Gallery";
import GalleryAlbumPage from "../pages/Gallery/GalleryAlbumPage";
import Home from "../pages/Home/Home";
import Programs from "../pages/Programs/Programs";
import ChangePassword from "../portal/ChangePassword";
import ForgotPassword from "../portal/ForgotPassword";
import ResetPassword from "../portal/ResetPassword";
import MyProfile from "../portal/profile/MyProfile";
import Dashboard from "../portal/Dashboard";
import Login from "../portal/Login";
import PortalLayout from "../portal/PortalLayout";
import ProtectedRoute from "../portal/ProtectedRoute";
import AuditLog from "../portal/admin/AuditLog";
import MaintenanceSettings from "../portal/maintenance/MaintenanceSettings";
import EmailLog from "../portal/admin/EmailLog";
import Mailbox from "../portal/mailbox/Mailbox";
import Messages from "../portal/admin/Messages";
import Users from "../portal/admin/Users";
import Announcements from "../portal/announcements/Announcements";
import Classes from "../portal/classes/Classes";
import Calendar from "../portal/calendar/Calendar";
import Todos from "../portal/todos/Todos";
import TakeAttendance from "../portal/attendance/TakeAttendance";
import AttendanceReport from "../portal/attendance/AttendanceReport";
import StudentAttendancePage from "../portal/attendance/StudentAttendancePage";
import MyAttendance from "../portal/attendance/MyAttendance";
import ClassTimetable from "../portal/timetable/ClassTimetable";
import MyTimetable from "../portal/timetable/MyTimetable";
import BellTimes from "../portal/timetable/BellTimes";
import Promotion from "../portal/promotion/Promotion";
import Assessments from "../portal/results/Assessments";
import ClassMarksReport from "../portal/results/ClassMarksReport";
import ReportRemarks from "../portal/results/ReportRemarks";
import EmailReportCards from "../portal/results/EmailReportCards";
import EnterMarks from "../portal/results/EnterMarks";
import GradingScale from "../portal/results/GradingScale";
import MyResults from "../portal/results/MyResults";
import StudentReport from "../portal/results/StudentReport";
import SubjectTeachers from "../portal/results/SubjectTeachers";
import Subjects from "../portal/results/Subjects";
import ImportStudents from "../portal/students/ImportStudents";
import MyStudents from "../portal/students/MyStudents";
import StudentDetail from "../portal/students/StudentDetail";
import Students from "../portal/students/Students";
import ManageAnnouncements from "../portal/announcements/ManageAnnouncements";
import BillStudents from "../portal/fees/BillStudents";
import FeeReminders from "../portal/fees/FeeReminders";
import FeeBalances from "../portal/fees/FeeBalances";
import FeeStructures from "../portal/fees/FeeStructures";
import MpesaPayments from "../portal/fees/MpesaPayments";
import MyFees from "../portal/fees/MyFees";
import Payments from "../portal/fees/Payments";
import Receipt from "../portal/fees/Receipt";
import StudentFees from "../portal/fees/StudentFees";
import EditSitePage from "../portal/site/EditSitePage";
import GalleryAlbumEdit from "../portal/site/GalleryAlbumEdit";
import GalleryAlbums from "../portal/site/GalleryAlbums";
import MediaLibrary from "../portal/site/MediaLibrary";
import SitePages from "../portal/site/SitePages";

const AppRoutes = () => (
  <Routes>
    {/* Public website */}
    <Route path="/" element={<Home />} />
    <Route path="/about" element={<About />} />
    <Route path="/admission" element={<Admission />} />
    <Route path="/programmes" element={<Programs />} />
    <Route path="/facilities" element={<Facilities />} />
    <Route path="/gallery" element={<Gallery />} />
    <Route path="/gallery/:albumId" element={<GalleryAlbumPage />} />
    <Route path="/donation" element={<Donation />} />
    <Route path="/contacts" element={<Contacts />} />
    <Route path="/login" element={<Login />} />
    <Route path="/forgot-password" element={<ForgotPassword />} />
    <Route path="/reset-password" element={<ResetPassword />} />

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
      <Route path="profile" element={<MyProfile />} />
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
        path="site"
        element={
          <ProtectedRoute roles={["admin"]}>
            <SitePages />
          </ProtectedRoute>
        }
      />
      <Route
        path="site/:page"
        element={
          <ProtectedRoute roles={["admin"]}>
            <EditSitePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="gallery"
        element={
          <ProtectedRoute roles={["admin"]}>
            <GalleryAlbums />
          </ProtectedRoute>
        }
      />
      <Route
        path="gallery/:albumId"
        element={
          <ProtectedRoute roles={["admin"]}>
            <GalleryAlbumEdit />
          </ProtectedRoute>
        }
      />
      <Route
        path="media"
        element={
          <ProtectedRoute roles={["admin"]}>
            <MediaLibrary />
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
          <ProtectedRoute superAdmin>
            <EmailLog />
          </ProtectedRoute>
        }
      />
      <Route
        path="mailbox"
        element={
          <ProtectedRoute mailbox>
            <Mailbox />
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
      <Route
        path="audit-log"
        element={
          <ProtectedRoute superAdmin>
            <AuditLog />
          </ProtectedRoute>
        }
      />
      <Route
        path="maintenance"
        element={
          <ProtectedRoute superAdmin>
            <MaintenanceSettings />
          </ProtectedRoute>
        }
      />
      <Route
        path="students"
        element={
          <ProtectedRoute roles={["admin", "staff"]}>
            <Students />
          </ProtectedRoute>
        }
      />
      <Route
        path="students/import"
        element={
          <ProtectedRoute roles={["admin"]}>
            <ImportStudents />
          </ProtectedRoute>
        }
      />
      <Route
        path="students/:id"
        element={
          <ProtectedRoute roles={["admin", "staff"]}>
            <StudentDetail />
          </ProtectedRoute>
        }
      />
      <Route
        path="classes"
        element={
          <ProtectedRoute roles={["admin", "staff"]}>
            <Classes />
          </ProtectedRoute>
        }
      />
      <Route
        path="promotion"
        element={
          <ProtectedRoute roles={["admin"]}>
            <Promotion />
          </ProtectedRoute>
        }
      />
      <Route
        path="attendance"
        element={
          <ProtectedRoute roles={["admin", "staff"]}>
            <TakeAttendance />
          </ProtectedRoute>
        }
      />
      <Route
        path="attendance/reports"
        element={
          <ProtectedRoute roles={["admin", "staff"]}>
            <AttendanceReport />
          </ProtectedRoute>
        }
      />
      <Route
        path="students/:id/attendance"
        element={
          <ProtectedRoute roles={["admin", "staff"]}>
            <StudentAttendancePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="my-attendance"
        element={
          <ProtectedRoute roles={["student", "parent"]}>
            <MyAttendance />
          </ProtectedRoute>
        }
      />
      <Route
        path="timetables"
        element={
          <ProtectedRoute roles={["admin", "staff"]}>
            <ClassTimetable />
          </ProtectedRoute>
        }
      />
      <Route
        path="my-timetable"
        element={
          <ProtectedRoute roles={["admin", "staff", "student", "parent"]}>
            <MyTimetable />
          </ProtectedRoute>
        }
      />
      <Route
        path="bell-times"
        element={
          <ProtectedRoute roles={["admin", "staff"]}>
            <BellTimes />
          </ProtectedRoute>
        }
      />
      <Route
        path="calendar"
        element={
          <ProtectedRoute roles={["admin", "staff", "student", "parent"]}>
            <Calendar />
          </ProtectedRoute>
        }
      />
      <Route
        path="todos"
        element={
          <ProtectedRoute roles={["admin", "staff", "student", "parent"]}>
            <Todos />
          </ProtectedRoute>
        }
      />
      <Route
        path="my-students"
        element={
          <ProtectedRoute roles={["student", "parent"]}>
            <MyStudents />
          </ProtectedRoute>
        }
      />
      <Route
        path="students/:id/report"
        element={
          <ProtectedRoute roles={["admin", "staff"]}>
            <StudentReport />
          </ProtectedRoute>
        }
      />
      <Route
        path="marks"
        element={
          <ProtectedRoute roles={["admin", "staff"]}>
            <EnterMarks />
          </ProtectedRoute>
        }
      />
      <Route
        path="marks-report"
        element={
          <ProtectedRoute roles={["admin", "staff"]}>
            <ClassMarksReport />
          </ProtectedRoute>
        }
      />
      <Route
        path="report-remarks"
        element={
          <ProtectedRoute roles={["admin", "staff"]}>
            <ReportRemarks />
          </ProtectedRoute>
        }
      />
      <Route
        path="report-emails"
        element={
          <ProtectedRoute roles={["admin"]}>
            <EmailReportCards />
          </ProtectedRoute>
        }
      />
      <Route
        path="assessments"
        element={
          <ProtectedRoute roles={["admin", "staff"]}>
            <Assessments />
          </ProtectedRoute>
        }
      />
      <Route
        path="subjects"
        element={
          <ProtectedRoute roles={["admin", "staff"]}>
            <Subjects />
          </ProtectedRoute>
        }
      />
      <Route
        path="subject-teachers"
        element={
          <ProtectedRoute roles={["admin", "staff"]}>
            <SubjectTeachers />
          </ProtectedRoute>
        }
      />
      <Route
        path="grading-scale"
        element={
          <ProtectedRoute roles={["admin", "staff"]}>
            <GradingScale />
          </ProtectedRoute>
        }
      />
      <Route
        path="my-results"
        element={
          <ProtectedRoute roles={["student", "parent"]}>
            <MyResults />
          </ProtectedRoute>
        }
      />
      <Route
        path="fees"
        element={
          <ProtectedRoute finance>
            <FeeBalances />
          </ProtectedRoute>
        }
      />
      <Route
        path="fees/payments"
        element={
          <ProtectedRoute finance>
            <Payments />
          </ProtectedRoute>
        }
      />
      <Route
        path="fees/reminders"
        element={
          <ProtectedRoute finance>
            <FeeReminders />
          </ProtectedRoute>
        }
      />
      <Route
        path="fees/billing"
        element={
          <ProtectedRoute finance>
            <BillStudents />
          </ProtectedRoute>
        }
      />
      <Route
        path="fees/structures"
        element={
          <ProtectedRoute finance>
            <FeeStructures />
          </ProtectedRoute>
        }
      />
      <Route
        path="fees/mpesa"
        element={
          <ProtectedRoute finance mpesa>
            <MpesaPayments />
          </ProtectedRoute>
        }
      />
      <Route
        path="fees/students/:id"
        element={
          <ProtectedRoute finance>
            <StudentFees />
          </ProtectedRoute>
        }
      />
      <Route
        path="fees/receipts/:id"
        element={
          // Finance users, and students and parents for their own (the server checks which).
          <ProtectedRoute>
            <Receipt />
          </ProtectedRoute>
        }
      />
      <Route
        path="my-fees"
        element={
          <ProtectedRoute roles={["student", "parent"]}>
            <MyFees />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/portal" replace />} />
    </Route>

    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);

export default AppRoutes;
