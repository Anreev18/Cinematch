import { useEffect, useState } from "react";
import { api } from "../api";

export default function Ratings() {
  const [ratings, setRatings] = useState([]);

  useEffect(() => {
    api.ratings().then(setRatings).catch(console.error);
  }, []);

  return (
    <main className="page">
      <h1>Your Ratings</h1>
      <div className="list">
        {ratings.map(item => (
          <div className="row" key={item._id}>
            <strong>{item.movieId?.title || "Movie"}</strong>
            <span>⭐ {item.rating}/5</span>
          </div>
        ))}
      </div>
    </main>
  );
}
