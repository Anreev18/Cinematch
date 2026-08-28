import express from "express";
import Watchlist from "../models/Watchlist.js";
import Movie from "../models/Movie.js";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

router.get("/", requireAuth, async (req, res) => {
  try {
    const items = await Watchlist.find({ userId: req.user._id })
      .populate("movieId")
      .sort({ createdAt: -1 });

    res.json(items);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.post("/", requireAuth, async (req, res) => {
  try {
    const tmdbId = Number(req.body.tmdbId);
    const movie = await Movie.findOne({ tmdbId });

    if (!movie) {
      return res.status(404).json({ message: "Movie not found. Open movie details first." });
    }

    const item = await Watchlist.findOneAndUpdate(
      { userId: req.user._id, tmdbId },
      { userId: req.user._id, movieId: movie._id, tmdbId },
      { upsert: true, new: true }
    );

    res.status(201).json(item);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.delete("/:tmdbId", requireAuth, async (req, res) => {
  try {
    await Watchlist.deleteOne({
      userId: req.user._id,
      tmdbId: Number(req.params.tmdbId)
    });

    res.json({ message: "Removed from watchlist" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
