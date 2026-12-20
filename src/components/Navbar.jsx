// src/components/Navbar.jsx
import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import "./GradeStudents.css";

export default function Navbar({ role, onLogout }) {
  const navigate = useNavigate();

  const [logoutError, setLogoutError] = useState("");
  const [studentsOpen, setStudentsOpen] = useState(false);
  async function handleLogout() {
    try {
      await onLogout?.();
      navigate("/login");
    } catch {
      setLogoutError("Could not revoke the session. Check your connection and retry logout.");
    }
  }
  return (
    <nav className="app-nav"
      style={{
        background: "#333",
        color: "#fff",
        padding: "10px",
        display: "flex",
        justifyContent: "space-between"
      }}
    >
      <div>
        {role === "admin" ? (
          <>
            <Link to="/admin" style={{ color: "#fff", marginRight: "15px" }}>Home</Link>
            <div className="students-nav" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setStudentsOpen(false); }} onKeyDown={(event) => { if (event.key === "Escape") { setStudentsOpen(false); event.currentTarget.querySelector("button")?.focus(); } }}>
              <button type="button" className="students-nav__trigger" aria-expanded={studentsOpen} aria-controls="student-grade-options" onClick={() => setStudentsOpen((open) => !open)}>Students <span aria-hidden="true">⌄</span></button>
              {studentsOpen && <div id="student-grade-options" className="students-nav__options">{["7", "8", "9"].map((grade) => <Link key={grade} to={`/admin/students/grade-${grade}`} onClick={() => setStudentsOpen(false)}>Grade {grade}</Link>)}</div>}
            </div>
            <Link to="/admin/academics" style={{ color: "#fff", marginRight: "15px" }}>Academics</Link>
            <Link to="/admin/finance#finance" style={{ color: "#fff", marginRight: "15px" }}>Finance</Link>
            <Link to="/about" style={{ color: "#fff", marginRight: "15px" }}>More</Link>
          </>
        ) : role === "teacher" ? (
          <>
            <Link to="/teacher" style={{ color: "#fff", marginRight: "15px" }}>Home</Link>
            <Link to="/teacher/marks" style={{ color: "#fff", marginRight: "15px" }}>Marks</Link>
            <Link to="/about" style={{ color: "#fff", marginRight: "15px" }}>More</Link>
          </>
        ) : (
          <>
            <Link to="/" style={{ color: "#fff", marginRight: "15px" }}>Home</Link>
            <Link to="/about" style={{ color: "#fff", marginRight: "15px" }}>About</Link>
            <Link to="/login" style={{ color: "#fff", marginRight: "15px" }}>Login</Link>
            <Link to="/signup" style={{ color: "#fff", marginRight: "15px" }}>Sign Up</Link>
          </>
        )}
      </div>

      {logoutError && <p role="alert">{logoutError}</p>}
      {/* Logout button if logged in */}
      {role && (
        <button
          onClick={handleLogout}
          style={{
            background: "red",
            color: "#fff",
            border: "none",
            padding: "5px 10px",
            cursor: "pointer"
          }}
        >
          Logout
        </button>
      )}
    </nav>
  );
}
