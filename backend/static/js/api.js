// Fetch wrappers. Only ids are sent to the server; guess text never leaves the browser.

async function getJson(url) {
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) {
    throw new Error("Request failed with status " + response.status);
  }
  return response.json();
}

// exclude: array of used round ids. Omitted from the URL when empty.
export function fetchNext(exclude = []) {
  const ids = exclude.filter((n) => Number.isInteger(n));
  const query = ids.length > 0 ? "?exclude=" + ids.join(",") : "";
  return getJson("/api/rounds/next" + query);
}

export function fetchReveal(id) {
  return getJson("/api/rounds/" + encodeURIComponent(String(id)) + "/reveal");
}
