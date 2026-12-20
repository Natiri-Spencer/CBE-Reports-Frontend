import { act, fireEvent, render, screen } from "@testing-library/react";
import AdminHome from "./AdminHome";
import { getAdminDashboard } from "../api";
vi.mock("../api",()=>({getAdminDashboard:vi.fn()}));
vi.mock("./AccountSecurity",()=>({default:()=> <section aria-label="Account security"/>}));
const empty={academic_period:{academic_year:2026,term:3,months:"September–November",instruction_weeks:10},counts:{students:0,teachers:0},academic_status:{students_with_marks:0,students_without_marks:0,mark_records:0,average_score:null},fee_summary:{expected:0,received:0,outstanding:0},recent_activity:[],setup_reminders:[]};
beforeEach(()=>vi.resetAllMocks());
test("overview loading and errors allow a retry to real empty counts",async()=>{let fail;getAdminDashboard.mockReturnValueOnce(new Promise((_,reject)=>{fail=reject;})).mockResolvedValueOnce(empty);render(<AdminHome token="admin-token"/>);expect(screen.getByRole("status")).toHaveTextContent("Loading school overview");await act(async()=>fail(new Error("Overview unavailable")));expect(await screen.findByRole("alert")).toHaveTextContent("Overview unavailable");fireEvent.click(screen.getByRole("button",{name:"Retry overview"}));expect(await screen.findByRole("heading",{name:"Good day"})).toBeInTheDocument();expect(screen.queryByRole("alert")).not.toBeInTheDocument();expect(getAdminDashboard).toHaveBeenCalledTimes(2);});
