import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import TeacherDashboard from "./TeacherDashboard";
import { getMarks, downloadMarks } from "../api";

vi.mock("../api", () => ({ getMarks: vi.fn(), downloadMarks: vi.fn() }));
vi.mock("./MarksForm", () => ({
  default: ({ onResults }) => <button onClick={() => onResults([{ id: 2, learner_id: "amina", name: "Amina", total: 810, rank: 1, class_name: "7", academic_year: new Date().getFullYear(), term: new Date().getMonth() < 4 ? 1 : new Date().getMonth() < 8 ? 2 : 3 }])}>Save test marks</button>,
}));

test("updating a learner refreshes rankings without adding a duplicate row", async () => {
  getMarks.mockResolvedValueOnce({ items: [
    { id: 1, name: "Brian", total: 720, rank: 1 },
    { id: 2, name: "Amina", total: 630, rank: 2 },
  ], total: 2, offset: 0, limit: 50 }).mockResolvedValueOnce({ items: [
    { id: 2, name: "Amina", total: 810, rank: 1 },
    { id: 1, name: "Brian", total: 720, rank: 2 },
  ], total: 2, offset: 0, limit: 50 });
  render(<TeacherDashboard token="test-token" />);
  await screen.findByText("Amina");
  fireEvent.click(screen.getByRole("button", { name: "Save test marks" }));
  await waitFor(() => expect(getMarks).toHaveBeenCalledTimes(2));
  await waitFor(() => {
    const rows = screen.getAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(within(rows[1]).getByText("Amina")).toBeInTheDocument();
    expect(within(rows[2]).getAllByRole("cell").at(-2)).toHaveTextContent("2");
  });
});

beforeEach(()=>{vi.resetAllMocks();});
test("saved marks loading, empty results and failed refresh have an explicit retry",async()=>{
 let fail;getMarks.mockReturnValueOnce(new Promise((_,reject)=>{fail=reject;})).mockResolvedValueOnce({items:[],total:0});
 render(<TeacherDashboard token="test-token"/>);expect(screen.getByRole("status")).toHaveTextContent("Loading saved marks");
 await act(async()=>fail(new Error("Marks unavailable")));expect(await screen.findByRole("alert")).toHaveTextContent("Marks unavailable");
 fireEvent.click(screen.getByRole("button",{name:"Retry saved marks"}));expect(await screen.findByText("No saved marks for this period.")).toBeInTheDocument();expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
test("teacher PDF exports use the selected academic context and report failures",async()=>{
 getMarks.mockResolvedValue({items:[{id:1,name:"Report learner",rank:1}],total:1});downloadMarks.mockRejectedValueOnce(new Error("PDF unavailable"));
 render(<TeacherDashboard token="test-token"/>);await screen.findByRole("heading",{name:"Submission History"});
 fireEvent.change(screen.getByLabelText("View term"),{target:{value:"2"}});fireEvent.change(screen.getByLabelText("View academic year"),{target:{value:"2025"}});fireEvent.change(screen.getByLabelText("View class"),{target:{value:"8"}});
 fireEvent.click(screen.getByRole("button",{name:"Download DB PDF"}));expect(await screen.findByRole("alert")).toHaveTextContent("PDF unavailable");expect(downloadMarks).toHaveBeenCalledWith("pdf","test-token",2025,2,"8");
});
