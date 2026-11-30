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
const viewerModal = $('viewer-modal');
const viewerStage = $('viewer-stage');
const viewerTitle = $('viewer-title');
const viewerMeta = $('viewer-meta');
const viewerClose = $('viewer-close');
const viewerCopy = $('viewer-copy');
const viewerDownload = $('viewer-download');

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

const PLAY_ICON = `
    <svg viewBox="0 0 24 24" fill="currentColor" class="h-4 w-4"><path d="M8 5v14l11-7z" /></svg>`;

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
        const kind = mediaKind(file);
        const actionLabel = kind === 'video' ? 'Tonton' : kind === 'file' ? 'Buka' : 'Lihat';
        const action = file.url
            ? `<span class="flex w-full flex-col items-stretch gap-1 sm:w-auto sm:items-end">
                  <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 sm:hidden">Aksi</span>
                  <span class="flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-brand-600/20">
                      ${PLAY_ICON}
                      ${actionLabel}
                  </span>
              </span>`
            : `<span class="flex w-full flex-col items-stretch gap-1 sm:w-24 sm:items-end">
                  <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 sm:hidden">Aksi</span>
                  <span class="text-center text-xs font-medium text-slate-400">Link tidak tersedia</span>
              </span>`;

        return `
            <button type="button" data-preview="${i}" class="flex w-full flex-col gap-3 p-4 text-left transition hover:bg-slate-50 active:bg-slate-100 sm:flex-row sm:items-center">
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
                ${action}
            </button>`;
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

function openViewer(file) {
    if (!file?.url) {
        showAlert('Link file ini tidak tersedia.', 'info');
        return;
    }

    const kind = mediaKind(file);
    viewerTitle.textContent = file.baseName || file.name;
    viewerMeta.textContent = `${formatBadge(file.format)} · ${file.sizeText || formatSize(file.size)}`;
    viewerDownload.href = file.url;
    viewerDownload.setAttribute('download', file.baseName || file.name);

    const src = escapeHtml(file.url);
    const poster = file.thumbnail ? ` poster="${escapeHtml(file.thumbnail)}"` : '';

    if (kind === 'video') {
        viewerStage.innerHTML = `
            <div class="relative w-full">
                <video id="viewer-video" controls playsinline preload="auto"${poster} src="${src}" class="max-h-[70vh] w-full rounded-xl bg-black"></video>
                <button id="viewer-play" type="button" class="absolute inset-0 grid place-items-center bg-black/25 transition hover:bg-black/35">
                    <span class="grid h-16 w-16 place-items-center rounded-full bg-white/95 text-brand-600 shadow-xl">
                        <svg viewBox="0 0 24 24" fill="currentColor" class="ml-1 h-7 w-7"><path d="M8 5v14l11-7z" /></svg>
                    </span>
                </button>
            </div>`;
    } else if (kind === 'image') {
        viewerStage.innerHTML = `
            <img src="${src}" alt="${escapeHtml(file.name)}" class="max-h-[70vh] max-w-full rounded-xl object-contain" />`;
    } else if (kind === 'audio') {
        const art = file.thumbnail
            ? `<img src="${escapeHtml(file.thumbnail)}" alt="" class="mb-4 h-28 w-28 rounded-2xl object-cover shadow-lg" />`
            : '';
        viewerStage.innerHTML = `
            <div class="flex w-full max-w-md flex-col items-center">
                ${art}
                <audio id="viewer-audio" controls preload="auto" src="${src}" class="w-full"></audio>
            </div>`;
    } else {
        viewerStage.innerHTML = `
            <div class="px-6 text-center">
                <div class="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-white/10 text-brand-300">${FILE_ICON}</div>
                <p class="mt-4 text-sm font-bold text-white">${escapeHtml(file.baseName || file.name)}</p>
                <p class="mt-1 text-xs text-slate-400">Tidak bisa dipreview di browser. Silakan download.</p>
            </div>`;
    }

    viewerModal.classList.remove('hidden');
    viewerModal.classList.add('flex');
    document.body.classList.add('overflow-hidden');
    viewerClose.focus();

    const media = kind === 'video'
        ? $('viewer-video')
        : kind === 'audio' ? $('viewer-audio') : null;

    if (media) {
        const playOverlay = kind === 'video' ? $('viewer-play') : null;
        const tryPlay = () => {
            const attempt = media.play();
            if (attempt && typeof attempt.then === 'function') {
                attempt.then(() => {
                    if (playOverlay) playOverlay.classList.add('hidden');
                }).catch(() => {
                    if (playOverlay) playOverlay.classList.remove('hidden');
                });
            } else if (playOverlay) {
                playOverlay.classList.add('hidden');
            }
        };
        if (playOverlay) {
            playOverlay.addEventListener('click', tryPlay);
            media.addEventListener('playing', () => playOverlay.classList.add('hidden'));
            media.addEventListener('pause', () => {
                if (!media.ended) playOverlay.classList.remove('hidden');
            });
        }
        media.load?.();
        tryPlay();
    }
}

function closeViewer() {
    viewerStage.querySelectorAll('video, audio').forEach((el) => {
        try {
            el.pause();
            el.removeAttribute('src');
            el.load?.();
        } catch {}
    });
    viewerStage.innerHTML = '';
    viewerModal.classList.add('hidden');
    viewerModal.classList.remove('flex');
    document.body.classList.remove('overflow-hidden');
}

resultBody.addEventListener('click', (event) => {
    const button = event.target.closest('[data-preview]');
    if (!button) return;
    const file = currentFiles[Number(button.dataset.preview)];
    if (file) openViewer(file);
});

viewerClose.addEventListener('click', closeViewer);
viewerModal.addEventListener('click', (event) => {
    if (event.target === viewerModal) closeViewer();
});
document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !viewerModal.classList.contains('hidden')) closeViewer();
});
viewerCopy.addEventListener('click', async () => {
    const href = viewerDownload.getAttribute('href');
    if (!href || href === '#') return;
    try {
        await copyText(href);
        viewerCopy.textContent = 'Tersalin ✓';
        setTimeout(() => { viewerCopy.textContent = 'Salin link'; }, 1500);
    } catch {
        viewerCopy.textContent = 'Gagal';
        setTimeout(() => { viewerCopy.textContent = 'Salin link'; }, 1500);
    }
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
