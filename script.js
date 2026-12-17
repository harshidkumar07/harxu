const $ = (selector) => document.querySelector(selector);

const pages = document.querySelectorAll(".page");
const navLinks = document.querySelectorAll(".nav-link");

const audio = new Audio();
audio.preload = "none";

const STORAGE_KEYS = {
  favorites: "harxu-favorites",
  recent: "harxu-recent",
  playlists: "harxu-playlists",
};

const albumNames = [
  "Brahmastra",
  "Rocky Aur Rani Kii Prem Kahaani",
  "Jawan",
  "Bhediya",
  "Aashiqui 2",
  "Yeh Jawaani Hai Deewani",
  "Animal",
  "Tamasha",
];

const fallbackArtwork = "https://placehold.co/300x300/29251f/ff9855?text=HARXU";

const state = {
  queue: [],
  index: -1,
  current: null,
  search: [],
  favorites: readStorage(STORAGE_KEYS.favorites, isSong),
  recent: readStorage(STORAGE_KEYS.recent, isSong),
  playlists: readStorage(STORAGE_KEYS.playlists, isPlaylist),
  activePlaylist: null,
  albums: [],
  searchRequest: 0,
  albumRequest: 0,
};

let toastTimeout;

// Storage

function readStorage(key, validate) {
  try {
    const value = JSON.parse(localStorage.getItem(key));

    if (!Array.isArray(value)) return [];

    return value.filter(validate);
  } catch {
    return [];
  }
}

function isSong(song) {
  return Boolean(
    song &&
    typeof song === "object" &&
    song.trackId &&
    typeof song.trackName === "string" &&
    typeof song.artistName === "string",
  );
}

function isPlaylist(playlist) {
  return Boolean(
    playlist &&
    typeof playlist === "object" &&
    typeof playlist.id === "string" &&
    typeof playlist.name === "string" &&
    Array.isArray(playlist.tracks),
  );
}

function saveStorage() {
  try {
    localStorage.setItem(
      STORAGE_KEYS.favorites,
      JSON.stringify(state.favorites),
    );

    localStorage.setItem(STORAGE_KEYS.recent, JSON.stringify(state.recent));

    localStorage.setItem(
      STORAGE_KEYS.playlists,
      JSON.stringify(state.playlists),
    );
  } catch (error) {
    console.error("Unable to save library:", error);
    showToast("Unable to save changes in this browser.");
  }
}

function songId(song) {
  return String(song.trackId);
}

function uniqueSongs(songs) {
  const seen = new Set();

  return songs.filter((song) => {
    if (!isSong(song)) return false;

    const id = songId(song);

    if (seen.has(id)) return false;

    seen.add(id);
    return true;
  });
}

// Notifications

function showToast(message) {
  const toast = $("#toast");
  if (!toast) return;

  toast.textContent = message;
  toast.classList.add("visible");

  clearTimeout(toastTimeout);

  toastTimeout = setTimeout(() => {
    toast.classList.remove("visible");
  }, 2400);
}

// Navigation

function showPage(id) {
  const page = document.getElementById(id);
  if (!page) return;

  pages.forEach((item) => {
    item.classList.toggle("active-section", item === page);
  });

  navLinks.forEach((link) => {
    link.classList.toggle("active", link.hash === `#${id}`);
  });

  window.scrollTo({ top: 0, behavior: "smooth" });
}

navLinks.forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    showPage(link.hash.slice(1));
  });
});

document.querySelector(".brand")?.addEventListener("click", (event) => {
  event.preventDefault();
  showPage("home");
});

// Music API

async function searchMusic(term, entity = "song", limit = 30) {
  const params = new URLSearchParams({
    term,
    media: "music",
    entity,
    limit: String(limit),
    country: "IN",
  });

  const response = await fetch(`https://itunes.apple.com/search?${params}`);

  if (!response.ok) {
    throw new Error(`Music search failed (${response.status})`);
  }

  const data = await response.json();

  return Array.isArray(data.results) ? data.results : [];
}

function artworkUrl(song, size = 300) {
  const artwork = song?.artworkUrl100 || fallbackArtwork;

  return artwork.replace("100x100bb", `${size}x${size}bb`);
}

// Element helpers

function createElement(tag, className, text) {
  const element = document.createElement(tag);

  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;

  return element;
}

function createArtwork(song, className = "track-art") {
  const image = createElement("img", className);

  image.src = artworkUrl(song);
  image.alt = song.trackName || "Album artwork";
  image.loading = "lazy";

  image.addEventListener(
    "error",
    () => {
      image.src = fallbackArtwork;
    },
    { once: true },
  );

  return image;
}

function emptyState(title, message) {
  const container = createElement("div", "empty-state");

  container.append(
    createElement("strong", "", title),
    createElement("p", "", message),
  );

  return container;
}

// Playback

function playSong(song, queue = state.queue) {
  if (!isSong(song) || !song.previewUrl) {
    showToast("Preview unavailable for this track.");
    return;
  }

  const validQueue = uniqueSongs(queue);
  const songIndex = validQueue.findIndex(
    (item) => songId(item) === songId(song),
  );

  state.queue = songIndex >= 0 ? validQueue : [song];
  state.index = songIndex >= 0 ? songIndex : 0;
  state.current = song;

  audio.src = song.previewUrl;
  audio.load();

  $("#player-title").textContent = song.trackName;
  $("#player-artist").textContent = song.artistName;
  $("#player-art").src = artworkUrl(song);
  $("#player-art").alt = `${song.trackName} artwork`;

  updateFavoriteButton();
  addToRecentlyPlayed(song);

  audio.play().catch((error) => {
    console.error("Playback failed:", error);
    showToast("Unable to play this preview.");
  });
}

function togglePlayback() {
  if (!state.current) {
    showToast("Choose a song first.");
    return;
  }

  if (audio.paused) {
    audio.play().catch((error) => {
      console.error("Playback could not start:", error);
      showToast("Playback could not start.");
    });
  } else {
    audio.pause();
  }
}

function playNext() {
  if (!state.queue.length || state.index < 0) return;

  const nextIndex = state.index + 1;

  if (nextIndex >= state.queue.length) {
    audio.pause();
    audio.currentTime = 0;
    return;
  }

  playSong(state.queue[nextIndex], state.queue);
}

function playPrevious() {
  if (!state.queue.length || state.index < 0) return;

  if (audio.currentTime > 3) {
    audio.currentTime = 0;
    return;
  }

  const previousIndex = Math.max(0, state.index - 1);

  playSong(state.queue[previousIndex], state.queue);
}

$("#play-button").addEventListener("click", togglePlayback);
$("#next-button").addEventListener("click", playNext);
$("#previous-button").addEventListener("click", playPrevious);

audio.addEventListener("play", () => {
  $("#play-button").textContent = "Ⅱ";
  $("#play-button").setAttribute("aria-label", "Pause");
});

audio.addEventListener("pause", () => {
  $("#play-button").textContent = "▶";
  $("#play-button").setAttribute("aria-label", "Play");
});

audio.addEventListener("ended", playNext);

audio.addEventListener("error", () => {
  if (!state.current) return;

  showToast("This preview could not be loaded.");
});

audio.addEventListener("loadedmetadata", () => {
  $("#progress-bar").max = Number.isFinite(audio.duration) ? audio.duration : 0;

  $("#duration").textContent = formatTime(audio.duration);
});

audio.addEventListener("timeupdate", () => {
  $("#progress-bar").value = audio.currentTime;
  $("#current-time").textContent = formatTime(audio.currentTime);
});

audio.addEventListener("emptied", () => {
  $("#progress-bar").value = 0;
  $("#progress-bar").max = 100;
  $("#current-time").textContent = "0:00";
  $("#duration").textContent = "0:00";
});

$("#progress-bar").addEventListener("input", (event) => {
  if (Number.isFinite(audio.duration)) {
    audio.currentTime = Number(event.target.value);
  }
});

$("#volume-control").addEventListener("input", (event) => {
  audio.volume = Number(event.target.value);
});

function formatTime(time) {
  if (!Number.isFinite(time)) return "0:00";

  const minutes = Math.floor(time / 60);
  const seconds = Math.floor(time % 60);

  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

// Track cards

function createTrackCard(song, queue) {
  const card = createElement("article", "track-card");
  const artwork = createElement("div", "track-art-wrap");

  artwork.append(createArtwork(song));

  const play = createElement("button", "card-play", "▶");

  play.type = "button";
  play.setAttribute("aria-label", `Play ${song.trackName}`);

  play.addEventListener("click", (event) => {
    event.stopPropagation();
    playSong(song, queue);
  });

  artwork.append(play);

  card.append(
    artwork,
    createElement("h3", "", song.trackName),
    createElement("p", "", song.artistName),
  );

  card.addEventListener("click", () => playSong(song, queue));

  return card;
}

function renderTrackCards(container, songs) {
  container.replaceChildren();

  if (!songs.length) {
    container.append(
      emptyState("Nothing here yet", "Try searching for some music."),
    );
    return;
  }

  songs.forEach((song) => {
    container.append(createTrackCard(song, songs));
  });
}

// Track rows

function createTrackRow(song, index, queue, onRemove) {
  const row = createElement("div", "track-row");

  row.append(
    createElement("span", "track-number", String(index + 1).padStart(2, "0")),
    createArtwork(song, ""),
  );

  const info = createElement("div", "track-row-info");

  info.append(
    createElement("strong", "", song.trackName),
    createElement("span", "", song.artistName),
  );

  const action = createElement("button", "row-action", "▶");

  action.type = "button";
  action.setAttribute("aria-label", `Play ${song.trackName}`);

  action.addEventListener("click", (event) => {
    event.stopPropagation();
    playSong(song, queue);
  });

  row.append(info, action);

  row.addEventListener("click", () => playSong(song, queue));

  if (onRemove) {
    const remove = createElement("button", "row-action", "×");

    remove.type = "button";
    remove.setAttribute("aria-label", "Remove track");

    remove.addEventListener("click", (event) => {
      event.stopPropagation();
      onRemove();
    });

    row.append(remove);
  }

  return row;
}

function renderTrackList(
  container,
  songs,
  emptyTitle,
  emptyMessage,
  onRemove,
  queue = songs,
) {
  container.replaceChildren();

  if (!songs.length) {
    container.append(emptyState(emptyTitle, emptyMessage));
    return;
  }

  songs.forEach((song, index) => {
    container.append(
      createTrackRow(
        song,
        index,
        queue,
        onRemove ? () => onRemove(song) : null,
      ),
    );
  });
}

// Search

async function searchSongs(query) {
  const term = query.trim();

  if (!term) {
    $("#search-input").focus();
    return;
  }

  const request = ++state.searchRequest;
  const button = $("#search-button");
  const status = $("#search-status");
  const results = $("#search-results-grid");

  button.disabled = true;
  button.textContent = "Searching...";

  $("#search-caption").textContent = `Searching for "${term}"`;

  results.replaceChildren();

  status.hidden = false;
  status.textContent = "Finding your music...";

  showPage("search-results");

  try {
    const songs = await searchMusic(term);

    if (request !== state.searchRequest) return;

    state.search = uniqueSongs(songs);
    status.hidden = true;

    if (!state.search.length) {
      status.hidden = false;
      status.textContent = "No tracks found. Try another search.";
      return;
    }

    renderTrackCards(results, state.search);

    $("#search-caption").textContent =
      `${state.search.length} tracks found for "${term}"`;
  } catch (error) {
    if (request !== state.searchRequest) return;

    console.error("Search failed:", error);

    status.hidden = false;
    status.textContent = "Music search failed. Please try again.";
  } finally {
    if (request === state.searchRequest) {
      button.disabled = false;
      button.textContent = "Search";
    }
  }
}

$("#search-button").addEventListener("click", () => {
  searchSongs($("#search-input").value);
});

$("#search-input").addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    searchSongs(event.target.value);
  }
});

document.querySelectorAll("[data-search]").forEach((button) => {
  button.addEventListener("click", () => {
    const term = button.dataset.search;

    $("#search-input").value = term;
    searchSongs(term);
  });
});

// Favorites

function isFavorite(song) {
  return state.favorites.some((item) => songId(item) === songId(song));
}

function updateFavoriteButton() {
  const button = $("#favorite-button");
  const active = state.current && isFavorite(state.current);

  button.textContent = active ? "♥" : "♡";
  button.classList.toggle("is-favorite", Boolean(active));

  button.setAttribute(
    "aria-label",
    active ? "Remove from favorites" : "Add to favorites",
  );
}

function toggleFavorite() {
  if (!state.current) {
    showToast("Play a song before adding a favorite.");
    return;
  }

  if (isFavorite(state.current)) {
    state.favorites = state.favorites.filter(
      (song) => songId(song) !== songId(state.current),
    );

    showToast("Removed from favorites.");
  } else {
    state.favorites.unshift(state.current);
    state.favorites = uniqueSongs(state.favorites);

    showToast("Added to favorites.");
  }

  saveStorage();
  updateFavoriteButton();
  renderFavorites();
}

$("#favorite-button").addEventListener("click", toggleFavorite);
$("#add-to-playlist").addEventListener("click", showPlaylistPicker);

function renderFavorites() {
  renderTrackList(
    $("#favorites-list"),
    state.favorites,
    "No favorites yet",
    "Tap the heart beside a song while it is playing to save it.",
    (song) => {
      state.favorites = state.favorites.filter(
        (item) => songId(item) !== songId(song),
      );

      saveStorage();
      renderFavorites();
      updateFavoriteButton();

      showToast("Favorite removed.");
    },
    state.favorites,
  );
}

// Recently played

function addToRecentlyPlayed(song) {
  state.recent = [
    song,
    ...state.recent.filter((item) => songId(item) !== songId(song)),
  ].slice(0, 40);

  saveStorage();
  renderRecentlyPlayed();
  renderHomeRecent();
}

function renderRecentlyPlayed() {
  renderTrackList(
    $("#recently-played-list"),
    state.recent,
    "Nothing played yet",
    "Songs you listen to will show up here.",
    null,
    state.recent,
  );
}

function renderHomeRecent() {
  const container = $("#home-recent");

  container.replaceChildren();

  const songs = state.recent.slice(0, 4);

  if (!songs.length) {
    container.append(
      emptyState(
        "Your listening starts here",
        "Play a track and it will appear here.",
      ),
    );

    return;
  }

  songs.forEach((song) => {
    const item = createElement("div", "compact-track");

    item.append(createArtwork(song, ""));

    const info = createElement("div");

    info.append(
      createElement("strong", "", song.trackName),
      createElement("span", "", song.artistName),
    );

    item.append(info);

    item.addEventListener("click", () => playSong(song, songs));

    container.append(item);
  });
}

// Albums

async function loadAlbums() {
  const container = $("#albums-grid");

  container.replaceChildren();

  const requests = albumNames.map(async (name) => {
    const card = createElement("article", "album-card");
    const image = createElement("img");

    image.src = fallbackArtwork;
    image.alt = `${name} album artwork`;

    const title = createElement("strong", "", name);
    const subtitle = createElement("span", "", "Loading album...");

    card.append(image, title, subtitle);

    card.addEventListener("click", () => openAlbum(name));

    container.append(card);

    try {
      const results = await searchMusic(name, "album", 5);

      const album =
        results.find(
          (item) => item.collectionName?.toLowerCase() === name.toLowerCase(),
        ) || results[0];

      if (!album) {
        subtitle.textContent = "Album";
        return;
      }

      image.src = artworkUrl(album);
      subtitle.textContent = album.artistName || "Album";

      card.dataset.collectionId = album.collectionId || "";
    } catch (error) {
      console.error(`Unable to load ${name}:`, error);
      subtitle.textContent = "Album";
    }
  });

  await Promise.allSettled(requests);
}

async function openAlbum(name) {
  const request = ++state.albumRequest;

  showPage("album-detail");

  const header = $("#album-header");
  const trackContainer = $("#album-tracks");

  header.textContent = "Loading album...";
  trackContainer.replaceChildren();

  try {
    const results = await searchMusic(name, "album", 10);

    if (request !== state.albumRequest) return;

    const album =
      results.find(
        (item) => item.collectionName?.toLowerCase() === name.toLowerCase(),
      ) || results[0];

    if (!album?.collectionId) {
      header.textContent = "Album details are unavailable.";
      return;
    }

    const params = new URLSearchParams({
      id: String(album.collectionId),
      entity: "song",
      country: "IN",
    });

    const response = await fetch(`https://itunes.apple.com/lookup?${params}`);

    if (!response.ok) {
      throw new Error("Album lookup failed.");
    }

    const data = await response.json();

    if (request !== state.albumRequest) return;

    const tracks = uniqueSongs(
      (data.results || []).filter(
        (item) => item.wrapperType === "track" && item.previewUrl,
      ),
    );

    header.replaceChildren();

    const image = createArtwork(album, "");
    const copy = createElement("div");

    copy.append(
      createElement("span", "section-kicker", "ALBUM"),
      createElement("h2", "", album.collectionName),
      createElement(
        "p",
        "",
        `${album.artistName} · ${tracks.length} preview tracks`,
      ),
    );

    header.append(image, copy);

    state.albums = tracks;

    renderTrackList(
      trackContainer,
      tracks,
      "No previews available",
      "This album does not currently have playable previews.",
      null,
      tracks,
    );
  } catch (error) {
    if (request !== state.albumRequest) return;

    console.error("Unable to load album:", error);

    header.textContent = "Unable to load this album. Please try again.";
    trackContainer.replaceChildren();
  }
}

$("#back-to-albums").addEventListener("click", () => {
  state.albumRequest++;
  showPage("albums");
});

// Playlists

function createPlaylist(name) {
  const cleanName = name.trim();

  if (!cleanName) return;

  state.playlists.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName,
    tracks: [],
  });

  saveStorage();
  renderPlaylists();

  showPage("playlists");
  showToast("Playlist created.");
}

function renderPlaylists() {
  const container = $("#playlists-grid");

  container.replaceChildren();

  if (!state.playlists.length) {
    container.append(
      emptyState(
        "No playlists yet",
        "Create a playlist and start building your own collection.",
      ),
    );

    return;
  }

  state.playlists.forEach((playlist) => {
    const card = createElement("article", "playlist-card");
    const cover = createElement("div", "playlist-cover", "♫");

    const title = createElement("strong", "", playlist.name);

    const count = createElement("span", "", `${playlist.tracks.length} tracks`);

    card.append(cover, title, count);

    card.addEventListener("click", () => {
      openPlaylist(playlist.id);
    });

    container.append(card);
  });
}

function openPlaylist(id) {
  const playlist = state.playlists.find((item) => item.id === id);

  if (!playlist) return;

  state.activePlaylist = id;

  showPage("playlist-detail");

  const header = $("#playlist-header");

  header.replaceChildren();

  const cover = createElement("div", "playlist-cover", "♫");
  const copy = createElement("div");

  copy.append(
    createElement("span", "section-kicker", "YOUR PLAYLIST"),
    createElement("h2", "", playlist.name),
    createElement("p", "", `${playlist.tracks.length} tracks`),
  );

  const remove = createElement("button", "remove-playlist", "Delete playlist");

  remove.addEventListener("click", () => {
    deletePlaylist(id);
  });

  copy.append(remove);
  header.append(cover, copy);

  renderPlaylistTracks(playlist);
}

function renderPlaylistTracks(playlist) {
  renderTrackList(
    $("#playlist-tracks"),
    playlist.tracks,
    "This playlist is empty",
    "Play a song and use the add-to-playlist action to add it here.",
    (song) => {
      playlist.tracks = playlist.tracks.filter(
        (item) => songId(item) !== songId(song),
      );

      saveStorage();
      openPlaylist(playlist.id);
      renderPlaylists();

      showToast("Track removed from playlist.");
    },
    playlist.tracks,
  );
}

function deletePlaylist(id) {
  state.playlists = state.playlists.filter((playlist) => playlist.id !== id);

  state.activePlaylist = null;

  saveStorage();
  renderPlaylists();

  showPage("playlists");
  showToast("Playlist deleted.");
}

function addCurrentToPlaylist(id) {
  if (!state.current) {
    showToast("Play a song first.");
    return;
  }

  const playlist = state.playlists.find((item) => item.id === id);

  if (!playlist) return;

  if (playlist.tracks.some((song) => songId(song) === songId(state.current))) {
    showToast("That song is already in this playlist.");
    return;
  }

  playlist.tracks.push(state.current);

  saveStorage();
  renderPlaylists();

  if (state.activePlaylist === id) {
    openPlaylist(id);
  }

  showToast(`Added to ${playlist.name}.`);
}

function showPlaylistPicker() {
  if (!state.current) {
    showToast("Play a song first.");
    return;
  }

  if (!state.playlists.length) {
    showToast("Create a playlist first.");
    showPage("playlists");
    return;
  }

  const choice = prompt(
    `Add "${state.current.trackName}" to which playlist?\n\n` +
      state.playlists
        .map((item, index) => `${index + 1}. ${item.name}`)
        .join("\n") +
      "\n\nEnter a number:",
  );

  if (choice === null) return;

  const index = Number(choice) - 1;
  const playlist = state.playlists[index];

  if (!playlist) {
    showToast("Invalid playlist selection.");
    return;
  }

  addCurrentToPlaylist(playlist.id);
}

function openPlaylistDialog() {
  $("#playlist-name").value = "";
  $("#playlist-dialog").showModal();
  $("#playlist-name").focus();
}

function closePlaylistDialog() {
  $("#playlist-dialog").close();
}

$("#create-playlist").addEventListener("click", openPlaylistDialog);
$("#create-playlist-nav").addEventListener("click", openPlaylistDialog);
$("#close-dialog").addEventListener("click", closePlaylistDialog);
$("#cancel-playlist").addEventListener("click", closePlaylistDialog);

$("#playlist-form").addEventListener("submit", (event) => {
  event.preventDefault();

  const name = $("#playlist-name").value;

  if (!name.trim()) return;

  createPlaylist(name);
  closePlaylistDialog();
});

$("#back-to-playlists").addEventListener("click", () => {
  showPage("playlists");
});

// Keyboard shortcuts

document.addEventListener("keydown", (event) => {
  if (
    event.key === "/" &&
    !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)
  ) {
    event.preventDefault();
    $("#search-input").focus();
  }
});

// Initial content

async function initialize() {
  renderFavorites();
  renderRecentlyPlayed();
  renderHomeRecent();
  renderPlaylists();

  showPage("home");

  try {
    const songs = await searchMusic("Arijit Singh", "song", 20);

    const featuredSongs = uniqueSongs(songs);

    renderTrackCards($("#home-tracks"), featuredSongs.slice(0, 8));

    renderTrackCards($("#discover-tracks"), featuredSongs.slice(8, 16));

    state.queue = featuredSongs;
  } catch (error) {
    console.error("Unable to load featured music:", error);

    $("#home-tracks").append(
      emptyState("Music is taking a break", "Try searching for a song above."),
    );
  }

  loadAlbums();
}

initialize();
