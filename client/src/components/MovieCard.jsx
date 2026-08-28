import { Link } from "react-router-dom";

const IMG = "https://image.tmdb.org/t/p/w500";

export default function MovieCard({ movie }) {
  const poster = movie.poster_path || movie.posterPath;

  return (
    <Link className="card" to={`/movie/${movie.id || movie.tmdbId}`}>
      {poster ? (
        <img src={`${IMG}${poster}`} alt={movie.title} />
      ) : (
        <div className="poster-placeholder">No poster</div>
      )}
      <div className="cardbody">
        <h3>{movie.title}</h3>
        <p>⭐ {Number(movie.vote_average ?? movie.voteAverage ?? 0).toFixed(1)}</p>
      </div>
    </Link>
  );
}
