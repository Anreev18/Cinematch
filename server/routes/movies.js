import express from "express";
import Movie from "../models/Movie.js";
import { tmdb } from "../services/tmdb.js";
import { requireAuth } from "../middleware/auth.js";
import History from "../models/History.js";

const router = express.Router();

async function saveMovies(results = []) {
  for (const movie of results) {
    if (!movie?.id || movie.media_type === "tv") continue;

    await Movie.findOneAndUpdate(
      { tmdbId: movie.id },
      {
        tmdbId: movie.id,
        title: movie.title,
        overview: movie.overview,
        genres: movie.genre_ids
          ? movie.genre_ids.map((id) => ({ id, name: String(id) }))
          : [],
        posterPath: movie.poster_path,
        backdropPath: movie.backdrop_path,
        releaseDate: movie.release_date,
        voteAverage: movie.vote_average,
        voteCount: movie.vote_count,
        popularity: movie.popularity
      },
      { upsert: true }
    );
  }
}

router.get("/", async (req, res) => {
  try {
    const {
      query,
      page = 1,
      genre,
      sort = "popularity.desc"
    } = req.query;

    let data;

    if (query) {
      data = await tmdb("/search/movie", {
        query,
        page
      });
    } else {
      data = await tmdb("/discover/movie", {
        page,
        with_genres: genre,
        sort_by: sort
      });
    }

    await saveMovies(data.results);

    res.json(data);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);

    const data = await tmdb(`/movie/${id}`, {
      append_to_response: "credits,videos"
    });

    const movie = await Movie.findOneAndUpdate(
      { tmdbId: id },
      {
        tmdbId: id,
        title: data.title,
        overview: data.overview,
        genres: data.genres,
        posterPath: data.poster_path,
        backdropPath: data.backdrop_path,
        releaseDate: data.release_date,
        voteAverage: data.vote_average,
        voteCount: data.vote_count,
        popularity: data.popularity,
        runtime: data.runtime
      },
      { upsert: true, new: true }
    );

    res.json({ ...data, mongoId: movie._id });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.post("/:id/history", requireAuth, async (req, res) => {
  try {
    const tmdbId = Number(req.params.id);
    const movie = await Movie.findOne({ tmdbId });

    if (!movie) {
      return res.status(404).json({ message: "Movie not found in database" });
    }

    await History.create({
      userId: req.user._id,
      movieId: movie._id,
      tmdbId
    });

    res.status(201).json({ message: "History recorded" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
