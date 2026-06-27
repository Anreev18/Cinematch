const API_KEY = "15ae9a703071f88ecacd407d044a3ee9";
const BASE_URL = "https://api.themoviedb.org/3";
const IMAGE_URL = "https://image.tmdb.org/t/p/w500";

let movieStore = {};
let lastRetryFunction = null;
let currentUser = null;
let authMode = "login";

const urlParams = new URLSearchParams(window.location.search);
const movieId = urlParams.get("id");

function toggleMobileMenu() {
    const navActions = document.getElementById("navActions");
    if (navActions) navActions.classList.toggle("nav-open");
}

function closeMobileMenu() {
    const navActions = document.getElementById("navActions");
    if (navActions) navActions.classList.remove("nav-open");
}



function mascotAction(action = "wave", message = "Hi! I am Cine Buddy 🍿") {
    const buddy = document.getElementById("cineBuddy");
    const bubble = document.getElementById("buddyBubble");
    if (!buddy || !bubble) return;

    buddy.classList.remove("wave", "run", "jump", "celebrate", "sad", "panic", "point");
    void buddy.offsetWidth;
    buddy.classList.add(action);
    bubble.innerText = message;
    bubble.classList.add("show");

    clearTimeout(window.cineBuddyClassTimer);
    clearTimeout(window.cineBuddyBubbleTimer);

    window.cineBuddyClassTimer = setTimeout(function() {
        buddy.classList.remove(action);
    }, 1800);

    window.cineBuddyBubbleTimer = setTimeout(function() {
        bubble.classList.remove("show");
    }, 3200);
}

function getThemeLabel(theme) {
    if (theme === "gold") return "Gold";
    if (theme === "red") return "Red";
    return "Dark";
}

function applySavedTheme() {
    const savedTheme = localStorage.getItem("cineMatchTheme") || "dark";
    document.body.classList.remove("theme-gold", "theme-red");
    if (savedTheme === "gold") document.body.classList.add("theme-gold");
    if (savedTheme === "red") document.body.classList.add("theme-red");

    const themeName = document.getElementById("themeName");
    if (themeName) themeName.innerText = getThemeLabel(savedTheme);
}

function cycleTheme() {
    mascotAction("jump", "Theme changed! ✨");
    const currentTheme = localStorage.getItem("cineMatchTheme") || "dark";
    const nextTheme = currentTheme === "dark" ? "gold" : currentTheme === "gold" ? "red" : "dark";
    localStorage.setItem("cineMatchTheme", nextTheme);
    syncPreferencesToCloud({ theme: nextTheme });
    applySavedTheme();
}



function getAuthToken() { return ""; }

function setAuthToken(token) { localStorage.removeItem("cineMatchAuthToken"); }

function authHeaders() {
    const token = getAuthToken();
    return token ? { "Authorization": `Bearer ${token}` } : {};
}

async function authRequest(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...authHeaders(),
            ...(options.headers || {})
        }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success === false) throw new Error(data.error || "Request failed.");
    return data;
}

function openAuthModal(mode = "login") { alert("Login/online storage has been removed. Your data is saved in this browser using localStorage."); }

function closeAuthModal() {
    const modal = document.getElementById("authModal");
    if (modal) modal.classList.remove("show");
}

function toggleAuthMode() {
    authMode = authMode === "login" ? "signup" : "login";
    updateAuthModal();
}

function updateAuthModal() {
    const isSignup = authMode === "signup";
    const title = document.getElementById("authTitle");
    const name = document.getElementById("authName");
    const submit = document.getElementById("authSubmitBtn");
    const switchBtn = document.getElementById("authSwitchBtn");
    const message = document.getElementById("authMessage");
    if (title) title.innerText = isSignup ? "Create Account" : "Login";
    if (name) name.style.display = isSignup ? "block" : "none";
    if (submit) submit.innerText = isSignup ? "Create Account" : "Login";
    if (switchBtn) switchBtn.innerText = isSignup ? "Already have an account? Login" : "New user? Create account";
    if (message) { message.innerText = ""; message.className = ""; }
}

function setAuthMessage(text, type = "") {
    const message = document.getElementById("authMessage");
    if (message) { message.innerText = text; message.className = type; }
}

async function submitAuthForm() {
    try {
        const name = document.getElementById("authName").value.trim();
        const email = document.getElementById("authEmail").value.trim();
        const password = document.getElementById("authPassword").value;
        const endpoint = authMode === "signup" ? "/api/auth/signup" : "/api/auth/login";
        const payload = authMode === "signup" ? { name, email, password } : { email, password };
        setAuthMessage("Please wait...");
        const data = await authRequest(endpoint, { method: "POST", body: JSON.stringify(payload) });
        setAuthToken(data.token);
        applyUserData(data.user);
        refreshAuthUI();
        closeAuthModal();
        mascotAction("celebrate", `Welcome ${data.user.name}! Cloud saving is active ☁️`);
    } catch (error) {
        setAuthMessage(error.message, "error");
    }
}

function logoutUser() {
    setAuthToken("");
    currentUser = null;
    refreshAuthUI();
}

function refreshAuthUI() {
    const loginBtn = document.getElementById("authLoginBtn");
    const logoutBtn = document.getElementById("authLogoutBtn");
    const userName = document.getElementById("authUserName");
    if (loginBtn) loginBtn.style.display = currentUser ? "none" : "inline-block";
    if (logoutBtn) logoutBtn.style.display = currentUser ? "inline-block" : "none";
    if (userName) userName.innerText = currentUser ? `Hi, ${currentUser.name}` : "";
}

function applyUserData(user) {
    if (!user) return;
    currentUser = user;
    if (Array.isArray(user.watchlist)) localStorage.setItem("cineMatchWatchlist", JSON.stringify(user.watchlist));
    if (user.preferences && user.preferences.theme) localStorage.setItem("cineMatchTheme", user.preferences.theme);
    applySavedTheme();
    updateWatchlistCount();
}

async function loadLoggedInUser() { currentUser = null; }

async function syncWatchlistToCloud(watchlist) { return; }

async function syncPreferencesToCloud(preferences) { return; }

window.addEventListener("load", function() {
    setTimeout(function() {
        document.getElementById("introLoader").classList.add("hide-loader");
    }, 1000);
});

function goHome() {
    window.location.href = "index.html";
}

function goBack() {
    window.history.back();
}

function scrollToTop() {
    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}

window.addEventListener("scroll", function() {
    const backToTopBtn = document.getElementById("backToTopBtn");
    backToTopBtn.style.display = window.scrollY > 500 ? "block" : "none";
});

function showMoviePageError(message, retryFunction) {
    lastRetryFunction = retryFunction;

    document.getElementById("moviePageDetails").innerHTML = `
        <div class="error-box">
            <h3>Oops! Something went wrong.</h3>
            <p>${message}</p>
            <button onclick="retryLastMovieAction()">Retry</button>
        </div>
    `;
}

function retryLastMovieAction() {
    if (lastRetryFunction) {
        lastRetryFunction();
    }
}

function formatMoney(amount) {
    if (!amount || amount === 0) return "Unknown";
    return "$" + amount.toLocaleString();
}

function capitalizeLanguage(code) {
    const languages = {
        en: "English",
        hi: "Hindi",
        ja: "Japanese",
        ko: "Korean",
        fr: "French",
        es: "Spanish",
        ta: "Tamil",
        te: "Telugu"
    };

    return languages[code] || code || "Unknown";
}

function getWatchlist() {
    return JSON.parse(localStorage.getItem("cineMatchWatchlist")) || [];
}

function saveWatchlist(watchlist) {
    localStorage.setItem("cineMatchWatchlist", JSON.stringify(watchlist));
    syncWatchlistToCloud(watchlist);
}

function isMovieInWatchlist(movieId) {
    return getWatchlist().some(movie => Number(movie.id) === Number(movieId));
}

function updateWatchlistCount() {
    document.getElementById("watchlistCount").innerText = getWatchlist().length;
}

function toggleWatchlistFromPage(movieId) {
    let watchlist = getWatchlist();
    const movieExists = watchlist.some(movie => Number(movie.id) === Number(movieId));

    if (movieExists) {
        watchlist = watchlist.filter(movie => Number(movie.id) !== Number(movieId));
        mascotAction("sad", "Removed from watchlist 💔");
    } else {
        const movie = movieStore[movieId];
        if (!movie) return;
        watchlist.push(movie);
        mascotAction("celebrate", "Added to watchlist! ❤️");
    }

    saveWatchlist(watchlist);
    updateWatchlistCount();
    loadMovieDetails(movieId);
}

function showWatchlistFromMoviePage() {
    window.location.href = "index.html#popular";
}

async function loadMovieDetails(movieId) {
    mascotAction("run", "Loading movie details... 🎬");
    const moviePageDetails = document.getElementById("moviePageDetails");

    if (!movieId) {
        showMoviePageError("Movie ID not found in the URL.", function() {
            loadMovieDetails(movieId);
        });
        return;
    }

    moviePageDetails.innerHTML = `<p id="message">Loading movie details...</p>`;

    try {
        const response = await fetch(`${BASE_URL}/movie/${movieId}?api_key=${API_KEY}&language=en-US&append_to_response=videos,credits,recommendations`);
        const movie = await response.json();

        if (!movie || movie.success === false) {
            showMoviePageError("Movie details could not be found.", function() {
                loadMovieDetails(movieId);
            });
            return;
        }

        movieStore[movie.id] = movie;
        document.title = `CineMatch - ${movie.title}`;

        const poster = movie.poster_path ? IMAGE_URL + movie.poster_path : "https://via.placeholder.com/500x750?text=No+Image";
        const backdrop = movie.backdrop_path ? `https://image.tmdb.org/t/p/original${movie.backdrop_path}` : "";
        const genres = movie.genres && movie.genres.length > 0 ? movie.genres.map(genre => genre.name).join(", ") : "Unknown";
        const runtime = movie.runtime ? `${movie.runtime} minutes` : "Unknown";
        const year = movie.release_date ? movie.release_date.substring(0, 4) : "Unknown";
        const releaseDate = movie.release_date || "Unknown";
        const rating = movie.vote_average ? movie.vote_average.toFixed(1) : "N/A";
        const language = capitalizeLanguage(movie.original_language);
        const productionCompany = movie.production_companies && movie.production_companies.length > 0 ? movie.production_companies[0].name : "Unknown";
        const status = movie.status || "Unknown";
        const budget = formatMoney(movie.budget);
        const revenue = formatMoney(movie.revenue);

        const officialButton = movie.homepage
            ? `<a href="${movie.homepage}" target="_blank" class="official-btn">Official Website 🌐</a>`
            : "";

        const trailer = movie.videos && movie.videos.results
            ? movie.videos.results.find(video => video.site === "YouTube" && video.type === "Trailer")
            : null;

        const trailerHTML = trailer
            ? `
                <div class="trailer-box">
                    <h3 class="suggested-title">Trailer</h3>
                    <iframe src="https://www.youtube.com/embed/${trailer.key}" allowfullscreen></iframe>
                </div>
              `
            : `<p class="details-meta">Trailer not available.</p>`;

        const cast = movie.credits && movie.credits.cast
            ? movie.credits.cast.slice(0, 10).map(function(actor) {
                return `<button class="cast-chip" onclick="openActorDetails(${actor.id})">${actor.name}</button>`;
            }).join("")
            : "Cast information not available.";

        const savedInWatchlist = isMovieInWatchlist(movie.id);

        const watchlistButton = `
            <button 
                class="modal-watchlist-btn"
                onclick="toggleWatchlistFromPage(${movie.id})">
                ${savedInWatchlist ? "Remove from Watchlist 💔" : "Add to Watchlist ❤️"}
            </button>
        `;

        const suggestedMovies = movie.recommendations && movie.recommendations.results
            ? movie.recommendations.results.filter(item => item.poster_path).slice(0, 10)
            : [];

        let suggestedHTML = "";

        suggestedMovies.forEach(function(item) {
            const suggestedPoster = IMAGE_URL + item.poster_path;
            const suggestedTitle = item.title || item.name || "Unknown";

            suggestedHTML += `
                <div class="suggested-card" onclick="openMoviePage(${item.id})">
                    <img src="${suggestedPoster}" alt="${suggestedTitle}">
                    <h4>${suggestedTitle}</h4>
                </div>
            `;
        });

        mascotAction("point", "Here are the movie details 👉");

        moviePageDetails.innerHTML = `
            <div class="movie-page-hero" style="background-image: linear-gradient(rgba(10,14,26,0.75), rgba(10,14,26,0.95)), url('${backdrop}')">
                <div class="details-top movie-page-details-top">
                    <div class="details-poster">
                        <img src="${poster}" alt="${movie.title}">
                    </div>

                    <div class="details-info">
                        <h2>${movie.title}</h2>

                        <div class="details-meta">
                            ⭐ Rating: ${rating}<br>
                            📅 Year: ${year}<br>
                            ⏱ Runtime: ${runtime}<br>
                            🎭 Genre: ${genres}
                        </div>

                        <p class="details-overview">
                            ${movie.overview || "No description available."}
                        </p>

                        <div class="extra-details">
                            <div class="extra-box"><b>Language:</b><br>${language}</div>
                            <div class="extra-box"><b>Status:</b><br>${status}</div>
                            <div class="extra-box"><b>Release Date:</b><br>${releaseDate}</div>
                            <div class="extra-box"><b>Budget:</b><br>${budget}</div>
                            <div class="extra-box"><b>Revenue:</b><br>${revenue}</div>
                            <div class="extra-box"><b>Production:</b><br>${productionCompany}</div>
                        </div>

                        <div class="cast-list">
                            <b>Top Cast:</b><br>
                            ${cast}
                        </div>

                        ${watchlistButton}
                        ${officialButton}
                    </div>
                </div>
            </div>

            ${trailerHTML}

            <h3 class="suggested-title">Suggested Movies</h3>

            <div class="suggested-grid">
                ${suggestedHTML || "<p class='details-meta'>No suggested movies available.</p>"}
            </div>
        `;

    } catch (error) {
        showMoviePageError("Check your internet connection or API key, then try again.", function() {
            loadMovieDetails(movieId);
        });
    }
}

function openMoviePage(movieId) {
    window.location.href = `movie.html?id=${movieId}`;
}

async function openActorDetails(actorId) {
    const actorModal = document.getElementById("actorModal");
    const actorDetails = document.getElementById("actorDetails");

    actorModal.style.display = "block";
    actorDetails.innerHTML = `<p id="message">Loading actor details...</p>`;

    try {
        const response = await fetch(`${BASE_URL}/person/${actorId}?api_key=${API_KEY}&language=en-US&append_to_response=movie_credits`);
        const actor = await response.json();

        const actorPhoto = actor.profile_path ? IMAGE_URL + actor.profile_path : "https://via.placeholder.com/500x750?text=No+Image";
        const birthday = actor.birthday || "Unknown";
        const placeOfBirth = actor.place_of_birth || "Unknown";
        const knownFor = actor.known_for_department || "Unknown";
        const biography = actor.biography && actor.biography.trim() !== "" ? actor.biography : "Biography not available.";

        let actorMovies = actor.movie_credits && actor.movie_credits.cast ? actor.movie_credits.cast : [];

        actorMovies = actorMovies
            .filter(movie => movie.poster_path)
            .sort((a, b) => b.popularity - a.popularity)
            .slice(0, 10);

        let actorMoviesHTML = "";

        actorMovies.forEach(function(movie) {
            const poster = IMAGE_URL + movie.poster_path;
            const title = movie.title || movie.name || "Unknown";

            actorMoviesHTML += `
                <div class="actor-movie-card" onclick="openMoviePage(${movie.id})">
                    <img src="${poster}" alt="${title}">
                    <h4>${title}</h4>
                </div>
            `;
        });

        actorDetails.innerHTML = `
            <div class="actor-top">
                <div class="actor-photo">
                    <img src="${actorPhoto}" alt="${actor.name}">
                </div>

                <div class="actor-info">
                    <h2>${actor.name}</h2>

                    <div class="actor-meta">
                        🎭 Known For: ${knownFor}<br>
                        🎂 Birthday: ${birthday}<br>
                        📍 Place of Birth: ${placeOfBirth}
                    </div>

                    <p class="actor-bio">
                        ${biography}
                    </p>
                </div>
            </div>

            <h3 class="actor-movies-title">Popular Movies</h3>

            <div class="actor-movies-grid">
                ${actorMoviesHTML || "<p class='details-meta'>No popular movies available.</p>"}
            </div>
        `;

    } catch (error) {
        actorDetails.innerHTML = `
            <div class="error-box">
                <h3>Actor Details Failed</h3>
                <p>Could not load actor details.</p>
                <button onclick="openActorDetails(${actorId})">Retry</button>
            </div>
        `;
    }
}

function closeActorModal() {
    document.getElementById("actorModal").style.display = "none";
    document.getElementById("actorDetails").innerHTML = "";
}

const actorModalElement = document.getElementById("actorModal");

if (actorModalElement) {
    actorModalElement.addEventListener("click", function(event) {
        if (event.target.id === "actorModal") {
            closeActorModal();
        }
    });
}

async function initMoviePage() {
    applySavedTheme();
    refreshAuthUI();
    await loadLoggedInUser();
    setTimeout(function() { mascotAction("wave", "Movie details are loading 🍿"); }, 1300);
    updateWatchlistCount();
    loadMovieDetails(movieId);
}

initMoviePage();