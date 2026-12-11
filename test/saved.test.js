import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadJobs } from "../lib/jobs.js";
import { createSavedStore, savedJobs } from "../lib/saved.js";

/** A path for a saved-jobs file in a new temporary folder, deleted after the test. */
async function tempFile(t) {
  const dir = await mkdtemp(join(tmpdir(), "saved-jobs-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return join(dir, "saved.json");
}

test("the store starts empty when there is no file yet", async (t) => {
  const store = createSavedStore(await tempFile(t));
  assert.deepEqual(await store.list(), []);
});

test("add keeps ids in the order they were saved, once each", async (t) => {
  const store = createSavedStore(await tempFile(t));
  assert.equal(await store.add("j3"), true);
  assert.equal(await store.add("j1"), true);
  assert.equal(await store.add("j3"), false);
  assert.deepEqual(await store.list(), ["j3", "j1"]);
});

test("remove takes an id out, and says when it was not saved", async (t) => {
  const store = createSavedStore(await tempFile(t));
  await store.add("j1");
  await store.add("j2");
  assert.equal(await store.remove("j1"), true);
  assert.equal(await store.remove("j1"), false);
  assert.deepEqual(await store.list(), ["j2"]);
});

test("ids are kept in the file, so a new store sees them", async (t) => {
  const file = await tempFile(t);
  await createSavedStore(file).add("j2");
  assert.deepEqual(JSON.parse(await readFile(file, "utf8")), ["j2"]);
  assert.deepEqual(await createSavedStore(file).list(), ["j2"]);
});

test("changes made at the same time are all kept", async (t) => {
  const store = createSavedStore(await tempFile(t));
  const ids = ["j1", "j2", "j3", "j4", "j5", "j6", "j7", "j8"];
  await Promise.all(ids.map((id) => store.add(id)));
  assert.deepEqual(await store.list(), ids);
});

test("a call that fails does not block the calls after it", async (t) => {
  const file = await tempFile(t);
  const store = createSavedStore(file);
  await writeFile(file, "not json");
  await assert.rejects(store.list(), SyntaxError);
  await writeFile(file, "[]");
  assert.equal(await store.add("j1"), true);
});

test("savedJobs gives the jobs in saved order and skips ids that are not listed", async () => {
  const jobs = await loadJobs();
  assert.deepEqual(savedJobs(jobs, ["j4", "gone", "j1"]).map((j) => j.id), ["j4", "j1"]);
  assert.deepEqual(savedJobs(jobs, []), []);
});
