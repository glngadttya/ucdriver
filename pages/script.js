'use strict';

const $ = (id) => document.getElementById(id);

const form = $('ucd-form');
const linkInput = $('link-input');
const passInput = $('pass-input');
const submitBtn = $('submit-btn');
const submitLabel = $('submit-label');
const alertBox = $('alert-box');
const loadingState = $('loading-state');
const resultCard = $('result-card');
const resultTitle = $('result-title');
const resultMeta = $('result-meta');
const resultBody = $('result-body');
const copyAllBtn = $('copy-all-btn');
const sidebar = $('sidebar');
const overlay = $('overlay');
const mobileMenuBtn = $('mobile-menu-btn');

let currentUrls = [];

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
    alertBox.className = `mt-5 rounded-xl border px-4 py-3 text-sm ${
        type === 'success'
            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
            : 'border-red-200 bg-red-50 text-red-700'
    }`;
}

function hideAlert() {
    alertBox.textContent = '';
    alertBox.className = 'mt-5 hidden rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700';
}

function setLoading(loading) {
    submitBtn.disabled = loading;
    submitLabel.textContent = loading ? 'Memproses…' : 'Scrape sekarang';
    loadingState.classList.toggle('hidden', !loading);
    loadingState.classList.toggle('flex', loading);
}

function formatBadge(format) {
    const value = String(format || '').toLowerCase();
    if (!value || value === 'application/octet-stream') return 'FILE';
    return value.split('/').pop().toUpperCase();
}

function renderResult(data) {
    resultTitle.textContent = data.title || data.pwdId || 'Hasil';
    const meta = [`${data.count} file`, data.totalSizeText || formatSize(data.totalSize)];
    meta.push(data.folder ? 'Folder share' : 'File share');
    if (data.passcodeUsed) meta.push('dengan password');
    resultMeta.textContent = meta.join(' · ');

    currentUrls = (data.files || []).filter((file) => file.url).map((file) => file.url);
    copyAllBtn.classList.toggle('hidden', currentUrls.length === 0);

    const rows = (data.files || []).map((file) => {
        const displayName = escapeHtml(file.baseName || file.name);
        const subPath = file.baseName && file.baseName !== file.name
            ? `<p class="mt-0.5 truncate text-xs text-slate-400">${escapeHtml(file.name)}</p>`
            : '';
        const action = file.url
            ? `<a href="${escapeHtml(file.url)}" target="_blank" rel="noopener noreferrer"
                  class="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 transition hover:bg-brand-100">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-3.5 w-3.5"><path stroke-linecap="round" stroke-linejoin="round" d="M12 3v12m0 0 4-4m-4 4-4-4M5 21h14" /></svg>
                  Download
               </a>`
            : '<span class="text-xs text-slate-400">-</span>';

        return `
            <tr class="border-t border-slate-100 first:border-t-0 hover:bg-slate-50/70">
                <td class="w-12 px-4 py-3 text-center text-xs font-medium text-slate-400">${file.index}</td>
                <td class="max-w-[320px] px-4 py-3">
                    <p class="truncate text-sm font-medium text-slate-800">${displayName}</p>
                    ${subPath}
                </td>
                <td class="whitespace-nowrap px-4 py-3 text-sm text-slate-600">${escapeHtml(file.sizeText || formatSize(file.size))}</td>
                <td class="px-4 py-3">
                    <span class="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600">${escapeHtml(formatBadge(file.format))}</span>
                </td>
                <td class="px-4 py-3 text-right">${action}</td>
            </tr>`;
    }).join('');

    resultBody.innerHTML = `
        <table class="w-full min-w-[640px] text-left">
            <thead class="bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <tr>
                    <th class="w-12 px-4 py-3 text-center">#</th>
                    <th class="px-4 py-3">Nama file</th>
                    <th class="px-4 py-3">Ukuran</th>
                    <th class="px-4 py-3">Tipe</th>
                    <th class="px-4 py-3 text-right">Aksi</th>
                </tr>
            </thead>
            <tbody>${rows}</tbody>
        </table>`;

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
            showAlert('Scrape terlalu lama. Coba lagi beberapa saat.');
        } else {
            showAlert(error?.message || 'Gagal menghubungi server.');
        }
    } finally {
        clearTimeout(timer);
        setLoading(false);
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

function toggleSidebar(open) {
    sidebar.classList.toggle('-translate-x-full', !open);
    sidebar.classList.toggle('translate-x-0', open);
    overlay.classList.toggle('hidden', !open);
}

mobileMenuBtn.addEventListener('click', () => toggleSidebar(true));
overlay.addEventListener('click', () => toggleSidebar(false));
sidebar.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', () => {
        if (window.innerWidth < 1024) toggleSidebar(false);
    });
});
