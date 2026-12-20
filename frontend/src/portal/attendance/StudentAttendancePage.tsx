// Staff and admins: a student's attendance this year, opened from her record.
import { Link, useParams } from "react-router-dom";
import StudentAttendance from "./StudentAttendance";

const StudentAttendancePage = () => {
  const { id = "" } = useParams();
  return (
    <div>
      <p><Link to={`/portal/students/${id}`}>← Back to her record</Link></p>
      <h2>Attendance</h2>
      <StudentAttendance studentId={id} />
    </div>
  );
};

export default StudentAttendancePage;
