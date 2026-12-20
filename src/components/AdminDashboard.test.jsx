import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import AdminDashboard from "./AdminDashboard";
import * as api from "../api";
import { defaultFeeCategories } from "./FeeCategoryManager";

vi.mock("../api", () => ({
  getReports: vi.fn(), downloadReport: vi.fn(), getFees: vi.fn(), getAcademicCalendar: vi.fn(), getFeeCategories: vi.fn(),
  saveFee: vi.fn(), applyGradeTermFee: vi.fn(), downloadFeeStatement: vi.fn(), downloadLearnerReport: vi.fn(),
  recordFeePayment: vi.fn(), getFeePayments: vi.fn(),
  getLearners: vi.fn(), createLearner: vi.fn(),
}));

const fee = {
  id: 1, learner_id: "11111111-1111-4111-8111-111111111111", learner_name: "Test Learner", grade: "7", academic_year: 2026, term: 3,
  total_required: 1000, total_paid: 0, total_balance: 1000,
  pta_required: 0, remedials_required: 0, welfare_required: 0, lunch_required: 0, school_required: 1000,
};

beforeEach(() => {
  vi.resetAllMocks();
  api.getFeeCategories.mockResolvedValue(defaultFeeCategories);
  api.getAcademicCalendar.mockResolvedValue({ academic_year: 2026, current_term: 3, terms: [] });
  api.getFees.mockResolvedValue([fee]);
  api.getReports.mockResolvedValue({ grades: {}, grade_summaries: {}, school_summary: {} });
  api.getFeePayments.mockResolvedValue({ items: [], total: 0, offset: 0, limit: 50 });
  api.getLearners.mockResolvedValue({ items: [], total: 0, offset: 0, limit: 50 });
});

test("records only one payment while a request is pending", async () => {
  let finish;
  api.recordFeePayment.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  render(<AdminDashboard token="test-token" role="admin" />);
  fireEvent.click(await screen.findByRole("button", { name: "Add payment" }));
  const button = screen.getByRole("button", { name: "Record payment" });
  fireEvent.change(screen.getByLabelText("Payment amount"), { target: { value: "250" } });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(api.recordFeePayment).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: /recording payment/i })).toBeDisabled();
  expect(screen.getByLabelText("Payment amount")).toBeDisabled();
  await act(async () => finish({ id: 1 }));
  await waitFor(() => expect(screen.getByText("Payment recorded.")).toBeInTheDocument());
  expect(screen.getByLabelText("Payment amount")).toHaveValue(null);
  expect(api.getFeePayments).toHaveBeenCalledWith(1, "test-token");
});

test("finance selects registered learners and links to registration without creating learners", async () => {
  render(<AdminDashboard token="test-token" role="admin" />);
  expect(await screen.findByRole("link", { name: "Students page" })).toHaveAttribute("href", "/admin/students");
  expect(screen.queryByLabelText("New learner name")).not.toBeInTheDocument();
  for (const grade of ["7", "8", "9"]) expect(screen.getByRole("link", { name: `Grade ${grade} fees` })).toHaveAttribute("href", `/admin/finance/grade-${grade}`);
});

test("failed payments preserve the entered values for retry", async () => {
  api.recordFeePayment.mockRejectedValueOnce(new Error("Payment unavailable"));
  render(<AdminDashboard token="test-token" role="admin" />);
  fireEvent.click(await screen.findByRole("button", { name: "Add payment" }));
  fireEvent.change(screen.getByLabelText("Payment amount"), { target: { value: "250" } });
  fireEvent.click(screen.getByRole("button", { name: "Record payment" }));
  await screen.findByRole("alert");
  expect(screen.getByRole("alert")).toHaveTextContent("Payment unavailable");
  expect(screen.getByLabelText("Payment amount")).toHaveValue(250);
  expect(screen.getByRole("button", { name: "Record payment" })).toBeEnabled();
});

test("report download failures are visible to the administrator", async () => {
  api.downloadReport.mockRejectedValueOnce(new Error("Download unavailable"));
  render(<AdminDashboard token="test-token" role="admin" />);
  fireEvent.click(await screen.findByRole("button", { name: "Download CSV" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Download unavailable");
});

test("report pagination requests the next page without changing the period", async () => {
  api.getReports.mockResolvedValue({ grades: {}, grade_summaries: {}, school_summary: {}, total: 75 });
  render(<AdminDashboard token="test-token" role="admin" />);
  fireEvent.click(await screen.findByRole("button", { name: "Next reports" }));
  await waitFor(() => expect(api.getReports).toHaveBeenLastCalledWith("test-token", 2026, 3, 50));
});

test("payment history supports multiple pages", async () => {
  api.getFeePayments.mockResolvedValueOnce({ items: [], total: 60, offset: 0, limit: 50 })
    .mockResolvedValueOnce({ items: [], total: 60, offset: 50, limit: 50 });
  render(<AdminDashboard token="test-token" role="admin" />);
  fireEvent.click(await screen.findByRole("button", { name: "Payment history" }));
  fireEvent.click(await screen.findByRole("button", { name: "Next payments" }));
  await waitFor(() => expect(api.getFeePayments).toHaveBeenLastCalledWith(1, "test-token", 50));
});

const learner={id:fee.learner_id,name:fee.learner_name,class_name:"7"};
test("fee form saves the selected learner and charges exactly once",async()=>{
 api.getLearners.mockResolvedValue({items:[learner],total:1,limit:50,offset:0});let finish;api.saveFee.mockReturnValueOnce(new Promise(resolve=>{finish=resolve;}));
 render(<AdminDashboard token="test-token" role="admin"/>);await screen.findByRole("option",{name:/Test Learner/});fireEvent.change(screen.getByLabelText(/^Learner$/),{target:{value:learner.id}});
 fireEvent.change(within(screen.getByRole("group",{name:"School",exact:true})).getByLabelText("Required"),{target:{value:"1250"}});
 fireEvent.change(within(screen.getByRole("group",{name:"Welfare",exact:true})).getByLabelText("Required"),{target:{value:"200"}});
 const form=screen.getByRole("button",{name:"Save fee record"}).closest("form");fireEvent.submit(form);fireEvent.submit(form);expect(api.saveFee).toHaveBeenCalledTimes(1);
 expect(api.saveFee).toHaveBeenCalledWith({learner_id:learner.id,grade:"7",academic_year:2026,term:3,pta_required:0,remedials_required:0,welfare_required:200,lunch_required:0,school_required:1250},"test-token");
 await act(async()=>finish({...fee,total_required:1450,total_balance:1450}));expect(await screen.findByText(/Saved fees for/)).toBeInTheDocument();
});
test("failed fee saves retain charges and allow retry",async()=>{
 api.getLearners.mockResolvedValue({items:[learner],total:1,limit:50,offset:0});api.saveFee.mockRejectedValueOnce(new Error("Fee save unavailable")).mockResolvedValueOnce(fee);
 render(<AdminDashboard token="test-token" role="admin"/>);await screen.findByRole("option",{name:/Test Learner/});fireEvent.change(screen.getByLabelText(/^Learner$/),{target:{value:learner.id}});
 const charge=within(screen.getByRole("group",{name:"School",exact:true})).getByLabelText("Required");fireEvent.change(charge,{target:{value:"1000"}});fireEvent.click(screen.getByRole("button",{name:"Save fee record"}));
 expect(await screen.findByRole("alert")).toHaveTextContent("Fee save unavailable");expect(charge).toHaveValue(1000);fireEvent.click(screen.getByRole("button",{name:"Save fee record"}));await screen.findByText(/Saved fees/);expect(api.saveFee).toHaveBeenCalledTimes(2);
});
test("payment category, date and reference are preserved and zero or missing amounts cannot submit",async()=>{
 api.recordFeePayment.mockResolvedValue({id:2});render(<AdminDashboard token="test-token" role="admin"/>);fireEvent.click(await screen.findByRole("button",{name:"Add payment"}));
 const button=screen.getByRole("button",{name:"Record payment"});expect(button).toBeDisabled();fireEvent.change(screen.getByLabelText("Payment amount"),{target:{value:"0"}});expect(button).toBeDisabled();fireEvent.click(button);expect(api.recordFeePayment).not.toHaveBeenCalled();
 fireEvent.change(screen.getByLabelText("Payment amount"),{target:{value:"125.50"}});fireEvent.change(screen.getByLabelText("Payment date"),{target:{value:""}});expect(button).toBeDisabled();
 fireEvent.change(screen.getByLabelText("Payment category"),{target:{value:"lunch"}});fireEvent.change(screen.getByLabelText("Payment date"),{target:{value:"2026-10-26"}});fireEvent.click(screen.getByText("Add a receipt reference or note (optional)"));fireEvent.change(screen.getByLabelText("Payment reference"),{target:{value:"RECEIPT-TEST"}});fireEvent.click(button);
 await screen.findByText("Payment recorded.");expect(api.recordFeePayment).toHaveBeenCalledWith(1,{category:"lunch",amount:125.5,payment_date:"2026-10-26",reference:"RECEIPT-TEST",note:""},"test-token");
});
test("dashboard loading and initial failure can recover to an empty result",async()=>{
 let fail;api.getFees.mockReturnValueOnce(new Promise((_,reject)=>{fail=reject;})).mockResolvedValueOnce([]);api.getReports.mockResolvedValue({items:[],total:0,grades:{},grade_summaries:{},school_summary:{total_learners:0,total_required:0,total_paid:0,total_balance:0,average_school_score:null}});
 render(<AdminDashboard token="test-token" role="admin"/>);expect(screen.getByRole("status")).toHaveTextContent("Loading dashboard");await act(async()=>fail(new Error("Finance unavailable")));
 expect(await screen.findByRole("alert")).toHaveTextContent("Finance unavailable");fireEvent.click(screen.getByRole("button",{name:"Retry dashboard"}));await screen.findByText("No report records for this period.");expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
test("finance learner rows show fees and download the statement for the fee record", async () => {
  api.downloadFeeStatement.mockResolvedValue();
  api.getReports.mockResolvedValue({ total: 1, grades: { 7: [{
    learner_id: fee.learner_id, learner_name: fee.learner_name, grade: "7", marks: { mathematics: 80, rank: 1 }, fees: fee,
  }] } });
  render(<AdminDashboard token="test-token" role="admin" />);
  const table = within(await screen.findByRole("table", { name: "Grade 7 learner fees" }));
  expect(table.getAllByRole("columnheader").map((header) => header.textContent)).toEqual(["Name", "Total Required", "Total Paid", "Balance", "Fee Statement"]);
  fireEvent.click(table.getByRole("button", { name: "Statement PDF" }));
  expect(api.downloadFeeStatement).toHaveBeenCalledWith(fee.id, fee.learner_name, "test-token");
});
test("administrator report PDF uses the selected year and term",async()=>{api.downloadReport.mockResolvedValue();render(<AdminDashboard token="test-token" role="admin"/>);await screen.findByRole("button",{name:"Download PDF"});fireEvent.change(screen.getByLabelText("Academic year"),{target:{value:"2025"}});fireEvent.change(screen.getByLabelText("Term"),{target:{value:"2"}});fireEvent.click(screen.getByRole("button",{name:"Download PDF"}));expect(api.downloadReport).toHaveBeenCalledWith("pdf","test-token",2025,2);});

test("fee entry loads existing charges, totals decimals and clears without saving", async () => {
  api.getLearners.mockResolvedValue({ items: [learner], total: 1, limit: 50, offset: 0 });
  render(<AdminDashboard token="test-token" role="admin" />);
  await screen.findByRole("option", { name: /Test Learner/ });
  expect(screen.getByRole("button", { name: "Save fee record" })).toBeDisabled();
  fireEvent.change(screen.getByLabelText(/^Learner$/), { target: { value: learner.id } });
  expect(screen.getByText(/Saved charges loaded/)).toBeInTheDocument();
  const school = within(screen.getByRole("group", { name: "School", exact: true })).getByLabelText("Required");
  expect(school).toHaveValue(1000);
  fireEvent.change(school, { target: { value: "1250.10" } });
  fireEvent.change(within(screen.getByRole("group", { name: "Lunch", exact: true })).getByLabelText("Required"), { target: { value: "250.20" } });
  expect(screen.getByLabelText("Total charges")).toHaveTextContent("KES 1,500.30");
  fireEvent.click(screen.getByRole("button", { name: "Clear", exact: true }));
  expect(screen.getByLabelText("Total charges")).toHaveTextContent("KES 0.00");
  expect(screen.getByLabelText(/^Learner$/)).toHaveValue("");
  expect(api.saveFee).not.toHaveBeenCalled();
});

test("selecting a different learner does not carry another learner's charges", async () => {
  const other = { id: "22222222-2222-4222-8222-222222222222", name: "Another Learner", class_name: "8" };
  api.getLearners.mockResolvedValue({ items: [learner, other], total: 2, limit: 50, offset: 0 });
  render(<AdminDashboard token="test-token" role="admin" />);
  await screen.findByRole("option", { name: /Test Learner/ });
  fireEvent.change(screen.getByLabelText(/^Learner$/), { target: { value: learner.id } });
  fireEvent.change(screen.getByLabelText(/^Learner$/), { target: { value: other.id } });
  expect(screen.getByLabelText("Grade", { exact: true })).toHaveValue("8");
  expect(screen.getByLabelText("Total charges")).toHaveTextContent("KES 0.00");
  expect(screen.queryByText(/Saved charges loaded/)).not.toBeInTheDocument();
});

test("changing the fee period loads its saved charges without carrying amounts across terms", async () => {
  api.getFees.mockResolvedValue([fee, { ...fee, id: 2, term: 2, school_required: 500 }]);
  api.getLearners.mockResolvedValue({ items: [learner], total: 1, limit: 50, offset: 0 });
  render(<AdminDashboard token="test-token" role="admin" />);
  await screen.findByRole("option", { name: /Test Learner/ });
  fireEvent.change(screen.getByLabelText(/^Learner$/), { target: { value: learner.id } });
  fireEvent.change(screen.getByLabelText("Term", { exact: true }), { target: { value: "2" } });
  expect(screen.getByLabelText("Total charges")).toHaveTextContent("KES 500.00");
  fireEvent.change(screen.getByLabelText("Academic year", { exact: true }), { target: { value: "2025" } });
  expect(screen.getByLabelText("Total charges")).toHaveTextContent("KES 0.00");
  expect(screen.queryByText(/Saved charges loaded/)).not.toBeInTheDocument();
  expect(api.saveFee).not.toHaveBeenCalled();
});

test("fee records format money and filter learners without changing saved records", async () => {
  api.getFees.mockResolvedValue([fee, { ...fee, id: 2, learner_name: "Another Learner", grade: "8", total_paid: 1125.5, total_balance: -125.5 }]);
  render(<AdminDashboard token="test-token" role="admin" />);
  const table = await screen.findByRole("table", { name: "Learner fee records" });
  expect(within(table).getAllByText("1,000.00").length).toBeGreaterThan(0);
  expect(within(table).getByText("-125.50")).toBeInTheDocument();
  expect(within(table).getByText("Credit")).toBeInTheDocument();
  expect(screen.queryByLabelText("Payment amount")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Find a learner"), { target: { value: "another" } });
  expect(within(table).queryByText("Test Learner")).not.toBeInTheDocument();
  expect(within(table).getByText("Another Learner")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Find a learner"), { target: { value: "no match" } });
  expect(screen.getByText(/Try another name or grade/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Find a learner"), { target: { value: "" } });
  expect(within(table).getByText("Test Learner")).toBeInTheDocument();
  expect(api.recordFeePayment).not.toHaveBeenCalled();
  expect(api.saveFee).not.toHaveBeenCalled();
});

test("fee records open one learner panel at a time and retain unfinished payment details", async () => {
  api.getFees.mockResolvedValue([fee, { ...fee, id: 2, learner_name: "Another Learner" }]);
  render(<AdminDashboard token="test-token" role="admin" />);
  const table = within(await screen.findByRole("table", { name: "Learner fee records" }));
  const first = within(table.getByText("Test Learner").closest("tr")).getByRole("button", { name: "Add payment" });
  const second = within(table.getByText("Another Learner").closest("tr")).getByRole("button", { name: "Add payment" });
  fireEvent.click(first);
  fireEvent.change(screen.getByLabelText("Payment amount"), { target: { value: "250" } });
  fireEvent.click(second);
  expect(screen.queryByRole("region", { name: "Payment for Test Learner" })).not.toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Payment for Another Learner" })).toBeInTheDocument();
  expect(screen.getByLabelText("Payment amount")).toHaveValue(null);
  fireEvent.click(first);
  expect(screen.getByLabelText("Payment amount")).toHaveValue(250);
  fireEvent.click(screen.getByRole("button", { name: "Close", exact: true }));
  expect(screen.queryByLabelText("Payment amount")).not.toBeInTheDocument();
  expect(api.recordFeePayment).not.toHaveBeenCalled();
});

test("fee records sort by grade, page the results, and search beyond the current page", async () => {
  const records = Array.from({ length: 52 }, (_, index) => ({
    ...fee, id: index + 1, learner_id: `learner-${String(index).padStart(8, "0")}`,
    learner_name: `Learner ${String(index).padStart(2, "0")}`, grade: index < 26 ? "8" : index % 2 ? "Grade 7" : "7",
  }));
  api.getFees.mockResolvedValue(records);
  render(<AdminDashboard token="test-token" role="admin" />);
  const table = within(await screen.findByRole("table", { name: "Learner fee records" }));
  expect(table.getAllByRole("button", { name: "Edit charges" })).toHaveLength(25);
  expect(table.getByText("Learner 26")).toBeVisible();
  expect(table.queryByText("Learner 00")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Next fee records" }));
  expect(table.getByText("Learner 00")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Filter by grade"), { target: { value: "7" } });
  expect(screen.getByText("Showing 1–25 of 26 records")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Find a learner"), { target: { value: "00000051" } });
  expect(table.getByText("Learner 51")).toBeVisible();
  expect(table.getAllByRole("button", { name: "Edit charges" })).toHaveLength(1);
});

test("opening Edit charges from a grade page loads the requested saved fee record", async () => {
  render(<AdminDashboard token="test-token" role="admin" initialFeeId={fee.id} />);
  const school = within(await screen.findByRole("group", { name: "School", exact: true })).getByLabelText("Required");
  await waitFor(() => expect(school).toHaveValue(1000));
  expect(screen.getByLabelText("Grade", { exact: true })).toHaveValue("7");
  expect(screen.getByLabelText(/^Learner$/)).toHaveValue(fee.learner_id);
  expect(api.saveFee).not.toHaveBeenCalled();
});

test("Set fees for a newly added learner selects that learner without creating charges automatically", async () => {
  const added = { id: "22222222-2222-4222-8222-222222222222", name: "New Grade 8 Learner", class_name: "8" };
  render(<AdminDashboard token="test-token" role="admin" initialLearner={added} initialAcademicYear={2027} initialTerm={1} />);
  await screen.findByRole("option", { name: /New Grade 8 Learner/ });
  expect(screen.getByLabelText(/^Learner$/)).toHaveValue(added.id);
  expect(screen.getByLabelText("Grade", { exact: true })).toHaveValue("8");
  expect(screen.getByLabelText("Academic year", { exact: true })).toHaveValue(2027);
  expect(screen.getByLabelText("Term", { exact: true })).toHaveValue("1");
  expect(screen.getByLabelText("Total charges")).toHaveTextContent("KES 0.00");
  expect(api.saveFee).not.toHaveBeenCalled();
});
test("school fees summary counts unique paying learners and shows their selected-term fees", async () => {
  api.getFees.mockResolvedValue([
    { ...fee, total_required: 1000, total_paid: 100, total_balance: 900 },
    { ...fee, id: 2, grade: "8", total_required: 500, total_paid: 50, total_balance: 450 },
    { ...fee, id: 3, learner_id: "11111111-1111-4111-8111-111111111112", learner_name: "Unpaid learner", total_required: 400, total_paid: 0, total_balance: 400 },
    { ...fee, id: 4, term: 2, total_required: 9000, total_paid: 9000, total_balance: 0 },
  ]);
  render(<AdminDashboard token="test-token" role="admin" />);
  const heading = await screen.findByRole("heading", { name: "School Fees Summary" });
  const summary = within(heading.closest("section"));
  expect(summary.getByText("Total number of learners paid").nextElementSibling).toHaveTextContent(/^1$/);
  expect(summary.getByText("Total fees paid").nextElementSibling).toHaveTextContent("KES 150.00");
  expect(summary.getByText("Total balance").nextElementSibling).toHaveTextContent("KES 1,750.00");
  expect(summary.queryByText("Average School Score")).not.toBeInTheDocument();
  fireEvent.click(summary.getByRole("link", { name: "View learner totals" }));
  expect(summary.getByText("Learner fee breakdown").closest("details")).toHaveAttribute("open");
  expect(summary.getByRole("spinbutton", { name: "Grade 7 term fee per learner" })).toHaveValue(null);
  expect(summary.getByRole("spinbutton", { name: "Grade 8 term fee per learner" })).toHaveValue(500);
  expect(summary.getByRole("link", { name: "Set learner fees for this term" })).toHaveAttribute("href", "#finance");
  const progress = within(screen.getByRole("region", { name: "Grade Summaries" }));
  expect(progress.queryByRole("columnheader", { name: "Avg Score" })).not.toBeInTheDocument();
  expect(progress.getByRole("img", { name: /Fee collection by grade.*Term 3/ })).toBeInTheDocument();
  expect(progress.getByText("7.1% collected")).toBeInTheDocument();
  expect(progress.getByText("10% collected")).toBeInTheDocument();
  expect(progress.getByText("No fees set")).toBeInTheDocument();
});

test("applying a grade fee sends one request and refreshes the outstanding balance", async () => {
  api.getFees.mockResolvedValue([{ ...fee, pta_required: 200, school_required: 800, total_paid: 100, total_balance: 900 }]);
  api.applyGradeTermFee.mockResolvedValue([{ ...fee, pta_required: 200, school_required: 1300, total_required: 1500, total_paid: 100, total_balance: 1400 }]);
  render(<AdminDashboard token="test-token" role="admin" />);
  fireEvent.click(await screen.findByRole("link", { name: "View learner totals" }));
  const table = within(screen.getByRole("table", { name: "Learner term fees" }));
  fireEvent.change(screen.getByRole("spinbutton", { name: "Grade 7 term fee per learner" }), { target: { value: "1500" } });
  fireEvent.click(screen.getByRole("button", { name: "Apply to Grade 7" }));
  expect(await table.findByText("KES 1,400.00")).toBeVisible();
  expect(table.getByText("KES 100.00")).toBeVisible();
  expect(api.applyGradeTermFee).toHaveBeenCalledWith({ grade: "7", total_cents: 150000, academic_year: 2026, term: 3 }, "test-token");
  expect(api.applyGradeTermFee).toHaveBeenCalledTimes(1);
});
