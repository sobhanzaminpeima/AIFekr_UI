// Local browser QA: UI v2 on :3081, reading the local QA backend.
const { spawn } = require("child_process");
const path = require("path");
const env = { ...process.env, UI_MAIN_ORIGIN: "http://localhost:3080", NODE_ENV: "development" };
const next = path.resolve(__dirname, "node_modules/next/dist/bin/next");
spawn(process.execPath, [next, "dev", "--webpack", "--port", "3081"], { cwd: __dirname, env, stdio: "inherit" });
