import { render, screen, within } from "@testing-library/react";
import App from "./App";

vi.mock("./components/TeacherDashboard", () => ({ default: () => <div>Teacher dashboard</div> }));
vi.mock("./components/AdminDashboard", () => ({ default: () => <div>Finance dashboard</div> }));
vi.mock("./components/AdminHome", () => ({ default: () => <div>Admin dashboard</div> }));
vi.mock("./components/GradeStudents", () => ({ default: ({ grade }) => <div>Grade {grade} finance page</div> }));
vi.mock("./components/StudentRegistration", () => ({ default: ({ grade }) => <div>Grade {grade} registration page</div> }));
vi.mock("./components/Academics", () => ({ default: () => <div>Subject performance page</div> }));
vi.mock("./components/LearnerPicker", () => ({ default: () => <div>Learner picker</div> }));

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear();
  window.history.pushState({}, "", "/");
});

test("public navigation offers login and signup without staff links", () => {
  render(<App />);
  expect(within(screen.getByRole("navigation")).getByRole("link", { name: "Login" })).toHaveAttribute("href", "/login");
  expect(within(screen.getByRole("navigation")).getByRole("link", { name: "Sign Up" })).toHaveAttribute("href", "/signup");
  expect(screen.queryByRole("link", { name: "Finance" })).not.toBeInTheDocument();
});
test("redirects an unauthenticated user away from marks", () => {
  window.history.pushState({}, "", "/marks");
  render(<App />);
  expect(screen.getByRole("heading", { name: "Login" })).toBeInTheDocument();
});

function storeSession(role, expiresIn = 3600) {
  const payload = btoa(JSON.stringify({ role, exp: Math.floor(Date.now() / 1000) + expiresIn }));
  localStorage.setItem("token", `header.${payload}.signature`);
  localStorage.setItem("role", role);
}

test("keeps an administrator on a finance deep link", () => {
  storeSession("admin");
  window.history.pushState({}, "", "/admin/finance");
  render(<App />);
  expect(screen.getByText("Finance dashboard")).toBeInTheDocument();
  expect(window.location.pathname).toBe("/admin/finance");
});

test("keeps a teacher on the marks screen", () => {
  storeSession("teacher");
  window.history.pushState({}, "", "/teacher/marks");
  render(<App />);
  expect(screen.getByRole("button", { name: /submit marks/i })).toBeInTheDocument();
  expect(window.location.pathname).toBe("/teacher/marks");
});

test("clears an expired session", () => {
  storeSession("admin", -60);
  window.history.pushState({}, "", "/admin/finance");
  render(<App />);
  expect(screen.getByRole("heading", { name: "Login" })).toBeInTheDocument();
  expect(localStorage.getItem("token")).toBeNull();
  expect(localStorage.getItem("role")).toBeNull();
});

test.each([["teacher","/admin/finance","Teacher dashboard"],["admin","/teacher/marks","Admin dashboard"]])("%s is redirected to their own portal from the other role's page",(role,path,portal)=>{storeSession(role);window.history.pushState({},"",path);render(<App/>);expect(screen.getByText(portal)).toBeInTheDocument();});
test("an unknown role cannot open an administrator page",()=>{storeSession("unknown");window.history.pushState({},"","/admin");render(<App/>);expect(screen.getByRole("heading",{name:"Login"})).toBeInTheDocument();expect(localStorage.getItem("token")).toBeNull();});

test.each(["7", "8", "9"])("administrator can open the Grade %s registration page directly", (grade) => {
  storeSession("admin"); window.history.pushState({}, "", `/admin/students/grade-${grade}`); render(<App />);
  expect(screen.getByText(`Grade ${grade} registration page`)).toBeInTheDocument();
  expect(screen.queryByText(`Grade ${grade} finance page`)).not.toBeInTheDocument();
});
test.each([null, "teacher"])("student registration pages reject role %s", (role) => {
  if (role) storeSession(role); window.history.pushState({}, "", "/admin/students/grade-8"); render(<App />);
  expect(screen.queryByText("Grade 8 registration page")).not.toBeInTheDocument();
  expect(role ? screen.getByText("Teacher dashboard") : screen.getByRole("heading", { name: "Login" })).toBeInTheDocument();
});

test.each(["7", "8", "9"])("grade %s finance remains available under Finance", (grade) => {
  storeSession("admin"); window.history.pushState({}, "", `/admin/finance/grade-${grade}`); render(<App />);
  expect(screen.getByText(`Grade ${grade} finance page`)).toBeInTheDocument();
  expect(screen.queryByText(`Grade ${grade} registration page`)).not.toBeInTheDocument();
});

test("academics has its own administrator page", () => {
  storeSession("admin"); window.history.pushState({}, "", "/admin/academics"); render(<App />);
  expect(screen.getByText("Subject performance page")).toBeInTheDocument();
});

test.each(["/admin/academics", "/admin/finance/grade-7", "/admin/students/grade-9"])("anonymous access to %s requires login", (path) => {
  window.history.pushState({}, "", path); render(<App />);
  expect(screen.getByRole("heading", { name: "Login" })).toBeInTheDocument();
});

test.each(["/admin/academics", "/admin/finance/grade-9"])("teachers cannot open %s", (path) => {
  storeSession("teacher"); window.history.pushState({}, "", path); render(<App />);
  expect(screen.getByText("Teacher dashboard")).toBeInTheDocument();
});
