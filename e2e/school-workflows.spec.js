import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
const API="http://127.0.0.1:8767";
const YEAR=String(new Date().getFullYear());
const subjectLabels=["Mathematics:","English:","Kiswahili:","Creative arts:","Integrated science:","Pretechnical:","Agriculture:","Social studies:","Cre:"];
async function login(page,role){
 await page.goto("/login");await page.getByLabel("Username",{exact:true}).fill(`test_${role}`);
 await page.getByLabel("Password",{exact:true}).fill("synthetic-test-password");await page.getByRole("button",{name:"Login",exact:true}).click();
 await expect(page).toHaveURL(role==="teacher"?/\/teacher$/:/\/admin$/);
}
async function addLearner(page,name){
 if (new URL(page.url()).pathname.startsWith("/admin")) {
  const returnTo = page.url(); await page.goto("/admin/students/grade-7");
  await page.getByLabel("Learner full name", { exact: true }).fill(name);
  const created = page.waitForResponse(response => response.request().method() === "POST" && response.url().endsWith("/learners"));
  await page.getByRole("button", { name: "Add learner", exact: true }).click();
  const response = await created; expect(response.status()).toBe(201); const learner = await response.json();
  await expect(page.getByText(`${name} added to Grade 7.`, { exact: true })).toBeVisible();
  await page.goto(returnTo); await page.getByLabel("Search learners", { exact: true }).fill(name);
  await expect(page.getByRole("combobox", { name: "Learner", exact: true })).toBeEnabled();
  await page.getByRole("combobox", { name: "Learner", exact: true }).selectOption(learner.id);
  return learner.id;
 }
 await page.getByText("Add a learner",{exact:true}).click();await page.getByLabel("New learner name").fill(name);await page.getByLabel("New learner class").fill("7");
 await page.getByRole("button",{name:"Add learner",exact:true}).click();await expect(page.getByRole("combobox",{name:"Learner",exact:true})).not.toHaveValue("");
 return page.getByRole("combobox",{name:"Learner",exact:true}).inputValue();
}
async function scores(page,value){for(const label of subjectLabels) await page.getByLabel(label,{exact:true}).fill(String(value));}
async function pdfDownload(page,button,testInfo,name){
 const pending=page.waitForEvent("download");await button.click();const download=await pending;
 expect(download.suggestedFilename()).toMatch(/\.pdf$/);const target=testInfo.outputPath(name);await download.saveAs(target);
 expect((await readFile(target)).subarray(0,4).toString()).toBe("%PDF");expect(await download.failure()).toBeNull();
}
async function navFits(page){
 const nav=page.locator(".app-nav");for(const link of await nav.getByRole("link").all()){
  await expect(link).toBeVisible();const box=await link.boundingBox();expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(page.viewportSize().width+1);
 }
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width+1);
}

test("teacher: login, reject a blank mark, create and edit marks, reload, PDF and logout",async({page},testInfo)=>{
 await login(page,"teacher");await navFits(page);const nav=page.getByRole("navigation");await expect(nav.getByRole("link",{name:"Finance"})).toHaveCount(0);
 await nav.getByRole("link",{name:"Marks",exact:true}).click();const name=`Browser Teacher ${testInfo.project.name}`;const learner=await addLearner(page,name);await navFits(page);
 await page.getByLabel("Academic year",{exact:true}).fill(YEAR);await page.getByRole("combobox",{name:"Term",exact:true}).selectOption("3");
 await scores(page,0);await page.getByLabel("Mathematics:",{exact:true}).fill("");let sent=0;
 page.on("request",request=>{if(request.method()==="POST"&&request.url().endsWith("/marks/submit"))sent++;});
 await page.getByRole("button",{name:"Submit Marks"}).click();expect(await page.getByLabel("Mathematics:",{exact:true}).evaluate(el=>el.validity.valueMissing)).toBe(true);expect(sent).toBe(0);
 await page.getByLabel("Mathematics:",{exact:true}).fill("0");const saving=page.waitForResponse(response=>response.url().endsWith("/marks/submit"));await page.getByRole("button",{name:"Submit Marks"}).click();
 const first=await saving;expect(first.status()).toBe(200);const record=(await first.json()).results[0];expect(record.total).toBe(0);expect(record.learner_id).toBe(learner);
 await expect(page.getByRole("status")).toContainText("Marks saved successfully");
 await nav.getByRole("link",{name:"Home",exact:true}).click();await page.getByRole("combobox",{name:"View term",exact:true}).selectOption("3");await page.getByLabel("View academic year").fill(YEAR);let row=page.getByRole("row").filter({hasText:name});await expect(row).toHaveCount(1);await expect(row.getByRole("cell").nth(13)).toHaveText("0");await expect(row.getByRole("cell").nth(15)).toHaveText("BE2");
 await page.getByLabel("Search learners").fill(name);await expect(page.getByRole("combobox",{name:"Learner",exact:true})).toBeEnabled();await page.getByRole("combobox",{name:"Learner",exact:true}).selectOption(learner);await scores(page,80);
 const editing=page.waitForResponse(response=>response.url().endsWith("/marks/submit"));await page.getByRole("button",{name:"Submit Marks"}).click();const edited=(await (await editing).json()).results[0];expect(edited.id).toBe(record.id);expect(edited.total).toBe(720);
 await page.reload();await page.getByRole("combobox",{name:"View term",exact:true}).selectOption("3");await page.getByLabel("View academic year").fill(YEAR);row=page.getByRole("row").filter({hasText:name});await expect(row).toHaveCount(1);await expect(row.getByRole("cell").nth(13)).toHaveText("720");
 await pdfDownload(page,page.getByRole("button",{name:"Download DB PDF"}),testInfo,"teacher-marks.pdf");
 await page.getByRole("navigation").getByRole("button",{name:"Logout"}).click();await expect(page.getByRole("heading",{name:"Login",exact:true})).toBeVisible();
 await page.goto("/teacher/marks");await expect(page).toHaveURL(/\/login$/);
});

test("administrator: login, navigation, create charges, pay a category, edit charges and generate reports",async({page},testInfo)=>{
 await login(page,"admin");await navFits(page);const nav=page.locator(".app-nav");await expect(nav.getByRole("link",{name:"Marks",exact:true})).toHaveCount(0);
 await nav.getByRole("button",{name:"Students",exact:true}).click();await nav.getByRole("link",{name:"Grade 7",exact:true}).click();await expect(page).toHaveURL(/\/admin\/students\/grade-7$/);
 await nav.getByRole("link",{name:"Finance",exact:true}).click();await expect(page.getByRole("heading",{name:"Finance and Reports"})).toBeVisible();
 const name=`Browser Finance ${testInfo.project.name}`;await addLearner(page,name);await page.getByLabel("Academic year",{exact:true}).fill(YEAR);await page.getByRole("combobox",{name:"Term",exact:true}).selectOption("3");
 await page.getByRole("group",{name:"School",exact:true}).getByLabel("Required").fill("1250");await page.getByRole("group",{name:"Lunch",exact:true}).getByLabel("Required").fill("250");
 await expect(page.getByLabel("Total charges",{exact:true})).toHaveText("KES 1,500.00");await navFits(page);
 await page.locator(".fee-entry").evaluate(element=>element.scrollIntoView({block:"start"}));await page.evaluate(()=>window.scrollBy(0,-90));
 await page.locator(".fee-entry").screenshot({path:testInfo.outputPath("fee-entry.png")});
 await page.getByRole("button",{name:"Save fee record"}).click();await expect(page.getByText(`Saved fees for ${name}, ${YEAR} Term 3.`)).toBeVisible();
 const row=page.locator(".fee-record").filter({hasText:name});await expect(row.getByRole("cell").nth(2)).toHaveText("1,500.00");await expect(row.getByRole("cell").nth(4)).toHaveText("1,500.00");
 await navFits(page);await page.locator(".fee-records").screenshot({path:testInfo.outputPath("fee-records.png"),style:".app-nav { visibility: hidden; }"});
 await row.getByRole("button",{name:"Add payment",exact:true}).click();const panel=page.getByRole("region",{name:`Payment for ${name}`,exact:true});
 await panel.getByLabel("Payment category").selectOption("lunch");await panel.getByLabel("Payment amount").fill("125.50");await panel.getByLabel("Payment date").fill("2026-10-26");await panel.getByText("Add a receipt reference or note (optional)").click();await panel.getByLabel("Payment reference").fill("BROWSER-RECEIPT");
 await panel.getByRole("button",{name:"Record payment",exact:true}).click();await expect(panel.getByText("Payment recorded.")).toBeVisible();await expect(row.getByRole("cell").nth(3)).toHaveText("125.50");await expect(row.getByRole("cell").nth(4)).toHaveText("1,374.50");
 await row.getByRole("button",{name:"Payment history",exact:true}).click();const history=page.getByRole("region",{name:`Payment history for ${name}`,exact:true});await expect(history.getByRole("listitem")).toContainText("Lunch");await expect(history.getByRole("listitem")).toContainText("KES 125.50");await expect(history.getByRole("listitem")).toContainText("BROWSER-RECEIPT");await expect(history.getByRole("listitem")).toHaveCount(1);
 await row.getByRole("button",{name:"Edit charges",exact:true}).click();await page.getByRole("group",{name:"School",exact:true}).getByLabel("Required").fill("1350");await page.getByRole("button",{name:"Save fee record"}).click();await expect(row.getByRole("cell").nth(2)).toHaveText("1,600.00");await expect(row.getByRole("cell").nth(3)).toHaveText("125.50");
 await pdfDownload(page,row.getByRole("button",{name:"Statement PDF",exact:true}),testInfo,"fee-statement.pdf");await pdfDownload(page,page.getByRole("button",{name:"Download PDF",exact:true}),testInfo,"dashboard.pdf");
 const reportRow=page.locator("#learner-records").getByRole("row").filter({hasText:name});await expect(reportRow.getByRole("cell").nth(3)).toHaveText("KES 1,474.50");await pdfDownload(page,reportRow.getByRole("button",{name:"Statement PDF",exact:true}),testInfo,"learner-fee-statement.pdf");
 await nav.getByRole("link",{name:"Academics",exact:true}).click();await expect(page).toHaveURL(/\/admin\/academics$/);await expect(page.getByRole("heading",{name:"Learner performance"})).toBeVisible();await expect(page.getByRole("heading",{name:"Account access"})).toHaveCount(0);await navFits(page);
 await nav.getByRole("button",{name:"Logout"}).click();await expect(page.getByRole("heading",{name:"Login",exact:true})).toBeVisible();
});

test("administrator fee categories: add a charge, record payment and download a statement after removal", async ({ page }, testInfo) => {
 const label = `Transport ${testInfo.project.name}`;
 const name = `Custom Fee ${testInfo.project.name}`;
 await login(page, "admin"); await page.goto("/admin/finance#finance");
 await page.getByText("Manage fee categories", { exact: true }).click();
 await page.getByLabel("New category name").fill(label);
 await page.getByRole("button", { name: "Add category", exact: true }).click();
 const charge = page.getByRole("group", { name: label, exact: true }).getByLabel("Required");
 await expect(charge).toBeVisible();
 await addLearner(page, name);
 await charge.fill("500");
 await expect(page.getByLabel("Total charges", { exact: true })).toHaveText("KES 500.00");
 await page.getByRole("button", { name: "Save fee record", exact: true }).click();
 const row = page.locator(".fee-record").filter({ hasText: name });
 await row.getByRole("button", { name: "Add payment", exact: true }).click();
 const payment = page.getByRole("region", { name: `Payment for ${name}`, exact: true });
 await payment.getByLabel("Payment category").selectOption({ label });
 await payment.getByLabel("Payment amount").fill("125");
 await payment.getByRole("button", { name: "Record payment", exact: true }).click();
 await expect(row.getByRole("cell").nth(4)).toHaveText("375.00");
 await page.getByText("Manage fee categories", { exact: true }).click();
 await page.getByRole("button", { name: `Remove ${label}`, exact: true }).click();
 await expect(charge).toHaveCount(0);
 await pdfDownload(page, row.getByRole("button", { name: "Statement PDF", exact: true }), testInfo, "custom-category-statement.pdf");
 await page.getByRole("button", { name: `Restore ${label}`, exact: true }).click();
 await expect(charge).toBeVisible();
});

test("invalid login and unauthenticated deep links never expose staff pages",async({page})=>{
 await page.goto("/admin/finance");await expect(page).toHaveURL(/\/login$/);await page.getByLabel("Username",{exact:true}).fill("unknown-browser-user");await page.getByLabel("Password",{exact:true}).fill("wrong-password");await page.getByRole("button",{name:"Login",exact:true}).click();await expect(page.getByRole("alert")).toHaveText("Invalid credentials");await expect(page.getByRole("navigation").getByRole("link",{name:"Finance"})).toHaveCount(0);
});

test("administrator calendar: add a year, reject overlapping dates, edit and reload", async ({ page }, testInfo) => {
 const year = testInfo.project.name.startsWith("mobile") ? 2034 : 2033;
 await login(page, "admin"); await page.goto("/admin/finance#reporting-period");
 await page.getByLabel("Academic year", { exact: true }).fill(String(year));
 const calendar = page.locator(".academic-calendar");
 await expect(calendar.getByRole("heading", { name: `${year} academic calendar` })).toBeVisible();
 await calendar.getByRole("button", { name: "Add calendar", exact: true }).click();
 await expect(page.getByLabel("Academic year", { exact: true })).toBeDisabled();
 for (const [index, [start, end, weeks]] of [["01-04", "04-02", "14"], ["05-03", "08-06", "13"], ["09-06", "11-12", "10"]].entries()) {
  const group = calendar.getByRole("group", { name: `Term ${index + 1}`, exact: true });
  await group.getByLabel("Opening date").fill(`${year}-${start}`); await group.getByLabel("Closing date").fill(`${year}-${end}`); await group.getByLabel("School weeks").fill(weeks);
 }
 await calendar.getByRole("group", { name: "Term 1", exact: true }).getByLabel("Holiday weeks").fill("5");
 const secondOpening = calendar.getByRole("group", { name: "Term 2", exact: true }).getByLabel("Opening date");
 await secondOpening.fill(`${year}-04-01`); await calendar.getByRole("button", { name: "Save calendar", exact: true }).click();
 await expect(calendar.getByRole("alert")).toContainText("must not overlap"); await secondOpening.fill(`${year}-05-03`);
 await navFits(page); await calendar.screenshot({ path: testInfo.outputPath("calendar-editor.png"), style: ".app-nav { visibility: hidden; }" });
 await calendar.getByRole("button", { name: "Save calendar", exact: true }).click(); await expect(calendar.getByRole("status")).toHaveText(`Academic calendar for ${year} saved.`);
 await calendar.getByRole("button", { name: "Edit calendar", exact: true }).click();
 await calendar.getByRole("group", { name: "Term 1", exact: true }).getByLabel("School weeks").fill("15");
 await calendar.getByRole("group", { name: "Term 1", exact: true }).getByLabel("Holiday weeks").fill("4");
 await calendar.getByRole("button", { name: "Save calendar", exact: true }).click(); await expect(calendar.getByRole("status")).toHaveText(`Academic calendar for ${year} saved.`);
 await page.reload(); await page.getByLabel("Academic year", { exact: true }).fill(String(year));
 await expect(calendar.getByRole("button", { name: "Edit calendar", exact: true })).toBeVisible();
 const first = calendar.getByRole("row").filter({ hasText: "Term 1" }); await expect(first.getByRole("cell").nth(2)).toHaveText("15"); await expect(first.getByRole("cell").nth(0)).toHaveText("4 Jan"); await expect(first.getByRole("cell").nth(3)).toContainText("4 weeks");
 await page.getByLabel("Academic year", { exact: true }).fill(String(year + 2)); await expect(calendar.getByRole("button", { name: "Add calendar", exact: true })).toBeVisible();
 await page.getByLabel("Academic year", { exact: true }).fill(String(year)); await expect(calendar.getByRole("button", { name: "Edit calendar", exact: true })).toBeVisible(); await navFits(page);
});

test("administrator: register by grade and manage fees separately under Finance", async ({ page, request }, testInfo) => {
 await login(page, "admin"); const token = await page.evaluate(() => localStorage.getItem("token"));
 const names = Object.fromEntries(["7", "8", "9"].map((grade) => [grade, `Grade ${grade} Browser ${testInfo.project.name}`]));
 for (const grade of ["7", "8", "9"]) {
  const headers = { Authorization: `Bearer ${token}`, "Idempotency-Key": randomUUID() };
  const learner = await request.post(`${API}/learners`, { headers, data: { name: names[grade], class_name: grade } }); expect(learner.status()).toBe(201);
  const fee = await request.post(`${API}/fees`, { headers: { ...headers, "Idempotency-Key": randomUUID() }, data: { learner_id: (await learner.json()).id, grade, academic_year: Number(YEAR), term: 3, school_required: Number(grade) * 100 } }); expect(fee.ok()).toBe(true);
 }
 const nav = page.locator(".app-nav");
 for (const grade of ["7", "8", "9"]) {
  await nav.getByRole("button", { name: "Students", exact: true }).click(); await nav.getByRole("link", { name: `Grade ${grade}`, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/students/grade-${grade}$`)); await expect(page.getByRole("heading", { name: `Grade ${grade} student registration` })).toBeVisible();
  await expect(page.getByRole("table", { name: "Learner fee records" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Set fees", exact: true })).toHaveCount(0);
  await page.getByLabel("Search grade learners", { exact: true }).fill(names[grade]);
  const roster = page.locator(".grade-learners__list"); await expect(roster.getByText(names[grade], { exact: true })).toBeVisible();
  for (const other of ["7", "8", "9"].filter((value) => value !== grade)) await expect(roster.getByText(names[other], { exact: true })).toHaveCount(0);
  const addedName = `Added Grade ${grade} ${testInfo.project.name}`;
  await page.getByLabel("Learner full name", { exact: true }).fill(addedName); await page.getByRole("button", { name: "Add learner", exact: true }).click();
  await expect(page.getByText(`${addedName} added to Grade ${grade}.`, { exact: true })).toBeVisible();
  await page.getByLabel("Search grade learners", { exact: true }).fill(addedName);
  await expect(page.locator(".grade-learners__list").getByText(addedName, { exact: true })).toBeVisible();
  await page.reload(); await page.getByLabel("Search grade learners", { exact: true }).fill(addedName);
  await expect(page.locator(".grade-learners__list").getByText(addedName, { exact: true })).toBeVisible();
  await navFits(page);
  await nav.getByRole("link", { name: "Finance", exact: true }).click();
  await page.getByRole("link", { name: `Grade ${grade} fees`, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/finance/grade-${grade}$`));
  await page.getByRole("combobox", { name: "Term", exact: true }).selectOption("3"); await page.getByLabel("Academic year", { exact: true }).fill(YEAR);
  const table = page.getByRole("table", { name: "Learner fee records" }); await expect(table.getByText(names[grade], { exact: true })).toBeVisible();
  for (const other of ["7", "8", "9"].filter((value) => value !== grade)) await expect(table.getByText(names[other], { exact: true })).toHaveCount(0);
  await expect(page.getByRole("form", { name: "Add learner" })).toHaveCount(0);
 }
 const row = page.locator(".fee-record").filter({ hasText: names["9"] });
 await row.getByRole("button", { name: "Add payment", exact: true }).click(); const panel = page.getByRole("region", { name: `Payment for ${names["9"]}`, exact: true });
 await panel.getByLabel("Payment amount", { exact: true }).fill("100"); await panel.getByRole("button", { name: "Record payment", exact: true }).click(); await expect(panel.getByRole("status")).toHaveText("Payment recorded.");
 await expect(row.getByRole("cell").nth(3)).toHaveText("100.00"); await expect(row.getByRole("cell").nth(4)).toHaveText("800.00");
 await pdfDownload(page, row.getByRole("button", { name: "Statement PDF", exact: true }), testInfo, "grade-9-statement.pdf");
 await page.getByRole("button", { name: "Close", exact: true }).click(); await page.locator(".grade-students").screenshot({ path: testInfo.outputPath("grade-students.png"), style: ".app-nav { visibility: hidden; }" });
 await row.getByRole("button", { name: "Edit charges", exact: true }).click(); await expect(page).toHaveURL(/\/admin\/finance#finance$/);
 await expect(page.getByRole("group", { name: "School", exact: true }).getByLabel("Required")).toHaveValue("900"); await expect(page.getByLabel("Grade", { exact: true })).toHaveValue("9");
 await page.reload(); await expect(page.getByLabel("Grade", { exact: true })).toHaveValue("9");
 await page.goto("/admin/students/grade-9"); await page.getByLabel("Search grade learners", { exact: true }).fill(`Added Grade 9 ${testInfo.project.name}`);
 await expect(page.locator(".grade-learners__list").getByText(`Added Grade 9 ${testInfo.project.name}`, { exact: true })).toBeVisible();
 await expect(page.getByRole("table", { name: "Learner fee records" })).toHaveCount(0);
});

test("registered learner: teacher subject marks appear unchanged in administrator Academics", async ({ page }, testInfo) => {
 const name = `Academic Grade 8 ${testInfo.project.name}`;
 await login(page, "admin"); await page.goto("/admin/students/grade-8");
 await page.getByLabel("Learner full name", { exact: true }).fill(name);
 const created = page.waitForResponse(response => response.request().method() === "POST" && response.url().endsWith("/learners"));
 await page.getByRole("button", { name: "Add learner", exact: true }).click();
 const learner = await (await created).json();
 await page.locator(".app-nav").getByRole("button", { name: "Logout" }).click();
 await expect(page.getByRole("heading", { name: "Login", exact: true })).toBeVisible();
 await login(page, "teacher"); await page.goto("/teacher/marks");
 await page.getByLabel("Search learners", { exact: true }).fill(name);
 await expect(page.getByRole("combobox", { name: "Learner", exact: true })).toBeEnabled();
 await page.getByRole("combobox", { name: "Learner", exact: true }).selectOption(learner.id);
 await page.getByLabel("Academic year", { exact: true }).fill("2038");
 await page.getByRole("combobox", { name: "Term", exact: true }).selectOption("2");
 await scores(page, 71); await page.getByLabel("Mathematics:", { exact: true }).fill("0"); await page.getByLabel("English:", { exact: true }).fill("88");
 await page.getByRole("button", { name: "Submit Marks", exact: true }).click();
 await expect(page.getByRole("status")).toHaveText("Marks saved successfully");
 await page.locator(".app-nav").getByRole("button", { name: "Logout" }).click();
 await expect(page.getByRole("heading", { name: "Login", exact: true })).toBeVisible();
 await login(page, "admin"); await page.locator(".app-nav").getByRole("link", { name: "Academics", exact: true }).click();
 await page.getByRole("button", { name: "Grade 8", exact: true }).click();
 await page.getByLabel("Academic year", { exact: true }).fill("2038"); await page.getByRole("combobox", { name: "Term", exact: true }).selectOption("2");
 const table = page.getByRole("table", { name: "Learner subject marks" }); const row = table.getByRole("row").filter({ hasText: name });
 await expect(row).toHaveCount(1); await expect(row.getByRole("cell").nth(0)).toHaveText("0"); await expect(row.getByRole("cell").nth(1)).toHaveText("88");
 await expect(table.getByRole("columnheader", { name: /total|average|rank|balance/i })).toHaveCount(0);
 await page.getByRole("combobox", { name: "Subject", exact: true }).selectOption("english"); await expect(row.getByRole("cell")).toHaveText("88");
 await page.getByRole("combobox", { name: "Subject", exact: true }).selectOption(""); await navFits(page);
 await page.locator(".academics-page").screenshot({ path: testInfo.outputPath("academics.png"), style: ".app-nav { visibility: hidden; }" });
 await page.getByRole("combobox", { name: "Term", exact: true }).selectOption("3"); await expect(page.getByText("No saved subject marks for Grade 8 in this period.")).toBeVisible();
 await page.getByRole("combobox", { name: "Term", exact: true }).selectOption("2"); await expect(row).toHaveCount(1);
 await page.getByRole("button", { name: "Grade 9", exact: true }).click(); await expect(page.getByText("No saved subject marks for Grade 9 in this period.")).toBeVisible();
});

test("a remotely revoked session expires and returns to login",async({page,request})=>{
 await page.clock.install();await login(page,"teacher");const refresh=await page.evaluate(()=>sessionStorage.getItem("school-refresh"));const revoked=await request.post(`${API}/auth/logout-refresh`,{data:{refresh_token:refresh}});expect(revoked.ok()).toBe(true);
 await page.clock.fastForward(15*60*1000);await expect(page.getByRole("heading",{name:"Login",exact:true})).toBeVisible();expect(await page.evaluate(()=>localStorage.getItem("token"))).toBeNull();await page.goto("/teacher");await expect(page).toHaveURL(/\/login$/);
});
