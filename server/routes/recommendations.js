import express from "express";
import { requireAuth } from "../middleware/auth.js";
import { recommendForUser } from "../services/recommender.js";

const router = express.Router();

router.get("/", requireAuth, async (req, res) => {
  try {
    const movies = await recommendForUser(req.user._id, 12);
    res.json({
      message: "Personalized recommendations generated from ratings, genres and watch history.",
      movies
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
