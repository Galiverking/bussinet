/*  /api/resolve-link?url=<ลิงก์ Google Maps>
 *  ตามลิงก์ย่อ (maps.app.goo.gl) ให้กลายเป็นลิงก์เต็ม แล้วดึงพิกัด/ที่อยู่ออกมา
 *  ทำงานฝั่งเซิร์ฟเวอร์เพราะเบราว์เซอร์ตาม redirect ข้ามเว็บไม่ได้
 *  ไม่ใช้ API key — อ่านจาก URL ที่ Google redirect ไปให้เท่านั้น
 */
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const OK_HOST = /(^|\.)(goo\.gl|google\.com)$/i;

function coordsFromUrl(u){
  const pats = [
    /!3d(-?\d{1,3}\.\d{4,})!4d(-?\d{1,3}\.\d{4,})/,
    /@(-?\d{1,3}\.\d{4,}),(-?\d{1,3}\.\d{4,})/,
    /[?&](?:q|ll|center|destination)=(-?\d{1,3}\.\d{4,}),(-?\d{1,3}\.\d{4,})/,
    /(-?\d{1,3}\.\d{4,}),(-?\d{1,3}\.\d{4,})/
  ];
  for (const re of pats){
    const m = u.match(re);
    if (!m) continue;
    const lat = parseFloat(m[1]), lng = parseFloat(m[2]);
    if (lat > 5 && lat < 21 && lng > 96 && lng < 106) return { lat, lng };
  }
  return null;
}

function addressFromUrl(u){
  let q = null;
  try{ q = new URL(u).searchParams.get('q'); }catch(e){}
  if (q && /[ก-๙]/.test(decodeURIComponent(q))) return decodeURIComponent(q).replace(/\+/g, ' ').trim();
  const m = u.match(/\/maps\/place\/([^/@?]+)/);
  if (m) return decodeURIComponent(m[1]).replace(/\+/g, ' ').trim();
  return null;
}

function markerFromHtml(html){
  // Google ฝังหมุดจริงไว้ใน APP_INITIALIZATION_STATE เป็น [null,null,lat,lng]
  const m = html.match(/\[null,null,(-?\d{1,3}\.\d{4,}),(-?\d{1,3}\.\d{4,})/);
  if (!m) return null;
  const lat = parseFloat(m[1]), lng = parseFloat(m[2]);
  if (lat > 5 && lat < 21 && lng > 96 && lng < 106) return { lat, lng };
  return null;
}

module.exports = async (req, res) => {
  const send = (code, body) => {
    res.statusCode = code;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', 's-maxage=86400');
    res.end(JSON.stringify(body));
  };

  let input = (req.query && req.query.url) || '';
  if (!input){
    try{ input = new URL(req.url, 'http://localhost').searchParams.get('url') || ''; }catch(e){}
  }
  if (!input) return send(400, { error: 'ต้องส่ง url' });

  try{ input = decodeURIComponent(input); }catch(e){}

  let host;
  try{ host = new URL(input).hostname; }catch(e){ return send(400, { error: 'ลิงก์ไม่ถูกต้อง' }); }
  if (!OK_HOST.test(host)) return send(400, { error: 'รับเฉพาะลิงก์ Google Maps' });

  let cur = input, finalUrl = input;
  for (let hop = 0; hop < 6; hop++){
    let r;
    try{ r = await fetch(cur, { redirect:'manual', headers:{ 'user-agent': UA, 'accept-language':'th' } }); }
    catch(e){ return send(502, { error: 'เปิดลิงก์ไม่สำเร็จ: ' + e.message }); }
    const loc = r.headers.get('location');
    if (r.status >= 300 && r.status < 400 && loc){
      cur = new URL(loc, cur).toString();
      finalUrl = cur;
      continue;
    }
    if (r.status === 200 && !coordsFromUrl(finalUrl)){
      try{
        const html = await r.text();
        const mk = markerFromHtml(html);
        if (mk) return send(200, { finalUrl, coords: mk, address: addressFromUrl(finalUrl), from:'marker' });
      }catch(e){}
    }
    break;
  }

  return send(200, {
    finalUrl,
    coords: coordsFromUrl(finalUrl),
    address: addressFromUrl(finalUrl),
  });
};
