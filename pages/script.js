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
    submitLabel.textContent = loading ? 'Mengecek…' : 'Cek & Download';
    loadingState.classList.toggle('hidden', !loading);
    loadingState.classList.toggle('flex', loading);
}

function formatBadge(format) {
    const value = String(format || '').toLowerCase();
    if (!value || value === 'application/octet-stream') return 'FILE';
    return value.split('/').pop().toUpperCase();
}

function renderResult(data) {
    resultTitle.textContent = data.title || data.pwdId || 'File ditemukan';

    const meta = [`${data.count} file`, data.totalSizeText || formatSize(data.totalSize)];
    if (data.folder) meta.push('isi folder');
    if (data.passcodeUsed) meta.push('dengan password');
    resultMeta.textContent = meta.join(' · ');

    currentUrls = (data.files || []).filter((file) => file.url).map((file) => file.url);
    copyAllBtn.classList.toggle('hidden', currentUrls.length === 0);

    resultBody.innerHTML = (data.files || []).map((file) => {
        const name = escapeHtml(file.baseName || file.name);
        const subPath = file.baseName && file.baseName !== file.name
            ? `<p class="mt-0.5 truncate text-xs text-slate-400">${escapeHtml(file.name)}</p>`
            : '';
        const thumb = file.thumbnail
            ? `<img data-thumb src="${escapeHtml(file.thumbnail)}" alt="" loading="lazy" referrerpolicy="no-referrer"
                  class="absolute inset-0 h-full w-full object-cover" />`
            : '';
        const action = file.url
            ? `<a href="${escapeHtml(file.url)}" target="_blank" rel="noopener noreferrer"
                  class="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-brand-600/20 transition hover:bg-brand-700 active:scale-[.98] sm:w-auto sm:shrink-0">
                  ${DOWNLOAD_ICON}
                  Download
               </a>`
            : `<span class="text-center text-xs font-medium text-slate-400 sm:w-24">Link tidak tersedia</span>`;

        return `
            <div class="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <div class="flex min-w-0 flex-1 items-start gap-3">
                    <div class="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-slate-100 ring-1 ring-slate-200">
                        <div class="absolute inset-0 grid place-items-center text-brand-500">${FILE_ICON}</div>
                        ${thumb}
                    </div>
                    <div class="min-w-0 flex-1">
                        <p class="truncate text-sm font-bold text-slate-800">${name}</p>
                        ${subPath}
                        <p class="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                            <span class="font-semibold text-slate-700">${escapeHtml(file.sizeText || formatSize(file.size))}</span>
                            <span class="text-slate-300">•</span>
                            <span class="rounded-md bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-600">${escapeHtml(formatBadge(file.format))}</span>
                        </p>
                    </div>
                </div>
                ${action}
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

form.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideAlert();
    resultCard.classList.add('hidden');
    currentUrls = [];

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
