import express from "express";
import Rating from "../models/Rating.js";
import Movie from "../models/Movie.js";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

router.post("/", requireAuth, async (req, res) => {
  try {
    const tmdbId = Number(req.body.tmdbId);
    const rating = Number(req.body.rating);

    if (!tmdbId || rating < 1 || rating > 5) {
      return res.status(400).json({ message: "tmdbId and rating 1-5 are required" });
    }

    const movie = await Movie.findOne({ tmdbId });
    if (!movie) {
      return res.status(404).json({ message: "Movie must be opened through the movie API first" });
    }

    const result = await Rating.findOneAndUpdate(
      { userId: req.user._id, tmdbId },
      {
        userId: req.user._id,
        movieId: movie._id,
        tmdbId,
        rating
      },
      { upsert: true, new: true }
    );

    res.json(result);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.get("/", requireAuth, async (req, res) => {
  try {
    const ratings = await Rating.find({ userId: req.user._id })
      .populate("movieId")
      .sort({ updatedAt: -1 });

    res.json(ratings);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
