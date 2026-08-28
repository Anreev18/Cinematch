import { useState } from "react";
import { api } from "../api";
import MovieCard from "../components/MovieCard";

export default function Search() {
  const [query, setQuery] = useState("");
  const [movies, setMovies] = useState([]);

  async function search(e) {
    e.preventDefault();
    if (!query.trim()) return;
    const data = await api.movies(`?query=${encodeURIComponent(query)}`);
    setMovies(data.results || []);
  }

  return (
    <main className="page">
      <h1>Search</h1>
      <form className="searchbar" onSubmit={search}>
        <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search movies..." />
        <button className="button">Search</button>
      </form>
      <div className="grid">
        {movies.map(m => <MovieCard key={m.id} movie={m} />)}
      </div>
    </main>
  );
}
