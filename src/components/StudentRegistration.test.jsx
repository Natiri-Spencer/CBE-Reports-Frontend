import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import StudentRegistration from "./StudentRegistration";
import { getLearners } from "../api";

vi.mock("../api", () => ({ getLearners: vi.fn(), createLearner: vi.fn() }));
test.each(["7", "8", "9"])("Grade %s registration has only grade registration and learner records", async (grade) => {
  getLearners.mockResolvedValue({ items: [], total: 0, offset: 0, limit: 10 });
  render(<MemoryRouter><StudentRegistration token="admin-token" grade={grade} /></MemoryRouter>);
  expect(screen.getByRole("heading", { name: `Grade ${grade} student registration` })).toBeInTheDocument();
  expect(screen.getByRole("form", { name: "Add learner" })).toBeInTheDocument();
  const tabs = screen.getByRole("navigation", { name: "Student grades" });
  expect(within(tabs).getAllByRole("link")).toHaveLength(3);
  expect(within(tabs).getByRole("link", { name: `Grade ${grade}` })).toHaveAttribute("aria-current", "page");
  await screen.findByText(`No learners in Grade ${grade} yet. Add the first learner using the form.`);
  expect(screen.queryByRole("table", { name: "Learner fee records" })).not.toBeInTheDocument();
  expect(screen.queryByText(/payment|balance|subject marks/i)).not.toBeInTheDocument();
});
