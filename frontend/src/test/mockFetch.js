import { vi } from "vitest";


// Stubs global fetch. `routes` maps "METHOD /path" (or "/path" for GET) to
// a response: either a JSON body (status 200) or { status, body }.
export function mockFetch(routes) {
  const fetchMock = vi.fn(async (url, options = {}) => {
    const method = (options.method || "GET").toUpperCase();
    const route = routes[`${method} ${url}`] ?? (method === "GET" ? routes[url] : undefined);

    if (route === undefined) {
      throw new Error(`Unexpected request: ${method} ${url}`);
    }

    const { status = 200, body } = route.status ? route : { body: route };

    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    };
  });

  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
