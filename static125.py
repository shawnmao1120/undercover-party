"""Version-validated static files with bounded gzip cache; public paths only."""
import gzip, hashlib, io, math, os, shutil, threading
from pathlib import Path
from urllib.parse import urlsplit,parse_qs
from collections import OrderedDict

ROOT=Path(__file__).resolve().parent
PATHS={p:p.lstrip('/') for p in (
 '/index.html','/lobby.html','/beta.js','/chess.js','/whitechapel.html','/whitechapel.js',
 '/cardgames.html','/ra.html','/timebomb_practice.html','/bulletin122.js','/roomflow123.js',
 '/career124.js','/mobile126.css','/mobile126.js','/mobile127.css','/mobile127.js','/sync128.css','/sync128.js','/net139.js','/game129.css','/game129.js','/avalon130.css','/chess131.css','/chess131.js','/card132.css','/card132.js','/board133.css','/board133.js','/ra133.css','/ra133.js','/wc134.js','/wc134.css','/wcshell134.js','/wcshell134.css','/sgs/index.html','/sgs/practice.html','/sgs/art.js','/sgs/mobile135.css','/sgs/mobile135.js'
)}
PATHS['/']='index.html';PATHS['/sgs/']='sgs/index.html'
PATHS.update({f'/cardart/{n}.jpg':f'cardart/{n}.jpg' for n in ('bomb','defuse','attack','skip','peek','shuffle','cat','favor','break','repair','rock','map')})
PATHS.update({"/pwmedia376/"+n:"pwmedia376/"+n for n in (
 '086859941791c29c04115f6016138acff876f3f27c5bb88ae8240b85e43b6692.jpg',
 '0f420807a7a91025cb5cd76a5b9b3511cdb264f951e866afe4b33452ba336cfb.webp',
 '239b2de5dabcfb8e20462dac713c25b3884ac0503bcc8af9f134acfac56e6133.webp',
 '2dbc22ff1b298c2ada3eba9e93403547230dfea86747c20297a89e6596d4160e.webp',
 '3dbea8dacc3d036b12d008fdc02d19cf3288778d4a3106b02bcf4c8aa618f941.jpg',
 '3fa91e6becd1711432f286ae6e676f57236c2dff9d176064beb6e0d455035171.jpg',
 '450b686ffda97df9a4da6bc96c8ab2a6afdadf41a82f6078cf537b4f3d9866bc.webp',
 '461394d81ae26c8c6805a275cb2b1582459df3f4a90c3c4b7bcf3eed8819d839.webp',
 '4a21a6339fc7d551991eae5305bf29336ad26a70bfea232f695cbde91c98dc63.webp',
 '4f393d992588df73b0cfc445185a572ca60a68dc5227cbc864b01245b68ab6b7.jpg',
 '50ce931a4ee04608b5cff79766e72d08e8f438beecb3111b65bee1dacb88cfb9.jpg',
 '54f6c02c9957e78cb1045306d37eec3551c82dc61105477bf99a9f3bd3e2e532.webp',
 '57cb786bddc33cab2c96d3d7e2f7c68b63fce778325f826fe83b052919372ac2.jpg',
 '71f3c9edae08cd2f1c37704b9357719dad0c88a164d9b3e354fa5ca6b130d7e8.jpg',
 '8bfd8fa2f4673ccd8ef8c83cdc0911e84e5a3f25bb9ef428c54b03bc51670144.webp',
 '90c935634a5d2bde089e2543530a211c54d0f544d7f260c88156dea6d034b87e.jpg',
 '95615564f38e4eda4c014b648c9d2e339de9bac99e41c3ccd75bb8758ad135a6.jpg',
 '9f3b691b6968311e362a411a440884ee7bdabb07b233521eadf3af7faf43d887.webp',
 'a5ab4db4de47b9fa07bc5603af72604c067e0f435a666b1590174bf092c543b3.webp',
 'ad370b6bec491657136fc37d9fbf9025ca871866b03c995ffeb06281b7be0430.webp',
 'b101d547dce5b46e8e96d2e069dc6198bccf341f1c47f1f3e717ce17326a1709.webp',
 'b382d08a707a901352ffea5e30cf0dcf5370ef05dd1d473fd2c29de9ceb2f8db.jpg',
 'b55c4df50648d03c7113ca735098bb130cd981eb6c8eb848f5ebf85564f12276.webp',
 'd3b32e3c6345095a0a57faa6e5b3b9a51ce1ba03c1f332306d7ca4b9d63a36fe.jpg',
 'e08ea7c06a173e674f0ae88d57893de0e728b03c9d738e5d3e66a4f1de9d359c.webp',
 'e0da00979350de618312729e6e027343aff9215f3e3c470dfd8a35befa3bd185.webp',
 'f04992c57a6589003e32727ba4612c2291e3276ca0ab15be5d9d3588a0a7d728.jpg',
 'fb20fae101dafbcc80f6f2d6c7a8336934ec857607946dce03a2840528399c1c.webp',
)})
# Each whitelisted file has one lock. The LRU stores compressed representations only.
LOCKS={name:threading.Lock() for name in set(PATHS.values())}
CACHE_LOCK=threading.Lock();CACHE=OrderedDict();META={};CACHE_BYTES=0;MAX_BYTES=24*1024*1024
CHUNK=128*1024

def accepts_gzip(header):
 if not header:return False
 weights={}
 for item in header.split(','):
  parts=item.strip().lower().split(';');coding=parts[0].strip();q=1.
  for param in parts[1:]:
   if param.strip().startswith('q='):
    try:q=float(param.strip()[2:])
    except ValueError:q=0.
  if not math.isfinite(q) or not 0<=q<=1:q=0.
  weights[coding]=q
 return weights.get('gzip',weights.get('*',0))>0

def signature(f):
 st=os.fstat(f.fileno())
 return (st.st_dev,st.st_ino,st.st_size,st.st_mtime_ns,st.st_ctime_ns)

def file_digest(name,f,sig):
 old=META.get(name)
 if old and old[0]==sig:return old[1]
 h=hashlib.sha256()
 f.seek(0)
 while True:
  block=f.read(CHUNK)
  if not block:break
  h.update(block)
 f.seek(0);d=h.hexdigest();META[name]=(sig,d);return d

def compressed(name,f,sig):
 global CACHE_BYTES
 k=(name,sig)
 with CACHE_LOCK:
  if k in CACHE:
   CACHE.move_to_end(k);return CACHE[k]
 f.seek(0);buf=io.BytesIO()
 with gzip.GzipFile(fileobj=buf,mode='wb',compresslevel=5,mtime=0,filename='') as gz:
  shutil.copyfileobj(f,gz,CHUNK)
 data=buf.getvalue();f.seek(0)
 if len(data)>MAX_BYTES:return data
 with CACHE_LOCK:
  # Remove obsolete representations of this path (e.g. a development update).
  for stale in [x for x in CACHE if x[0]==name]:
   CACHE_BYTES-=len(CACHE.pop(stale))
  while CACHE and CACHE_BYTES+len(data)>MAX_BYTES:
   _,item=CACHE.popitem(last=False);CACHE_BYTES-=len(item)
  CACHE[k]=data;CACHE_BYTES+=len(data)
 return data

def match_etag(header,etag):
 if not header:return False
 return any(x.strip()=='*' or x.strip().removeprefix('W/')==etag for x in header.split(','))

def serve(handler,route,head=False):
 name=PATHS.get(route)
 if name is None:return False
 # No user-supplied filenames are opened. Resolve prevents accidental symlink exposure.
 path=(ROOT/name).resolve()
 if ROOT not in path.parents or not path.is_file():
  handler.send_error(404);return True
 try:f=path.open('rb')
 except OSError:
  handler.send_error(404);return True
 with f:
  with LOCKS[name]:
   sig=signature(f);ctype=handler.guess_type(str(path))
   compressible=path.suffix in ('.html','.js','.css','.json') and sig[2]>=1024
   zipped=compressible and accepts_gzip(handler.headers.get('Accept-Encoding'))
   digest=file_digest(name,f,sig)
   etag='"'+digest+('-gzip' if zipped else '-identity')+'"'
   unchanged=match_etag(handler.headers.get('If-None-Match'),etag)
   body=None if unchanged or not zipped else compressed(name,f,sig)
  handler.static_cache125=True
  asset_hash=parse_qs(urlsplit(handler.path).query).get("asset",[])
  if (name.startswith("pwmedia376/") and path.stem==digest) or (name=="sgs/art.js" and asset_hash==[digest]):
   handler.static_cache376="public, max-age=31536000, immutable"
  handler.send_response(304 if unchanged else 200)
  handler.send_header('ETag',etag)
  if compressible:handler.send_header('Vary','Accept-Encoding')
  if not unchanged:
   if ctype.startswith('text/') or path.suffix=='.js':ctype+='; charset=utf-8'
   handler.send_header('Content-Type',ctype)
   handler.send_header('Content-Length',str(len(body) if zipped else sig[2]))
   if zipped:handler.send_header('Content-Encoding','gzip')
  handler.end_headers()
  if not head and not unchanged:
   try:
    if zipped:handler.wfile.write(body)
    else:f.seek(0);shutil.copyfileobj(f,handler.wfile,CHUNK)
   except (BrokenPipeError,ConnectionResetError):pass
 return True
