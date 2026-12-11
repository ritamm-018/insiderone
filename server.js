// A small job board: a JSON API and one page. Run with `npm start`.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { findJob, loadJobs, searchJobs } from "./lib/jobs.js";
import { createSavedStore, savedJobs } from "./lib/saved.js";

const PORT = Number(process.env.PORT ?? 3000);

function sendJson(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

/** The request body parsed as JSON, or undefined if it is not valid JSON. */
async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return undefined;
  }
}

/** The job id in a `/api/saved/:jobId` path, or null if the path is not one. */
function jobIdFromSavedPath(pathname) {
  const match = /^\/api\/saved\/([^/]+)$/.exec(pathname);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null; // Broken %-encoding cannot name a job.
  }
}

/** Saved jobs are kept in `savedFile`. Tests pass a file of their own. */
export function createApp({ savedFile = new URL("./saved.json", import.meta.url) } = {}) {
  const saved = createSavedStore(savedFile);

  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      if (req.method === "GET" && url.pathname === "/api/jobs") {
        const jobs = await loadJobs();
        return sendJson(res, 200, searchJobs(jobs, url.searchParams.get("q")));
      }
      if (req.method === "GET" && url.pathname === "/api/saved") {
        const [jobs, ids] = await Promise.all([loadJobs(), saved.list()]);
        return sendJson(res, 200, savedJobs(jobs, ids));
      }
      if (req.method === "POST" && url.pathname === "/api/saved") {
        const jobId = (await readJson(req))?.jobId;
        if (typeof jobId !== "string" || jobId === "") {
          return sendJson(res, 400, { error: 'Send a JSON body like {"jobId": "j1"}' });
        }
        const job = findJob(await loadJobs(), jobId);
        if (!job) return sendJson(res, 404, { error: `No job with id "${jobId}"` });
        const isNew = await saved.add(jobId);
        return sendJson(res, isNew ? 201 : 200, job);
      }
      const idInPath = jobIdFromSavedPath(url.pathname);
      if (req.method === "DELETE" && idInPath !== null) {
        const removed = await saved.remove(idInPath);
        if (!removed) return sendJson(res, 404, { error: `No saved job with id "${idInPath}"` });
        res.writeHead(204);
        return res.end();
      }
      if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/app.js")) {
        const file = url.pathname === "/" ? "index.html" : "app.js";
        const type = file.endsWith(".html") ? "text/html" : "text/javascript";
        const body = await readFile(new URL(`./public/${file}`, import.meta.url));
        res.writeHead(200, { "content-type": `${type}; charset=utf-8` });
        return res.end(body);
      }
      sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      console.error(err);
      sendJson(res, 500, { error: "Something went wrong" });
    }
  });
}

// Started directly (npm start), not imported by a test.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createApp().listen(PORT, () => console.log(`Job board on http://localhost:${PORT}`));
}
