import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import Academics from "./Academics";
import * as api from "../api";

vi.mock("../api", () => ({ getMarks: vi.fn(), getAcademicCalendar: vi.fn() }));
const record = { id: 1, learner_id: "learner-1", name: "Alex Test", mathematics: 0, english: 81, kiswahili: null };
const page = { items: [record], total: 1, limit: 50, offset: 0 };
beforeEach(() => {
  vi.resetAllMocks();
  api.getAcademicCalendar.mockResolvedValue({ academic_year: 2027, current_term: 2 });
  api.getMarks.mockResolvedValue(page);
});

test("shows saved subject marks using the calendar, preserving zero and missing scores", async () => {
  render(<Academics token="admin-token" />);
  const table = await screen.findByRole("table", { name: "Learner subject marks" });
  expect(api.getMarks).toHaveBeenLastCalledWith("admin-token", 2027, 2, undefined, 0, 50, "7");
  const cells = within(table).getAllByRole("cell");
  expect(cells[0]).toHaveTextContent(/^0$/); expect(cells[1]).toHaveTextContent(/^81$/); expect(cells[2]).toHaveTextContent(/^—$/);
  expect(screen.queryByRole("button", { name: /submit marks|payment/i })).not.toBeInTheDocument();
  expect(within(table).queryByRole("columnheader", { name: /total|average|rank|balance/i })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Subject", { exact: true }), { target: { value: "english" } });
  expect(within(table).getAllByRole("columnheader")).toHaveLength(2);
  expect(within(table).getByRole("cell")).toHaveTextContent("81");
  expect(api.getMarks).toHaveBeenCalledTimes(1);
});

test("filters and paginates on the server and resets the page when the grade or period changes", async () => {
  api.getMarks.mockResolvedValue({ ...page, total: 100 });
  render(<Academics token="admin-token" />);
  fireEvent.click(await screen.findByRole("button", { name: "Next learners" }));
  await waitFor(() => expect(api.getMarks).toHaveBeenLastCalledWith("admin-token", 2027, 2, undefined, 50, 50, "7"));
  fireEvent.click(screen.getByRole("button", { name: "Grade 8" }));
  await waitFor(() => expect(api.getMarks).toHaveBeenLastCalledWith("admin-token", 2027, 2, undefined, 0, 50, "8"));
  fireEvent.change(screen.getByLabelText("Term", { exact: true }), { target: { value: "3" } });
  await waitFor(() => expect(api.getMarks).toHaveBeenLastCalledWith("admin-token", 2027, 3, undefined, 0, 50, "8"));
  fireEvent.change(screen.getByLabelText("Academic year"), { target: { value: "2028" } });
  await waitFor(() => expect(api.getMarks).toHaveBeenLastCalledWith("admin-token", 2028, 3, undefined, 0, 50, "8"));
});

test("hides previous-period results and ignores a late response after changing grade", async () => {
  let oldResponse;
  api.getMarks.mockReturnValueOnce(new Promise((resolve) => { oldResponse = resolve; })).mockResolvedValueOnce({ ...page, items: [], total: 0 });
  render(<Academics token="admin-token" />);
  await screen.findByText("Loading Grade 7 subject marks…");
  fireEvent.click(screen.getByRole("button", { name: "Grade 9" }));
  await screen.findByText("No saved subject marks for Grade 9 in this period.");
  await act(async () => oldResponse(page));
  expect(screen.queryByText("Alex Test")).not.toBeInTheDocument();
});

test("failed requests support retry and refresh without showing stale marks", async () => {
  api.getMarks.mockRejectedValueOnce(new Error("Marks unavailable"));
  render(<Academics token="admin-token" />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Marks unavailable");
  fireEvent.click(screen.getByRole("button", { name: "Retry subject marks" }));
  await screen.findByText("Alex Test");
  api.getMarks.mockResolvedValueOnce({ ...page, items: [{ ...record, english: 90 }] });
  fireEvent.click(screen.getByRole("button", { name: "Refresh marks" }));
  await screen.findByText("90");
});

test("invalid years do not fetch or show marks and calendar failures can be retried", async () => {
  api.getAcademicCalendar.mockRejectedValueOnce(new Error("Calendar unavailable"));
  render(<Academics token="admin-token" />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Calendar unavailable");
  fireEvent.click(screen.getByRole("button", { name: "Retry academic period" }));
  await screen.findByText("Alex Test");
  fireEvent.change(screen.getByLabelText("Academic year"), { target: { value: "" } });
  expect(screen.getByRole("alert")).toHaveTextContent("between 2000 and 2200");
  expect(screen.queryByText("Alex Test")).not.toBeInTheDocument();
  expect(api.getMarks).toHaveBeenCalledTimes(1);
});
