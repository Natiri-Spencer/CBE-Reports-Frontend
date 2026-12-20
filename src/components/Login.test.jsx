import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Login from "./Login";
import { login } from "../api";
vi.mock("../api", () => ({login:vi.fn()}));
const token=(role, exp=Math.floor(Date.now()/1000)+900)=>`h.${btoa(JSON.stringify({role,exp}))}.s`;
beforeEach(()=>{vi.resetAllMocks();localStorage.clear();sessionStorage.clear();});
function setup(){
 const setToken=vi.fn(),setRole=vi.fn();
 render(<MemoryRouter initialEntries={["/login"]}><Routes>
  <Route path="/login" element={<Login setToken={setToken} setRole={setRole}/>}/>
  <Route path="/teacher" element={<h1>Teacher portal</h1>}/><Route path="/admin" element={<h1>Administrator portal</h1>}/>
 </Routes></MemoryRouter>);
 fireEvent.change(screen.getByLabelText("Username"),{target:{value:"test-user"}});
 fireEvent.change(screen.getByLabelText("Password"),{target:{value:"testing-password"}});
 return {setToken,setRole,submit:()=>fireEvent.submit(screen.getByRole("button",{name:"Login"}).closest("form"))};
}
test.each([["teacher","Teacher portal"],["admin","Administrator portal"]])("%s login uses entered credentials and opens the correct portal",async(role,heading)=>{
 const value=token(role);login.mockResolvedValue({access_token:value});const view=setup();view.submit();
 expect(await screen.findByRole("heading",{name:heading})).toBeInTheDocument();
 expect(login).toHaveBeenCalledWith("test-user","testing-password");expect(view.setToken).toHaveBeenCalledWith(value);expect(view.setRole).toHaveBeenCalledWith(role);
});
test("failed login is visible, preserves username and allows a single retry",async()=>{
 login.mockRejectedValueOnce(new Error("Invalid credentials")).mockResolvedValueOnce({access_token:token("teacher")});
 const view=setup();view.submit();expect(await screen.findByRole("alert")).toHaveTextContent("Invalid credentials");
 expect(screen.getByLabelText("Username")).toHaveValue("test-user");view.submit();expect(await screen.findByRole("heading",{name:"Teacher portal"})).toBeInTheDocument();
 expect(login).toHaveBeenCalledTimes(2);
});
test("double submit while login is pending sends one authentication request",async()=>{
 let finish;login.mockReturnValue(new Promise(resolve=>{finish=resolve;}));const view=setup();view.submit();
 fireEvent.submit(screen.getByRole("button",{name:"Signing in…"}).closest("form"));expect(login).toHaveBeenCalledTimes(1);
 expect(screen.getByLabelText("Password")).toBeDisabled();await act(async()=>finish({access_token:token("teacher")}));
});
test.each([token("unknown"),token("admin",1),"invalid-token"])("invalid login response cannot enter a protected route",async(value)=>{
 login.mockResolvedValue({access_token:value});const view=setup();view.submit();
 await screen.findByRole("alert");expect(view.setRole).not.toHaveBeenCalled();expect(localStorage.getItem("token")).toBeNull();
});
