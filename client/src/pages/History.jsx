import { useEffect, useState } from "react";
import { api } from "../api";
import MovieCard from "../components/MovieCard";

export default function History() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    api.history().then(setItems).catch(console.error);
  }, []);

  return (
    <main className="page">
      <h1>Watch History</h1>
      <div className="grid">
        {items.map(item => (
          <MovieCard key={item._id} movie={item.movieId} />
        ))}
      </div>
    </main>
  );
}
