import Rating from "../models/Rating.js";
import History from "../models/History.js";
import Movie from "../models/Movie.js";
import Watchlist from "../models/Watchlist.js";

function genreProfile(ratings, movies) {
  const weights = new Map();

  for (const rating of ratings) {
    const movie = movies.get(rating.tmdbId);
    if (!movie) continue;

    const weight = rating.rating / 5;
    for (const genre of movie.genres || []) {
      weights.set(
        genre.id,
        (weights.get(genre.id) || 0) + weight
      );
    }
  }

  return weights;
}

/*
  Personalized recommendation score:
  - 50% genre preference learned from ratings
  - 20% genre preference learned from history
  - 20% TMDB quality/popularity
  - 10% freshness/serendipity

  This is a content-based recommendation engine driven by user behavior.
*/
export async function recommendForUser(userId, limit = 12) {
  const [ratings, history, watchlist] = await Promise.all([
    Rating.find({ userId }).lean(),
    History.find({ userId }).sort({ watchedAt: -1 }).limit(50).lean(),
    Watchlist.find({ userId }).lean()
  ]);

  const excluded = new Set([
    ...ratings.map((r) => r.tmdbId),
    ...watchlist.map((w) => w.tmdbId)
  ]);

  const ids = [
    ...new Set([
      ...ratings.map((r) => r.tmdbId),
      ...history.map((h) => h.tmdbId)
    ])
  ];

  const learnedMovies = await Movie.find({ tmdbId: { $in: ids } }).lean();
  const movieMap = new Map(learnedMovies.map((m) => [m.tmdbId, m]));

  const ratingGenres = genreProfile(ratings, movieMap);

  const historyGenres = new Map();
  for (const item of history) {
    const movie = movieMap.get(item.tmdbId);
    if (!movie) continue;

    for (const genre of movie.genres || []) {
      historyGenres.set(
        genre.id,
        (historyGenres.get(genre.id) || 0) + 1
      );
    }
  }

  const candidates = await Movie.find({
    tmdbId: { $nin: [...excluded] }
  })
    .sort({ popularity: -1 })
    .limit(150)
    .lean();

  const maxPop = Math.max(
    1,
    ...candidates.map((m) => Number(m.popularity || 0))
  );

  const scored = candidates.map((movie) => {
    let ratingGenreScore = 0;
    let historyGenreScore = 0;

    for (const genre of movie.genres || []) {
      ratingGenreScore += ratingGenres.get(genre.id) || 0;
      historyGenreScore += historyGenres.get(genre.id) || 0;
    }

    const ratingScore = Math.min(1, ratingGenreScore / 5);
    const historyScore = Math.min(1, historyGenreScore / 5);
    const qualityScore = Math.min(1, Number(movie.voteAverage || 0) / 10);
    const popularityScore = Math.min(
      1,
      Number(movie.popularity || 0) / maxPop
    );

    const score =
      ratingScore * 0.5 +
      historyScore * 0.2 +
      qualityScore * 0.15 +
      popularityScore * 0.1 +
      Math.random() * 0.05;

    return { ...movie, recommendationScore: Number(score.toFixed(4)) };
  });

  return scored
    .sort((a, b) => b.recommendationScore - a.recommendationScore)
    .slice(0, limit);
}
