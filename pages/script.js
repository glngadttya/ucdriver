'use strict';

const $ = (id) => document.getElementById(id);

const form = $('ucd-form');
const linkInput = $('link-input');
const passInput = $('pass-input');
const pasteBtn = $('paste-btn');
const submitBtn = $('submit-btn');
const submitLabel = $('submit-label');
const alertBox = $('alert-box');
const loadingState = $('loading-state');
const resultCard = $('result-card');
const resultTitle = $('result-title');
const resultMeta = $('result-meta');
const resultBody = $('result-body');
const copyAllBtn = $('copy-all-btn');

let currentUrls = [];
let currentFiles = [];

const ALERT_STYLES = {
    error: 'border-red-200 bg-red-50 text-red-700',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    info: 'border-brand-200 bg-brand-50 text-brand-700'
};

const FILE_ICON = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" class="h-6 w-6">
        <path stroke-linecap="round" stroke-linejoin="round" d="M14 3v5h5M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-5Z" />
    </svg>`;

const DOWNLOAD_ICON = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="h-4 w-4">
        <path stroke-linecap="round" stroke-linejoin="round" d="M12 3v12m0 0 4-4m-4 4-4-4M5 21h14" />
    </svg>`;

function formatSize(bytes) {
    const n = Number(bytes);
    if (!Number.isFinite(n) || n <= 0) return '-';
    const units = ['B', 'KB', 'MB', 'GB'];
    let value = n;
    let i = 0;
    while (value >= 1024 && i < units.length - 1) {
        value /= 1024;
        i++;
    }
    return `${value.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[char]);
}

function showAlert(message, type = 'error') {
    alertBox.textContent = message;
    alertBox.className = `mt-4 rounded-2xl px-4 py-3 text-sm font-medium ${ALERT_STYLES[type] || ALERT_STYLES.error}`;
}

function hideAlert() {
    alertBox.textContent = '';
    alertBox.className = 'mt-4 hidden rounded-2xl px-4 py-3 text-sm font-medium';
}

function setLoading(loading) {
    submitBtn.disabled = loading;
    submitLabel.textContent = loading ? 'Mencari file…' : 'Download';
    loadingState.classList.toggle('hidden', !loading);
    loadingState.classList.toggle('flex', loading);
}

function formatBadge(format) {
    const value = String(format || '').toLowerCase();
    if (!value || value === 'application/octet-stream') return 'FILE';
    return value.split('/').pop().toUpperCase();
}

function mediaKind(file) {
    const ext = String(file.baseName || file.name || '').split('.').pop().toLowerCase();
    const format = String(file.format || '').toLowerCase();
    if (format.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) return 'image';
    if (format.startsWith('video/') || ['mp4', '3gp', 'webm', 'mov', 'm4v'].includes(ext)) return 'video';
    if (format.startsWith('audio/') || ['mp3', 'm4a', 'aac', 'ogg', 'wav', 'opus'].includes(ext)) return 'audio';
    return 'file';
}

function renderResult(data) {
    resultTitle.textContent = data.title || data.pwdId || 'File ditemukan';

    const meta = [`${data.count} file`, data.totalSizeText || formatSize(data.totalSize)];
    if (data.folder) meta.push('isi folder');
    if (data.passcodeUsed) meta.push('dengan password');
    resultMeta.textContent = meta.join(' · ');

    currentFiles = data.files || [];
    currentUrls = currentFiles.filter((file) => file.url).map((file) => file.url);
    copyAllBtn.classList.toggle('hidden', currentUrls.length === 0);

    resultBody.innerHTML = currentFiles.map((file, i) => {
        const name = escapeHtml(file.baseName || file.name);
        const subPath = file.baseName && file.baseName !== file.name
            ? `<span class="block truncate text-xs text-slate-400">${escapeHtml(file.name)}</span>`
            : '';
        const thumb = file.thumbnail
            ? `<img data-thumb src="${escapeHtml(file.thumbnail)}" alt="" loading="lazy" referrerpolicy="no-referrer"
                  class="absolute inset-0 h-full w-full object-cover" />`
            : '';

        const downloadAction = file.url
            ? `<a href="${escapeHtml(file.url)}" download="${escapeHtml(file.baseName || file.name)}" target="_blank" rel="noopener"
                  data-download title="Download" aria-label="Download ${escapeHtml(file.baseName || file.name)}"
                  class="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-brand-300 hover:text-brand-600 sm:h-9 sm:w-9">
                  ${DOWNLOAD_ICON}
               </a>`
            : `<span class="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-slate-100 bg-slate-50 text-slate-300 sm:h-9 sm:w-9" title="Link tidak tersedia">${DOWNLOAD_ICON}</span>`;

        return `
            <div role="button" tabindex="0" data-preview="${i}" class="flex w-full cursor-pointer flex-col gap-3 p-4 text-left transition hover:bg-slate-50 active:bg-slate-100 sm:flex-row sm:items-center">
                <span class="flex min-w-0 flex-1 items-start gap-3">
                    <span class="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-slate-100 ring-1 ring-slate-200">
                        <span class="absolute inset-0 grid place-items-center text-brand-500">${FILE_ICON}</span>
                        ${thumb}
                    </span>
                    <span class="min-w-0 flex-1">
                        <span class="block truncate text-sm font-bold text-slate-800">${name}</span>
                        ${subPath}
                        <span class="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                            <span class="text-slate-400">Ukuran</span>
                            <span class="font-semibold text-slate-700">${escapeHtml(file.sizeText || formatSize(file.size))}</span>
                            <span class="text-slate-300">•</span>
                            <span class="text-slate-400">Tipe</span>
                            <span class="rounded-md bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-600">${escapeHtml(formatBadge(file.format))}</span>
                        </span>
                    </span>
                </span>
                ${downloadAction}
            </div>`;
    }).join('');

    resultBody.querySelectorAll('img[data-thumb]').forEach((img) => {
        img.addEventListener('error', () => img.remove());
    });

    resultCard.classList.remove('hidden');
    resultCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return;
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    textarea.remove();
}

function openMedia(file) {
    if (!file?.url) {
        showAlert('Link file ini tidak tersedia.', 'info');
        return;
    }

    const kind = mediaKind(file);

    if (kind === 'file') {
        const link = document.createElement('a');
        link.href = file.url;
        link.download = file.baseName || file.name;
        link.target = '_blank';
        link.rel = 'noopener';
        document.body.appendChild(link);
        link.click();
        link.remove();
        return;
    }

    if (kind === 'audio') {
        const audio = document.createElement('audio');
        audio.src = file.url;
        audio.preload = 'auto';
        document.body.appendChild(audio);
        audio.play().catch(() => {});
        audio.addEventListener('ended', () => {
            try {
                audio.pause();
                audio.removeAttribute('src');
                audio.load?.();
            } catch {}
            audio.remove();
        }, { once: true });
        return;
    }

    const el = document.createElement(kind === 'image' ? 'img' : 'video');
    el.src = file.url;
    el.className = 'fixed inset-0 z-[9999] h-screen h-[100dvh] w-screen bg-black object-contain';

    if (kind === 'video') {
        el.controls = true;
        el.playsInline = true;
        el.autoplay = true;
        el.poster = file.thumbnail || '';
    } else {
        el.alt = file.name || '';
        el.title = 'Klik untuk menutup';
        el.style.cursor = 'zoom-out';
    }

    document.body.appendChild(el);
    document.body.classList.add('overflow-hidden');

    let cleaned = false;
    const onFullscreenChange = () => {
        if (!document.fullscreenElement) cleanup();
    };
    const onImageClick = () => cleanup();

    const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        try {
            if (kind !== 'image') {
                el.pause();
                el.removeAttribute('src');
                el.load?.();
            }
        } catch {}
        el.remove();
        document.body.classList.remove('overflow-hidden');
        document.removeEventListener('fullscreenchange', onFullscreenChange);
        el.removeEventListener('ended', cleanup);
        el.removeEventListener('webkitendfullscreen', cleanup);
        el.removeEventListener('click', onImageClick);
    };

    document.addEventListener('fullscreenchange', onFullscreenChange);
    el.addEventListener('ended', cleanup);
    el.addEventListener('webkitendfullscreen', cleanup);
    if (kind === 'image') el.addEventListener('click', onImageClick);

    if (kind === 'video') {
        const attempt = el.play();
        if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {});
    }

    if (el.requestFullscreen) {
        el.requestFullscreen().catch(() => {});
    } else if (kind === 'video' && el.webkitEnterFullscreen) {
        try { el.webkitEnterFullscreen(); } catch {}
    }
}

resultBody.addEventListener('click', (event) => {
    if (event.target.closest('[data-download]')) return;
    const row = event.target.closest('[data-preview]');
    if (!row) return;
    const file = currentFiles[Number(row.dataset.preview)];
    if (file) openMedia(file);
});

resultBody.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const row = event.target.closest?.('[data-preview]');
    if (!row || event.target.closest('[data-download]')) return;
    event.preventDefault();
    const file = currentFiles[Number(row.dataset.preview)];
    if (file) openMedia(file);
});

form.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideAlert();
    resultCard.classList.add('hidden');
    currentUrls = [];
    currentFiles = [];

    const url = linkInput.value.trim();
    const passcode = passInput.value.trim();

    if (!url) {
        showAlert('Link UC Drive wajib diisi.');
        linkInput.focus();
        return;
    }

    setLoading(true);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90000);

    try {
        const response = await fetch('/api/ucd', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url, passcode }),
            signal: controller.signal
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.ok) {
            throw new Error(data.error || `HTTP ${response.status}`);
        }
        renderResult(data);
    } catch (error) {
        if (error?.name === 'AbortError') {
            showAlert('Proses terlalu lama. Coba lagi beberapa saat.');
        } else {
            showAlert(error?.message || 'Gagal menghubungi server.');
        }
    } finally {
        clearTimeout(timer);
        setLoading(false);
    }
});

pasteBtn.addEventListener('click', async () => {
    try {
        const text = await navigator.clipboard.readText();
        if (!text) return showAlert('Clipboard masih kosong.', 'info');
        linkInput.value = text.trim();
        hideAlert();
        linkInput.focus();
    } catch {
        showAlert('Browser tidak mengizinkan akses clipboard. Tempel manual saja.', 'info');
    }
});

copyAllBtn.addEventListener('click', async () => {
    if (!currentUrls.length) return;
    try {
        await copyText(currentUrls.join('\n'));
        const original = copyAllBtn.textContent;
        copyAllBtn.textContent = `Tersalin (${currentUrls.length}) ✓`;
        setTimeout(() => { copyAllBtn.textContent = original; }, 1800);
    } catch {
        showAlert('Gagal menyalin link ke clipboard.');
    }
});

document.querySelectorAll('[data-example]').forEach((button) => {
    button.addEventListener('click', () => {
        linkInput.value = button.dataset.example || '';
        passInput.value = '';
        hideAlert();
        linkInput.focus();
    });
});
