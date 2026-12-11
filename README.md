# Job board starter

A small job board for an insiderOne work sample. It is made up: the jobs and
companies are not real.

## Run it

You need Node 20 or newer. There are no packages to install.

```
npm start      # then open http://localhost:3000
npm test       # runs the tests in test/
```

## What is here

- `server.js`: the web server. `GET /api/jobs?q=` lists jobs, `/api/saved` saves them, `GET /` serves the page.
- `lib/jobs.js`: reading and searching the jobs. Pure functions.
- `lib/saved.js`: the saved jobs, kept as a list of job ids in `saved.json`.
- `jobs.json`: the jobs.
- `public/`: the page and its script.
- `test/`: tests, using Node's built-in test runner.

## Your task

See the work sample brief on insiderOne: add saved jobs (save, list, remove),
with tests, and add a short section to this README about what you built.

## Saved jobs

### What I built

- Every job has a **Save** button. Once the job is saved, the button reads **Saved**.
- Under the jobs, a **Saved jobs** list shows the saved jobs in the order they were saved, each with a **Remove** button. The search does not filter it.
- Saved jobs are kept in `saved.json` on the server, so they stay saved after a reload or a restart. The file is made on the first save. It holds only job ids, so the details always come from `jobs.json`.
- A short message at the bottom of the page confirms each save and remove, and shows errors, such as the server not answering.

The API. Errors come back as `{ "error": "..." }`, like the rest of the API.

- `GET /api/saved`: `200` and the saved jobs, oldest first.
- `POST /api/saved` with `{ "jobId": "j2" }`: `201` and the job. `200` if it was already saved (still one copy). `400` if the body has no `jobId`. `404` if no job has that id.
- `DELETE /api/saved/j2`: `204`. `404` if that job is not saved.

### Run it and the tests

`npm start`, then open http://localhost:3000. `npm test` runs the starter's tests and the new ones:

- `test/saved.test.js`: the store in `lib/saved.js`.
- `test/server.test.js`: the three endpoints over HTTP, including duplicates, unknown ids, bad bodies, a restart and eight saves at once.

Each test uses its own temporary file, so the tests never touch `saved.json`.

### One decision: saves and removes run one at a time

Node handles requests side by side. A save reads `saved.json`, adds an id and
writes the file back, so two saves that overlap can both read the same old list,
and the second write drops the first one's job. Without a guard, saving all eight
jobs at once kept only one or two of them, and some requests failed with a 500
because they read the file while another request was writing it.

So `createSavedStore` in `lib/saved.js` runs its calls one after another, on a
chain of promises: a few lines, no package, no database. The tests "changes made
at the same time are all kept" and "jobs saved at the same moment are all kept"
fail without it: change `queue.then(() => task())` to `task()` and run `npm test`
to see. The limit is that the queue only covers one server process.

### What I would do next

- **One list per student.** There are no accounts, so everyone who uses the server shares one saved list. With sign-in, each student would get their own.
- **SQLite instead of a JSON file** once there is more than one server process, since the queue only orders writes inside one process.
- **Browser tests** (for example with Playwright) for Save, Remove and reload. The tests here cover the API and the store, not the page.

### Use of AI

I used Claude Code, an AI coding assistant, for this feature. It wrote the code in
`lib/saved.js`, `server.js` and `public/`, the tests in `test/saved.test.js` and
`test/server.test.js`, and a draft of this README section.

**What I checked and changed:** TODO: write this yourself before handing in.
