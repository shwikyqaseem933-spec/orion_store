const http = require('http');
const https = require('https');
const { query } = require('../config/db');
const tokenService = require('../services/tokenService');
const downloadService = require('../services/downloadService');
const { getClientIp } = require('../middleware/validate');

async function requestDownload(req, res, next) {
  try {
    const { appId } = req.params;
    const deviceId = req.headers['x-device-id'] || '';
    const deviceSecret = req.headers['x-device-secret'] || '';

    const result = await downloadService.authorizeAndIssueDownload({
      user: req.user,
      appId,
      deviceId,
      deviceSecret,
      ipAddress: getClientIp(req),
    });

    return res.json(result);
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message, code: err.code || 'DOWNLOAD_DENIED' });
    }
    next(err);
  }
}

/**
 * Memory-safe streaming proxy for multi-GB CDN/Storage files.
 * Supports HTTP Range requests and pipes chunks directly to the client
 * without loading the file into RAM.
 */
function streamDownload(req, res) {
  const payload = tokenService.verifyDownloadTicket(req.params.ticket);
  if (!payload || !payload.url) {
    return res.status(403).json({ error: 'رابط التحميل منتهي الصلاحية أو غير صالح' });
  }

  let currentUrl = payload.url;
  const maxRedirects = 5;

  function fetchUpstream(targetUrl, redirectsLeft) {
    let parsed;
    try {
      parsed = new URL(targetUrl);
    } catch {
      return res.status(400).json({ error: 'رابط الملف غير صالح' });
    }

    const client = parsed.protocol === 'https:' ? https : http;
    const headers = {
      'User-Agent': 'ORION-STORE-Downloader/1.0',
    };
    if (req.headers.range) {
      headers.Range = req.headers.range;
    }

    const upstreamReq = client.get(parsed, { headers }, (upstreamRes) => {
      if (
        [301, 302, 303, 307, 308].includes(upstreamRes.statusCode) &&
        upstreamRes.headers.location &&
        redirectsLeft > 0
      ) {
        upstreamRes.resume();
        const nextUrl = new URL(upstreamRes.headers.location, targetUrl).toString();
        return fetchUpstream(nextUrl, redirectsLeft - 1);
      }

      if (upstreamRes.statusCode >= 400) {
        upstreamRes.resume();
        return res.status(502).json({ error: `تعذر الوصول إلى خادم الملف (HTTP ${upstreamRes.statusCode})` });
      }

      const safeFilename = encodeURIComponent(`${payload.name || 'app'}-${payload.ver || '1.0'}`).replace(/%20/g, '_');
      const urlPath = parsed.pathname || '';
      const extMatch = urlPath.match(/\.(apk|zip|xapk|apkm|rar|exe|dmg|ipa)$/i);
      const ext = extMatch ? extMatch[0] : '.apk';

      res.status(upstreamRes.statusCode || 200);
      res.setHeader('Content-Type', upstreamRes.headers['content-type'] || 'application/octet-stream');
      if (upstreamRes.headers['content-length']) {
        res.setHeader('Content-Length', upstreamRes.headers['content-length']);
      }
      if (upstreamRes.headers['content-range']) {
        res.setHeader('Content-Range', upstreamRes.headers['content-range']);
      }
      res.setHeader('Accept-Ranges', upstreamRes.headers['accept-ranges'] || 'bytes');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}${ext}"`);
      res.setHeader('Cache-Control', 'private, no-store');

      upstreamRes.pipe(res);

      req.on('close', () => {
        upstreamReq.destroy();
      });
    });

    upstreamReq.on('error', () => {
      if (!res.headersSent) {
        res.status(502).json({ error: 'انقطع الاتصال بخادم التخزين أثناء التحميل' });
      }
    });
  }

  fetchUpstream(currentUrl, maxRedirects);
}

/**
 * Signed 302 Redirect for native Android DownloadManager / browser direct CDN download.
 */
function redirectDownload(req, res) {
  const payload = tokenService.verifyDownloadTicket(req.params.ticket);
  if (!payload || !payload.url) {
    return res.status(403).json({ error: 'رابط التحميل منتهي الصلاحية أو غير صالح' });
  }
  return res.redirect(302, payload.url);
}

async function myDownloads(req, res, next) {
  try {
    const { rows } = await query(
      `SELECT d.id, d.status, d.created_at,
              a.id AS app_id, a.name, a.version, a.file_size_label, a.icon_url, c.name AS category_name
       FROM downloads d
       JOIN applications a ON a.id = d.app_id
       LEFT JOIN categories c ON c.id = a.category_id
       WHERE d.user_id = $1
       ORDER BY d.created_at DESC
       LIMIT 60`,
      [req.user.id]
    );
    return res.json({ downloads: rows });
  } catch (err) {
    next(err);
  }
}

module.exports = { requestDownload, streamDownload, redirectDownload, myDownloads };
