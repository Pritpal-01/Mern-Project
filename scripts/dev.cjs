const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");
const concurrently = require("concurrently");

const root = path.resolve(__dirname, "..");

function readServerSetting(name) {
  try {
    const lines = fs.readFileSync(path.join(root, "server", ".env"), "utf8").split(/\r?\n/);
    const line = lines.find((entry) => new RegExp(`^\\s*${name}\\s*=`).test(entry));
    if (!line) return "";
    const value = line.slice(line.indexOf("=") + 1).trim();
    return value.replace(/^(['"])(.*)\1$/, "$2");
  } catch (error) {
    if (error.code === "ENOENT") return "";
    throw error;
  }
}

function request(port, route) {
  return new Promise((resolve) => {
    const req = http.get({ hostname: "localhost", port, path: route, timeout: 800 }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => { body += chunk; });
      res.on("end", () => resolve({ status: res.statusCode, body }));
    });
    req.on("timeout", () => req.destroy());
    req.on("error", () => resolve(null));
  });
}

async function findRunningApi(port) {
  const response = await request(port, "/api/health");
  if (!response || response.status !== 200) return false;
  try {
    return JSON.parse(response.body).status === "ok";
  } catch {
    return false;
  }
}

async function findRunningClient(startPort) {
  for (let port = startPort; port < startPort + 12; port += 1) {
    const response = await request(port, "/");
    if (response?.status === 200 && response.body.includes("<title>Morrow Studio</title>") && response.body.includes("/@vite/client")) {
      return port;
    }
  }
  return 0;
}

function isPortAvailable(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.listen(port, "localhost", () => server.close(() => resolve(true)));
  });
}

async function main() {
  const apiPort = Number(process.env.PORT || readServerSetting("PORT") || 5000);
  const configuredOrigin = process.env.CLIENT_ORIGIN || readServerSetting("CLIENT_ORIGIN") || "http://localhost:5173";
  const configuredClientPort = Number(process.env.VITE_DEV_PORT || new URL(configuredOrigin).port || 5173);
  const apiRunning = await findRunningApi(apiPort);
  const clientPort = await findRunningClient(configuredClientPort);

  if (apiRunning && clientPort) {
    console.log(`Morrow Studio is already running at http://localhost:${clientPort} (API: ${apiPort}).`);
    console.log("Use the existing dev terminal; stop it there before starting another copy.");
    return;
  }

  if (!apiRunning && !(await isPortAvailable(apiPort))) {
    throw new Error(`Port ${apiPort} is occupied, but it is not responding as Morrow's API. Stop the process using that port, then run npm run dev again.`);
  }

  const commands = [];
  if (!clientPort) {
    commands.push({
      command: "npm run dev -w client",
      name: "client",
      prefixColor: "cyan",
      env: { ...process.env, VITE_API_PROXY_TARGET: `http://localhost:${apiPort}` }
    });
  }
  if (!apiRunning) {
    commands.push({
      command: "npm run dev -w server",
      name: "server",
      prefixColor: "magenta",
      env: { ...process.env, PORT: String(apiPort) }
    });
  }
  if (!commands.length) return;

  const result = concurrently(commands, {
    cwd: root,
    prefix: "name",
    killOthersOn: ["failure"]
  });
  result.result.then((events) => {
    process.exitCode = events.some((event) => !event.killed && event.exitCode !== 0) ? 1 : 0;
  }).catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
