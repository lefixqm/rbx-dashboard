const https = require('https');
const http = require('http');

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers: cors(), body: '' };
  }
  const params = event.queryStringParameters || {};
  const url = params.url;
  const asImage = params.img === '1';
  const cookie = event.headers['x-roblox-cookie'] || '';
  if (!url) return { statusCode: 400, headers: cors(), body: '{"error":"no url"}' };
  let decoded;
  try { decoded = decodeURIComponent(url); } catch(e) { decoded = url; }
  return doFetch(decoded, cookie, asImage, 0);
};

function doFetch(url, cookie, asImage, redirects) {
  if (redirects > 5) return Promise.resolve({ statusCode: 508, headers: cors(), body: '{"error":"too many redirects"}' });
  return new Promise((resolve) => {
    const lib = url.startsWith('https') ? https : http;
    const hdrs = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      'Accept': asImage ? 'image/*' : 'application/json,*/*',
      'Referer': 'https://www.roblox.com/',
      'Origin': 'https://www.roblox.com'
    };
    if (cookie) hdrs['Cookie'] = '.ROBLOSECURITY=' + cookie;
    const req = lib.get(url, { headers: hdrs }, (res) => {
      const loc = res.headers.location;
      if ([301,302,303,307,308].includes(res.statusCode) && loc) {
        const next = loc.startsWith('http') ? loc : 'https://www.roblox.com' + loc;
        doFetch(next, '', asImage, redirects + 1).then(resolve);
        return;
      }
      const chunks = [];
      res.on('data', c => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        if (asImage) {
          const ct = res.headers['content-type'] || 'image/png';
          const b64 = buf.toString('base64');
          resolve({ statusCode: 200, headers: cors(), body: JSON.stringify({ dataUrl: 'data:' + ct + ';base64,' + b64 }) });
        } else {
          resolve({ statusCode: res.statusCode, headers: Object.assign(cors(), { 'Content-Type': 'application/json' }), body: buf.toString('utf8') });
        }
      });
    });
    req.on('error', (e) => resolve({ statusCode: 500, headers: cors(), body: JSON.stringify({ error: e.message }) }));
    req.setTimeout(15000, () => { req.destroy(); resolve({ statusCode: 504, headers: cors(), body: '{"error":"timeout"}' }); });
  });
}

function cors() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'x-roblox-cookie,content-type',
    'Access-Control-Allow-Methods': 'GET,OPTIONS'
  };
}
