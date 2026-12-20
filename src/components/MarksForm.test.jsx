import { act, fireEvent, render, screen } from "@testing-library/react";
import MarksForm from "./MarksForm";
import { submitMarks, getLearners } from "../api";

vi.mock("../api", () => ({ submitMarks: vi.fn(), getLearners: vi.fn(), createLearner: vi.fn() }));
const learnerId = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  submitMarks.mockReset();
  getLearners.mockResolvedValue({ items: [{ id: learnerId, name: "Test Learner", class_name: "7" }], total: 1, offset: 0, limit: 50 });
});

test("blocks repeated submissions and preserves input after a failed save", async () => {
  let rejectSave;
  submitMarks.mockImplementationOnce(() => new Promise((_, reject) => { rejectSave = reject; }));
  render(<MarksForm token="test-token" />);
  await screen.findByRole("option", { name: /Test Learner/ });
  fireEvent.change(screen.getByLabelText(/^Learner$/), { target: { value: learnerId } });
  screen.getAllByRole("spinbutton").filter((input) => input.min === "0").forEach((input) => fireEvent.change(input, { target: { value: "0" } }));
  const form = screen.getByRole("button", { name: /submit marks/i }).closest("form");
  fireEvent.submit(form);
  fireEvent.submit(form);
  expect(submitMarks).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: /saving marks/i })).toBeDisabled();
  await act(async () => rejectSave(new Error("Save unavailable")));
  expect(screen.getByRole("alert")).toHaveTextContent("Save unavailable");
  expect(screen.getByLabelText(/^Learner$/)).toHaveValue(learnerId);
  expect(screen.getByRole("button", { name: /submit marks/i })).toBeEnabled();
});

test("does not silently convert missing marks to zero", async () => {
  render(<MarksForm token="test-token" />);
  await screen.findByRole("option", { name: /Test Learner/ });
  fireEvent.change(screen.getByLabelText(/^Learner$/), { target: { value: learnerId } });
  fireEvent.submit(screen.getByRole("button", { name: /submit marks/i }).closest("form"));

  expect(screen.getByRole("alert")).toHaveTextContent(
    "Enter a score for every subject"
  );
  expect(submitMarks).not.toHaveBeenCalled();
});

async function readyMarksForm() {
  render(<MarksForm token="test-token" />);
  await screen.findByRole("option",{name:/Test Learner/});
  fireEvent.change(screen.getByLabelText(/^Learner$/),{target:{value:learnerId}});
  const scores=screen.getAllByRole("spinbutton").filter(input=>input.min==="0");
  scores.forEach(input=>fireEvent.change(input,{target:{value:"80"}}));
  return {scores,form:screen.getByRole("button",{name:/submit marks/i}).closest("form")};
}
test.each(["", "-1", "101"])("one missing or out-of-range subject (%s) blocks the entire submission",async(value)=>{
 const {scores,form}=await readyMarksForm();fireEvent.change(scores[3],{target:{value}});fireEvent.submit(form);
 expect(screen.getByRole("alert")).toBeInTheDocument();expect(submitMarks).not.toHaveBeenCalled();
});
test("a valid zero is preserved and a successful complete save resets the score inputs",async()=>{
 const onResults=vi.fn();render(<MarksForm token="test-token" onResults={onResults}/>);
 await screen.findByRole("option",{name:/Test Learner/});fireEvent.change(screen.getByLabelText(/^Learner$/),{target:{value:learnerId}});
 const scores=screen.getAllByRole("spinbutton").filter(input=>input.min==="0");scores.forEach(input=>fireEvent.change(input,{target:{value:"0"}}));
 submitMarks.mockImplementationOnce(async(students)=>({message:"Marks saved successfully",results:[{...students[0],id:1,name:"Test Learner",total:0,average:0,status:"BE2",rank:1}]}));
 fireEvent.submit(screen.getByRole("button",{name:/submit marks/i}).closest("form"));
 expect(await screen.findByRole("status")).toHaveTextContent("Marks saved successfully");
 expect(submitMarks.mock.calls[0][0][0].mathematics).toBe(0);expect(onResults).toHaveBeenCalledTimes(1);scores.forEach(input=>expect(input).toHaveValue(null));
});
test.each([[],[{learner_id:learnerId}],null])("incomplete results cannot silently clear the entered marks",async(results)=>{
 submitMarks.mockResolvedValueOnce({message:"saved",results});const {scores,form}=await readyMarksForm();fireEvent.submit(form);
 expect(await screen.findByRole("alert")).toHaveTextContent("Save response was incomplete");expect(scores[0]).toHaveValue(80);expect(screen.queryByText("saved")).not.toBeInTheDocument();
});
test("a cleared academic year is rejected before the API is called",async()=>{const {form}=await readyMarksForm();fireEvent.change(screen.getByLabelText("Academic year"),{target:{value:""}});fireEvent.submit(form);expect(screen.getByRole("alert")).toHaveTextContent("valid academic year");expect(submitMarks).not.toHaveBeenCalled();});
