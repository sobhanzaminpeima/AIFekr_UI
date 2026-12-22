// Local browser QA: built UI v2 on :3081 (production mode), reading the local QA backend.
const { spawn } = require("child_process");
const path = require("path");
const env = { ...process.env, UI_MAIN_ORIGIN: "http://127.0.0.1:3080", UI_V2_ASSET_PREFIX: "/_v2", NEXT_DIST_DIR: ".next-qa-b", NODE_ENV: "production", AIFEKR_COMMAND_CENTER: "all" };
const next = path.resolve(__dirname, "node_modules/next/dist/bin/next");
spawn(process.execPath, [next, "start", "--port", "3081"], { cwd: __dirname, env, stdio: "inherit" });
