// Saved jobs: the ids of the jobs a student saved, kept in a JSON file.
import { readFile, writeFile } from "node:fs/promises";
import { findJob } from "./jobs.js";

/** The saved jobs, in the order they were saved. Ids whose job is no longer listed are skipped. */
export function savedJobs(jobs, ids) {
  return ids.map((id) => findJob(jobs, id)).filter((job) => job !== null);
}

/**
 * Saved job ids, kept in the JSON file at `path`. The file is made on the first save.
 *
 * Calls run one at a time. A change reads the file, changes the list and writes it
 * back: if two changes overlapped, both could read the old list, and the second
 * write would drop the first one's job.
 */
export function createSavedStore(path) {
  let queue = Promise.resolve();

  function oneAtATime(task) {
    const result = queue.then(() => task());
    queue = result.catch(() => {}); // A call that fails must not block the calls after it.
    return result;
  }

  async function read() {
    try {
      return JSON.parse(await readFile(path, "utf8"));
    } catch (err) {
      if (err.code === "ENOENT") return []; // Nothing saved yet.
      throw err;
    }
  }

  async function write(ids) {
    await writeFile(path, `${JSON.stringify(ids, null, 2)}\n`);
  }

  return {
    /** The saved job ids, oldest first. */
    list: () => oneAtATime(read),

    /** Saves a job id. Resolves to true if it is new, false if it was already saved. */
    add: (id) =>
      oneAtATime(async () => {
        const ids = await read();
        if (ids.includes(id)) return false;
        await write([...ids, id]);
        return true;
      }),

    /** Removes a job id. Resolves to true if it was saved, false if it was not. */
    remove: (id) =>
      oneAtATime(async () => {
        const ids = await read();
        if (!ids.includes(id)) return false;
        await write(ids.filter((savedId) => savedId !== id));
        return true;
      }),
  };
}
