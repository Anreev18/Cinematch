import mongoose from "mongoose";

const movieSchema = new mongoose.Schema(
  {
    tmdbId: { type: Number, required: true, unique: true, index: true },
    title: String,
    overview: String,
    genres: [{ id: Number, name: String }],
    posterPath: String,
    backdropPath: String,
    releaseDate: String,
    voteAverage: Number,
    voteCount: Number,
    popularity: Number,
    runtime: Number
  },
  { timestamps: true }
);

export default mongoose.model("Movie", movieSchema);
