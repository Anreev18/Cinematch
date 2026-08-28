import mongoose from "mongoose";

const historySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    movieId: { type: mongoose.Schema.Types.ObjectId, ref: "Movie", required: true },
    tmdbId: { type: Number, required: true },
    watchedAt: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

historySchema.index({ userId: 1, watchedAt: -1 });

export default mongoose.model("History", historySchema);
