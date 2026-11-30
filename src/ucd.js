'use strict';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36';
const SSR_UA = 'curl/8.0.1';
const INTL_API = 'https://m-intldrive.ucweb.com';
const CN_API = 'https://pc-api.uc.cn';
const REQUEST_TIMEOUT = 20000;
const MAX_DIRS = 100;
const MAX_FILES = 500;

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

function parseShareUrl(input) {
    const u = new URL(String(input || '').trim());
    const match = u.pathname.match(/^\/s\/([^/]+)/);
    if (!match) throw new Error(`Bukan link UC share: ${input}`);
    const api = u.hostname.endsWith('.uc.cn') || u.hostname === 'uc.cn' ? CN_API : INTL_API;
    return {
        pwdId: decodeURIComponent(match[1]),
        origin: u.origin,
        api,
        locale: u.searchParams.get('la') || ''
    };
}

function apiHeaders(origin, extra = {}) {
    return {
        'User-Agent': UA,
        Accept: 'application/json',
        Origin: origin,
        Referer: `${origin}/`,
        'X-U-Req-Res-Encoding': 'no',
        ...extra
    };
}

async function fetchText(url, options = {}, timeout = REQUEST_TIMEOUT) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
        const res = await fetch(url, { ...options, signal: controller.signal });
        const text = await res.text();
        return { res, text };
    } finally {
        clearTimeout(timer);
    }
}

async function requestJson(url, options) {
    const { res, text } = await fetchText(url, options);
    let body;
    try {
        body = text ? JSON.parse(text) : {};
    } catch {
        const safeUrl = String(url).split('?')[0];
        throw new Error(`Respons bukan JSON (${res.status}) dari ${safeUrl}: ${text.slice(0, 120)}`);
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${body.message || body.error || text.slice(0, 120)}`);
    const code = body.code !== undefined ? body.code : body.status;
    if (code !== undefined && code !== 0 && code !== 200) {
        throw new Error(`API error ${code}: ${body.message || body.msg || 'unknown'}`);
    }
    return body;
}

function extractJsonAssignment(html, name) {
    const marker = new RegExp(`window\\.${name}\\s*=\\s*`);
    const match = marker.exec(html);
    if (!match) throw new Error(`window.${name} tidak ditemukan`);
    const start = html.indexOf('{', match.index + match[0].length);
    if (start < 0) throw new Error(`Tidak ada JSON setelah window.${name}`);
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < html.length; i++) {
        const c = html[i];
        if (inString) {
            if (escaped) escaped = false;
            else if (c === '\\') escaped = true;
            else if (c === '"') inString = false;
            continue;
        }
        if (c === '"') inString = true;
        else if (c === '{') depth++;
        else if (c === '}') {
            depth--;
            if (depth === 0) return JSON.parse(html.slice(start, i + 1));
        }
    }
    throw new Error(`JSON window.${name} tidak lengkap`);
}

async function fetchSharePage(share) {
    const url = new URL(`/s/${encodeURIComponent(share.pwdId)}`, share.origin);
    if (share.locale) url.searchParams.set('la', share.locale);
    const { res, text: html } = await fetchText(url, {
        headers: { 'User-Agent': SSR_UA, Accept: 'text/html' }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} saat membuka halaman share`);
    const props = extractJsonAssignment(html, '__INITIAL_PROPS__');
    const data = props.initialData || {};
    const detail = data.shareDetail || {};
    const stoken = data.stokenDetail?.stoken || detail.stoken || detail.share?.stoken || '';
    return { stoken, detail };
}

async function fetchPasscodeToken(share, passcode) {
    const body = await requestJson(`${share.api}/1/clouddrive/share/sharepage/token`, {
        method: 'POST',
        headers: apiHeaders(share.origin, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ pwd_id: share.pwdId, passcode })
    });
    const token = body.data?.stoken || body.data?.token_info?.stoken || body.data?.token || body.token_info?.stoken || body.stoken;
    if (!token) throw new Error('Password diterima tapi stoken tidak dikembalikan');
    return token;
}

async function resolveStoken(share, passcode) {
    let page = null;
    try {
        page = await fetchSharePage(share);
    } catch (error) {
        if (!passcode) throw error;
        page = { stoken: '', detail: {} };
    }
    if (page.stoken) return { stoken: page.stoken, detail: page.detail };
    if (!passcode) throw new Error('Share dilindungi password. Tambahkan passcode.');
    return { stoken: await fetchPasscodeToken(share, passcode), detail: page.detail };
}

async function listFiles(share, stoken) {
    const all = [];
    const visited = new Set();

    async function walk(pdirFid, prefix) {
        if (visited.has(pdirFid) || visited.size >= MAX_DIRS) return;
        visited.add(pdirFid);

        for (let page = 1; page <= 50; page++) {
            const params = new URLSearchParams({
                pr: 'UCBrowser',
                fr: 'pc',
                pwd_id: share.pwdId,
                stoken,
                pdir_fid: pdirFid,
                force: '0',
                _page: String(page),
                _size: '100',
                _fetch_banner: '1',
                _fetch_share: '1',
                _fetch_total: '1',
                _sort: 'file_type:asc,updated_at:desc'
            });
            const body = await requestJson(`${share.api}/1/clouddrive/share/sharepage/detail?${params}`, {
                headers: apiHeaders(share.origin)
            });
            const data = body.data || body;
            const list = data.list || [];

            for (const item of list) {
                const name = item.file_name || item.name || item.fid;
                const relName = prefix ? `${prefix}/${name}` : name;
                const isDir = item.dir === true ||
                    item.folder === true ||
                    (item.file_type === 0 && item.category === 0);

                if (isDir) {
                    if (item.fid) await walk(item.fid, relName);
                    continue;
                }

                all.push({
                    fid: item.fid,
                    name: relName,
                    baseName: name,
                    size: Number(item.size || 0),
                    token: item.share_fid_token || item.fid_token || '',
                    format: item.format_type || '',
                    path: prefix || '/',
                    raw: item
                });
            }
            if (list.length < 100) break;
        }
    }

    await walk('0', '');
    return all.map((entry, index) => ({ index: index + 1, ...entry }));
}

async function fetchDownloadUrls(share, stoken, files) {
    const result = new Map();
    for (let i = 0; i < files.length; i += 20) {
        const batch = files.slice(i, i + 20);
        const params = new URLSearchParams({ pr: 'UCBrowser', fr: 'pc', pwd_id: share.pwdId, stoken });
        const body = await requestJson(`${share.api}/1/clouddrive/file/download?${params}`, {
            method: 'POST',
            headers: apiHeaders(share.origin, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({
                fids: batch.map((f) => f.fid),
                pwd_id: share.pwdId,
                stoken,
                fids_token: batch.map((f) => f.token)
            })
        });
        for (const item of body.data || []) {
            if (item?.download_url && item.dir !== true) result.set(item.fid, item.download_url);
        }
    }
    return result;
}

async function scrapeShare(input, passcode = '') {
    const share = parseShareUrl(input);
    const pass = String(passcode || '').trim().slice(0, 64);
    const { stoken, detail } = await resolveStoken(share, pass);
    const files = await listFiles(share, stoken);

    if (!files.length) throw new Error('Tidak ada file di share ini.');
    if (files.length > MAX_FILES) {
        throw new Error(`Share terlalu besar (${files.length} file). Maksimal ${MAX_FILES} file untuk tampilan web.`);
    }

    const urls = await fetchDownloadUrls(share, stoken, files);
    const items = files.map((file) => ({
        index: file.index,
        name: file.name,
        baseName: file.baseName,
        size: file.size,
        sizeText: formatSize(file.size),
        format: file.format || 'application/octet-stream',
        thumbnail: file.raw?.thumbnail || file.raw?.big_thumbnail || '',
        url: urls.get(file.fid) || null
    }));
    const totalSize = items.reduce((sum, file) => sum + file.size, 0);

    return {
        title: detail?.share?.title || share.pwdId,
        pwdId: share.pwdId,
        origin: share.origin,
        folder: Boolean(detail?.share?.first_file?.dir || detail?.list?.[0]?.dir),
        passcodeUsed: Boolean(pass),
        count: items.length,
        totalSize,
        totalSizeText: formatSize(totalSize),
        files: items
    };
}

module.exports = {
    scrapeShare,
    parseShareUrl,
    listFiles,
    fetchDownloadUrls,
    formatSize
};
