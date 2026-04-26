import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const port = Number(process.env.PORT || process.argv[2] || 4173);
const host = process.env.HOST || "127.0.0.1";
const rootDir = process.cwd();

const mimeTypes = new Map([
  [".css", "text/css; charset=utf-8"],
  [".csv", "text/csv; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".ico", "image/x-icon"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".png", "image/png"],
  [".svg", "image/svg+xml; charset=utf-8"],
  [".txt", "text/plain; charset=utf-8"],
]);

function resolvePath(urlPath) {
  const decoded = decodeURIComponent(urlPath.split("?")[0]);
  const normalized = path.normalize(decoded).replace(/^(\.\.[\\/])+/, "");
  const relative = normalized === path.sep ? "index.html" : normalized.replace(/^[/\\]/, "");
  return path.join(rootDir, relative || "index.html");
}

async function fileExists(filePath) {
  try {
    const info = await stat(filePath);
    return info.isFile();
  } catch {
    return false;
  }
}

const server = createServer(async (req, res) => {
  try {
    let filePath = resolvePath(req.url || "/");
    if (!(await fileExists(filePath))) {
      filePath = path.join(rootDir, "index.html");
    }

    const data = await readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const mimeType = mimeTypes.get(ext) || "application/octet-stream";

    res.writeHead(200, {
      "Content-Type": mimeType,
      "Cache-Control": "no-store",
    });
    res.end(data);
  } catch (error) {
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(`Local server error: ${error.message}`);
  }
});

server.listen(port, host, () => {
  console.log(`Local server running at http://${host}:${port}`);
});

server.on("error", (error) => {
  console.error(`Server failed: ${error.message}`);
  process.exit(1);
});
