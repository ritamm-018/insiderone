// The page: the jobs, each with a Save button, and the saved jobs, each with Remove.
// The server keeps the saved list: after each save or remove, the page reads it again.
const search = document.getElementById("search");
const jobList = document.getElementById("jobs");
const savedList = document.getElementById("saved");
const savedEmpty = document.getElementById("saved-empty");
const message = document.getElementById("message");

let jobs = []; // The jobs that match the search.
let saved = []; // The saved jobs, oldest first.
let latestSearch = 0;
let messageTimer;

/** Calls the API and returns its JSON reply. If the call fails, throws an Error a person can read. */
async function api(path, options) {
  let res;
  try {
    res = await fetch(path, options);
  } catch {
    throw new Error("The server did not answer");
  }
  if (res.status === 204) return null;
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? "Something went wrong");
  return body;
}

/** Shows a short message at the bottom of the page for a few seconds. Screen readers read it out. */
function showMessage(text) {
  message.textContent = text;
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => (message.textContent = ""), 4000);
}

function jobName(job) {
  return `${job.title} at ${job.company}`;
}

/** A list item: the job's details, then a button. */
function jobItem(job, button) {
  const li = document.createElement("li");
  const details = document.createElement("span");
  details.textContent = `${jobName(job)}, ${job.location}. Rs ${job.stipend.toLocaleString("en-IN")} a month.`;
  li.append(details, button);
  return li;
}

function renderJobs() {
  jobList.replaceChildren(
    ...jobs.map((job) => {
      const button = document.createElement("button");
      button.dataset.id = job.id;
      button.dataset.name = jobName(job);
      button.addEventListener("click", () => saveJob(job, button));
      return jobItem(job, button);
    }),
  );
  updateSaveButtons();
}

function renderSaved() {
  savedList.replaceChildren(
    ...saved.map((job) => {
      const button = document.createElement("button");
      button.textContent = "Remove";
      button.setAttribute("aria-label", `Remove ${jobName(job)}`);
      button.addEventListener("click", () => removeJob(job, button));
      return jobItem(job, button);
    }),
  );
  savedEmpty.hidden = saved.length > 0;
  updateSaveButtons();
}

/**
 * Makes each Save button match the saved list: once its job is saved it reads "Saved"
 * and is turned off. The buttons are changed in place, so keyboard users keep their place.
 */
function updateSaveButtons() {
  const savedIds = new Set(saved.map((job) => job.id));
  for (const button of jobList.querySelectorAll("button")) {
    const isSaved = savedIds.has(button.dataset.id);
    button.textContent = isSaved ? "Saved" : "Save";
    button.setAttribute("aria-label", `${button.textContent} ${button.dataset.name}`);
    button.disabled = isSaved;
  }
}

async function runSearch(query) {
  const thisSearch = ++latestSearch;
  try {
    const found = await api(`/api/jobs?q=${encodeURIComponent(query)}`);
    if (thisSearch !== latestSearch) return; // A newer search has started; its results win.
    jobs = found;
    renderJobs();
  } catch (err) {
    showMessage(`Could not load the jobs: ${err.message}.`);
  }
}

/** Reads the saved jobs from the server and shows them. */
async function loadSaved() {
  saved = await api("/api/saved");
  renderSaved();
}

/**
 * After a save or remove, shows the saved list as the server has it now. If the server
 * cannot be reached, shows the list we had: the message already says what went wrong.
 */
function refreshSaved() {
  return loadSaved().catch(() => renderSaved());
}

async function saveJob(job, button) {
  button.disabled = true; // One click sends one request.
  try {
    await api("/api/saved", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobId: job.id }),
    });
    showMessage(`Saved ${jobName(job)}.`);
  } catch (err) {
    showMessage(`Could not save ${jobName(job)}: ${err.message}.`);
  }
  await refreshSaved();
}

async function removeJob(job, button) {
  button.disabled = true;
  try {
    await api(`/api/saved/${encodeURIComponent(job.id)}`, { method: "DELETE" });
    showMessage(`Removed ${jobName(job)}.`);
  } catch (err) {
    showMessage(`Could not remove ${jobName(job)}: ${err.message}.`);
  }
  await refreshSaved();
}

search.addEventListener("input", () => runSearch(search.value));
runSearch("");
loadSaved().catch((err) => showMessage(`Could not load your saved jobs: ${err.message}.`));
