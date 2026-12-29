import http from 'node:http';
import { randomBytes, timingSafeEqual, scryptSync } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const directory = process.env.DATA_DIR || '.birthday-data';
mkdirSync(directory, { recursive: true });
const password = process.env.ADMIN_PASSWORD;
if (!password || password.length < 12) throw Error('Set ADMIN_PASSWORD to at least 12 characters.');
const salt = randomBytes(16);
const hash = value => scryptSync(value, salt, 32);
const expected = hash(password);
const db = new DatabaseSync(join(directory, 'gift.sqlite'));
db.exec('CREATE TABLE IF NOT EXISTS gift (id INTEGER PRIMARY KEY, settings TEXT, unlocked INTEGER DEFAULT 0)');
const defaultGift = { name: 'Birthday Girl', nickname: 'My love', letter: '', signoff: '', gallery: [], cover: null, music: null, candleMusic: null, passcode: '2006-12-06' };
const tokenFile = join(directory, 'share-token');
let shareToken;
try { shareToken = readFileSync(tokenFile, 'utf8'); }
catch { shareToken = randomBytes(24).toString('hex'); writeFileSync(tokenFile, shareToken, { flag: 'wx' }); }
const get = db.prepare('SELECT * FROM gift WHERE id=1');
const save = db.prepare('INSERT INTO gift VALUES (1, ?, 0) ON CONFLICT(id) DO UPDATE SET settings=excluded.settings,unlocked=0');
const sessions = new Map();
const guestSessions = new Map();
const attempts = new Map();
const prod = process.env.NODE_ENV === 'production';
const MAX_PHOTO_SIZE = 5_900_000;
const MAX_MUSIC_SIZE = 20_000_000;
const staticFiles = new Map([['/app.js','text/javascript'], ['/style.css','text/css']]);
const page = readFileSync(new URL('./public/index.html', import.meta.url));
const assets = new Map([...staticFiles].map(([key,type]) => [key,[type,readFileSync(new URL('./public'+key,import.meta.url))]]));

async function body(req, limit) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > limit) throw Error('Upload too large. Use smaller files.');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks));
}
async function binaryBody(req, limit, errorMessage) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > limit) throw Error(errorMessage);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
function settings(input) {
  const clean = (value, max) => String(value ?? '').trim().slice(0,max);
  const media = (item, music=false) => {
    if (!item) return null;
    const pattern = music ? /^data:audio\/(mpeg|mp4|ogg|wav|webm);base64,[A-Za-z0-9+/]+={0,2}$/ : /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/;
    const maxSize=music?MAX_MUSIC_SIZE:MAX_PHOTO_SIZE;
    const maxEncodedLength=Math.ceil(maxSize/3)*4+64;
    if (typeof item.data!=='string' || item.data.length > maxEncodedLength || !pattern.test(item.data)) throw Error(music?'Use supported audio under 20 MB.':'Use JPG, PNG, WebP, or GIF photos under 6 MB.');
    return { data:item.data, caption:clean(item.caption,200) };
  };
  const name = clean(input.name,80), nickname = clean(input.nickname,80);
  if (!name || !nickname) throw Error('Enter her name and nickname.');
  if (!Array.isArray(input.gallery) || input.gallery.length>5) throw Error('Use the six photo slots provided in setup.');
  const music=media(input.music,true);
  const candleMusic=media(input.candleMusic,true);
  const passcode=clean(input.passcode,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(passcode) || new Date(passcode+'T00:00:00Z').toISOString().slice(0,10)!==passcode) throw Error('Choose a valid envelope passcode date.');
  return { name,nickname,passcode,letter:clean(input.letter,15000),signoff:clean(input.signoff,100),cover:media(input.cover),gallery:input.gallery.map(item=>item?media(item):null),music,candleMusic };
}
const server = http.createServer(async (req,res)=>{
  const path = new URL(req.url,'http://localhost').pathname;
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; media-src 'self' data: blob:; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  const reply = (code,value,type='application/json')=>{res.writeHead(code,{'Content-Type':type});res.end(type==='application/json'?JSON.stringify(value):value);};
  const fail = (code,error)=>reply(code,{error});
  const cookie = req.headers.cookie?.match(/(?:^|; )birthday_session=([a-f0-9]+)(?:;|$)/)?.[1];
  const admin = !!cookie && (sessions.get(cookie) || 0)>Date.now();
  try {
    if (req.method==='GET' && assets.has(path)) {
      const [type,bytes]=assets.get(path); return reply(200,bytes,type);
    }
    const setupPage=path==='/setup'||path==='/setup/'+shareToken;
    const previewPage=path==='/preview';
    const guestPage=path==='/gift/'+shareToken;
    if (req.method==='GET' && (path==='/'||setupPage||previewPage||guestPage)) {
      if (previewPage && !admin) return fail(401,'Sign in at /setup first.');
      return reply(200,page,'text/html; charset=utf-8');
    }
    if (req.method==='POST' && path!=='/api/setup/upload' && req.headers['content-type']!=='application/json') return fail(415,'Expected JSON.');
    if (req.method==='POST' && path==='/api/login') {
      const ip=req.socket.remoteAddress, now=Date.now();
      let attempt=attempts.get(ip);
      if (!attempt || attempt.until<=now) { attempt={until:now+60000,count:0}; attempts.set(ip,attempt); }
      if (++attempt.count>10) return fail(429,'Wait one minute before trying again.');
      const input=await body(req,4096);
      if (typeof input.password!=='string' || !timingSafeEqual(expected,hash(input.password))) return fail(401,'Incorrect password.');
      attempts.delete(ip);
      if (cookie) sessions.delete(cookie);
      for (const [key,expires] of sessions) if(expires<=now) sessions.delete(key);
      const token=randomBytes(32).toString('hex');
      sessions.set(token,now+8*3600000);
      res.setHeader('Set-Cookie','birthday_session='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800'+(prod?'; Secure':''));
      return reply(200,{ok:true});
    }
    if (req.method==='POST' && path==='/api/setup/upload') {
      if(!admin)return fail(401,'Sign in first.');
      const kind=new URL(req.url,'http://localhost').searchParams.get('kind');
      const type=String(req.headers['content-type']||'').toLowerCase().replace('audio/x-wav','audio/wav').replace('audio/x-m4a','audio/mp4');
      const music=kind==='music'||kind==='candle-music';
      const allowed=music?/^audio\/(mpeg|mp4|ogg|wav|webm)$/.test(type):kind==='photo'&&/^image\/(jpeg|png|webp|gif)$/.test(type);
      if(!allowed)return fail(415,'Choose a supported photo or audio file.');
      const maxSize=music?MAX_MUSIC_SIZE:MAX_PHOTO_SIZE;
      const sizeError=music?'Music must be under 20 MB.':'Each photo must be under 6 MB.';
      const data=await binaryBody(req,maxSize,sizeError);
      if(!data.length)return fail(400,'Choose a file to upload.');
      return reply(200,{data:'data:'+type+';base64,'+data.toString('base64')});
    }
    if (path==='/api/setup' && ['GET','POST'].includes(req.method)) {
      if(!admin) return fail(401,'Sign in first.');
      if(req.method==='GET') {
        const row=get.get(),gift={...defaultGift,...(row?JSON.parse(row.settings):{})};
        return reply(200,{gift,link:'/gift/'+shareToken});
      }
      const input=await body(req,120_000_000);
      save.run(JSON.stringify(settings(input)));
      return reply(200,{ok:true});
    }
    const previewMatch=path.match(/^\/api\/preview\/(status|finale|candle-music|media\/[^/]+|passcode)$/);
    const guestMatch=path.match(/^\/api\/gift\/([a-f0-9]{48})\/(status|finale|candle-music|media\/[^/]+|passcode)$/);
    const preview=!!previewMatch;
    const route=preview?previewMatch:guestMatch;
    if(!route)return fail(404,'Page unavailable.');
    const token=preview?shareToken:route[1];
    if (preview && !admin) return fail(401,'Sign in first.');
    const row=token===shareToken?get.get():null;
    if(!row)return fail(404,'Gift not found.');
    const gift={...defaultGift,...JSON.parse(row.settings)};
    const action=preview?route[1]:route[2];
    if(action==='passcode'){
      if(req.method!=='POST')return fail(405,'Enter the passcode to continue.');
      const input=await body(req,4096);
      if(input.passcode!==gift.passcode)return fail(401,'That date did not unlock the envelope. Try again.');
      if(!preview){const access=randomBytes(32).toString('hex');guestSessions.set(access,{token,expires:Date.now()+8*3600000});res.setHeader('Set-Cookie','birthday_access_'+token+'='+access+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800'+(prod?'; Secure':''));}
      return reply(200,{ok:true});
    }
    if (req.method!=='GET') return fail(404,'Page unavailable.');
    if (action==='status') return reply(200,{nickname:gift.nickname});
    if(!preview){const access=req.headers.cookie?.match(new RegExp('(?:^|; )birthday_access_'+token+'=([a-f0-9]+)(?:;|$)'))?.[1],session=access&&guestSessions.get(access);if(!session||session.token!==token||session.expires<Date.now())return fail(401,'Enter the envelope passcode first.');}
    if(action==='candle-music')return reply(200,{music:gift.candleMusic?'/api/'+(preview?'preview/':'gift/'+token+'/')+'media/candle-music':null});
    if(action==='finale') {
      if(!gift.music)return fail(400,'Upload music in setup before opening the birthday finale.');
      const prefix=preview?'/api/preview/':'/api/gift/'+token+'/';
      const photo=(item,key)=>({src:item?prefix+'media/'+key:null,caption:item?.caption||''});
      return reply(200,{name:gift.name,nickname:gift.nickname,letter:gift.letter,signoff:gift.signoff,cover:photo(gift.cover,'cover'),gallery:gift.gallery.map((item,i)=>photo(item,i)),music:gift.music?prefix+'media/music':null});
    }
    if(action.startsWith('media/')) {
      const key=action.slice(6);
      const item=key==='cover'?gift.cover:key==='music'?gift.music:key==='candle-music'?gift.candleMusic:/^\d+$/.test(key)?gift.gallery[Number(key)]:null;
      if(item) {
        const [header,data]=item.data.split(',');
        return reply(200,Buffer.from(data,'base64'),header.slice(5,-7));
      }
    }
    return fail(404,'Page unavailable.');
  } catch(error) { if(!res.headersSent) fail(400,error instanceof SyntaxError?'Invalid request.':error.message); }
});
server.listen(Number(process.env.PORT || 3000),process.env.HOST || (prod?'0.0.0.0':'127.0.0.1'),()=>console.log('One Little Secret is listening on port '+server.address().port));

