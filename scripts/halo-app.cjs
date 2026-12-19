const { spawn } = require("node:child_process");
const path = require("node:path");
const targets = require("../halo-apps.json");
const [id, task] = process.argv.slice(2);
const tasks = ["web", "build", "serve", "mobile", "export"];
if (!Object.hasOwn(targets, id) || !tasks.includes(task)) {
  console.error("Usage: npm run halo -- <customer|salon|platform> <web|build|serve|mobile|export>");
  process.exit(1);
}
const target = targets[id];
const native = task === "mobile" || task === "export";
const env = { ...process.env, EXPO_PUBLIC_HALO_APP: id, NEXT_PUBLIC_HALO_APP: id };
const webPort = String(process.env.PORT || target.webPort);
const args = {
  web: ["next", "dev", "-p", webPort],
  build: ["next", "build"],
  serve: ["next", "start", "-p", webPort],
  mobile: ["expo", "start", "--go", "--lan", "--port", String(target.expoPort)],
  export: ["expo", "export", "--platform", "all", "--output-dir", "dist/" + id],
};
const cwd = path.resolve(__dirname, "..", native ? "mobile" : "frontend");
const [bin, ...flags] = args[task];
const cli = require.resolve(bin === "expo" ? "expo/bin/cli" : "next/dist/bin/next", { paths: [cwd] });
console.log(target.name, task);
const child = spawn(process.execPath, [cli, ...flags], { cwd, env, stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.once("exit", code => { process.exitCode = code ?? 1; });
