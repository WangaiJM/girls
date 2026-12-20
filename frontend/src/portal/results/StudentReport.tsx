// Staff and admins: a student's report card, opened from her record.
import { Link, useParams } from "react-router-dom";
import ReportCard from "./ReportCard";

const StudentReport = () => {
  const { id = "" } = useParams();
  return (
    <div>
      <p className="no-print"><Link to={`/portal/students/${id}`}>← Back to her record</Link></p>
      <h2 className="no-print">Report Card</h2>
      <ReportCard studentId={id} />
    </div>
  );
};

export default StudentReport;
