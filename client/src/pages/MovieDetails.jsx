import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "../api";

const IMG = "https://image.tmdb.org/t/p/w1280";

export default function MovieDetails() {
  const { id } = useParams();
  const [movie, setMovie] = useState(null);
  const [rating, setRating] = useState(0);
  const [message, setMessage] = useState("");

  useEffect(() => {
    api.movie(id)
      .then(data => {
        setMovie(data);
        return api.recordHistory(id);
      })
      .catch(err => setMessage(err.message));
  }, [id]);

  async function addWatchlist() {
    await api.addWatchlist(Number(id));
    setMessage("Added to watchlist");
  }

  async function rate() {
    await api.rate(Number(id), rating);
    setMessage("Rating saved");
  }

  if (!movie) return <main className="page"><p>{message || "Loading..."}</p></main>;

  return (
    <main className="page">
      <div className="detail">
        <img src={movie.poster_path ? `${IMG}${movie.poster_path}` : ""} alt={movie.title} />
        <div>
          <h1>{movie.title}</h1>
          <p>{movie.release_date}</p>
          <p>⭐ {movie.vote_average?.toFixed(1)}</p>
          <p>{movie.overview}</p>

          <button className="button" onClick={addWatchlist}>Add to Watchlist</button>

          <div className="ratingBox">
            <h3>Your rating</h3>
            <select value={rating} onChange={e => setRating(Number(e.target.value))}>
              <option value="0">Select</option>
              {[1,2,3,4,5].map(n => <option key={n} value={n}>{n} / 5</option>)}
            </select>
            <button className="button" onClick={rate} disabled={!rating}>Save Rating</button>
          </div>

          {message && <p>{message}</p>}
        </div>
      </div>
    </main>
  );
}
