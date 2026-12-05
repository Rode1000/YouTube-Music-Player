// This script runs in the mini player window (the renderer process)

// References to DOM elements
const prevBtn = document.getElementById('prev-btn');
const playPauseBtn = document.getElementById('play-pause-btn');
const nextBtn = document.getElementById('next-btn');
const likeBtn = document.getElementById('like-btn');
const dislikeBtn = document.getElementById('dislike-btn');
const maximizeBtn = document.getElementById('maximize-btn');
const dragBtn = document.getElementById('drag-btn');

const playIcon = document.getElementById('play-icon');
const pauseIcon = document.getElementById('pause-icon');

const titleEl = document.getElementById('title');
const artistEl = document.getElementById('artist');
const thumbnailEl = document.getElementById('thumbnail');
const timeInfoEl = document.getElementById('time-info');
const bufferingEl = document.getElementById('buffering-spinner');
const progressBar = document.getElementById('progress-bar');
let isUserSeeking = false;

// Fetch and apply translations for tooltips
async function applyTranslations() {
    try {
        const translations = await window.electronAPI.getTranslations([
            'previous', 'play_pause', 'next', 'like', 'dislike', 'expand', 'move'
        ]);

        prevBtn.title = translations['previous'];
        playPauseBtn.title = translations['play_pause'];
        nextBtn.title = translations['next'];
        likeBtn.title = translations['like'];
        dislikeBtn.title = translations['dislike'];
        maximizeBtn.title = translations['expand'];
        if (dragBtn) {
            dragBtn.title = translations['move'];
            dragBtn.setAttribute('aria-label', translations['move']);
        }
    } catch (error) {
        console.error('Error applying translations:', error);
    }
}

async function initTheme() {
    const currentTheme = await window.electronAPI.getTheme();
    const allowedThemes = new Set(['dark', 'light', 'blur', 'custom']);

    const resolvedTheme = allowedThemes.has(currentTheme) ? currentTheme : 'dark';
    if (resolvedTheme !== currentTheme) {
        window.electronAPI.setTheme(resolvedTheme);
    }

    await applyThemeClass(resolvedTheme);
}

function applyCustomTheme(theme) {
    if (!theme) return;
    const body = document.body;
    body.style.setProperty('--custom-bg-color', theme['bg-color']);
    body.style.setProperty('--custom-text-color', theme['text-color']);
    body.style.setProperty('--custom-emphasis-color', theme['emphasis-color']);
    body.style.setProperty('--custom-opacity', theme['blur-opacity']);
    body.style.setProperty('--custom-bg-opacity', theme['bg-opacity']);
    body.style.setProperty('--custom-blur-strength', `${theme['blur-strength']}px`);

    // Adapt for light backgrounds
    if (isColorLight(theme['bg-color'])) {
        body.style.setProperty('--surface-color', 'rgba(0, 0, 0, 0.1)');
        body.style.setProperty('--border-color', 'rgba(0, 0, 0, 0.15)');
    } else {
        body.style.setProperty('--surface-color', 'rgba(255, 255, 255, 0.1)');
        body.style.setProperty('--border-color', 'rgba(255, 255, 255, 0.15)');
    }
}

function clearCustomTheme() {
    document.body.style.removeProperty('--surface-color');
    document.body.style.removeProperty('--border-color');
}

function isColorLight(color) {
    if (!color) return false;
    const hex = color.replace('#', '');
    const r = parseInt(hex.substr(0, 2), 16);
    const g = parseInt(hex.substr(2, 2), 16);
    const b = parseInt(hex.substr(4, 2), 16);
    const brightness = ((r * 299) + (g * 587) + (b * 114)) / 1000;
    return brightness > 155;
}

async function applyThemeClass(theme) {
    document.body.className = theme;
    if (theme === 'custom') {
        applyCustomTheme(await window.electronAPI.getCustomTheme());
    } else {
        clearCustomTheme();
    }
    if (progressBar) updateBarBackground(progressBar.value, progressBar.max);
}

// Variable to simulate play/pause state
let isPlaying = false;
let lastRatingActionTime = 0;
const RATING_COOLDOWN_MS = 400;

// Send an action to the main process (main.js)
function sendAction(action) {
    window.electronAPI.sendControl(action);
}

function handleLikeClick() {
    const now = Date.now();
    if (now - lastRatingActionTime < RATING_COOLDOWN_MS) return;
    lastRatingActionTime = now;

    const isCurrentlyLiked = !likeBtn.classList.contains('disabled');
    likeBtn.classList.toggle('disabled', isCurrentlyLiked);
    if (!isCurrentlyLiked) {
        dislikeBtn.classList.add('disabled');
    }

    sendAction('like');
}

function handleDislikeClick() {
    const now = Date.now();
    if (now - lastRatingActionTime < RATING_COOLDOWN_MS) return;
    lastRatingActionTime = now;

    const isCurrentlyDisliked = !dislikeBtn.classList.contains('disabled');
    dislikeBtn.classList.toggle('disabled', isCurrentlyDisliked);
    if (!isCurrentlyDisliked) {
        likeBtn.classList.add('disabled');
    }

    sendAction('dislike');
}

// Event listeners
prevBtn.addEventListener('click', () => {
    lastRatingActionTime = 0;
    sendAction('previous');
});
playPauseBtn.addEventListener('click', () => sendAction('play-pause'));
nextBtn.addEventListener('click', () => {
    lastRatingActionTime = 0;
    sendAction('next');
});
likeBtn.addEventListener('click', handleLikeClick);
dislikeBtn.addEventListener('click', handleDislikeClick);
maximizeBtn.addEventListener('click', () => sendAction('maximize'));

// Hold the move button and drag to reposition the window
if (dragBtn) {
    let isDragging = false;

    const stopDrag = () => {
        if (!isDragging) return;
        isDragging = false;
        document.body.classList.remove('is-dragging');
        window.electronAPI.endDrag();
        window.removeEventListener('pointermove', onDragMove);
        window.removeEventListener('pointerup', stopDrag);
        window.removeEventListener('pointercancel', stopDrag);
    };

    const onDragMove = () => {
        if (!isDragging) return;
        window.electronAPI.moveDrag();
    };

    dragBtn.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        isDragging = true;
        document.body.classList.add('is-dragging');
        dragBtn.setPointerCapture(e.pointerId);
        window.electronAPI.startDrag();
        window.addEventListener('pointermove', onDragMove);
        window.addEventListener('pointerup', stopDrag);
        window.addEventListener('pointercancel', stopDrag);
    });
}

// Helper to update progress bar background
const updateBarBackground = (value, max) => {
    if (!max || isNaN(max)) return;
    const percent = (value / max) * 100;
    const baseColor = getComputedStyle(document.body).getPropertyValue('--surface-color').trim() || 'rgba(255,255,255,0.1)';
    progressBar.style.background = `linear-gradient(to right, var(--accent-color) ${percent}%, ${baseColor} ${percent}%)`;
};

// Progress bar seeking handlers
progressBar.addEventListener('mousedown', () => { isUserSeeking = true; });
progressBar.addEventListener('mouseup', () => {
    // Delay resuming updates to allow YouTube to catch up
    setTimeout(() => { isUserSeeking = false; }, 1000);
});

progressBar.addEventListener('input', (e) => {
    updateBarBackground(e.target.value, e.target.max);
});

progressBar.addEventListener('change', (e) => {
    try {
        window.electronAPI.sendControl({ action: 'seek', value: e.target.value });
    } catch (err) {
        console.error('Error sending seek control:', err);
    }
});

// Double click to restore main window
document.body.addEventListener('dblclick', (e) => {
    if (e.target.tagName !== 'BUTTON' && !e.target.closest('button') && e.target !== progressBar) {
        sendAction('maximize');
    }
});

// Listen for theme changes from properties
window.electronAPI.onThemeChanged((theme) => {
    applyThemeClass(theme);
});

window.electronAPI.onCustomThemeUpdated((theme) => {
    if (document.body.classList.contains('custom')) {
        applyCustomTheme(theme);
    }
    if (progressBar) updateBarBackground(progressBar.value, progressBar.max);
});

applyTranslations();
initTheme();

// Listen for state updates from the main process
window.electronAPI.onStateUpdate((state) => {
    isPlaying = state.isPlaying;

    // Update play/pause icon
    playIcon.classList.toggle('hidden', isPlaying);
    pauseIcon.classList.toggle('hidden', !isPlaying);

    // Update like/dislike buttons
    likeBtn.classList.toggle('disabled', !state.isLiked);
    dislikeBtn.classList.toggle('disabled', !state.isDisliked);

    // Update song info
    const songTitle = state.title || 'No song playing';
    titleEl.textContent = songTitle;
    artistEl.textContent = state.artist || '';
    timeInfoEl.textContent = state.timeInfo || '--:-- / --:--';

    if (thumbnailEl) {
        const src = state.thumbnail || '';
        thumbnailEl.classList.toggle('hidden', !src);
        if (src) {
            if (thumbnailEl.src !== src) thumbnailEl.src = src;
            thumbnailEl.alt = songTitle;
        } else {
            thumbnailEl.removeAttribute('src');
            thumbnailEl.alt = '';
        }

        if (src) {
            const bSrc = encodeURI(src);
            document.body.style.setProperty('--bg-image', `url("${bSrc}")`);
        } else {
            document.body.style.setProperty('--bg-image', 'none');
        }
    }

    // Update progress bar
    if (!isUserSeeking && progressBar) {
        progressBar.max = state.progressMax || 100;
        progressBar.value = state.progress || 0;
        updateBarBackground(progressBar.value, progressBar.max);
    }

    // Update buffering state
    bufferingEl.classList.toggle('hidden', !state.isBuffering);
});
