import { Link } from "react-router-dom";
import GradeLearners from "./GradeLearners";
import "./GradeStudents.css";

export default function StudentRegistration({ token, grade }) {
  return <main className="page-shell grade-students">
    <header className="grade-students__header"><div>
      <p className="grade-students__eyebrow">STUDENTS</p>
      <h1>Grade {grade} student registration</h1>
      <p>Register learners and find their records. Select a grade to get started.</p>
    </div></header>
    <nav className="grade-students__tabs" aria-label="Student grades">
      {["7", "8", "9"].map((item) => <Link key={item} to={`/admin/students/grade-${item}`} aria-current={item === grade ? "page" : undefined}>Grade {item}</Link>)}
    </nav>
    <GradeLearners key={grade} token={token} grade={grade} />
  </main>;
}
