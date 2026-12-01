import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer, request } from "node:http";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const root = fileURLToPath(new URL("../", import.meta.url));
const settings = fileURLToPath(new URL("../backend/.env.sandbox", import.meta.url));
const knownHosts = fileURLToPath(new URL("../backend/.env.sandbox-known-hosts", import.meta.url));
const callbackPath = /^\/api\/billing\/callback\/(success|fail|cancel|ipn)$/;
const maximumCallbackBytes = 16 * 1024;
const children = [];
let stopping = false;

function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.pid && child.exitCode === null && child.signalCode === null) {
      try {
        process.kill(-child.pid, "SIGTERM");
      } catch (error) {
        if (error.code !== "ESRCH") console.error(error.message);
      }
    }
  }
  relay.close();
  relay.closeAllConnections();
  process.exitCode = code;
}

function start(command, args, options = {}) {
  const child = spawn(command, args, { cwd: root, detached: true, ...options });
  children.push(child);
  child.on("error", (error) => {
    console.error(`${command}: ${error.message}`);
    stop(1);
  });
  child.on("exit", (code, signal) => {
    if (!stopping) console.error(`${command} stopped (${signal ?? code}).`);
    stop(code ?? 1);
  });
  return child;
}

// The public tunnel can reach provider callbacks only. The app and database stay on loopback.
const relay = createServer((incoming, response) => {
  const url = new URL(incoming.url, "http://localhost");
  if (incoming.method === "GET" && url.pathname === "/healthz") {
    response.writeHead(204).end();
    return;
  }
  if (incoming.method !== "POST" || !callbackPath.test(url.pathname)) {
    response.writeHead(404).end();
    return;
  }
  const type = incoming.headers["content-type"] ?? "";
  if (!/^application\/x-www-form-urlencoded(?:;|$)/i.test(type)) {
    response.writeHead(415).end();
    return;
  }
  const chunks = [];
  let bytes = 0;
  incoming.on("data", (chunk) => {
    bytes += chunk.length;
    if (bytes <= maximumCallbackBytes) chunks.push(chunk);
    else if (!response.headersSent) response.writeHead(413).end();
  });
  incoming.on("end", () => {
    if (bytes > maximumCallbackBytes) return;
    const upstream = request({
      hostname: "127.0.0.1",
      port: process.env.PORT || 8080,
      path: url.pathname + url.search,
      method: "POST",
      headers: {
        "Content-Type": type,
        "Content-Length": bytes,
        ...(incoming.headers.origin ? { Origin: incoming.headers.origin } : {}),
      },
    }, (result) => {
      response.writeHead(result.statusCode, result.headers);
      result.pipe(response);
    });
    upstream.setTimeout(40_000, () => upstream.destroy());
    upstream.on("error", () => {
      if (!response.headersSent) response.writeHead(502).end();
      else response.destroy();
    });
    upstream.end(Buffer.concat(chunks));
  });
});
relay.requestTimeout = 15_000;
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));

async function main() {
  if (existsSync(settings)) process.loadEnvFile(settings);
  if (!process.env.SSLCOMMERZ_STORE_ID?.trim() || !process.env.SSLCOMMERZ_STORE_PASSWORD?.trim()) {
    throw new Error("Set the sandbox store ID and password in backend/.env.sandbox.");
  }
  const database = process.env.DATABASE_URL || "jdbc:postgresql://localhost:5433/spice";
  if (!/^jdbc:postgresql:\/\/(?:localhost|127\.0\.0\.1):\d+\/[A-Za-z0-9_-]+$/.test(database)) {
    throw new Error("The local sandbox launcher requires a loopback PostgreSQL database.");
  }

  await new Promise((resolve, reject) => {
    relay.once("error", reject);
    relay.listen(0, "127.0.0.1", resolve);
  });
  let callbackOrigin;
  let tunnelOutput = "";
  const tunnelEnv = { ...process.env };
  delete tunnelEnv.SSLCOMMERZ_STORE_ID;
  delete tunnelEnv.SSLCOMMERZ_STORE_PASSWORD;
  delete tunnelEnv.AI_API_KEY;
  delete tunnelEnv.GEMINI_API_KEY;
  const relayPort = relay.address().port;
  const useSsh = process.env.SPICE_SANDBOX_TUNNEL === "ssh";
  const [command, args, originPattern] = useSsh
    ? ["ssh", [
        "-F", "/dev/null", "-T", "-o", "BatchMode=yes",
        "-o", "StrictHostKeyChecking=yes", "-o", `UserKnownHostsFile=${knownHosts}`,
        "-o", "IdentityAgent=none", "-o", "IdentityFile=none",
        "-o", "ExitOnForwardFailure=yes", "-o", "ServerAliveInterval=30",
        "-R", `80:127.0.0.1:${relayPort}`, "nokey@localhost.run",
      ], /https:\/\/[a-z0-9-]+(?:\.app)?\.lhr\.life/]
    : ["cloudflared", [
        "tunnel", "--no-autoupdate", "--protocol", "http2",
        "--url", `http://127.0.0.1:${relayPort}`,
      ], /https:\/\/[a-z0-9-]+\.trycloudflare\.com/];
  const tunnel = start(command, args, { stdio: ["ignore", "pipe", "pipe"], env: tunnelEnv });
  function readTunnelOutput(chunk) {
    const output = tunnelOutput + chunk;
    callbackOrigin ??= output.match(originPattern)?.[0];
    tunnelOutput = output.slice(-4096);
  }
  tunnel.stdout.setEncoding("utf8").on("data", readTunnelOutput);
  tunnel.stderr.setEncoding("utf8").on("data", readTunnelOutput);
  tunnel.on("close", (code) => {
    if (code && !callbackOrigin) console.error(tunnelOutput.trim());
  });

  for (let attempt = 0; attempt < 30 && !stopping; attempt++) {
    if (callbackOrigin) {
      const response = await fetch(callbackOrigin + "/healthz", {
        signal: AbortSignal.timeout(2000),
      }).catch(() => undefined);
      if (response?.status === 204) {
        console.log("SSLCOMMERZ sandbox callbacks are ready. Starting the local backend.");
        start("mvn", ["-f", "backend/pom.xml", "spring-boot:run"], {
          stdio: "inherit",
          env: {
            ...process.env,
            DATABASE_URL: database,
            SERVER_ADDRESS: "127.0.0.1",
            SSLCOMMERZ_CALLBACK_BASE: callbackOrigin,
          },
        });
        return;
      }
    }
    await delay(1000);
  }
  if (!stopping) throw new Error("Could not connect the SSLCOMMERZ callback tunnel.");
}

main().catch((error) => {
  console.error(error.message);
  stop(1);
});
