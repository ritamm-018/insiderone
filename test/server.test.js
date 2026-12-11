import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server.js";

/** A path for a saved-jobs file in a new temporary folder, deleted after the test. */
async function tempFile(t) {
  const dir = await mkdtemp(join(tmpdir(), "job-board-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return join(dir, "saved.json");
}

/**
 * Starts the app on a free port, keeping saved jobs in `savedFile`. Returns
 * `request(method, path, body)`, which resolves to { status, body }, and `stop()`.
 * A string body is sent as it is; anything else is sent as JSON.
 */
async function startApp(t, savedFile) {
  const server = createApp({ savedFile });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  async function request(method, path, body) {
    const init = { method };
    if (body !== undefined) {
      init.headers = { "content-type": "application/json" };
      init.body = typeof body === "string" ? body : JSON.stringify(body);
    }
    const res = await fetch(base + path, init);
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  }

  function stop() {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  }

  t.after(stop);
  return { request, stop };
}

/** The ids of the saved jobs, as GET /api/saved lists them. */
async function savedIds(request) {
  const { status, body } = await request("GET", "/api/saved");
  assert.equal(status, 200);
  return body.map((job) => job.id);
}

test("GET /api/saved starts as an empty list", async (t) => {
  const { request } = await startApp(t, await tempFile(t));
  assert.deepEqual(await request("GET", "/api/saved"), { status: 200, body: [] });
});

test("POST /api/saved saves a job and replies with it", async (t) => {
  const { request } = await startApp(t, await tempFile(t));
  const reply = await request("POST", "/api/saved", { jobId: "j2" });
  assert.equal(reply.status, 201);
  assert.deepEqual(reply.body, {
    id: "j2",
    title: "Frontend Developer Intern",
    company: "Kite Learning",
    location: "Pune",
    stipend: 15000,
  });
  assert.deepEqual(await request("GET", "/api/saved"), { status: 200, body: [reply.body] });
});

test("GET /api/saved lists the jobs in the order they were saved", async (t) => {
  const { request } = await startApp(t, await tempFile(t));
  for (const jobId of ["j5", "j1", "j3"]) await request("POST", "/api/saved", { jobId });
  assert.deepEqual(await savedIds(request), ["j5", "j1", "j3"]);
});

test("saving the same job twice keeps one copy", async (t) => {
  const { request } = await startApp(t, await tempFile(t));
  assert.equal((await request("POST", "/api/saved", { jobId: "j2" })).status, 201);
  const again = await request("POST", "/api/saved", { jobId: "j2" });
  assert.equal(again.status, 200);
  assert.equal(again.body.id, "j2");
  assert.deepEqual(await savedIds(request), ["j2"]);
});

test("saving an unknown job id gets a clear 404, and the server keeps working", async (t) => {
  const { request } = await startApp(t, await tempFile(t));
  assert.deepEqual(await request("POST", "/api/saved", { jobId: "nope" }), {
    status: 404,
    body: { error: 'No job with id "nope"' },
  });
  assert.deepEqual(await request("GET", "/api/saved"), { status: 200, body: [] });
});

test("a body without a job id gets a 400 that says what to send", async (t) => {
  const { request } = await startApp(t, await tempFile(t));
  for (const body of ["not json", "", "null", "[]", "{}", '{"jobId": 2}', '{"jobId": ""}']) {
    assert.deepEqual(
      await request("POST", "/api/saved", body),
      { status: 400, body: { error: 'Send a JSON body like {"jobId": "j1"}' } },
      `body: ${body}`,
    );
  }
  assert.deepEqual(await savedIds(request), []);
});

test("DELETE /api/saved/:jobId removes just that job", async (t) => {
  const { request } = await startApp(t, await tempFile(t));
  await request("POST", "/api/saved", { jobId: "j1" });
  await request("POST", "/api/saved", { jobId: "j4" });
  assert.deepEqual(await request("DELETE", "/api/saved/j1"), { status: 204, body: null });
  assert.deepEqual(await savedIds(request), ["j4"]);
});

test("removing a job that is not saved gets a clear 404", async (t) => {
  const { request } = await startApp(t, await tempFile(t));
  assert.deepEqual(await request("DELETE", "/api/saved/j1"), {
    status: 404,
    body: { error: 'No saved job with id "j1"' },
  });
  assert.deepEqual(await request("DELETE", "/api/saved/nope"), {
    status: 404,
    body: { error: 'No saved job with id "nope"' },
  });
});

test("the job id in a DELETE path is URL-decoded, and broken encoding is a 404", async (t) => {
  const { request } = await startApp(t, await tempFile(t));
  await request("POST", "/api/saved", { jobId: "j1" });
  assert.equal((await request("DELETE", "/api/saved/%6A1")).status, 204); // %6A is "j".
  assert.equal((await request("DELETE", "/api/saved/%E0%A4%A")).status, 404);
});

test("saved jobs are still there after the server restarts", async (t) => {
  const file = await tempFile(t);
  const first = await startApp(t, file);
  await first.request("POST", "/api/saved", { jobId: "j3" });
  await first.stop();

  const second = await startApp(t, file);
  assert.deepEqual(await savedIds(second.request), ["j3"]);
});

test("jobs saved at the same moment are all kept", async (t) => {
  const { request } = await startApp(t, await tempFile(t));
  const ids = ["j1", "j2", "j3", "j4", "j5", "j6", "j7", "j8"];
  const replies = await Promise.all(ids.map((jobId) => request("POST", "/api/saved", { jobId })));
  assert.deepEqual(
    replies.map((reply) => reply.status),
    ids.map(() => 201),
  );
  assert.deepEqual((await savedIds(request)).sort(), ids);
});
