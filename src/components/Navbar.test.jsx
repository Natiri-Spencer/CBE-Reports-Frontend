import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import Navbar from "./Navbar";
function Location(){const location=useLocation();return <output>{location.pathname}{location.hash}</output>;}
function setup(role,onLogout=vi.fn().mockResolvedValue()) {render(<MemoryRouter><Navbar role={role} onLogout={onLogout}/><Location/></MemoryRouter>);return onLogout;}
test("teacher navigation exposes marks and sends the teacher there",()=>{setup("teacher");expect(screen.queryByRole("link",{name:"Finance"})).not.toBeInTheDocument();fireEvent.click(screen.getByRole("link",{name:"Marks"}));expect(screen.getByRole("status")).toHaveTextContent("/teacher/marks");});

test("administrator Academics opens its own subject performance route", () => {
  setup("admin"); fireEvent.click(screen.getByRole("link", { name: "Academics" }));
  expect(screen.getByRole("status")).toHaveTextContent("/admin/academics");
});
test("administrator navigation offers a separate finance page for each student grade",()=>{setup("admin");expect(screen.queryByRole("link",{name:"Marks"})).not.toBeInTheDocument();fireEvent.click(screen.getByRole("button",{name:"Students"}));for(const grade of ["7","8","9"])expect(screen.getByRole("link",{name:`Grade ${grade}`})).toHaveAttribute("href",`/admin/students/grade-${grade}`);fireEvent.click(screen.getByRole("link",{name:"Grade 8"}));expect(screen.getByRole("status")).toHaveTextContent("/admin/students/grade-8");expect(screen.queryByRole("link",{name:"Grade 7"})).not.toBeInTheDocument();fireEvent.click(screen.getByRole("link",{name:"Finance"}));expect(screen.getByRole("status")).toHaveTextContent("/admin/finance#finance");});
test("logout waits for revocation and keeps the user on screen on failure",async()=>{const logout=vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce();setup("teacher",logout);fireEvent.click(screen.getByRole("button",{name:"Logout"}));expect(await screen.findByRole("alert")).toHaveTextContent("retry logout");expect(screen.getByRole("status")).not.toHaveTextContent("/login");fireEvent.click(screen.getByRole("button",{name:"Logout"}));await waitFor(()=>expect(screen.getByRole("status")).toHaveTextContent("/login"));expect(logout).toHaveBeenCalledTimes(2);});
