const API_KEY = "15ae9a703071f88ecacd407d044a3ee9";
const BASE_URL = "https://api.themoviedb.org/3";
const IMAGE_URL = "https://image.tmdb.org/t/p/w500";

let currentPage = 1;
let currentMode = "popular";
let currentQuery = "";
let currentGenreId = "";
let movieStore = {};
let compareList = [];
let lastRetryFunction = null;
let quizAnswer = "";
let quizScore = 0;
let quizMode = localStorage.getItem("cineMatchQuizMode") || "poster";
let quizTimerInterval = null;
let quizTimeLeft = 15;
let quizLocked = false;
let quizHighScores = JSON.parse(localStorage.getItem("cineMatchQuizHighScores")) || { poster: 0, tagline: 0, cast: 0 };
let currentUser = null;
let authMode = "login";

window.addEventListener("load", function() {
    setTimeout(function() {
        document.getElementById("introLoader").classList.add("hide-loader");
    }, 1200);
});

function openMoviePage(movieId) {
    window.location.href = `movie.html?id=${movieId}`;
}

function getSelectedGenreId() {
    return document.getElementById("genreSelect").value;
}

function getSelectedGenreName() {
    const genreSelect = document.getElementById("genreSelect");
    if (genreSelect.value === "") return "";
    return genreSelect.options[genreSelect.selectedIndex].text;
}

function getFilterValues() {
    return {
        year: document.getElementById("filterYear").value,
        rating: document.getElementById("filterRating").value,
        language: document.getElementById("filterLanguage").value,
        sort: document.getElementById("filterSort").value
    };
}

function getTitleWithGenre(title) {
    const genreName = getSelectedGenreName();
    return genreName ? `${title} - ${genreName}` : title;
}

function showLoadMoreButton() {
    document.getElementById("loadMoreBtn").style.display = "inline-block";
}

function hideLoadMoreButton() {
    document.getElementById("loadMoreBtn").style.display = "none";
}

function showWatchlistActions() {
    document.getElementById("watchlistActions").style.display = "block";
}

function hideWatchlistActions() {
    document.getElementById("watchlistActions").style.display = "none";
}

function updateWatchlistCount() {
    document.getElementById("watchlistCount").innerText = getWatchlist().length;
}

function updateCompareCount() {
    document.getElementById("compareCount").innerText = compareList.length;
}

function showSkeletonCards(count = 10) {
    const movieGrid = document.getElementById("movieGrid");
    movieGrid.innerHTML = "";

    for (let i = 0; i < count; i++) {
        movieGrid.innerHTML += `<div class="skeleton-card"></div>`;
    }
}

function showErrorBox(message, retryFunction) {
    lastRetryFunction = retryFunction;

    document.getElementById("movieGrid").innerHTML = `
        <div class="error-box">
            <h3>Oops! Something went wrong.</h3>
            <p>${message}</p>
            <button onclick="retryLastAction()">Retry</button>
        </div>
    `;

    document.getElementById("message").innerText = "";
    hideLoadMoreButton();
}

function retryLastAction() {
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

function filterAndSortMovies(movies) {
    const selectedGenreId = getSelectedGenreId();
    const filters = getFilterValues();

    let filteredMovies = movies.filter(function(movie) {
        if (selectedGenreId && (!movie.genre_ids || !movie.genre_ids.includes(Number(selectedGenreId)))) return false;
        if (filters.year && Number((movie.release_date || "0").substring(0, 4)) < Number(filters.year)) return false;
        if (filters.rating && Number(movie.vote_average || 0) < Number(filters.rating)) return false;
        if (filters.language && movie.original_language !== filters.language) return false;
        return true;
    });

    if (filters.sort === "rating") filteredMovies.sort((a, b) => Number(b.vote_average || 0) - Number(a.vote_average || 0));
    if (filters.sort === "newest") filteredMovies.sort((a, b) => (b.release_date || "").localeCompare(a.release_date || ""));
    if (filters.sort === "title") filteredMovies.sort((a, b) => (a.title || "").localeCompare(b.title || ""));

    return filteredMovies;
}

function applyFilters() {
    if (document.getElementById("sectionHeading").innerText === "My Watchlist") {
        showWatchlist();
        return;
    }

    currentPage = 1;
    reloadCurrentMode();
}

function clearFilters() {
    document.getElementById("genreSelect").value = "";
    document.getElementById("filterYear").value = "";
    document.getElementById("filterRating").value = "";
    document.getElementById("filterLanguage").value = "";
    document.getElementById("filterSort").value = "popularity";

    currentMode = "popular";
    currentPage = 1;
    currentGenreId = "";

    getPopularMovies();
}

function reloadCurrentMode() {
    if (currentMode === "popular") getPopularMovies();
    else if (currentMode === "trending") getTrendingMovies();
    else if (currentMode === "trendingWeek") getTrendingWeekMovies();
    else if (currentMode === "nowPlaying") getNowPlayingMovies();
    else if (currentMode === "topRated") getTopRatedMovies();
    else if (currentMode === "search") searchMovies();
    else if (currentMode === "genre") discoverMovies(currentGenreId, `${getSelectedGenreName()} Movies`);
    else getPopularMovies();
}

function buildDiscoverUrl(page, genreId = "") {
    const filters = getFilterValues();
    let sortBy = "popularity.desc";

    if (filters.sort === "rating") sortBy = "vote_average.desc";
    if (filters.sort === "newest") sortBy = "primary_release_date.desc";
    if (filters.sort === "title") sortBy = "original_title.asc";

    let url = `${BASE_URL}/discover/movie?api_key=${API_KEY}&sort_by=${sortBy}&language=en-US&page=${page}`;

    if (genreId) url += `&with_genres=${genreId}`;
    if (filters.year) url += `&primary_release_date.gte=${filters.year}-01-01`;
    if (filters.rating) url += `&vote_average.gte=${filters.rating}`;
    if (filters.language) url += `&with_original_language=${filters.language}`;

    return url;
}

async function getPopularMovies(shouldScroll = true) {
    hideWatchlistActions();

    currentMode = "popular";
    currentPage = 1;

    document.getElementById("sectionHeading").innerText = getTitleWithGenre("Popular Movies");
    document.getElementById("message").innerText = "Loading movies...";
    showSkeletonCards();

    const selectedGenreId = getSelectedGenreId();
    const filters = getFilterValues();

    let url = "";

    if (selectedGenreId || filters.year || filters.rating || filters.language || filters.sort !== "popularity") {
        url = buildDiscoverUrl(currentPage, selectedGenreId);
    } else {
        url = `${BASE_URL}/movie/popular?api_key=${API_KEY}&language=en-US&page=${currentPage}`;
    }

    await loadMoviesFromAPI(url, false, getPopularMovies);
    if (shouldScroll) {
        document.getElementById("popular").scrollIntoView({ behavior: "smooth" });
    }
}

async function getTrendingMovies() {
    hideWatchlistActions();

    currentMode = "trending";
    currentPage = 1;

    document.getElementById("sectionHeading").innerText = getTitleWithGenre("Trending Today");
    document.getElementById("message").innerText = "Loading trending movies...";
    showSkeletonCards();

    await loadMoviesFromAPI(`${BASE_URL}/trending/movie/day?api_key=${API_KEY}&language=en-US&page=${currentPage}`, false, getTrendingMovies);
    document.getElementById("popular").scrollIntoView({ behavior: "smooth" });
}

async function getTrendingWeekMovies() {
    hideWatchlistActions();

    currentMode = "trendingWeek";
    currentPage = 1;

    document.getElementById("sectionHeading").innerText = getTitleWithGenre("Trending This Week");
    document.getElementById("message").innerText = "Loading weekly trending movies...";
    showSkeletonCards();

    await loadMoviesFromAPI(`${BASE_URL}/trending/movie/week?api_key=${API_KEY}&language=en-US&page=${currentPage}`, false, getTrendingWeekMovies);
    document.getElementById("popular").scrollIntoView({ behavior: "smooth" });
}

async function getNowPlayingMovies() {
    hideWatchlistActions();

    currentMode = "nowPlaying";
    currentPage = 1;

    document.getElementById("sectionHeading").innerText = getTitleWithGenre("Now Playing Movies");
    document.getElementById("message").innerText = "Loading latest movies...";
    showSkeletonCards();

    await loadMoviesFromAPI(`${BASE_URL}/movie/now_playing?api_key=${API_KEY}&language=en-US&page=${currentPage}`, false, getNowPlayingMovies);
    document.getElementById("popular").scrollIntoView({ behavior: "smooth" });
}

async function getTopRatedMovies() {
    hideWatchlistActions();

    currentMode = "topRated";
    currentPage = 1;

    document.getElementById("sectionHeading").innerText = getTitleWithGenre("Top Rated Movies");
    document.getElementById("message").innerText = "Loading top rated movies...";
    showSkeletonCards();

    await loadMoviesFromAPI(`${BASE_URL}/movie/top_rated?api_key=${API_KEY}&language=en-US&page=${currentPage}`, false, getTopRatedMovies);
    document.getElementById("popular").scrollIntoView({ behavior: "smooth" });
}

async function searchMovies() {
    mascotAction("run", "Searching your movie... 🔎");
    hideWatchlistActions();

    const query = document.getElementById("searchInput").value.trim();

    if (query === "") {
        alert("Please type a movie name.");
        return;
    }

    currentMode = "search";
    currentPage = 1;
    currentQuery = query;

    document.getElementById("sectionHeading").innerText = `Search Results: ${query}`;
    document.getElementById("message").innerText = "Searching movies...";
    showSkeletonCards();

    await loadMoviesFromAPI(`${BASE_URL}/search/movie?api_key=${API_KEY}&query=${encodeURIComponent(query)}&language=en-US&page=${currentPage}`, false, searchMovies);
    document.getElementById("popular").scrollIntoView({ behavior: "smooth" });
}

async function discoverMovies(genreId, title = "Recommended Movies") {
    mascotAction("run", "Running to find movies for you! 🎬");
    hideWatchlistActions();

    currentMode = "genre";
    currentPage = 1;
    currentGenreId = genreId;

    document.getElementById("genreSelect").value = genreId;
    document.getElementById("sectionHeading").innerText = title;
    document.getElementById("message").innerText = "Finding movies...";
    showSkeletonCards();

    await loadMoviesFromAPI(buildDiscoverUrl(currentPage, genreId), false, function() {
        discoverMovies(genreId, title);
    });

    document.getElementById("popular").scrollIntoView({ behavior: "smooth" });
}

async function loadMoviesFromAPI(url, append = false, retryFunction = null) {
    try {
        const response = await fetch(url);
        const data = await response.json();

        if (!data.results || data.results.length === 0) {
            if (!append) document.getElementById("movieGrid").innerHTML = "";
            document.getElementById("message").innerText = "No movies found.";
            hideLoadMoreButton();
            return;
        }

        let movies = data.results;

        if (currentMode !== "popular" && currentMode !== "genre") {
            movies = filterAndSortMovies(movies);
        }

        if (movies.length === 0) {
            if (!append) document.getElementById("movieGrid").innerHTML = "";
            document.getElementById("message").innerText = "No matching movies on this page. Try Load More or change filters.";

            if (data.page < data.total_pages) showLoadMoreButton();
            else hideLoadMoreButton();

            return;
        }

        displayMovies(movies, append);
        if (!append) mascotAction("point", "I found some movies! 👉");

        if (data.page < data.total_pages) showLoadMoreButton();
        else hideLoadMoreButton();

    } catch (error) {
        showErrorBox("Check your internet connection or API key, then try again.", retryFunction || reloadCurrentMode);
    }
}

async function loadMoreMovies() {
    currentPage++;

    const btn = document.getElementById("loadMoreBtn");
    btn.innerText = "Loading...";

    let url = "";
    const selectedGenreId = getSelectedGenreId();

    if (currentMode === "popular") {
        const filters = getFilterValues();

        if (selectedGenreId || filters.year || filters.rating || filters.language || filters.sort !== "popularity") {
            url = buildDiscoverUrl(currentPage, selectedGenreId);
        } else {
            url = `${BASE_URL}/movie/popular?api_key=${API_KEY}&language=en-US&page=${currentPage}`;
        }
    }

    else if (currentMode === "trending") url = `${BASE_URL}/trending/movie/day?api_key=${API_KEY}&language=en-US&page=${currentPage}`;
    else if (currentMode === "trendingWeek") url = `${BASE_URL}/trending/movie/week?api_key=${API_KEY}&language=en-US&page=${currentPage}`;
    else if (currentMode === "nowPlaying") url = `${BASE_URL}/movie/now_playing?api_key=${API_KEY}&language=en-US&page=${currentPage}`;
    else if (currentMode === "topRated") url = `${BASE_URL}/movie/top_rated?api_key=${API_KEY}&language=en-US&page=${currentPage}`;
    else if (currentMode === "search") url = `${BASE_URL}/search/movie?api_key=${API_KEY}&query=${encodeURIComponent(currentQuery)}&language=en-US&page=${currentPage}`;
    else if (currentMode === "genre") url = buildDiscoverUrl(currentPage, currentGenreId || selectedGenreId);

    if (url) {
        await loadMoviesFromAPI(url, true, loadMoreMovies);
    }

    btn.innerText = "Load More";
}

async function surpriseMe() {
    hideWatchlistActions();
    hideLoadMoreButton();

    document.getElementById("sectionHeading").innerText = "Surprise Pick 🎲";
    document.getElementById("message").innerText = "Finding a random movie for you...";
    showSkeletonCards(1);

    const randomPage = Math.floor(Math.random() * 20) + 1;
    const url = buildDiscoverUrl(randomPage, getSelectedGenreId());

    try {
        const response = await fetch(url);
        const data = await response.json();

        const cleanMovies = data.results.filter(movie => movie.poster_path && movie.overview);
        const randomMovie = cleanMovies[Math.floor(Math.random() * cleanMovies.length)];

        if (!randomMovie) {
            showErrorBox("No good random movie found. Try clearing filters.", surpriseMe);
            return;
        }

        displayMovies([randomMovie], false);
        document.getElementById("message").innerText = "Here is your surprise movie!";
        document.getElementById("popular").scrollIntoView({ behavior: "smooth" });

    } catch (error) {
        showErrorBox("Random picker failed. Please try again.", surpriseMe);
    }
}

async function loadGenres() {
    try {
        const genreSelect = document.getElementById("genreSelect");
        genreSelect.innerHTML = `<option value="">Genre</option>`;

        const response = await fetch(`${BASE_URL}/genre/movie/list?api_key=${API_KEY}&language=en-US`);
        const data = await response.json();

        data.genres.forEach(function(genre) {
            const option = document.createElement("option");
            option.value = genre.id;
            option.textContent = genre.name;
            genreSelect.appendChild(option);
        });

    } catch (error) {
        console.log("Could not load genres:", error);
    }
}

function searchByGenre() {
    const genreSelect = document.getElementById("genreSelect");
    const genreId = genreSelect.value;
    const genreName = genreSelect.options[genreSelect.selectedIndex].text;

    currentPage = 1;

    if (genreId === "") {
        currentGenreId = "";
        reloadCurrentMode();
        return;
    }

    if (["trending", "trendingWeek", "topRated", "nowPlaying", "search"].includes(currentMode)) {
        reloadCurrentMode();
        return;
    }

    discoverMovies(genreId, `${genreName} Movies`);
}

function showActorSearch() {
    const actorPanel = document.getElementById("actorPanel");

    if (actorPanel.style.display === "flex") {
        actorPanel.style.display = "none";
    } else {
        actorPanel.style.display = "flex";
        document.getElementById("actorInput").focus();
    }
}

async function searchByActor() {
    hideWatchlistActions();
    hideLoadMoreButton();

    const actorName = document.getElementById("actorInput").value.trim();

    if (actorName === "") {
        alert("Please type an actor name.");
        return;
    }

    document.getElementById("sectionHeading").innerText = `Movies by ${actorName}`;
    document.getElementById("message").innerText = "Searching actor...";
    showSkeletonCards();
    document.getElementById("actorSuggestions").style.display = "none";

    try {
        const personResponse = await fetch(`${BASE_URL}/search/person?api_key=${API_KEY}&query=${encodeURIComponent(actorName)}&language=en-US&page=1`);
        const personData = await personResponse.json();

        if (!personData.results || personData.results.length === 0) {
            document.getElementById("movieGrid").innerHTML = "";
            document.getElementById("message").innerText = "No actor found.";
            return;
        }

        const actor = personData.results.find(person => person.known_for_department === "Acting") || personData.results[0];

        const creditsResponse = await fetch(`${BASE_URL}/person/${actor.id}/movie_credits?api_key=${API_KEY}&language=en-US`);
        const creditsData = await creditsResponse.json();

        let actorMovies = creditsData.cast || [];

        actorMovies = actorMovies
            .filter(movie => movie.poster_path)
            .sort((a, b) => b.popularity - a.popularity)
            .slice(0, 20);

        actorMovies = filterAndSortMovies(actorMovies);

        document.getElementById("sectionHeading").innerText = `Movies by ${actor.name}`;
        displayMovies(actorMovies);

    } catch (error) {
        showErrorBox("Could not load actor movies. Please try again.", searchByActor);
    }

    document.getElementById("popular").scrollIntoView({ behavior: "smooth" });
}

let actorSearchTimer;

document.getElementById("actorInput").addEventListener("input", function() {
    clearTimeout(actorSearchTimer);

    const actorName = document.getElementById("actorInput").value.trim();

    if (actorName.length < 2) {
        document.getElementById("actorSuggestions").style.display = "none";
        document.getElementById("actorSuggestions").innerHTML = "";
        return;
    }

    actorSearchTimer = setTimeout(function() {
        showActorSuggestions(actorName);
    }, 400);
});

async function showActorSuggestions(actorName) {
    const suggestionsBox = document.getElementById("actorSuggestions");

    try {
        const response = await fetch(`${BASE_URL}/search/person?api_key=${API_KEY}&query=${encodeURIComponent(actorName)}&language=en-US&page=1`);
        const data = await response.json();

        suggestionsBox.innerHTML = "";

        if (!data.results || data.results.length === 0) {
            suggestionsBox.style.display = "none";
            return;
        }

        const actors = data.results.filter(person => person.known_for_department === "Acting").slice(0, 6);

        actors.forEach(function(actor) {
            const div = document.createElement("div");
            div.className = "suggestion-item";
            div.innerText = actor.name;

            div.onclick = function() {
                document.getElementById("actorInput").value = actor.name;
                suggestionsBox.style.display = "none";
                searchByActor();
            };

            suggestionsBox.appendChild(div);
        });

        suggestionsBox.style.display = "block";

    } catch (error) {
        suggestionsBox.style.display = "none";
    }
}

document.addEventListener("click", function(event) {
    const actorPanel = document.getElementById("actorPanel");

    if (!actorPanel.contains(event.target)) {
        document.getElementById("actorSuggestions").style.display = "none";
    }
});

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

function toggleWatchlist(event, movieId) {
    event.stopPropagation();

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

    if (document.getElementById("sectionHeading").innerText === "My Watchlist") {
        showWatchlist();
    } else {
        updateWatchlistButtons(movieId);
    }
}

function updateWatchlistButtons(movieId) {
    const buttons = document.querySelectorAll(`[data-movie-id="${movieId}"]`);

    buttons.forEach(function(button) {
        if (isMovieInWatchlist(movieId)) {
            button.innerText = "♥";
            button.classList.add("saved");
        } else {
            button.innerText = "♡";
            button.classList.remove("saved");
        }
    });
}

function showWatchlist() {
    hideLoadMoreButton();
    showWatchlistActions();

    let watchlist = filterAndSortMovies(getWatchlist());

    document.getElementById("sectionHeading").innerText = "My Watchlist";
    document.getElementById("movieGrid").innerHTML = "";

    if (watchlist.length === 0) {
        document.getElementById("message").innerText = "Your watchlist is empty or no saved movies match the filters.";
        document.getElementById("popular").scrollIntoView({ behavior: "smooth" });
        return;
    }

    document.getElementById("message").innerText = "";
    displayMovies(watchlist);
    document.getElementById("popular").scrollIntoView({ behavior: "smooth" });
}

function clearWatchlist() {
    const confirmClear = confirm("Are you sure you want to clear your full watchlist?");
    if (!confirmClear) return;

    localStorage.removeItem("cineMatchWatchlist");
    syncWatchlistToCloud([]);
    updateWatchlistCount();
    showWatchlist();
}

function isMovieInCompare(movieId) {
    return compareList.some(id => Number(id) === Number(movieId));
}

function toggleCompare(event, movieId) {
    event.stopPropagation();

    if (isMovieInCompare(movieId)) {
        compareList = compareList.filter(id => Number(id) !== Number(movieId));
    } else {
        if (compareList.length >= 2) {
            alert("You can compare only 2 movies at a time. Clear compare and choose again.");
            return;
        }

        compareList.push(movieId);
    }

    updateCompareCount();
    updateCompareButtons(movieId);

    if (compareList.length === 2) {
        openCompareModal();
    }
}

function updateCompareButtons(movieId) {
    const buttons = document.querySelectorAll(`[data-compare-id="${movieId}"]`);

    buttons.forEach(function(button) {
        if (isMovieInCompare(movieId)) {
            button.innerText = "✓";
            button.classList.add("selected");
        } else {
            button.innerText = "⚖";
            button.classList.remove("selected");
        }
    });
}

function updateAllCompareButtons() {
    const buttons = document.querySelectorAll(".compare-btn");

    buttons.forEach(function(button) {
        const movieId = button.getAttribute("data-compare-id");

        if (isMovieInCompare(movieId)) {
            button.innerText = "✓";
            button.classList.add("selected");
        } else {
            button.innerText = "⚖";
            button.classList.remove("selected");
        }
    });
}

async function openCompareModal() {
    const compareModal = document.getElementById("compareModal");
    const compareDetails = document.getElementById("compareDetails");

    compareModal.style.display = "block";

    if (compareList.length < 2) {
        compareDetails.innerHTML = `
            <h2 class="suggested-title">Movie Compare</h2>
            <p class="details-meta">Select 2 movies using the ⚖ button on movie cards.</p>
            <button class="clear-compare-btn" onclick="clearCompare()">Clear Compare</button>
        `;
        return;
    }

    compareDetails.innerHTML = `<p id="message">Loading comparison...</p>`;

    try {
        const movieOne = await fetchMovieDetails(compareList[0]);
        const movieTwo = await fetchMovieDetails(compareList[1]);

        const ratingOne = Number(movieOne.vote_average || 0);
        const ratingTwo = Number(movieTwo.vote_average || 0);

        let betterRating = "Both have equal rating";
        if (ratingOne > ratingTwo) betterRating = movieOne.title;
        else if (ratingTwo > ratingOne) betterRating = movieTwo.title;

        compareDetails.innerHTML = `
            <h2 class="suggested-title">Movie Compare</h2>

            <div class="compare-grid">
                ${createCompareCard(movieOne)}
                ${createCompareCard(movieTwo)}
            </div>

            <div class="compare-winner">
                ⭐ Higher rated movie: ${betterRating}
            </div>

            <button class="clear-compare-btn" onclick="clearCompare()">Clear Compare</button>
        `;

    } catch (error) {
        compareDetails.innerHTML = `
            <div class="error-box">
                <h3>Compare Failed</h3>
                <p>Could not compare movies. Please try again.</p>
                <button onclick="openCompareModal()">Retry</button>
            </div>
        `;
    }
}

async function fetchMovieDetails(movieId) {
    const response = await fetch(`${BASE_URL}/movie/${movieId}?api_key=${API_KEY}&language=en-US`);
    return await response.json();
}

function createCompareCard(movie) {
    const poster = movie.poster_path ? IMAGE_URL + movie.poster_path : "https://via.placeholder.com/500x750?text=No+Image";

    const genres = movie.genres && movie.genres.length > 0
        ? movie.genres.map(genre => genre.name).join(", ")
        : "Unknown";

    return `
        <div class="compare-card">
            <img src="${poster}" alt="${movie.title}">
            <h3>${movie.title}</h3>
            <div class="compare-row"><b>Rating:</b> ${movie.vote_average ? movie.vote_average.toFixed(1) : "N/A"}</div>
            <div class="compare-row"><b>Year:</b> ${movie.release_date ? movie.release_date.substring(0, 4) : "Unknown"}</div>
            <div class="compare-row"><b>Runtime:</b> ${movie.runtime ? movie.runtime + " minutes" : "Unknown"}</div>
            <div class="compare-row"><b>Genre:</b> ${genres}</div>
            <div class="compare-row"><b>Language:</b> ${capitalizeLanguage(movie.original_language)}</div>
            <div class="compare-row"><b>Budget:</b> ${formatMoney(movie.budget)}</div>
            <div class="compare-row"><b>Revenue:</b> ${formatMoney(movie.revenue)}</div>
            <div class="compare-row"><b>Status:</b> ${movie.status || "Unknown"}</div>
        </div>
    `;
}

function clearCompare() {
    compareList = [];
    updateCompareCount();
    updateAllCompareButtons();
    closeCompareModal();
}

function closeCompareModal() {
    document.getElementById("compareModal").style.display = "none";
    document.getElementById("compareDetails").innerHTML = "";
}

const compareModalElement = document.getElementById("compareModal");

if (compareModalElement) {
    compareModalElement.addEventListener("click", function(event) {
        if (event.target.id === "compareModal") {
            closeCompareModal();
        }
    });
}

function displayMovies(movies, append = false) {
    const movieGrid = document.getElementById("movieGrid");
    const message = document.getElementById("message");

    if (!append) movieGrid.innerHTML = "";

    if (!movies || movies.length === 0) {
        message.innerText = "No movies found.";
        return;
    }

    message.innerText = "";

    movies.forEach(function(movie) {
        movieStore[movie.id] = movie;

        const movieTitle = movie.title || movie.name || "Unknown Movie";
        const poster = movie.poster_path ? IMAGE_URL + movie.poster_path : "https://via.placeholder.com/500x750?text=No+Image";
        const rating = movie.vote_average ? Number(movie.vote_average).toFixed(1) : "N/A";
        const year = movie.release_date ? movie.release_date.substring(0, 4) : "Unknown";
        const overview = movie.overview ? movie.overview.substring(0, 95) + "..." : "No description available.";
        const saved = isMovieInWatchlist(movie.id);
        const selectedCompare = isMovieInCompare(movie.id);

        const card = `
            <div class="card" onclick="openMoviePage(${movie.id})">
                <div class="poster">
                    <button 
                        class="watchlist-btn ${saved ? "saved" : ""}" 
                        data-movie-id="${movie.id}"
                        onclick="toggleWatchlist(event, ${movie.id})">
                        ${saved ? "♥" : "♡"}
                    </button>

                    <button 
                        class="compare-btn ${selectedCompare ? "selected" : ""}"
                        data-compare-id="${movie.id}"
                        onclick="toggleCompare(event, ${movie.id})">
                        ${selectedCompare ? "✓" : "⚖"}
                    </button>

                    <img src="${poster}" alt="${movieTitle}">
                    <span class="rating">⭐ ${rating}</span>
                </div>

                <div class="card-content">
                    <h3>${movieTitle}</h3>
                    <p class="genre">${year}</p>
                    <p>${overview}</p>
                </div>
            </div>
        `;

        movieGrid.innerHTML += card;
    });
}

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
    mascotAction("jump", "New cinema theme activated ✨");
    const currentTheme = localStorage.getItem("cineMatchTheme") || "dark";
    const nextTheme = currentTheme === "dark" ? "gold" : currentTheme === "gold" ? "red" : "dark";
    localStorage.setItem("cineMatchTheme", nextTheme);
    syncPreferencesToCloud({ theme: nextTheme });
    applySavedTheme();
}

async function showQuizGame() {
    mascotAction("wave", "Quiz time! I will cheer for you 🎮");
    const quizSection = document.getElementById("quizSection");

    if (!quizSection) return;

    quizSection.style.display = "block";
    quizSection.classList.add("quiz-open");
    quizSection.scrollIntoView({ behavior: "smooth", block: "start" });
    updateQuizStats();
    startQuiz();
}

function hideQuizGame() {
    const quizSection = document.getElementById("quizSection");
    const quizResult = document.getElementById("quizResult");
    const quizOptions = document.getElementById("quizOptions");
    const quizPoster = document.getElementById("quizPoster");
    const quizClue = document.getElementById("quizClue");

    if (!quizSection) return;

    stopQuizTimer();
    quizSection.style.display = "none";
    quizSection.classList.remove("quiz-open");

    if (quizResult) quizResult.innerText = "";
    if (quizOptions) quizOptions.innerHTML = "";
    if (quizPoster) quizPoster.removeAttribute("src");
    if (quizClue) quizClue.innerText = "";

    const quizPromo = document.getElementById("quizPromo");
    if (quizPromo) quizPromo.scrollIntoView({ behavior: "smooth", block: "center" });
}

function setQuizMode(mode) {
    quizMode = mode;
    localStorage.setItem("cineMatchQuizMode", mode);
    quizScore = 0;
    document.querySelectorAll(".quiz-mode-btn").forEach(function(button) {
        button.classList.toggle("active", button.getAttribute("data-mode") === mode);
    });
    updateQuizStats();
    startQuiz();
}

function updateQuizModeButtons() {
    document.querySelectorAll(".quiz-mode-btn").forEach(function(button) {
        button.classList.toggle("active", button.getAttribute("data-mode") === quizMode);
    });
}

function updateQuizStats() {
    const score = document.getElementById("quizScore");
    const highScore = document.getElementById("quizHighScore");
    const timer = document.getElementById("quizTimer");

    if (score) score.innerText = `Score: ${quizScore}`;
    if (highScore) highScore.innerText = `High Score: ${quizHighScores[quizMode] || 0}`;
    if (timer) timer.innerText = `⏱ Time: ${quizTimeLeft}s`;
}

function saveQuizHighScore() {
    if (quizScore > (quizHighScores[quizMode] || 0)) {
        quizHighScores[quizMode] = quizScore;
        localStorage.setItem("cineMatchQuizHighScores", JSON.stringify(quizHighScores));
        syncQuizScoresToCloud();
    }
    updateQuizStats();
}

function resetQuizScore() {
    quizScore = 0;
    quizHighScores[quizMode] = 0;
    localStorage.setItem("cineMatchQuizHighScores", JSON.stringify(quizHighScores));
    syncQuizScoresToCloud();
    updateQuizStats();
    startQuiz();
}

function stopQuizTimer() {
    if (quizTimerInterval) clearInterval(quizTimerInterval);
    quizTimerInterval = null;
}

function startQuizTimer() {
    stopQuizTimer();
    quizTimeLeft = 15;
    quizLocked = false;
    updateQuizStats();

    quizTimerInterval = setInterval(function() {
        quizTimeLeft--;
        updateQuizStats();

        if (quizTimeLeft === 5) mascotAction("panic", "Only 5 seconds left! ⏰");

        if (quizTimeLeft <= 0) {
            stopQuizTimer();
            checkQuizAnswer(null);
        }
    }, 1000);
}

function shuffleArray(items) {
    return items.sort(() => 0.5 - Math.random());
}

async function getQuizMovies() {
    const randomPage = Math.floor(Math.random() * 8) + 1;
    const response = await fetch(`${BASE_URL}/movie/popular?api_key=${API_KEY}&language=en-US&page=${randomPage}`);
    const data = await response.json();
    if (!data.results) throw new Error("Quiz movies not found");
    return data.results.filter(movie => movie.poster_path && movie.title && movie.overview).slice(0, 14);
}

async function startQuiz() {
    const quizQuestion = document.getElementById("quizQuestion");
    const quizPoster = document.getElementById("quizPoster");
    const quizOptions = document.getElementById("quizOptions");
    const quizResult = document.getElementById("quizResult");
    const quizClue = document.getElementById("quizClue");

    if (!quizQuestion || !quizPoster || !quizOptions || !quizResult || !quizClue) return;

    stopQuizTimer();
    updateQuizModeButtons();
    quizResult.innerText = "";
    quizResult.className = "";
    quizClue.innerText = "";
    quizPoster.style.display = quizMode === "poster" ? "block" : "none";
    quizPoster.removeAttribute("src");
    quizOptions.innerHTML = `<div class="quiz-loading">Loading quiz...</div>`;

    try {
        const movies = await getQuizMovies();
        const selectedMovies = shuffleArray(movies).slice(0, 4);
        const correctMovie = selectedMovies[Math.floor(Math.random() * selectedMovies.length)];

        if (!correctMovie || selectedMovies.length < 4) throw new Error("Not enough quiz options");

        quizAnswer = correctMovie.title;
        quizOptions.innerHTML = "";

        if (quizMode === "poster") {
            quizQuestion.innerText = "Guess the movie from the poster";
            quizPoster.src = IMAGE_URL + correctMovie.poster_path;
            quizPoster.alt = `Poster quiz for ${correctMovie.title}`;
            quizPoster.style.display = "block";
        }

        if (quizMode === "tagline") {
            quizQuestion.innerText = "Guess the movie from this plot clue";
            quizClue.innerText = correctMovie.overview.length > 210 ? correctMovie.overview.substring(0, 210) + "..." : correctMovie.overview;
        }

        if (quizMode === "cast") {
            quizQuestion.innerText = "Guess the movie from the cast";
            const detailsResponse = await fetch(`${BASE_URL}/movie/${correctMovie.id}?api_key=${API_KEY}&language=en-US&append_to_response=credits`);
            const details = await detailsResponse.json();
            const castNames = details.credits && details.credits.cast
                ? details.credits.cast.slice(0, 4).map(actor => actor.name).join(" • ")
                : "Cast clue unavailable. Use the options below.";
            quizClue.innerText = castNames;
        }

        shuffleArray(selectedMovies).forEach(function(movie, index) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "quiz-option-btn";
            button.dataset.answer = movie.title;
            button.innerHTML = `<span>${String.fromCharCode(65 + index)}</span>${movie.title}`;
            button.onclick = function() {
                checkQuizAnswer(movie.title);
            };
            quizOptions.appendChild(button);
        });

        startQuizTimer();

    } catch (error) {
        stopQuizTimer();
        quizOptions.innerHTML = `
            <div class="error-box quiz-error-box">
                <h3>Quiz Failed</h3>
                <p>Could not load quiz question.</p>
                <button onclick="startQuiz()">Retry</button>
            </div>
        `;
    }
}

function checkQuizAnswer(answer) {
    if (quizLocked) return;
    quizLocked = true;
    stopQuizTimer();

    const quizResult = document.getElementById("quizResult");
    const optionButtons = document.querySelectorAll(".quiz-option-btn");

    optionButtons.forEach(function(button) {
        button.disabled = true;

        if (button.dataset.answer === quizAnswer) {
            button.classList.add("correct-answer");
        }

        if (answer && button.dataset.answer === answer && answer !== quizAnswer) {
            button.classList.add("wrong-answer");
        }
    });

    if (answer === quizAnswer) {
        quizScore++;
        mascotAction("celebrate", "Correct! You are a movie genius 🎉");
        quizResult.innerText = "Correct! 🎉 Next question coming up...";
        quizResult.className = "quiz-correct";
        saveQuizHighScore();
        setTimeout(function() {
            const quizSection = document.getElementById("quizSection");
            if (quizSection && quizSection.style.display !== "none") startQuiz();
        }, 900);
    } else if (answer === null) {
        mascotAction("panic", "Time up! Try the next one ⏰");
        quizResult.innerText = `Time up! Correct answer: ${quizAnswer}`;
        quizResult.className = "quiz-wrong";
        saveQuizHighScore();
    } else {
        mascotAction("sad", "Oops! Next one will be yours 😵");
        quizResult.innerText = `Wrong! Correct answer: ${quizAnswer}`;
        quizResult.className = "quiz-wrong";
        saveQuizHighScore();
    }
}

function containsAny(text, words) {
    return words.some(word => text.includes(word));
}

function escapeHTML(text) {
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function cleanMovieName(text) {
    const rawText = String(text || "").trim();
    const patterns = [
        /(?:recommend|suggest|show|find|give)\s+(?:me\s+)?(?:a\s+)?(?:movie|film|movies|films)?\s*(?:that\s+is\s+)?(?:similar\s+to|like)\s+(.+)/i,
        /(?:movies|movie|films|film|something)\s+(?:similar\s+to|like)\s+(.+)/i,
        /(?:similar\s+to)\s+(.+)/i,
        /(?:like)\s+(.+)/i
    ];

    for (const pattern of patterns) {
        const match = rawText.match(pattern);
        if (match && match[1]) {
            return match[1]
                .replace(/[?.!]+$/g, "")
                .replace(/please/gi, "")
                .replace(/movie/gi, "")
                .replace(/movies/gi, "")
                .replace(/film/gi, "")
                .replace(/films/gi, "")
                .trim();
        }
    }

    return rawText
        .replace(/movies?\s+like/gi, "")
        .replace(/films?\s+like/gi, "")
        .replace(/something\s+like/gi, "")
        .replace(/similar\s+to/gi, "")
        .replace(/recommend|suggest|show|find|give\s+me/gi, "")
        .trim();
}

function setAIResponse(title, reason, tips = []) {
    const aiResponse = document.getElementById("aiResponse");
    const tipHTML = tips.length > 0
        ? `<div class="ai-mini-tips">${tips.map(tip => `<span>${escapeHTML(tip)}</span>`).join("")}</div>`
        : "";

    aiResponse.innerHTML = `
        <b>Cine AI:</b> ${title}<br>
        <span>${reason}</span>
        ${tipHTML}
    `;
}

function resetSmartFilters() {
    document.getElementById("filterYear").value = "";
    document.getElementById("filterRating").value = "";
    document.getElementById("filterLanguage").value = "";
    document.getElementById("filterSort").value = "popularity";
}

function applySmartFilters(profile) {
    resetSmartFilters();

    if (profile.year) document.getElementById("filterYear").value = profile.year;
    if (profile.rating) document.getElementById("filterRating").value = profile.rating;
    if (profile.language) document.getElementById("filterLanguage").value = profile.language;
    if (profile.sort) document.getElementById("filterSort").value = profile.sort;
}

function getBestAIMatch(userText) {
    const genres = [
        { id: 35, name: "Comedy", title: "Feel-Good Comedy Movies", words: ["funny", "comedy", "laugh", "light", "fun", "cheer", "happy", "stress", "relax", "feel good", "feel-good"] },
        { id: 28, name: "Action", title: "Action Movies", words: ["action", "fight", "superhero", "battle", "explosion", "fast", "fast paced", "chase", "adventure", "powerful"] },
        { id: 878, name: "Sci-Fi", title: "Sci-Fi Movies", words: ["space", "future", "sci-fi", "sci fi", "science fiction", "alien", "robot", "time travel", "multiverse", "technology"] },
        { id: 27, name: "Horror", title: "Horror Movies", words: ["scary", "horror", "ghost", "haunted", "fear", "creepy", "demon", "zombie", "jumpscare", "dark"] },
        { id: 10749, name: "Romance", title: "Romantic Movies", words: ["romance", "romantic", "love", "relationship", "couple", "date", "heartbreak", "crush"] },
        { id: 80, name: "Crime", title: "Crime Movies", words: ["crime", "mafia", "gangster", "detective", "police", "murder", "criminal", "heist", "case", "investigation"] },
        { id: 16, name: "Animation", title: "Animated Movies", words: ["anime", "animation", "cartoon", "animated", "pixar", "disney", "ghibli"] },
        { id: 53, name: "Thriller", title: "Thriller Movies", words: ["thriller", "suspense", "twist", "mystery", "mind blowing", "mind-blowing", "mind bending", "mind-bending", "plot twist", "psychological"] },
        { id: 10752, name: "War", title: "War Movies", words: ["war", "army", "soldier", "military", "battlefield", "patriot"] },
        { id: 10751, name: "Family", title: "Family Movies", words: ["family", "kids", "children", "parents", "safe", "wholesome"] },
        { id: 18, name: "Drama", title: "Emotional Drama Movies", words: ["sad", "emotional", "cry", "heart touching", "life story", "deep", "meaningful", "depressed", "upset", "low", "lonely"] },
        { id: 14, name: "Fantasy", title: "Fantasy Movies", words: ["fantasy", "magic", "wizard", "dragon", "kingdom", "myth", "princess"] },
        { id: 12, name: "Adventure", title: "Adventure Movies", words: ["adventure", "journey", "treasure", "explore", "survival", "island"] }
    ];

    const profile = {
        genreId: 35,
        genreName: "Comedy",
        title: "Cine AI Smart Picks",
        reasons: [],
        tips: [],
        language: "",
        year: "",
        rating: "",
        sort: "popularity"
    };

    let bestGenre = genres[0];
    let bestScore = 0;

    genres.forEach(function(genre) {
        let score = 0;
        genre.words.forEach(function(word) {
            if (userText.includes(word)) score++;
        });

        if (score > bestScore) {
            bestScore = score;
            bestGenre = genre;
        }
    });

    profile.genreId = bestGenre.id;
    profile.genreName = bestGenre.name;
    profile.title = bestGenre.title;

    if (bestScore > 0) profile.reasons.push(`I detected a ${bestGenre.name.toLowerCase()} mood from your words.`);

    if (containsAny(userText, ["sad", "depressed", "upset", "low", "bad mood", "lonely", "not okay", "stress"])) {
        profile.genreId = 35;
        profile.genreName = "Comedy";
        profile.title = "Comfort Movies To Lift Your Mood";
        profile.reasons.push("You sound like you want something lighter, so I avoided heavy movies.");
        profile.rating = "6";
    }

    if (containsAny(userText, ["plot twist", "mind blowing", "mind-blowing", "suspense", "mystery", "psychological"])) {
        profile.genreId = 53;
        profile.genreName = "Thriller";
        profile.title = "Twisty Thriller Movies";
        profile.reasons.push("You asked for suspense or plot twists.");
        profile.rating = "7";
    }

    if (containsAny(userText, ["bollywood", "hindi", "indian"])) {
        profile.language = "hi";
        profile.tips.push("Hindi filter applied");
    } else if (containsAny(userText, ["korean", "k-drama", "kdrama"])) {
        profile.language = "ko";
        profile.tips.push("Korean filter applied");
    } else if (containsAny(userText, ["japanese", "anime"] )) {
        profile.language = "ja";
        profile.tips.push("Japanese filter applied");
    } else if (containsAny(userText, ["tamil"])) {
        profile.language = "ta";
        profile.tips.push("Tamil filter applied");
    } else if (containsAny(userText, ["telugu"])) {
        profile.language = "te";
        profile.tips.push("Telugu filter applied");
    } else if (containsAny(userText, ["english", "hollywood"])) {
        profile.language = "en";
        profile.tips.push("English filter applied");
    }

    if (containsAny(userText, ["new", "latest", "recent", "new release", "modern"])) {
        profile.year = "2020";
        profile.sort = "newest";
        profile.tips.push("Newer movies first");
    }

    if (containsAny(userText, ["old", "classic", "retro", "90s", "80s"])) {
        profile.year = "2000";
        profile.sort = "rating";
        profile.tips.push("Classics/high-rated style");
    }

    if (containsAny(userText, ["best", "top", "high rated", "highest rated", "masterpiece", "must watch"])) {
        profile.rating = "8";
        profile.sort = "rating";
        profile.tips.push("8+ rating filter applied");
    }

    if (!profile.rating && containsAny(userText, ["good", "quality", "worth watching"])) {
        profile.rating = "7";
        profile.tips.push("7+ rating filter applied");
    }

    if (bestScore === 0 && profile.tips.length === 0) {
        profile.genreId = "";
        profile.genreName = "Mixed";
        profile.title = "Popular Movies Based On Your Text";
        profile.reasons.push("I could not detect one strong genre, so I used your text as a movie search.");
    }

    return profile;
}

async function searchSimilarMoviesByTitle(movieName) {
    const safeName = escapeHTML(movieName);

    setAIResponse(
        `Finding movies similar to <b>${safeName}</b>...`,
        "I will first find the movie, then use TMDB similar-movies data.",
        ["Similar movie mode"]
    );

    mascotAction("run", "Looking for similar movies 🔎");
    hideWatchlistActions();
    hideLoadMoreButton();
    document.getElementById("sectionHeading").innerText = `Cine AI Similar To: ${movieName}`;
    document.getElementById("message").innerText = "Finding similar movies...";
    showSkeletonCards();

    try {
        const searchResponse = await fetch(`${BASE_URL}/search/movie?api_key=${API_KEY}&query=${encodeURIComponent(movieName)}&language=en-US&page=1`);
        const searchData = await searchResponse.json();

        if (!searchData.results || searchData.results.length === 0) {
            document.getElementById("movieGrid").innerHTML = "";
            document.getElementById("message").innerText = "Cine AI could not find that movie. Try another title.";
            mascotAction("sad", "I could not find that one 😵");
            return;
        }

        const mainMovie = searchData.results[0];
        const similarResponse = await fetch(`${BASE_URL}/movie/${mainMovie.id}/similar?api_key=${API_KEY}&language=en-US&page=1`);
        const similarData = await similarResponse.json();
        const similarMovies = (similarData.results || []).filter(movie => movie.poster_path);

        if (similarMovies.length === 0) {
            document.getElementById("searchInput").value = movieName;
            document.getElementById("message").innerText = "No similar list found, so I searched the title instead.";
            searchMovies();
            return;
        }

        displayMovies(similarMovies, false);
        document.getElementById("message").innerText = `Because you liked ${mainMovie.title || movieName}.`;
        document.getElementById("popular").scrollIntoView({ behavior: "smooth" });
        mascotAction("point", "Here are similar picks 👉");
    } catch (error) {
        showErrorBox("Cine AI similar search failed. Please try again.", function() {
            searchSimilarMoviesByTitle(movieName);
        });
    }
}


function getCineAIBackendBase() {
    return (window.CINEMATCH_API_BASE || "").replace(/\/$/, "");
}

function renderRealAIResult(data, userText) {
    const title = data.title || "Real AI Movie Picks";
    const reason = data.reason || "I used real AI to understand your request, then fetched matching real movies.";
    const tags = Array.isArray(data.tags) ? data.tags : ["Real AI"];

    setAIResponse(`<b>${escapeHTML(title)}</b>`, escapeHTML(reason), tags);

    if (data.action === "quiz") {
        showQuizGame();
        return;
    }

    if (data.action === "surprise") {
        surpriseMe();
        return;
    }

    if (data.action === "trending") {
        getTrendingMovies();
        return;
    }

    if (data.action === "top_rated") {
        getTopRatedMovies();
        return;
    }

    if (data.action === "now_playing") {
        getNowPlayingMovies();
        return;
    }

    const movies = Array.isArray(data.movies) ? data.movies.filter(movie => movie && movie.poster_path) : [];

    hideWatchlistActions();
    hideLoadMoreButton();
    document.getElementById("sectionHeading").innerText = `Cine AI: ${title.replace(/<[^>]*>/g, "")}`;
    document.getElementById("movieGrid").innerHTML = "";

    if (movies.length === 0) {
        document.getElementById("message").innerText = "Real AI understood your request, but no matching movies were found. Try a different mood or movie name.";
        mascotAction("sad", "No perfect match found 😵");
        return;
    }

    displayMovies(movies, false);
    document.getElementById("message").innerText = reason;
    document.getElementById("popular").scrollIntoView({ behavior: "smooth" });
    mascotAction("point", "Recommended picks are ready 👉");
}

async function askCineAI() {
    const rawText = document.getElementById("aiInput").value.trim();

    if (rawText === "") {
        setAIResponse("Tell me your mood first 🍿", "Example: 'recommend me a movie like Spider-Man' or 'emotional Korean movies'.");
        mascotAction("wave", "Tell me your mood 🍿");
        return;
    }

    const aiResponse = document.getElementById("aiResponse");
    aiResponse.innerHTML = `<b>Cine AI:</b> Cine AI is recommending...<br><span>Understanding your request and finding real movie recommendations.</span>`;
    mascotAction("run", "Real AI is thinking 🤖");

    hideWatchlistActions();
    hideLoadMoreButton();
    document.getElementById("sectionHeading").innerText = "Cine AI is thinking...";
    document.getElementById("message").innerText = "Finding personalized movie recommendations...";
    showSkeletonCards(6);

    try {
        const apiBase = getCineAIBackendBase();
        const response = await fetch(`${apiBase}/api/cine-ai`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ message: rawText })
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error(data.error || "Real AI backend failed");
        }

        renderRealAIResult(data, rawText);
    } catch (error) {
        console.warn("Real AI failed, using local fallback:", error);
        setAIResponse(
            "Real AI backend is not connected yet.",
            "I am using the local rule-based backup for now. Start the backend server and set your API key to use real AI.",
            ["Fallback mode"]
        );
        askCineAIFallback();
    }
}

function askCineAIFallback() {
    const rawText = document.getElementById("aiInput").value.trim();
    const userText = rawText.toLowerCase();

    if (userText === "") {
        setAIResponse("Tell me your mood first 🍿", "Example: 'recommend me a movie like Spider-Man' or 'emotional Korean movies'.");
        mascotAction("wave", "Tell me your mood 🍿");
        return;
    }

    if (containsAny(userText, ["quiz", "game", "play game"])) {
        setAIResponse("Opening <b>Movie Quiz Game</b>.", "You asked for something interactive, so I started the quiz.", ["Quiz mode"]);
        showQuizGame();
        return;
    }

    if (containsAny(userText, ["surprise", "random", "anything", "pick for me", "choose for me", "confused"])) {
        setAIResponse("Picking a <b>random movie</b> for you.", "You did not choose a genre, so I am using surprise mode.", ["Random pick"]);
        surpriseMe();
        return;
    }

    if (containsAny(userText, ["this week", "weekly trending", "trending week"])) {
        setAIResponse("Showing <b>Trending This Week</b>.", "You asked for what is popular this week.", ["Weekly trend"]);
        getTrendingWeekMovies();
        return;
    }

    if (containsAny(userText, ["popular", "trending", "right now", "hot movies", "viral", "currently popular", "people watching"])) {
        setAIResponse("Showing <b>Trending Today</b>.", "You asked for currently popular movies.", ["Daily trend"]);
        getTrendingMovies();
        return;
    }

    if (containsAny(userText, ["latest", "new movie", "new movies", "recent", "released", "in theaters", "now playing", "new release"])) {
        setAIResponse("Showing <b>Now Playing Movies</b>.", "You asked for recent or theater releases.", ["Latest movies"]);
        getNowPlayingMovies();
        return;
    }

    if (containsAny(userText, ["top rated", "highest rated", "best rated", "best of all time"])) {
        setAIResponse("Showing <b>Top Rated Movies</b>.", "You asked for highly rated movies.", ["Top rated"]);
        getTopRatedMovies();
        return;
    }

    const similarRequestPattern = /(?:recommend|suggest|show|find|give)\s+(?:me\s+)?(?:a\s+)?(?:movie|film|movies|films)?\s*(?:that\s+is\s+)?(?:similar\s+to|like)\s+(.+)|(?:movies?|films?|something)\s+(?:similar\s+to|like)\s+(.+)|similar\s+to\s+(.+)/i;

    if (similarRequestPattern.test(userText)) {
        const movieName = cleanMovieName(userText);

        if (movieName.length > 0) {
            searchSimilarMoviesByTitle(movieName);
            return;
        }
    }

    if (userText.includes("actor") || userText.includes("movies by") || userText.includes("movies of") || userText.includes("starring")) {
        let actorName = userText
            .replace("actor", "")
            .replace("movies by", "")
            .replace("movies of", "")
            .replace("starring", "")
            .replace("show me", "")
            .replace("suggest", "")
            .replace("recommend", "")
            .replace("movies", "")
            .trim();

        if (actorName.length > 1) {
            setAIResponse(`Searching movies by <b>${escapeHTML(actorName)}</b>.`, "You mentioned an actor/starring request.", ["Actor mode"]);
            document.getElementById("actorInput").value = actorName;
            searchByActor();
            return;
        }
    }

    const profile = getBestAIMatch(userText);

    if (profile.genreId === "") {
        setAIResponse("Searching your text as a movie title.", "I could not detect a clear mood or genre, so I used normal search.", ["Search mode"]);
        document.getElementById("searchInput").value = rawText;
        searchMovies();
        return;
    }

    applySmartFilters(profile);

    const reasonText = profile.reasons.length > 0
        ? profile.reasons.join(" ")
        : `I matched your request with ${profile.genreName.toLowerCase()} movies.`;

    setAIResponse(
        `Showing <b>${profile.title}</b>.`,
        reasonText,
        profile.tips.length > 0 ? profile.tips : [`${profile.genreName} mood detected`]
    );

    discoverMovies(profile.genreId, `Cine AI Suggests: ${profile.title}`);
}


function getAuthToken() {
    return localStorage.getItem("cineMatchAuthToken") || "";
}

function setAuthToken(token) {
    if (token) localStorage.setItem("cineMatchAuthToken", token);
    else localStorage.removeItem("cineMatchAuthToken");
}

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
    if (!response.ok || data.success === false) {
        throw new Error(data.error || "Request failed.");
    }
    return data;
}

function openAuthModal(mode = "login") {
    authMode = mode;
    const modal = document.getElementById("authModal");
    if (!modal) return;
    modal.classList.add("show");
    updateAuthModal();
}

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
    if (message) {
        message.innerText = "";
        message.className = "";
    }
}

function setAuthMessage(text, type = "") {
    const message = document.getElementById("authMessage");
    if (!message) return;
    message.innerText = text;
    message.className = type;
}

async function submitAuthForm() {
    const name = document.getElementById("authName").value.trim();
    const email = document.getElementById("authEmail").value.trim();
    const password = document.getElementById("authPassword").value;
    const endpoint = authMode === "signup" ? "/api/auth/signup" : "/api/auth/login";

    try {
        setAuthMessage("Please wait...");
        const payload = authMode === "signup" ? { name, email, password } : { email, password };
        const data = await authRequest(endpoint, { method: "POST", body: JSON.stringify(payload) });

        setAuthToken(data.token);
        currentUser = data.user;
        applyUserData(data.user);
        refreshAuthUI();
        closeAuthModal();
        mascotAction("celebrate", `Welcome ${data.user.name}! Your data will save online ☁️`);
    } catch (error) {
        setAuthMessage(error.message, "error");
    }
}

function logoutUser() {
    setAuthToken("");
    currentUser = null;
    refreshAuthUI();
    mascotAction("wave", "Logged out. Local browser data still works 🍿");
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

    if (Array.isArray(user.watchlist)) {
        localStorage.setItem("cineMatchWatchlist", JSON.stringify(user.watchlist));
    }

    if (user.quizHighScores) {
        quizHighScores = { poster: 0, tagline: 0, cast: 0, ...user.quizHighScores };
        localStorage.setItem("cineMatchQuizHighScores", JSON.stringify(quizHighScores));
    }

    if (user.preferences && user.preferences.theme) {
        localStorage.setItem("cineMatchTheme", user.preferences.theme);
        applySavedTheme();
    }

    updateWatchlistCount();
    updateQuizStats();
}

async function loadLoggedInUser() {
    if (!getAuthToken()) {
        refreshAuthUI();
        return;
    }

    try {
        const data = await authRequest("/api/auth/me");
        applyUserData(data.user);
        refreshAuthUI();
    } catch (error) {
        setAuthToken("");
        currentUser = null;
        refreshAuthUI();
    }
}

async function syncWatchlistToCloud(watchlist) {
    if (!getAuthToken()) return;
    try {
        await authRequest("/api/user/watchlist", { method: "PUT", body: JSON.stringify({ watchlist }) });
    } catch (error) {
        console.warn("Watchlist cloud sync failed:", error.message);
    }
}

async function syncQuizScoresToCloud() {
    if (!getAuthToken()) return;
    try {
        await authRequest("/api/user/quiz-highscores", { method: "PUT", body: JSON.stringify({ quizHighScores }) });
    } catch (error) {
        console.warn("Quiz score cloud sync failed:", error.message);
    }
}

async function syncPreferencesToCloud(preferences) {
    if (!getAuthToken()) return;
    try {
        await authRequest("/api/user/preferences", { method: "PUT", body: JSON.stringify(preferences) });
    } catch (error) {
        console.warn("Preference cloud sync failed:", error.message);
    }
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

document.getElementById("searchInput").addEventListener("keydown", function(event) {
    if (event.key === "Enter") searchMovies();
});

document.getElementById("actorInput").addEventListener("keydown", function(event) {
    if (event.key === "Enter") searchByActor();
});

document.getElementById("aiInput").addEventListener("keydown", function(event) {
    if (event.key === "Enter") askCineAI();
});

applySavedTheme();
setTimeout(function() { mascotAction("wave", "Welcome back to CineMatch! 🍿"); }, 1500);
loadGenres();
updateWatchlistCount();
updateCompareCount();
loadLoggedInUser();
getPopularMovies(false);