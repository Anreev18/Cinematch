import { useEffect, useState } from "react";
import { api } from "../api";
import MovieCard from "../components/MovieCard";

export default function Watchlist() {
  const [items, setItems] = useState([]);

  async function load() {
    const data = await api.watchlist();
    setItems(data);
  }

  useEffect(() => { load(); }, []);

  async function remove(id) {
    await api.removeWatchlist(id);
    load();
  }

  return (
    <main className="page">
      <h1>Watchlist</h1>
      <div className="grid">
        {items.map(item => (
          <div key={item.tmdbId}>
            <MovieCard movie={item.movieId} />
            <button className="button danger" onClick={() => remove(item.tmdbId)}>Remove</button>
          </div>
        ))}
      </div>
    </main>
  );
}
