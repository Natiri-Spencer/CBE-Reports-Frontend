import { act, fireEvent, render, screen, within } from "@testing-library/react";
import AcademicCalendarEditor from "./AcademicCalendarEditor";
import * as api from "../api";

vi.mock("../api", () => ({ getAcademicCalendar: vi.fn(), saveAcademicCalendar: vi.fn() }));
const template = (year = 2027) => ({ academic_year: year, current_term: 1, revision: 0, is_saved: false, terms: [1, 2, 3].map((term) => ({ term, months: "Template", instruction_weeks: 10, holiday_after_weeks: 3, holiday_after: `After Term ${term}`, start_date: null, end_date: null })) });
const changes = vi.fn(), editing = vi.fn();
const props = { token: "admin-token", year: 2027, onCalendarChange: changes, onEditingChange: editing };
beforeEach(() => { vi.resetAllMocks(); api.getAcademicCalendar.mockImplementation((_, year) => Promise.resolve(template(year))); });
async function fillDates() {
  fireEvent.click(await screen.findByRole("button", { name: "Add calendar" }));
  for (const [index, [start, end]] of [["01-11", "04-09"], ["05-03", "08-06"], ["09-06", "11-12"]].entries()) {
    const group = screen.getByRole("group", { name: `Term ${index + 1}`, exact: true });
    fireEvent.change(within(group).getByLabelText("Opening date"), { target: { value: `2027-${start}` } });
    fireEvent.change(within(group).getByLabelText("Closing date"), { target: { value: `2027-${end}` } });
  }
}
test("adds a year's calendar once and displays the saved dates", async () => {
  let finish; api.saveAcademicCalendar.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  render(<AcademicCalendarEditor {...props} />); await fillDates();
  const form = screen.getByRole("form", { name: "Edit 2027 calendar" }); fireEvent.submit(form); fireEvent.submit(form);
  expect(api.saveAcademicCalendar).toHaveBeenCalledTimes(1);
  const [year, body, token] = api.saveAcademicCalendar.mock.calls[0];
  expect(year).toBe(2027); expect(token).toBe("admin-token"); expect(body.revision).toBe(0); expect(body.terms[0].start_date).toBe("2027-01-11");
  expect(screen.getByRole("button", { name: "Saving calendar…" })).toBeDisabled();
  await act(async () => finish({ ...template(), is_saved: true, revision: 1, terms: body.terms }));
  expect(await screen.findByText("Academic calendar for 2027 saved.")).toBeInTheDocument();
  expect(screen.getByText("11 Jan")).toBeInTheDocument(); expect(screen.getByRole("button", { name: "Edit calendar" })).toBeInTheDocument();
  expect(editing).toHaveBeenLastCalledWith(false);
});
test("blocks overlapping terms before sending and keeps edits on a save conflict", async () => {
  api.saveAcademicCalendar.mockRejectedValueOnce(new Error("This calendar changed in another session. Reload the calendar before saving again."));
  render(<AcademicCalendarEditor {...props} />); await fillDates();
  const second = within(screen.getByRole("group", { name: "Term 2", exact: true })).getByLabelText("Opening date");
  fireEvent.change(second, { target: { value: "2027-04-01" } });
  fireEvent.submit(screen.getByRole("form")); expect(await screen.findByRole("alert")).toHaveTextContent("must not overlap"); expect(api.saveAcademicCalendar).not.toHaveBeenCalled();
  fireEvent.change(second, { target: { value: "2027-05-03" } }); fireEvent.submit(screen.getByRole("form"));
  expect(await screen.findByRole("alert")).toHaveTextContent("another session"); expect(second).toHaveValue("2027-05-03");
  expect(screen.getByRole("button", { name: "Save calendar" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Cancel", exact: true })); expect(screen.queryByRole("form")).not.toBeInTheDocument();
});
test("changing year fetches its own calendar and a failed load can retry", async () => {
  api.getAcademicCalendar.mockRejectedValueOnce(new Error("Calendar unavailable"));
  const { rerender } = render(<AcademicCalendarEditor {...props} />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Calendar unavailable");
  fireEvent.click(screen.getByRole("button", { name: "Retry calendar" })); await screen.findByRole("button", { name: "Add calendar" });
  rerender(<AcademicCalendarEditor {...props} year={2028} />);
  await screen.findByRole("table", { name: "2028 academic calendar" });
  expect(api.getAcademicCalendar).toHaveBeenLastCalledWith("admin-token", 2028);
  expect(api.saveAcademicCalendar).not.toHaveBeenCalled();
});

test("school and holiday weeks remain editable independently of date ranges", async () => {
  api.saveAcademicCalendar.mockImplementation((year, body) => Promise.resolve({ ...template(year), ...body, is_saved: true, revision: 1 }));
  render(<AcademicCalendarEditor {...props} />); await fillDates();
  const first = within(screen.getByRole("group", { name: "Term 1", exact: true }));
  fireEvent.change(first.getByLabelText("Opening date"), { target: { value: "2027-01-04" } });
  fireEvent.change(first.getByLabelText("Closing date"), { target: { value: "2027-04-02" } });
  fireEvent.change(first.getByLabelText("School weeks"), { target: { value: "14" } });
  fireEvent.change(first.getByLabelText("Holiday weeks"), { target: { value: "5" } });
  fireEvent.submit(screen.getByRole("form"));
  await screen.findByText("Academic calendar for 2027 saved.");
  expect(api.saveAcademicCalendar.mock.calls[0][1].terms[0]).toMatchObject({ instruction_weeks: 14, holiday_after_weeks: 5, start_date: "2027-01-04", end_date: "2027-04-02" });
  fireEvent.click(screen.getByRole("button", { name: "Edit calendar" }));
  const edited = within(screen.getByRole("group", { name: "Term 1", exact: true }));
  expect(edited.getByLabelText("School weeks")).toHaveValue(14);
  expect(edited.getByLabelText("Holiday weeks")).toHaveValue(5);
});
