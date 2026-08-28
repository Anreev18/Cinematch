import { useEffect, useState } from "react";
import { api } from "../api";
import MovieCard from "../components/MovieCard";

export default function Home() {
  const [movies, setMovies] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      api.movies("?sort=popularity.desc"),
      api.recommendations()
    ])
      .then(([popular, rec]) => {
        setMovies(popular.results || []);
        setRecommendations(rec.movies || []);
      })
      .catch(err => setError(err.message));
  }, []);

  return (
    <main className="page">
      <h1>Home</h1>
      {error && <p className="error">{error}</p>}

      <section>
        <div className="sectionTitle">
          <h2>Recommended for you</h2>
          <span>Based on ratings, genres & history</span>
        </div>
        <div className="grid">
          {recommendations.map(m => <MovieCard key={m.tmdbId} movie={m} />)}
        </div>
      </section>

      <section>
        <h2>Popular Movies</h2>
        <div className="grid">
          {movies.map(m => <MovieCard key={m.id} movie={m} />)}
        </div>
      </section>
    </main>
  );
}
