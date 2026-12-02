const API = process.env.NEXT_PUBLIC_API || "http://localhost:3001";

export async function api(
  path: string,
  body?: unknown,
  token = "",
  method?: "GET" | "POST" | "PATCH" | "DELETE"
) {
  const response = await fetch(`${API}${path}`, {
    method: method || (body !== undefined ? "POST" : "GET"),
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(Array.isArray(data.message) ? data.message.join(", ") : data.message || `Erreur ${response.status}`);
  }
  return data;
}
