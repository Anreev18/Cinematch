# CineMatch - React + Node + Express + MongoDB

## Requirements implemented

Frontend:
- Landing
- Register
- Login
- Home
- Search
- Movie Details
- Watchlist
- Ratings
- History
- Profile

Backend:
- POST /api/auth/register
- POST /api/auth/login
- GET /api/movies
- GET /api/movies/:id
- POST /api/ratings
- GET/POST/DELETE /api/watchlist
- GET /api/history

Additional support endpoints:
- GET /api/ratings
- POST /api/movies/:id/history
- GET /api/recommendations

MongoDB collections:
- users
- movies
- ratings
- watchlists
- history

AI/recommendation:
- learns from ratings
- learns preferred genres
- uses watch history
- combines preference score with movie quality/popularity
- excludes already rated/watchlisted movies

## Setup

### 1. MongoDB Atlas

Create a free MongoDB Atlas cluster and database user.

Create:
`server/.env`

from:
`server/.env.example`

Set:
MONGODB_URI
JWT_SECRET
TMDB_API_KEY
CLIENT_URL

### 2. Backend

```bash
cd server
npm install
npm run dev
```

Backend:
http://localhost:5000

### 3. Frontend

Open another terminal:

```bash
cd client
npm install
npm run dev
```

Frontend:
http://localhost:5173

## TMDB

Get a TMDB API key from the TMDB developer/API settings page.

Do not put API keys in GitHub.
