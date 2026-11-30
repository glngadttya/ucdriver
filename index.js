'use strict';

const express = require('express');
const path = require('path');
const { scrapeShare } = require('./src/ucd');

const app = express();
const PORT = process.env.PORT || 3000;
const PAGES_DIR = path.join(__dirname, 'pages');

app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));
app.use(express.static(PAGES_DIR, {
    index: 'index.html',
    setHeaders(res, filePath) {
        if (filePath.endsWith('.html') || filePath.endsWith('.js')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        }
    }
}));

app.get('/api/health', (req, res) => {
    res.json({ ok: true, service: 'ucdrive-downloader', time: new Date().toISOString() });
});

app.post('/api/ucd', async (req, res) => {
    const url = String(req.body?.url || '').trim();
    const passcode = String(req.body?.passcode || '').trim();

    if (!url) {
        return res.status(400).json({ ok: false, error: 'Link UC Drive wajib diisi.' });
    }
    if (passcode.length > 64) {
        return res.status(400).json({ ok: false, error: 'Password terlalu panjang.' });
    }

    try {
        const result = await scrapeShare(url, passcode);
        return res.json({ ok: true, ...result });
    } catch (error) {
        if (error?.name === 'AbortError') {
            return res.status(504).json({ ok: false, error: 'Scrape timeout. Coba lagi beberapa saat.' });
        }
        const message = error?.message || 'Gagal melakukan scrape.';
        const status = /Bukan link|password|wajib diisi/i.test(message) ? 400 : 502;
        return res.status(status).json({ ok: false, error: message });
    }
});

app.all('/api/*', (req, res) => {
    res.status(405).json({ ok: false, error: 'Method tidak didukung.' });
});

app.get('*', (req, res) => {
    res.sendFile(path.join(PAGES_DIR, 'index.html'));
});

app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && 'body' in err) {
        return res.status(400).json({ ok: false, error: 'JSON body tidak valid.' });
    }
    console.error(err);
    res.status(500).json({ ok: false, error: 'Server error.' });
});

module.exports = app;

if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`UCDrive Downloader berjalan di http://localhost:${PORT}`);
    });
}
