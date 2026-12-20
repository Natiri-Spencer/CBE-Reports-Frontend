import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import GradeStudents from "./GradeStudents";
import * as api from "../api";
import { defaultFeeCategories } from "./FeeCategoryManager";

vi.mock("../api", () => ({ getAcademicCalendar: vi.fn(), getFees: vi.fn(), recordFeePayment: vi.fn(), getFeePayments: vi.fn(), downloadFeeStatement: vi.fn(), getLearners: vi.fn(), createLearner: vi.fn(), getFeeCategories: vi.fn() }));
const fee = (grade) => ({ id: Number(grade), learner_id: `learner-${grade}`, learner_name: `Learner Grade ${grade}`, grade, academic_year: 2026, term: 3, total_required: Number(grade) * 100, total_paid: 0, total_balance: Number(grade) * 100 });
function Location() { const location = useLocation(); return <output aria-label="Location">{location.pathname}{location.hash} {JSON.stringify(location.state)}</output>; }
function setup(grade = "7") { return render(<MemoryRouter><GradeStudents token="admin-token" grade={grade} /><Location /></MemoryRouter>); }
beforeEach(() => {
  vi.resetAllMocks(); api.getAcademicCalendar.mockResolvedValue({ academic_year: 2026, current_term: 3 });
  api.getFeeCategories.mockResolvedValue(defaultFeeCategories);
  api.getLearners.mockResolvedValue({ items: [], total: 0, limit: 10, offset: 0 });
  api.getFees.mockImplementation((token, year, term, grade) => Promise.resolve([fee(grade)]));
  api.recordFeePayment.mockResolvedValue({ id: 1 }); api.getFeePayments.mockResolvedValue({ items: [], total: 0, offset: 0, limit: 50 }); api.downloadFeeStatement.mockResolvedValue();
});
test.each(["7", "8", "9"])("Grade %s requests only its own finance records and has separate page links", async (grade) => {
  setup(grade); expect(screen.getByText(`Loading Grade ${grade} finance records…`)).toBeInTheDocument();
  const table = await screen.findByRole("table", { name: "Learner fee records" });
  expect(api.getFees).toHaveBeenLastCalledWith("admin-token", 2026, 3, grade);
  expect(within(table).getByText(`Learner Grade ${grade}`)).toBeInTheDocument();
  expect(screen.queryByRole("form", { name: "Add learner" })).not.toBeInTheDocument();
  const tabs = screen.getByRole("navigation", { name: "Finance grades" });
  for (const option of ["7", "8", "9"]) expect(within(tabs).getByRole("link", { name: `Grade ${option}` })).toHaveAttribute("href", `/admin/finance/grade-${option}`);
});
test("grade payments refresh only that grade and selected period, and statements work", async () => {
  setup("8"); fireEvent.click(await screen.findByRole("button", { name: "Add payment" }));
  fireEvent.change(screen.getByLabelText("Payment amount"), { target: { value: "125.5" } });
  fireEvent.click(screen.getByRole("button", { name: "Record payment", exact: true }));
  await screen.findByText("Payment recorded."); expect(api.recordFeePayment).toHaveBeenCalledWith(8, expect.objectContaining({ amount: 125.5 }), "admin-token");
  expect(api.getFees).toHaveBeenLastCalledWith("admin-token", 2026, 3, "8");
  fireEvent.click(screen.getByRole("button", { name: "Statement PDF" })); await waitFor(() => expect(api.downloadFeeStatement).toHaveBeenCalledWith(8, "Learner Grade 8", "admin-token"));
  fireEvent.click(screen.getByRole("button", { name: "Edit charges" })); expect(screen.getByLabelText("Location")).toHaveTextContent('/admin/finance#finance {"feeId":8}');
});
test("changing period and retrying preserves the selected grade and year", async () => {
  setup("9"); await screen.findByText("Learner Grade 9");
  api.getFees.mockRejectedValueOnce(new Error("Grade records unavailable"));
  fireEvent.change(screen.getByLabelText("Academic year"), { target: { value: "2027" } });
  expect(await screen.findByRole("alert")).toHaveTextContent("Grade records unavailable");
  fireEvent.click(screen.getByRole("button", { name: "Retry grade records" })); await screen.findByText("Learner Grade 9");
  expect(api.getFees).toHaveBeenLastCalledWith("admin-token", 2027, 3, "9");
  api.getFees.mockResolvedValueOnce([]); fireEvent.change(screen.getByLabelText("Term"), { target: { value: "1" } });
  await screen.findByText(/No fee records for this period/);
  expect(api.getFees).toHaveBeenLastCalledWith("admin-token", 2027, 1, "9");
});
