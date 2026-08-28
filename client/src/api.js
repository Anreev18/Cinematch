const API = "http://localhost:5000/api";

async function request(path, options = {}) {
  const token = localStorage.getItem("token");

  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || "Request failed");
  }

  return data;
}

export const api = {
  register: (body) =>
    request("/auth/register", {
      method: "POST",
      body: JSON.stringify(body)
    }),

  login: (body) =>
    request("/auth/login", {
      method: "POST",
      body: JSON.stringify(body)
    }),

  movies: (params = "") => request(`/movies${params}`),

  movie: (id) => request(`/movies/${id}`),

  rate: (tmdbId, rating) =>
    request("/ratings", {
      method: "POST",
      body: JSON.stringify({ tmdbId, rating })
    }),

  ratings: () => request("/ratings"),

  watchlist: () => request("/watchlist"),

  addWatchlist: (tmdbId) =>
    request("/watchlist", {
      method: "POST",
      body: JSON.stringify({ tmdbId })
    }),

  removeWatchlist: (tmdbId) =>
    request(`/watchlist/${tmdbId}`, {
      method: "DELETE"
    }),

  history: () => request("/history"),

  recordHistory: (tmdbId) =>
    request(`/movies/${tmdbId}/history`, {
      method: "POST"
    }),

  recommendations: () => request("/recommendations")
};
