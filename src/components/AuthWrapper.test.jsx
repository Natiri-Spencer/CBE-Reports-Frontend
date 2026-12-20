import React, { useCallback, useState } from "react";
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AuthWrapper from "./AuthWrapper";
import { renewSession, clearSession } from "../authSession";
vi.mock("../authSession",()=>({renewSession:vi.fn(),clearSession:vi.fn()}));
const jwt=seconds=>`h.${btoa(JSON.stringify({role:"teacher",exp:Math.floor(Date.now()/1000)+seconds}))}.s`;
beforeEach(()=>{vi.useFakeTimers();vi.resetAllMocks();localStorage.clear();sessionStorage.clear();});
afterEach(()=>vi.useRealTimers());
function setup(){
 const token=jwt(120),setToken=vi.fn(),setRole=vi.fn();
 function Session(){const [active,setActive]=useState(token);const update=useCallback(next=>{setToken(next);setActive(next);},[]);
  return <AuthWrapper token={active} setToken={update} setRole={setRole}><Routes><Route path="/teacher" element={<p>Teacher screen</p>}/><Route path="/login" element={<h1>Login</h1>}/></Routes></AuthWrapper>;}
 render(<MemoryRouter initialEntries={["/teacher"]}><Session/></MemoryRouter>);return {token,setToken,setRole};
}
test("access expiry renews the session before the deadline",async()=>{const renewed=jwt(900);renewSession.mockResolvedValue({access_token:renewed});const view=setup();await act(async()=>vi.advanceTimersByTimeAsync(61000));expect(renewSession).toHaveBeenCalledWith(view.token);expect(view.setToken).toHaveBeenCalledWith(renewed);expect(clearSession).not.toHaveBeenCalled();});
test("failed renewal clears the session and returns to login",async()=>{renewSession.mockRejectedValue(new Error("Session revoked"));const view=setup();await act(async()=>vi.advanceTimersByTimeAsync(61000));expect(clearSession).toHaveBeenCalled();expect(view.setToken).toHaveBeenCalledWith(null);expect(view.setRole).toHaveBeenCalledWith(null);expect(screen.getByRole("heading",{name:"Login"})).toBeInTheDocument();});
