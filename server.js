const path = require("path");
const express = require("express");
const cors = require("cors");
const OpenAI = require("openai");
const mysql = require("mysql2/promise");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;

const TMDB_API_KEY = process.env.TMDB_API_KEY || "15ae9a703071f88ecacd407d044a3ee9";
const TMDB_BASE_URL = "https://api.themoviedb.org/3";
const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4.1-mini";
const JWT_SECRET = process.env.JWT_SECRET || "cinematch-dev-secret-change-this";
const DB_NAME = process.env.DB_NAME || "cinematch";

app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(express.static(__dirname));

let dbPool = null;
let databaseReady = false;

function hasMySqlConfig() {
    return Boolean(process.env.DB_HOST && process.env.DB_USER && process.env.DB_NAME);
}

async function initMySql() {
    if (!hasMySqlConfig()) {
        console.warn("MySQL is not configured. Login, online storage, and admin panel will show setup errors.");
        return;
    }

    try {
        const setupPool = mysql.createPool({
            host: process.env.DB_HOST,
            port: Number(process.env.DB_PORT || 3306),
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD || "",
            waitForConnections: true,
            connectionLimit: 2,
            namedPlaceholders: true
        });
        await setupPool.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
        await setupPool.end();

        dbPool = mysql.createPool({
            host: process.env.DB_HOST,
            port: Number(process.env.DB_PORT || 3306),
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD || "",
            database: DB_NAME,
            waitForConnections: true,
            connectionLimit: 10,
            namedPlaceholders: true
        });

        await dbPool.query("SELECT 1");
        await createTables();
        await ensureDefaultAdmin();
        databaseReady = true;
        console.log("MySQL connected. Login, online storage, and admin panel are enabled.");
    } catch (error) {
        databaseReady = false;
        console.warn("MySQL connection failed:", error.message);
    }
}

async function createTables() {
    await dbPool.query(`
        CREATE TABLE IF NOT EXISTS users (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(80) NOT NULL,
            email VARCHAR(120) NOT NULL UNIQUE,
            password_hash VARCHAR(255) NOT NULL,
            role ENUM('user','admin') NOT NULL DEFAULT 'user',
            theme VARCHAR(20) NOT NULL DEFAULT 'dark',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await dbPool.query(`
        CREATE TABLE IF NOT EXISTS watchlist (
            user_id INT NOT NULL,
            movie_id BIGINT NOT NULL,
            movie_json LONGTEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (user_id, movie_id),
            CONSTRAINT fk_watchlist_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await dbPool.query(`
        CREATE TABLE IF NOT EXISTS quiz_scores (
            user_id INT NOT NULL,
            mode VARCHAR(30) NOT NULL,
            score INT NOT NULL DEFAULT 0,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (user_id, mode),
            CONSTRAINT fk_quiz_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await dbPool.query(`
        CREATE TABLE IF NOT EXISTS user_activity (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id INT NULL,
            action VARCHAR(80) NOT NULL,
            detail LONGTEXT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_activity_user (user_id),
            CONSTRAINT fk_activity_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
}

async function ensureDefaultAdmin() {
    const adminEmail = cleanText(process.env.ADMIN_EMAIL).toLowerCase();
    const adminPassword = String(process.env.ADMIN_PASSWORD || "");
    if (!adminEmail || adminPassword.length < 6) return;

    const [rows] = await dbPool.query("SELECT id FROM users WHERE email = ?", [adminEmail]);
    const hash = await bcrypt.hash(adminPassword, 12);
    if (rows.length === 0) {
        await dbPool.query(
            "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')",
            [process.env.ADMIN_NAME || "CineMatch Admin", adminEmail, hash]
        );
        console.log(`Default admin created: ${adminEmail}`);
    } else {
        await dbPool.query("UPDATE users SET role = 'admin' WHERE email = ?", [adminEmail]);
    }
}

function requireDatabase(req, res, next) {
    if (!databaseReady || !dbPool) {
        return res.status(503).json({
            success: false,
            error: "MySQL is not connected. Add DB_HOST, DB_USER, DB_PASSWORD, and DB_NAME in .env, create the database, then restart the server."
        });
    }
    next();
}

function createToken(user) {
    return jwt.sign(
        { id: user.id, email: user.email, role: user.role },
        JWT_SECRET,
        { expiresIn: "7d" }
    );
}

async function getPublicUser(userId) {
    const [users] = await dbPool.query(
        "SELECT id, name, email, role, theme, created_at FROM users WHERE id = ?",
        [userId]
    );
    const user = users[0];
    if (!user) return null;

    const [watchRows] = await dbPool.query(
        "SELECT movie_json FROM watchlist WHERE user_id = ? ORDER BY updated_at DESC",
        [userId]
    );
    const watchlist = watchRows.map(row => {
        try { return JSON.parse(row.movie_json); }
        catch (_) { return null; }
    }).filter(Boolean);

    const [scoreRows] = await dbPool.query(
        "SELECT mode, score FROM quiz_scores WHERE user_id = ?",
        [userId]
    );
    const quizHighScores = { poster: 0, tagline: 0, cast: 0 };
    scoreRows.forEach(row => { quizHighScores[row.mode] = Number(row.score || 0); });

    return {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        watchlist,
        quizHighScores,
        preferences: { theme: user.theme || "dark" },
        createdAt: user.created_at
    };
}

async function requireAuth(req, res, next) {
    try {
        const header = req.headers.authorization || "";
        const token = header.startsWith("Bearer ") ? header.slice(7) : "";
        if (!token) return res.status(401).json({ success: false, error: "Login required." });

        const payload = jwt.verify(token, JWT_SECRET);
        const [rows] = await dbPool.query(
            "SELECT id, name, email, role FROM users WHERE id = ?",
            [payload.id]
        );
        if (!rows[0]) return res.status(401).json({ success: false, error: "User not found." });

        req.user = rows[0];
        next();
    } catch (error) {
        return res.status(401).json({ success: false, error: "Invalid or expired login token." });
    }
}

function requireAdmin(req, res, next) {
    if (!req.user || req.user.role !== "admin") {
        return res.status(403).json({ success: false, error: "Admin access required." });
    }
    next();
}

async function logActivity(userId, action, detail = null) {
    if (!databaseReady || !dbPool) return;
    try {
        await dbPool.query(
            "INSERT INTO user_activity (user_id, action, detail) VALUES (?, ?, ?)",
            [userId || null, action, detail ? JSON.stringify(detail).slice(0, 2000) : null]
        );
    } catch (_) {}
}

function clamp(value, min, max) {
    const number = Number(value);
    if (Number.isNaN(number)) return undefined;
    return Math.min(max, Math.max(min, number));
}

function cleanText(value, fallback = "") {
    return String(value || fallback).trim();
}

function safeTags(tags) {
    if (!Array.isArray(tags)) return ["Real AI"];
    return tags.map(tag => cleanText(tag)).filter(Boolean).slice(0, 5);
}

function extractJson(text) {
    const raw = String(text || "").trim();
    try {
        return JSON.parse(raw);
    } catch (_) {
        const match = raw.match(/\{[\s\S]*\}/);
        if (!match) throw new Error("AI did not return JSON.");
        return JSON.parse(match[0]);
    }
}

async function tmdb(pathname, params = {}) {
    const url = new URL(`${TMDB_BASE_URL}${pathname}`);
    url.searchParams.set("api_key", TMDB_API_KEY);
    url.searchParams.set("language", "en-US");

    Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== "") {
            url.searchParams.set(key, value);
        }
    });

    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`TMDB request failed: ${response.status}`);
    }
    return response.json();
}

function sortByForIntent(intent) {
    if (intent.sort === "rating") return "vote_average.desc";
    if (intent.sort === "newest") return "primary_release_date.desc";
    if (intent.sort === "title") return "original_title.asc";
    return "popularity.desc";
}

async function askOpenAIForIntent(message) {
    if (!process.env.OPENAI_API_KEY) {
        throw new Error("OPENAI_API_KEY is missing. Add it in your .env file or hosting environment variables.");
    }

    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

    const response = await client.responses.create({
        model: OPENAI_MODEL,
        input: [
            {
                role: "system",
                content: `You are Cine AI inside a movie recommendation website.
Return ONLY valid JSON. No markdown.
Your job is to understand the user's movie request and convert it into a TMDB search plan.
Allowed modes: discover, similar, actor, search, trending, top_rated, now_playing, surprise, quiz.
Allowed genre ids: Action 28, Adventure 12, Animation 16, Comedy 35, Crime 80, Documentary 99, Drama 18, Family 10751, Fantasy 14, History 36, Horror 27, Music 10402, Mystery 9648, Romance 10749, Science Fiction 878, Thriller 53, War 10752, Western 37.
Allowed languages: en, hi, ja, ko, fr, es, ta, te.
Output schema:
{
  "mode": "discover|similar|actor|search|trending|top_rated|now_playing|surprise|quiz",
  "genreId": number or null,
  "movieTitle": string or null,
  "actorName": string or null,
  "query": string or null,
  "language": string or null,
  "minYear": number or null,
  "minRating": number or null,
  "sort": "popularity|rating|newest|title",
  "title": "short heading",
  "reason": "one friendly sentence explaining why these movies fit",
  "tags": ["2 to 5 short tags"]
}
Use similar mode for requests like 'movies like Interstellar', 'recommend me a movie like Spider-Man', 'suggest something similar to Inception', or 'films like The Dark Knight'. Extract only the reference movie title into movieTitle.
Use actor mode for 'movies by/starring actor'.
Use quiz mode only when the user asks to play a quiz/game.
Use surprise mode when the user says anything/random/pick for me.
Use discover mode for mood/genre/language requests.
Use search mode when the user asks for a specific movie title.`
            },
            {
                role: "user",
                content: message
            }
        ]
    });

    return extractJson(response.output_text);
}


function extractSimilarMovieTitle(message) {
    let text = cleanText(message).toLowerCase();

    const patterns = [
        /(?:recommend|suggest|show|find|give)\s+(?:me\s+)?(?:a\s+)?(?:movie|film|movies|films)?\s*(?:that\s+is\s+)?(?:similar\s+to|like)\s+(.+)/i,
        /(?:movies|movie|films|film|something)\s+(?:similar\s+to|like)\s+(.+)/i,
        /(?:similar\s+to)\s+(.+)/i,
        /(?:like)\s+(.+)/i
    ];

    for (const pattern of patterns) {
        const match = cleanText(message).match(pattern);
        if (match && match[1]) {
            let title = match[1]
                .replace(/[?.!]+$/g, "")
                .replace(/\bplease\b/gi, "")
                .replace(/\bmovie\b/gi, "")
                .replace(/\bmovies\b/gi, "")
                .replace(/\bfilm\b/gi, "")
                .replace(/\bfilms\b/gi, "")
                .trim();

            if (title.length > 1) return title;
        }
    }

    return "";
}

function localIntentFallback(message) {
    const text = message.toLowerCase();
    const intent = {
        mode: "discover",
        genreId: 35,
        movieTitle: null,
        actorName: null,
        query: null,
        language: null,
        minYear: null,
        minRating: null,
        sort: "popularity",
        title: "AI Movie Picks",
        reason: "I matched your text with a movie mood and fetched real movie data.",
        tags: ["Fallback", "Mood match"]
    };

    if (text.includes("quiz") || text.includes("game")) intent.mode = "quiz";
    else if (text.includes("trending") || text.includes("popular")) intent.mode = "trending";
    else if (text.includes("top rated") || text.includes("best rated")) intent.mode = "top_rated";
    else if (text.includes("latest") || text.includes("now playing") || text.includes("new movie")) intent.mode = "now_playing";
    else if (text.includes("random") || text.includes("surprise") || text.includes("anything")) intent.mode = "surprise";
    else {
        const similarTitle = extractSimilarMovieTitle(message);
        if (similarTitle) {
            intent.mode = "similar";
            intent.movieTitle = similarTitle;
            intent.title = `Movies Like ${similarTitle}`;
            intent.reason = `I found movies similar to ${similarTitle} using TMDB recommendation data.`;
            intent.tags = ["Similar movies", "Recommendation", "TMDB"];
        }
    }

    if (intent.mode !== "similar" && (text.includes("actor") || text.includes("starring") || text.includes("movies by"))) {
        intent.mode = "actor";
        intent.actorName = text.replace("actor", "").replace("starring", "").replace("movies by", "").trim();
    }

    const genreMap = [
        ["horror", 27, "Horror Movies"], ["scary", 27, "Horror Movies"],
        ["action", 28, "Action Movies"], ["fight", 28, "Action Movies"],
        ["romance", 10749, "Romantic Movies"], ["love", 10749, "Romantic Movies"],
        ["sci", 878, "Sci-Fi Movies"], ["space", 878, "Sci-Fi Movies"],
        ["thriller", 53, "Thriller Movies"], ["mystery", 9648, "Mystery Movies"],
        ["anime", 16, "Animated Movies"], ["animation", 16, "Animated Movies"],
        ["sad", 18, "Emotional Drama Movies"], ["emotional", 18, "Emotional Drama Movies"],
        ["family", 10751, "Family Movies"], ["comedy", 35, "Comedy Movies"], ["funny", 35, "Comedy Movies"]
    ];

    for (const [word, id, title] of genreMap) {
        if (text.includes(word)) {
            intent.genreId = id;
            intent.title = title;
            break;
        }
    }

    if (text.includes("hindi") || text.includes("bollywood")) intent.language = "hi";
    if (text.includes("korean")) intent.language = "ko";
    if (text.includes("japanese") || text.includes("anime")) intent.language = "ja";
    if (text.includes("tamil")) intent.language = "ta";
    if (text.includes("telugu")) intent.language = "te";
    if (text.includes("best") || text.includes("must watch")) { intent.minRating = 8; intent.sort = "rating"; }
    if (text.includes("latest") || text.includes("new")) { intent.minYear = 2020; intent.sort = "newest"; }

    return intent;
}

function normalizeIntent(intent, message) {
    return {
        mode: cleanText(intent.mode, "discover"),
        genreId: intent.genreId ? Number(intent.genreId) : null,
        movieTitle: cleanText(intent.movieTitle),
        actorName: cleanText(intent.actorName),
        query: cleanText(intent.query || message),
        language: cleanText(intent.language),
        minYear: intent.minYear ? clamp(intent.minYear, 1900, new Date().getFullYear() + 1) : null,
        minRating: intent.minRating ? clamp(intent.minRating, 0, 10) : null,
        sort: ["popularity", "rating", "newest", "title"].includes(intent.sort) ? intent.sort : "popularity",
        title: cleanText(intent.title, "Real AI Movie Picks"),
        reason: cleanText(intent.reason, "Real AI understood your request and found matching movies."),
        tags: safeTags(intent.tags)
    };
}

async function getMoviesFromIntent(intent) {
    if (intent.mode === "quiz" || intent.mode === "surprise") return [];

    if (intent.mode === "trending") {
        const data = await tmdb("/trending/movie/day", { page: 1 });
        return data.results || [];
    }

    if (intent.mode === "top_rated") {
        const data = await tmdb("/movie/top_rated", { page: 1 });
        return data.results || [];
    }

    if (intent.mode === "now_playing") {
        const data = await tmdb("/movie/now_playing", { page: 1 });
        return data.results || [];
    }

    if (intent.mode === "similar" && intent.movieTitle) {
        const search = await tmdb("/search/movie", { query: intent.movieTitle, page: 1 });
        const first = (search.results || [])[0];
        if (!first) return [];

        const recommendations = await tmdb(`/movie/${first.id}/recommendations`, { page: 1 });
        const similar = await tmdb(`/movie/${first.id}/similar`, { page: 1 });

        const seen = new Set();
        return [...(recommendations.results || []), ...(similar.results || [])]
            .filter(movie => {
                if (!movie || seen.has(movie.id)) return false;
                seen.add(movie.id);
                return true;
            })
            .slice(0, 20);
    }

    if (intent.mode === "actor" && intent.actorName) {
        const people = await tmdb("/search/person", { query: intent.actorName, page: 1 });
        const actor = (people.results || []).find(person => person.known_for_department === "Acting") || (people.results || [])[0];
        if (!actor) return [];
        const credits = await tmdb(`/person/${actor.id}/movie_credits`);
        return (credits.cast || []).sort((a, b) => Number(b.popularity || 0) - Number(a.popularity || 0)).slice(0, 20);
    }

    if (intent.mode === "search") {
        const data = await tmdb("/search/movie", { query: intent.query, page: 1 });
        return data.results || [];
    }

    const data = await tmdb("/discover/movie", {
        page: 1,
        sort_by: sortByForIntent(intent),
        with_genres: intent.genreId || undefined,
        with_original_language: intent.language || undefined,
        "primary_release_date.gte": intent.minYear ? `${intent.minYear}-01-01` : undefined,
        "vote_average.gte": intent.minRating || undefined
    });

    return data.results || [];
}



app.post("/api/auth/signup", requireDatabase, async (req, res) => {
    try {
        const name = cleanText(req.body.name);
        const email = cleanText(req.body.email).toLowerCase();
        const password = String(req.body.password || "");

        if (!name || !email || password.length < 6) {
            return res.status(400).json({ success: false, error: "Name, valid email, and 6+ character password are required." });
        }

        const [existing] = await dbPool.query("SELECT id FROM users WHERE email = ?", [email]);
        if (existing.length > 0) return res.status(409).json({ success: false, error: "An account with this email already exists." });

        const passwordHash = await bcrypt.hash(password, 12);
        const [result] = await dbPool.query(
            "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'user')",
            [name, email, passwordHash]
        );

        await logActivity(result.insertId, "signup", { email });
        const user = await getPublicUser(result.insertId);
        res.json({ success: true, token: createToken(user), user });
    } catch (error) {
        console.error("Signup failed:", error);
        res.status(500).json({ success: false, error: "Signup failed. Please try again." });
    }
});

app.post("/api/auth/login", requireDatabase, async (req, res) => {
    try {
        const email = cleanText(req.body.email).toLowerCase();
        const password = String(req.body.password || "");

        const [rows] = await dbPool.query("SELECT * FROM users WHERE email = ?", [email]);
        const userRow = rows[0];
        if (!userRow) return res.status(401).json({ success: false, error: "Invalid email or password." });

        const ok = await bcrypt.compare(password, userRow.password_hash);
        if (!ok) return res.status(401).json({ success: false, error: "Invalid email or password." });

        await logActivity(userRow.id, "login", { email });
        const user = await getPublicUser(userRow.id);
        res.json({ success: true, token: createToken(user), user });
    } catch (error) {
        console.error("Login failed:", error);
        res.status(500).json({ success: false, error: "Login failed. Please try again." });
    }
});

app.get("/api/auth/me", requireDatabase, requireAuth, async (req, res) => {
    const user = await getPublicUser(req.user.id);
    res.json({ success: true, user });
});

app.put("/api/user/watchlist", requireDatabase, requireAuth, async (req, res) => {
    const watchlist = Array.isArray(req.body.watchlist) ? req.body.watchlist.slice(0, 100) : [];
    const connection = await dbPool.getConnection();
    try {
        await connection.beginTransaction();
        await connection.query("DELETE FROM watchlist WHERE user_id = ?", [req.user.id]);
        for (const movie of watchlist) {
            if (!movie || !movie.id) continue;
            await connection.query(
                "INSERT INTO watchlist (user_id, movie_id, movie_json) VALUES (?, ?, ?)",
                [req.user.id, Number(movie.id), JSON.stringify(movie)]
            );
        }
        await connection.commit();
        await logActivity(req.user.id, "watchlist_update", { count: watchlist.length });
        res.json({ success: true, watchlist });
    } catch (error) {
        await connection.rollback();
        console.error("Watchlist sync failed:", error);
        res.status(500).json({ success: false, error: "Watchlist sync failed." });
    } finally {
        connection.release();
    }
});

app.put("/api/user/quiz-highscores", requireDatabase, requireAuth, async (req, res) => {
    const scores = req.body.quizHighScores || {};
    const cleanScores = {
        poster: Math.max(0, Number(scores.poster || 0)),
        tagline: Math.max(0, Number(scores.tagline || 0)),
        cast: Math.max(0, Number(scores.cast || 0))
    };

    for (const [mode, score] of Object.entries(cleanScores)) {
        await dbPool.query(
            `INSERT INTO quiz_scores (user_id, mode, score) VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE score = VALUES(score)`,
            [req.user.id, mode, score]
        );
    }
    await logActivity(req.user.id, "quiz_score_update", cleanScores);
    res.json({ success: true, quizHighScores: cleanScores });
});

app.put("/api/user/preferences", requireDatabase, requireAuth, async (req, res) => {
    const theme = ["dark", "gold", "red"].includes(req.body.theme) ? req.body.theme : "dark";
    await dbPool.query("UPDATE users SET theme = ? WHERE id = ?", [theme, req.user.id]);
    await logActivity(req.user.id, "theme_update", { theme });
    res.json({ success: true, preferences: { theme } });
});

app.get("/api/admin/stats", requireDatabase, requireAuth, requireAdmin, async (req, res) => {
    const [[userCount]] = await dbPool.query("SELECT COUNT(*) AS count FROM users");
    const [[watchCount]] = await dbPool.query("SELECT COUNT(*) AS count FROM watchlist");
    const [[scoreCount]] = await dbPool.query("SELECT COUNT(*) AS count FROM quiz_scores");

    const [recentUsers] = await dbPool.query(
        "SELECT id, name, email, role, created_at FROM users ORDER BY created_at DESC LIMIT 10"
    );

    const [topScores] = await dbPool.query(
        `SELECT u.name, u.email, q.mode, q.score
         FROM quiz_scores q JOIN users u ON u.id = q.user_id
         ORDER BY q.score DESC LIMIT 10`
    );

    const [popularSaved] = await dbPool.query(
        `SELECT movie_id, COUNT(*) AS saved_count, MIN(movie_json) AS movie_json
         FROM watchlist GROUP BY movie_id ORDER BY saved_count DESC LIMIT 10`
    );

    const [activities] = await dbPool.query(
        `SELECT a.action, a.created_at, u.name, u.email
         FROM user_activity a LEFT JOIN users u ON u.id = a.user_id
         ORDER BY a.created_at DESC LIMIT 10`
    );

    res.json({
        success: true,
        stats: {
            totalUsers: userCount.count,
            totalWatchlistItems: watchCount.count,
            totalQuizScores: scoreCount.count
        },
        recentUsers,
        topScores,
        popularSaved: popularSaved.map(row => {
            let movie = {};
            try { movie = JSON.parse(row.movie_json); } catch (_) {}
            return { movieId: row.movie_id, title: movie.title || movie.name || "Unknown", savedCount: row.saved_count };
        }),
        activities
    });
});

app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        message: "CineMatch backend is running.",
        openaiConfigured: Boolean(process.env.OPENAI_API_KEY),
        tmdbConfigured: Boolean(TMDB_API_KEY),
        databaseConfigured: hasMySqlConfig(),
        databaseReady
    });
});

app.post("/api/cine-ai", async (req, res) => {
    try {
        const message = cleanText(req.body && req.body.message);
        if (!message) {
            return res.status(400).json({ success: false, error: "Message is required." });
        }

        let rawIntent;
        let usedRealAI = true;
        try {
            rawIntent = await askOpenAIForIntent(message);
        } catch (error) {
            console.warn("OpenAI intent failed:", error.message);
            rawIntent = localIntentFallback(message);
            usedRealAI = false;
        }

        const intent = normalizeIntent(rawIntent, message);
        const movies = await getMoviesFromIntent(intent);

        res.json({
            success: true,
            usedRealAI,
            action: intent.mode,
            title: intent.title,
            reason: usedRealAI ? intent.reason : `${intent.reason} Cine AI found matching real movies for you.`,
            tags: usedRealAI ? intent.tags : ["Smart match", ...intent.tags].slice(0, 5),
            intent,
            movies
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            error: "Cine AI failed. Check backend environment variables and server logs."
        });
    }
});

app.get("*", (req, res) => {
    res.sendFile(path.join(__dirname, "index.html"));
});

initMySql().finally(() => {
    app.listen(PORT, () => {
        console.log(`CineMatch MySQL full-stack server running on http://localhost:${PORT}`);
        console.log(`Admin Panel running on http://localhost:${PORT}/admin.html`);
    });
});
