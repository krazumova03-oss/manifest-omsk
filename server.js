const http = require("http");
const fs = require("fs");
const path = require("path");
const { randomUUID } = require("crypto");

const root = __dirname;
const publicDir = path.join(root, "public");
const dataDir = path.join(root, "data");
const csvPath = path.join(dataDir, "signatures.csv");
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || "127.0.0.1";

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

fs.mkdirSync(dataDir, { recursive: true });
if (!fs.existsSync(csvPath)) {
  fs.writeFileSync(
    csvPath,
    "\uFEFFid,created_at,full_name,phone,company,city,consent,ip,user_agent\n",
    "utf8",
  );
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(payload));
}

function csvEscape(value) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

function normalizePhone(phone) {
  return String(phone || "")
    .replace(/[^\d+]/g, "")
    .replace(/^8/, "+7");
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1024 * 64) {
        reject(new Error("Payload too large"));
        req.destroy();
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const cleanPath = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
  const filePath = path.normalize(path.join(publicDir, cleanPath));

  if (!filePath.startsWith(publicDir)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": mimeTypes[ext] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === "POST" && req.url === "/api/signatures") {
    try {
      const payload = JSON.parse(await readBody(req));
      const fullName = String(payload.fullName || "").trim().replace(/\s+/g, " ");
      const phone = normalizePhone(payload.phone);
      const company = String(payload.company || "").trim().replace(/\s+/g, " ");
      const city = String(payload.city || "").trim().replace(/\s+/g, " ");
      const consent = Boolean(payload.consent);

      if (fullName.length < 5 || !/^[А-ЯЁA-Z][А-ЯЁA-Zа-яёa-z .'-]+$/u.test(fullName)) {
        sendJson(res, 422, { ok: false, message: "Укажите ФИО полностью." });
        return;
      }

      if (!/^\+?\d{10,15}$/.test(phone)) {
        sendJson(res, 422, { ok: false, message: "Укажите корректный номер телефона." });
        return;
      }

      if (!consent) {
        sendJson(res, 422, { ok: false, message: "Нужно согласие на обработку данных." });
        return;
      }

      const row = [
        randomUUID(),
        new Date().toISOString(),
        fullName,
        phone,
        company,
        city || "Омская область",
        "yes",
        req.socket.remoteAddress || "",
        req.headers["user-agent"] || "",
      ]
        .map(csvEscape)
        .join(",");

      fs.appendFileSync(csvPath, `${row}\n`, "utf8");
      sendJson(res, 200, { ok: true, message: "Спасибо. Ваша подпись добавлена." });
    } catch (error) {
      sendJson(res, 400, { ok: false, message: "Не удалось обработать форму." });
    }
    return;
  }

  if (req.method === "GET" && req.url === "/api/signatures/count") {
    const lines = fs.readFileSync(csvPath, "utf8").trim().split(/\r?\n/);
    sendJson(res, 200, { ok: true, count: Math.max(0, lines.length - 1) });
    return;
  }

  if (req.method === "GET") {
    serveStatic(req, res);
    return;
  }

  res.writeHead(405);
  res.end("Method not allowed");
});

server.listen(port, host, () => {
  console.log(`Manifest landing is running: http://${host}:${port}`);
  console.log(`Signatures table: ${csvPath}`);
});
