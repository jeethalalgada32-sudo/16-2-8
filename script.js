const PIPED_API = "https://pipedapi.kavin.rocks";

// State
var player;
var isPlaying = false;
var progressTimer;
let library = JSON.parse(localStorage.getItem('sf_lib')) || [];
let history = JSON.parse(localStorage.getItem('sf_hist')) || [];
let artistStats = JSON.parse(localStorage.getItem('sf_stats')) || {};

// UI Elements
const miniPlayIcon = document.getElementById('mini-play-icon');
const fullPlayIcon = document.getElementById('full-play-icon');
const miniProgress = document.getElementById('mini-progress');
const fullProgress = document.getElementById('full-progress');

// 1. Setup Player
var tag = document.createElement('script');
tag.src = "https://www.youtube.com/iframe_api";
var firstScriptTag = document.getElementsByTagName('script')[0];
firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);

function onYouTubeIframeAPIReady() {
    player = new YT.Player('player', {
        height: '100%', width: '100%',
        videoId: '',
        playerVars: { 
            'autoplay': 1, 
            'controls': 0, 
            'playsinline': 1, // Important for Mobile
            'disablekb': 1, 
            'fs': 0, 
            'rel': 0,
            'origin': window.location.origin 
        },
        events: { 'onStateChange': onPlayerStateChange }
    });
}

function onPlayerStateChange(event) {
    if (event.data == YT.PlayerState.PLAYING) {
        isPlaying = true;
        updatePlayIcons('pause');
        startTimer();
        updateMediaSessionState("playing");
    } else if (event.data == YT.PlayerState.PAUSED) {
        isPlaying = false;
        updatePlayIcons('play');
        stopTimer();
        updateMediaSessionState("paused");
    } else if (event.data == YT.PlayerState.ENDED) {
        player.playVideo(); // Loop video
    }
}

function updatePlayIcons(state) {
    const iconClass = state === 'pause' ? 'fa-pause' : 'fa-play';
    miniPlayIcon.className = `fas ${iconClass}`;
    fullPlayIcon.className = `fas ${iconClass}`;
}

// 2. Play Track
function playTrack(id, title, artist, thumb) {
    if (!player || !player.loadVideoById) return;
    player.loadVideoById(id);

    // Update Text
    document.getElementById('mini-title').innerText = title;
    document.getElementById('mini-artist').innerText = artist;
    document.getElementById('full-title').innerText = title;
    document.getElementById('full-artist').innerText = artist;

    addToHistory(id, title, artist, thumb);
    setupMediaSession(title, artist, thumb);
    updateStats(artist);
    
    // Auto Open Full Player
    openFullPlayer(); 
}

// 3. UI Actions (Fixed: Back Button & History)
function openFullPlayer() {
    document.body.classList.add('show-video');
    // Push a fake state to history
    window.history.pushState({ view: 'player' }, 'Player', '#player');
}

function closeFullPlayer() {
    document.body.classList.remove('show-video');
    // If we have a history state for player, go back
    if (window.history.state && window.history.state.view === 'player') {
        window.history.back();
    }
}

// Handle Android Back Button
window.addEventListener('popstate', function(event) {
    document.body.classList.remove('show-video');
});

// 4. Search & Logic
async function searchMusic() {
    const query = document.getElementById('search-input').value.trim();
    const container = document.getElementById('results-container');
    if (!query) return;
    container.innerHTML = '<p style="text-align:center;color:#888;">Searching...</p>';
    document.getElementById('search-input').blur();

    try {
        const res = await fetch(`${PIPED_API}/search?q=${query}&filter=music_videos`);
        const data = await res.json();
        container.innerHTML = '';
        data.items.slice(0, 20).forEach(item => {
            if (item.type !== 'stream') return;
            const vid = item.url.split('v=')[1];
            const title = cleanTitle(item.title);
            createCard(container, vid, title, item.uploaderName, item.thumbnail);
        });
    } catch (e) { container.innerHTML = '<p style="color:red;text-align:center">Error.</p>'; }
}

function createCard(container, id, title, artist, thumb) {
    const div = document.createElement('div');
    div.className = 'item-card';
    div.innerHTML = `
        <img src="${thumb}" onclick="playTrack('${id}', '${title}', '${artist}', '${thumb}')">
        <div class="item-info" onclick="playTrack('${id}', '${title}', '${artist}', '${thumb}')">
            <h4>${title}</h4><p>${artist}</p>
        </div>
        <button class="action-btn" onclick="saveToLib('${id}', '${title}', '${artist}', '${thumb}')">
            <i class="far fa-heart"></i>
        </button>
    `;
    container.appendChild(div);
}

// 5. Utilities
function togglePlay() { if (isPlaying) player.pauseVideo(); else player.playVideo(); }
function seek(sec) { if(player) player.seekTo(player.getCurrentTime() + sec, true); }
function seekSong(e) {
    const width = e.target.clientWidth;
    const clickX = e.offsetX;
    const duration = player.getDuration();
    player.seekTo((clickX / width) * duration, true);
}

function startTimer() { 
    stopTimer(); 
    progressTimer = setInterval(() => { 
        if (player && player.getCurrentTime) {
            const pct = (player.getCurrentTime() / player.getDuration()) * 100;
            miniProgress.style.width = pct + '%';
            fullProgress.style.width = pct + '%';
        }
    }, 1000); 
}
function stopTimer() { clearInterval(progressTimer); }
function cleanTitle(s) { return s.replace(/'/g, "").replace(/"/g, ""); }

// --- Tabs & Data ---
function switchTab(t) {
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
    document.getElementById(t + '-view').classList.add('active');
    
    const map = { 'home': 0, 'library': 1, 'history': 2, 'stats': 3 };
    if(document.querySelectorAll('.nav-item')[map[t]]) document.querySelectorAll('.nav-item')[map[t]].classList.add('active');

    if (t === 'library') renderList(library, 'library-container');
    if (t === 'history') renderList(history, 'history-container', true);
    if (t === 'stats') renderStats();
}

function saveToLib(id, title, artist, thumb) {
    if (library.some(t => t.id === id)) return alert('Already saved');
    library.push({ id, title, artist, thumb });
    localStorage.setItem('sf_lib', JSON.stringify(library));
    alert('Added to Library');
}
function addToHistory(id, title, artist, thumb) {
    history = history.filter(t => t.id !== id);
    history.unshift({ id, title, artist, thumb });
    if (history.length > 50) history.pop();
    localStorage.setItem('sf_hist', JSON.stringify(history));
    if (document.getElementById('history-view').classList.contains('active')) renderList(history, 'history-container', true);
}
function updateStats(artistName) {
    let cleanName = artistName.replace(/ - Topic|VEVO|Official|Channel/gi, "").trim();
    artistStats[cleanName] = (artistStats[cleanName] || 0) + 1;
    localStorage.setItem('sf_stats', JSON.stringify(artistStats));
}

function renderList(data, containerId, isHistory = false) {
    const container = document.getElementById(containerId);
    if (data.length === 0) { container.innerHTML = `<div style="text-align:center;color:#555;margin-top:20px;">Empty</div>`; return; }
    container.innerHTML = '';
    data.forEach((t, i) => {
        const div = document.createElement('div');
        div.className = 'item-card';
        div.innerHTML = `
            <img src="${t.thumb}" onclick="playTrack('${t.id}', '${t.title}', '${t.artist}', '${t.thumb}')">
            <div class="item-info" onclick="playTrack('${t.id}', '${t.title}', '${t.artist}', '${t.thumb}')">
                <h4>${t.title}</h4><p>${t.artist}</p>
            </div>
            ${!isHistory ? `<button class="action-btn saved" onclick="removeLib(${i})"><i class="fas fa-trash"></i></button>` : ''}
        `;
        container.appendChild(div);
    });
}
function removeLib(i) { library.splice(i, 1); localStorage.setItem('sf_lib', JSON.stringify(library)); renderList(library, 'library-container'); }
function clearLib() { library = []; localStorage.setItem('sf_lib', '[]'); renderList(library, 'library-container'); }
function clearHistory() { history = []; localStorage.setItem('sf_hist', '[]'); renderList(history, 'history-container', true); }
function clearStats() { if(confirm("Reset stats?")) { artistStats = {}; localStorage.setItem('sf_stats', '{}'); renderStats(); } }

function renderStats() {
    const container = document.getElementById('stats-container');
    const sorted = Object.entries(artistStats).sort(([, a], [, b]) => b - a).slice(0, 10);
    if (sorted.length === 0) { container.innerHTML = `<div style="text-align:center;color:#555">No Data</div>`; return; }
    const max = sorted[0][1];
    container.innerHTML = '';
    sorted.forEach(([artist, count], i) => {
        const div = document.createElement('div');
        div.className = 'stat-card';
        div.innerHTML = `
            <div class="stat-rank">#${i + 1}</div>
            <div class="stat-info">
                <div style="display:flex;justify-content:space-between;margin-bottom:5px;"><span>${artist}</span><span style="color:#888">${count}</span></div>
                <div class="stat-bar-bg"><div class="stat-bar-fill" style="width:${(count/max)*100}%"></div></div>
            </div>
        `;
        container.appendChild(div);
    });
}

// --- BACKGROUND PLAY (Media Session) ---
function setupMediaSession(title, artist, thumb) {
    if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
            title: title,
            artist: artist,
            artwork: [
                { src: thumb, sizes: '96x96', type: 'image/jpeg' },
                { src: thumb, sizes: '128x128', type: 'image/jpeg' },
                { src: thumb, sizes: '512x512', type: 'image/jpeg' }
            ]
        });
        navigator.mediaSession.setActionHandler('play', function() { togglePlay(); });
        navigator.mediaSession.setActionHandler('pause', function() { togglePlay(); });
        navigator.mediaSession.setActionHandler('previoustrack', function() { seek(-10); });
        navigator.mediaSession.setActionHandler('nexttrack', function() { seek(10); });
    }
}
function updateMediaSessionState(state) { if ('mediaSession' in navigator) navigator.mediaSession.playbackState = state; }

document.getElementById('search-input').addEventListener("keypress", function(e) { if(e.key==="Enter") searchMusic(); });
renderList(library, 'library-container');
