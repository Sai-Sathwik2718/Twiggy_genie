export async function request(url: string, method: string, path: string, opts: { token?: string; cookie?: string; body?: unknown; headers?: Record<string, string> } = {}) {
  const res = await fetch(url + path, {
    method,
    headers: {
      ...(opts.body !== undefined && { "Content-Type": "application/json" }), ...(opts.token && { Authorization: `Bearer ${opts.token}` }),
      ...(opts.cookie && { Cookie: opts.cookie }), ...opts.headers,
    },
    body: opts.body === undefined ? undefined : typeof opts.body === "string" ? opts.body : JSON.stringify(opts.body),
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch { /* not JSON */ }
  return { status: res.status, json, text, headers: res.headers };
}

export const evalToken = async (url: string, profile: object): Promise<string> => (await request(url, "POST", "/api/eval/token", { body: profile })).json.token;
