import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";
import path from "node:path";
const defaultChannel=process.platform==="win32" && existsSync("C:/Program Files/Google/Chrome/Application/chrome.exe") ? "chrome" : "chromium";
const backend=path.resolve(import.meta.dirname,"../student_reports_backend");
const python=process.env.E2E_PYTHON || path.join(backend,process.platform==="win32"?".venv/Scripts/python.exe":".venv/bin/python");
if (!existsSync(python)) throw new Error("Create the sibling backend .venv or set E2E_PYTHON to its Python interpreter.");
export default defineConfig({
 testDir:"./e2e", fullyParallel:false, workers:1, forbidOnly:!!process.env.CI,
 retries:0, timeout:60000, expect:{timeout:10000}, globalTimeout:10*60*1000,
 reporter:[["list"],["html",{open:"never"}]], outputDir:"test-results",
 use:{channel:process.env.E2E_BROWSER_CHANNEL || defaultChannel,baseURL:"http://127.0.0.1:4173",trace:"retain-on-failure",screenshot:"only-on-failure",acceptDownloads:true},
 projects:[{name:"desktop-chromium",use:{...devices["Desktop Chrome"]}},{name:"mobile-chromium",use:{...devices["Pixel 7"]}}],
 webServer:[
  {command:`"${python}" tests/serve_browser_fixture.py`,cwd:backend,url:"http://127.0.0.1:8767/ready",reuseExistingServer:false,timeout:120000,
   env:{BROWSER_FIXTURE_PORT:"8767",BROWSER_FIXTURE_ORIGINS:"http://127.0.0.1:4173"}},
  {command:"npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort",url:"http://127.0.0.1:4173",reuseExistingServer:false,timeout:120000,
   env:{VITE_API_URL:"http://127.0.0.1:8767"}}
 ]
});
