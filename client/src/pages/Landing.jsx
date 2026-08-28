import { Link } from "react-router-dom";

export default function Landing() {
  return (
    <main className="hero">
      <p className="eyebrow">PERSONALIZED MOVIE DISCOVERY</p>
      <h1>Find movies you'll actually want to watch.</h1>
      <p className="heroText">
        CineMatch combines ratings, genres and watch history to learn your taste
        and recommend movies for you.
      </p>
      <div className="actions">
        <Link className="button" to="/register">Get Started</Link>
        <Link className="button ghost" to="/login">Login</Link>
      </div>
    </main>
  );
}
