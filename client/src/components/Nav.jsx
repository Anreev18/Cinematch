import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Nav() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <nav className="nav">
      <Link className="logo" to="/">CineMatch</Link>

      <div className="navlinks">
        {user ? (
          <>
            <Link to="/home">Home</Link>
            <Link to="/search">Search</Link>
            <Link to="/watchlist">Watchlist</Link>
            <Link to="/ratings">Ratings</Link>
            <Link to="/history">History</Link>
            <Link to="/profile">Profile</Link>
            <button onClick={() => { logout(); navigate("/"); }}>Logout</button>
          </>
        ) : (
          <>
            <Link to="/login">Login</Link>
            <Link className="button" to="/register">Register</Link>
          </>
        )}
      </div>
    </nav>
  );
}
