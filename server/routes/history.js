import express from "express";
import History from "../models/History.js";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

router.get("/", requireAuth, async (req, res) => {
  try {
    const items = await History.find({ userId: req.user._id })
      .populate("movieId")
      .sort({ watchedAt: -1 })
      .limit(100);

    res.json(items);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
