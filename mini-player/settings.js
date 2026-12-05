const themeOpts = document.querySelectorAll('.theme-btn[data-theme]');
const themeTitle = document.getElementById('title-text');
const labels = document.querySelectorAll('[data-i18n]');
const alwaysOnTopEl = document.getElementById('always-on-top');
const closeBtn = document.getElementById('close-btn');

if (closeBtn) closeBtn.addEventListener('click', () => window.close());

async function applyTranslations() {
    try {
        const translations = await window.electronAPI.getTranslations([
            'mini_player_settings', 'theme', 'theme_dark', 'theme_light',
            'theme_blur', 'theme_custom', 'always_on_top'
        ]);

        themeTitle.textContent = translations['mini_player_settings'];
        labels.forEach(label => {
            const key = label.dataset.i18n;
            if (translations[key]) label.textContent = translations[key];
        });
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

    markActive(resolvedTheme);
}

function markActive(theme) {
    themeOpts.forEach(opt => {
        opt.classList.toggle('active', opt.dataset.theme === theme);
    });
}

async function initAlwaysOnTop() {
    if (!alwaysOnTopEl) return;

    const enabled = await window.electronAPI.getAlwaysOnTop();
    alwaysOnTopEl.checked = !!enabled;

    alwaysOnTopEl.addEventListener('change', () => {
        window.electronAPI.setAlwaysOnTop(alwaysOnTopEl.checked);
    });
}

themeOpts.forEach(opt => {
    opt.addEventListener('click', () => {
        const theme = opt.dataset.theme;
        markActive(theme);
        window.electronAPI.setTheme(theme);
        // "Custom" opens the editor (also when it is already selected)
        if (theme === 'custom') {
            window.electronAPI.openCustomThemeEditor();
        }
    });
});

window.electronAPI.onThemeChanged((theme) => markActive(theme));

applyTranslations();
initTheme();
initAlwaysOnTop();
