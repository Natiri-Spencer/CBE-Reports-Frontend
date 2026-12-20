import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import GradeLearners from "./GradeLearners";
import * as api from "../api";
vi.mock("../api", () => ({ getLearners: vi.fn(), createLearner: vi.fn() }));
beforeEach(() => { vi.resetAllMocks(); api.getLearners.mockResolvedValue({ items: [], total: 0, offset: 0, limit: 10 }); });

test.each(["7", "8", "9"])("registers a learner in Grade %s with a fixed grade and no fee actions", async (grade) => {
  const learner = { id: `learner-${grade}`, name: "Alex Test", class_name: grade };
  api.createLearner.mockResolvedValue(learner);
  render(<GradeLearners token="admin-token" grade={grade} />);
  expect(screen.getByLabelText("Grade", { exact: true })).toHaveAttribute("readonly");
  expect(screen.getByRole("button", { name: "Add learner", exact: true })).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Learner full name"), { target: { value: "  Alex Test  " } });
  fireEvent.submit(screen.getByRole("form", { name: "Add learner" }));
  await screen.findByText(`Alex Test added to Grade ${grade}.`);
  expect(api.createLearner).toHaveBeenCalledWith({ name: "Alex Test", class_name: grade }, "admin-token");
  expect(screen.getByLabelText("Learner full name")).toHaveValue("");
  expect(screen.queryByRole("button", { name: /fees/i })).not.toBeInTheDocument();
  expect(api.getLearners).toHaveBeenLastCalledWith("admin-token", { grade, search: "", offset: 0, limit: 10 });
});
test("a pending add cannot be submitted twice and a failed add preserves the name for retry", async () => {
  let fail; api.createLearner.mockReturnValueOnce(new Promise((_, reject) => { fail = reject; })).mockResolvedValueOnce({ id: "learner-8", name: "Alex Test", class_name: "8" });
  render(<GradeLearners token="admin-token" grade="8" onSetFees={vi.fn()} />);
  fireEvent.change(screen.getByLabelText("Learner full name"), { target: { value: "Alex Test" } });
  const form = screen.getByRole("form"); fireEvent.submit(form); fireEvent.submit(form); expect(api.createLearner).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText("Learner full name")).toBeDisabled();
  await act(async () => fail(new Error("Could not connect")));
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not connect"); expect(screen.getByLabelText("Learner full name")).toHaveValue("Alex Test");
  fireEvent.submit(form); await screen.findByText("Alex Test added to Grade 8."); expect(api.createLearner).toHaveBeenCalledTimes(2);
});
test("learner search and pagination stay within the selected grade", async () => {
  api.getLearners.mockResolvedValue({ items: [{ id: "grade9-learner", name: "Alex Test", class_name: "9" }], total: 25, offset: 0, limit: 10 });
  render(<GradeLearners token="admin-token" grade="9" onSetFees={vi.fn()} />);
  fireEvent.click(await screen.findByRole("button", { name: "Next learners" }));
  await waitFor(() => expect(api.getLearners).toHaveBeenLastCalledWith("admin-token", { grade: "9", search: "", offset: 10, limit: 10 }));
  fireEvent.change(screen.getByLabelText("Search grade learners"), { target: { value: "Alex" } });
  await waitFor(() => expect(api.getLearners).toHaveBeenLastCalledWith("admin-token", { grade: "9", search: "Alex", offset: 0, limit: 10 }));
});
