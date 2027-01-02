// Starts everything the end-to-end tests need: a fresh database built from the
// migrations, PostgREST (the API Supabase puts in front of Postgres), and the
// production build of the app. Nothing here can reach the real project or the
// real AI: every address points back to this machine.
import { spawn } from "node:child_process";
import http from "node:http";
import path from "node:path";
import { databaseUrl, resetDatabase } from "./database.mjs";
import { replyAsAi } from "./fake-ai.mjs";

const root = path.join(import.meta.dirname, "..");
const APP_PORT = 3210;
const GATEWAY_PORT = 3211;
const POSTGREST_PORT = 3212;
const gatewayUrl = `http://127.0.0.1:${GATEWAY_PORT}`;

const appEnv = {
  ...process.env,
  NODE_ENV: "production",
  E2E_FAKE_AUTH: "1",
  NEXT_PUBLIC_SUPABASE_URL: gatewayUrl,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "e2e",
  SUPABASE_SERVICE_ROLE_KEY: "e2e",
  CLAUDE_API_KEY: "e2e",
  ANTHROPIC_API_KEY: "e2e",
  ANTHROPIC_BASE_URL: gatewayUrl,
  NEXT_TELEMETRY_DISABLED: "1",
};

/** Supabase's /rest/v1 path and the stand-in AI. Anything else gets a 401. */
function startGateway() {
  const server = http.createServer((req, res) => {
    if (!req.url?.startsWith("/rest/v1")) {
      const chunks = [];
      req.on("data", (chunk) => chunks.push(chunk));
      req.on("end", () => {
        if (req.url?.startsWith("/v1/messages") && replyAsAi(Buffer.concat(chunks).toString(), res)) return;
        res.writeHead(401, { "content-type": "application/json" }).end('{"error":"not available in tests"}');
      });
      return;
    }
    const headers = { ...req.headers };
    delete headers.authorization;
    delete headers.host;
    const upstream = http.request(
      { host: "127.0.0.1", port: POSTGREST_PORT, method: req.method, path: req.url.slice("/rest/v1".length), headers },
      (reply) => {
        res.writeHead(reply.statusCode ?? 502, reply.headers);
        reply.pipe(res);
      },
    );
    upstream.on("error", () => res.writeHead(502).end());
    req.pipe(upstream);
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(GATEWAY_PORT, "127.0.0.1", () => resolve(server));
  });
}

function start(command, args, env) {
  const child = spawn(command, args, { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) {
    stream.on("data", (chunk) => { output = (output + chunk).slice(-8000); });
  }
  child.on("error", (error) => { output += error.message; });
  return { child, output: () => output };
}

async function waitFor(url, proc, name) {
  for (let i = 0; i < 150; i++) {
    if (proc.child.exitCode !== null || proc.child.pid === undefined) break;
    const ok = await fetch(url).then((r) => r.ok, () => false);
    if (ok) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`${name} did not start:\n${proc.output()}`);
}

export default async function setup() {
  const running = [];
  let gateway;
  const stop = () => {
    for (const { child } of running) child.kill("SIGKILL"); // `next start` can wait on open connections forever
    gateway?.close();
  };
  process.once("exit", stop);
  try {
    for (const port of [APP_PORT, POSTGREST_PORT]) {
      await new Promise((resolve, reject) => {
        const probe = http.createServer().once("error", () =>
          reject(new Error(`Port ${port} is in use, probably by an earlier test run. Stop that process first.`)));
        probe.listen(port, () => probe.close(resolve));
      });
    }
    const nextBin = path.join(root, "node_modules/next/dist/bin/next");
    const build = start(process.execPath, [nextBin, "build"], appEnv);
    running.push(build);
    await Promise.all([
      resetDatabase(),
      new Promise((resolve, reject) =>
        build.child.on("exit", (code) =>
          code === 0 ? resolve() : reject(new Error(`Build failed:\n${build.output()}`)))),
    ]);

    gateway = await startGateway();
    const postgrest = start(process.env.POSTGREST_BIN ?? "postgrest", [], {
      ...process.env,
      PGRST_DB_URI: databaseUrl(),
      PGRST_DB_SCHEMAS: "public",
      PGRST_DB_ANON_ROLE: "service_role",
      PGRST_SERVER_HOST: "127.0.0.1",
      PGRST_SERVER_PORT: String(POSTGREST_PORT),
    });
    running.push(postgrest);
    await waitFor(`http://127.0.0.1:${POSTGREST_PORT}/users?limit=1`, postgrest, "PostgREST");

    const app = start(process.execPath, [nextBin, "start", "-p", String(APP_PORT)], appEnv);
    running.push(app);
    await waitFor(`http://127.0.0.1:${APP_PORT}/sign-in`, app, "The app");
  } catch (error) {
    stop();
    throw error;
  }
  return stop;
}
