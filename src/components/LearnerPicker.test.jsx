import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import LearnerPicker from "./LearnerPicker";
import { getLearners, createLearner } from "../api";

vi.mock("../api", () => ({ getLearners: vi.fn(), createLearner: vi.fn() }));

test("namesakes remain distinct and learner pagination requests the next page", async () => {
  const first = { id: "11111111-1111-4111-8111-111111111111", name: "Same Name", class_name: "7" };
  const second = { ...first, id: "22222222-2222-4222-8222-222222222222" };
  getLearners.mockResolvedValueOnce({ items: [first, second], total: 51, limit: 50, offset: 0 })
    .mockResolvedValueOnce({ items: [], total: 51, limit: 50, offset: 50 });
  const select = vi.fn();
  render(<LearnerPicker token="test-token" value={null} onChange={select} />);
  await screen.findByRole("option", { name: /22222222/ });
  fireEvent.change(screen.getByLabelText(/^Learner$/), { target: { value: second.id } });
  expect(select).toHaveBeenCalledWith(second);
  fireEvent.click(screen.getByRole("button", { name: "Next learners" }));
  await waitFor(() => expect(getLearners).toHaveBeenLastCalledWith("test-token", { offset: 50, limit: 50, search: "" }));
});

beforeEach(()=>vi.resetAllMocks());
test("learner lookup shows loading, empty results and a recoverable failure",async()=>{
 let reject;getLearners.mockReturnValueOnce(new Promise((_,fail)=>{reject=fail;})).mockResolvedValueOnce({items:[],total:0,limit:50,offset:0});
 render(<LearnerPicker token="token" value={null} onChange={vi.fn()}/>);
 expect(screen.getByRole("status")).toHaveTextContent("Loading learners");expect(screen.getByLabelText(/^Learner$/)).toBeDisabled();
 await act(async()=>reject(new Error("Lookup unavailable")));expect(await screen.findByRole("alert")).toHaveTextContent("Lookup unavailable");
 fireEvent.click(screen.getByRole("button",{name:"Retry learners"}));expect(await screen.findByText("No learners match this search.")).toBeInTheDocument();expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
test("a stale search response cannot replace the latest learner results",async()=>{
 let finish;getLearners.mockResolvedValueOnce({items:[],total:0,limit:50,offset:0}).mockReturnValueOnce(new Promise(resolve=>{finish=resolve;})).mockResolvedValueOnce({items:[{id:"new",name:"Latest result",class_name:"7"}],total:1,offset:0,limit:50});
 render(<LearnerPicker token="token" value={null} onChange={vi.fn()}/>);await screen.findByText("No learners match this search.");
 fireEvent.change(screen.getByLabelText("Search learners"),{target:{value:"old"}});fireEvent.change(screen.getByLabelText("Search learners"),{target:{value:"new"}});
 await screen.findByRole("option",{name:/Latest result/});await act(async()=>finish({items:[{id:"old",name:"Stale result",class_name:"7"}],total:1,limit:50,offset:0}));expect(screen.queryByRole("option",{name:/Stale result/})).not.toBeInTheDocument();
});
