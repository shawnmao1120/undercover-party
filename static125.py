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
PATHS.update({'/ember-keep/':'ember-keep/index.html','/ember-keep/index.html':'ember-keep/index.html','/ember-keep/cover.webp':'ember-keep/cover.webp'})
PATHS.update({f'/cardart/{n}.jpg':f'cardart/{n}.jpg' for n in ('bomb','defuse','attack','skip','peek','shuffle','cat','favor','break','repair','rock','map')})
PATHS.update({"/pwmedia376/"+n:"pwmedia376/"+n for n in (
 'ddba3d7713f7fdc748f234d2cf6838e71fe6c101fcbbc035dfe9003128c9ab8c.webp',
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
PATHS['/avatars377a.js']='avatars377a.js'
PATHS['/profile378.js']='profile378.js'
PATHS['/profile378.css']='profile378.css'
PATHS['/achievement3710.js']='achievement3710.js'
PATHS['/achievement3710.css']='achievement3710.css'
PATHS['/cosmetic3711.css']='cosmetic3711.css'
PATHS['/cosmetic3711.js']='cosmetic3711.js'
PATHS.update({p:p.lstrip('/') for p in ['/avatars377a/e3a8e8543fed87451d6f3ce2bb47df6a2a3d3ab058dee4b9bd8224da6b2245fe.webp', '/avatars377a/388de436be731050393018e3bc0cce34ab769005a75e702fd5198c93bd9653d2.webp', '/avatars377a/270d3485db631cf36d0cd60069b718d77b43987bdfbe655885c3e2bf94322b11.webp', '/avatars377a/24d89f96867a676a25a5acdd802c4e1acc669f8f6cbc50a081a9fad08fc77240.webp', '/avatars377a/daec0a5b12ed5d333a2e713d122a1a2bfbf4e44d16f5c23e65a9153c44767a17.webp', '/avatars377a/6e79433da61f03c7393ec1749c133a3cdb26f2ff50e9efc71526e0c1db866a31.webp', '/avatars377a/ee6ed780ae1ba3b90471a904240346b5ad445e9fe851d0c0fee5e8f8ba8b4731.webp', '/avatars377a/36a9d2d0ec62b2ac455e69fc7e097095bd6bf07f0e00042a63492ec9c94bf934.webp', '/avatars377a/825f5ca9f5c7f72dcd7a748c9427cea32da3d031089db2cf8d65642c89688151.webp', '/avatars377a/27ed359710f7f76043510828139a5a80db9b2a967c7d2702466324fc7579630f.webp', '/avatars377a/df97600d4a003edeb191ae293b2418705f5d9e017030ff4c3457e81fcc9a7318.webp', '/avatars377a/6b5d481e5874d6672318844b20656d05e55de251457d1981252ca1c3cadd3c0e.webp', '/avatars377a/93831c09f71d129a6f6652e8f94dc7ca0c0df940fb26cb4f959ee55e7dc4b265.webp', '/avatars377a/948608541bc1ac60759b8cf08bc0d74e3ca7a7599594004a265e51aafd0798b7.webp', '/avatars377a/72cda33fb18c896550d18cee2007d2ae6dee821540673760c7c8229268d57f4d.webp', '/avatars377a/dc973974892fcee1bb219371dbcfbd65a6b52213c1ab5c2db94ec4d58834f8db.webp', '/avatars377a/cb2c463639d5f400e02e4d5793b89142d92f7c7d818db1e73a212c19658ee4a0.webp', '/avatars377a/6fa782503b587fb01120b55cb3069c362001022cadaa1e8585ff9e22357be9e7.webp', '/avatars377a/869c9d78647b00c3d642edbe762e17655f2a63713f0980f66dc6bb95b4072b31.webp', '/avatars377a/3518b1674bfda0f45f85a92bc0c14ebda4efef839b447aed8f32537b80084e50.webp', '/avatars377a/fb4e309d40dc800cfb39152560d0ab89510da2679dc9ad2c62a5557a4df382cc.webp', '/avatars377a/0026b74d9627408dba58c043dfcc0e4e2d0736117b723423c2256e438bb2fa03.webp', '/avatars377a/398d6e86303e80b17c59746d74d17b1339b3742b4ed0f7fffc64fcfb24a58229.webp', '/avatars377a/e872e5838102aff34512ba52173fc11506812555dd68c0fa9c84aeb0dae91455.webp', '/avatars377a/bf221fa9f9e745f98c0e046237aa46e58a40ce09124f2bc44c95710a32abef1c.webp', '/avatars377a/1f71bfced43d185decd9b399425063f236315ce0f0b490e598a67434617b8094.webp', '/avatars377a/44dda935efe058a31cd92f4d9a042999646349930dbc89182a5ced8df03abd91.webp', '/avatars377a/842ca067ea4c7224ff227d604ef99ea6a274ff76efbc9869a6e29ee79ca24d77.webp', '/avatars377a/e5fe6da768cba346519fedc2a79e860803b59c20d15a58ff624b86a5d833d520.webp', '/avatars377a/29a589739a46d7fc2c6c9094dae32fe253e1f34ef4b2aca04d299e3a2f21f7ff.webp', '/avatars377a/93cd857a38846a5587a9a10e0c1355e7bb6b0302c7fdc881240c361296332642.webp', '/avatars377a/c0f7af18ae26f18986564c780f4636eaa7058c71b997e909e4ad8458ac08e94c.webp', '/avatars377a/2d12c1bb1d3df029e31b6939a92862aba3a16ab47f83c575006081df85c69e36.webp', '/avatars377a/662283f508c0d894018335f6084ccb841ad642d6f5c33782832159c065998b3a.webp', '/avatars377a/872d408d66bf643588267a7d7062ff58f10f516bcaed043b336b6c973e7a0f5b.webp', '/avatars377a/960d07f75b7119e2ba89e6ccbf1f951468f0930005a4cec7ca9e546e53c531c7.webp', '/avatars377a/83484c1ab235f3cc17752ae3834006e2f272bfa6c0ba6b8e0339a78caf67944b.webp', '/avatars377a/06817926c60e3b13fa909c38ac069234566a05965070e09dcb1a7822e189716a.webp', '/avatars377a/903e038a0ff6e33fc0ca4358b8ba006405515a12db3a97d882a8db1c991e9e7a.webp', '/avatars377a/905ee7754e58566322423d6db2459490b4a739fca296000f6ce4ac4facb78fb2.webp', '/avatars377a/d8fa4e57f5da852662504b3ac352950dabc71db6e6eafddd352b4d1f5fdd5122.webp', '/avatars377a/f52c482967f03171ea59ab905d39066349ca757b7b9628586f0d0f8b5e4ba809.webp', '/avatars377a/f5e58cf26f9126688720a084498670d93df9ecbaeced5d53dc0a867bbc459d9a.webp', '/avatars377a/f029512cfc2ade522779bcb82899db9004a6798aeb6993c048442bc27428d850.webp', '/avatars377a/a9ae567648d36e3cdc737a9b0d2a4141b65a3c1216ed1b21880e3bc02f021097.webp', '/avatars377a/73d5e367ddcef2de7830832476cd9d1af680a652f101e96a8bb389523e22be86.webp', '/avatars377a/4e43dbd5165672f157e907c3c29a42fcae9a140495d1d78cb301257c4e71bc32.webp', '/avatars377a/96aa4a83746d66100f91b383e229dbb91f1fdb38a8fd36247eb17866f48a2273.webp', '/avatars377a/8ff8e951a6e93d6e2740b4de554c61cf41948b3f5aa0ee8089469db3f7d9f702.webp', '/avatars377a/fc963d96cf1b0af6e09e9ed802ccfb9f39ce4c96c1db9d391d78f9e9e957440e.webp', '/avatars377a/536c06026ad6ad8998db0c94b1e7d48b9394b1507146b2163e161e53d7099669.webp', '/avatars377a/77065a02b5a2026a926b2465c5609f0090b62cf78024adaf9cec58aebc6ce5c2.webp', '/avatars377a/ec69b5867b8adac00972cbf0eded29a2704f214164772cb638a4c85dbe476bdb.webp', '/avatars377a/d81e0b40a66000e5cac80fd918aaecb5db9bd49a1309aaf776971ba15437c111.webp', '/avatars377a/70ed95695bb198dc30bae5539c81965298a1f0dc635ce9ba3fb4b794269710df.webp', '/avatars377a/55998268e23826b37aa877b554d80bf91bfcce66652e99c142524ca3474efc0b.webp', '/avatars377a/0394fd3db76c2afc60a35679243a33fbfd2f7e84bd19a88de5caa52217f0b51b.webp', '/avatars377a/69bf663c76e748017905a9c4931c7c8d8dcf79101af0c8323964107b26195602.webp', '/avatars377a/e26c687ff5380e1ad364acd49b1e77d0f6bf81590c9f1e27f6afc80ee47f3ae7.webp', '/avatars377a/581f084b9f11278b8bd36fe99cb6871027574c74e3aefab663a125e128ecd38f.webp']})
PATHS['/werewolf/']='werewolf/index.html'
PATHS['/werewolf/index.html']='werewolf/index.html'
PATHS['/werewolf/cover.js']='werewolf/cover.js'
PATHS['/werewolf/roles.css']='werewolf/roles.css'
PATHS['/werewolf/fx.js']='werewolf/fx.js'
PATHS['/werewolf/voice.js']='werewolf/voice.js'
PATHS['/werewolf/lobby-voice.js']='werewolf/lobby-voice.js'
PATHS['/volcano/']='volcano/index.html'
PATHS['/volcano/index.html']='volcano/index.html'
PATHS['/volcano/cards.webp']='volcano/cards.webp'
PATHS['/volcano/roles.webp']='volcano/roles.webp'
# Each whitelisted file has one lock. The LRU stores compressed representations only.
# PARTY_WORLD_COVER_ART_V1 (13 current titles)
PATHS.update({
    '/pwmedia376/74f0809a680dd7f2bba1df728400b5db3112c4c975a2ec8420b42dd82c7d3f57.webp': 'pwmedia376/74f0809a680dd7f2bba1df728400b5db3112c4c975a2ec8420b42dd82c7d3f57.webp',
    '/pwmedia376/9ee21feea94f5f5cd54d470352fd46817f5d7e444e2464ecd5b6352a0ef7544c.webp': 'pwmedia376/9ee21feea94f5f5cd54d470352fd46817f5d7e444e2464ecd5b6352a0ef7544c.webp',
    '/pwmedia376/9ce78c464a3cd826a900ae60d8f83d2c38d7cb934361dc77fd79964c5b6bec50.webp': 'pwmedia376/9ce78c464a3cd826a900ae60d8f83d2c38d7cb934361dc77fd79964c5b6bec50.webp',
    '/pwmedia376/21dc4e4b29a9dc3accdfb54297ecfb4dd14c732473d2086c5e15e370d55b353b.webp': 'pwmedia376/21dc4e4b29a9dc3accdfb54297ecfb4dd14c732473d2086c5e15e370d55b353b.webp',
    '/pwmedia376/fa7ba1b90c1caddc199a2b4f7289e756e14d3cae72a7baa08b4162af34df6724.webp': 'pwmedia376/fa7ba1b90c1caddc199a2b4f7289e756e14d3cae72a7baa08b4162af34df6724.webp',
    '/pwmedia376/a8b5583ddc3c038348a17259db900a51aa7283ed341679e32ad79359aa5f6ccf.webp': 'pwmedia376/a8b5583ddc3c038348a17259db900a51aa7283ed341679e32ad79359aa5f6ccf.webp',
    '/pwmedia376/8eb276a04d2a5d5152a97c0ae6df9dd0c95f50ee2ff8198caffc61c61b2cc8a6.webp': 'pwmedia376/8eb276a04d2a5d5152a97c0ae6df9dd0c95f50ee2ff8198caffc61c61b2cc8a6.webp',
    '/pwmedia376/1812d8a305ac0e42d226e665d3fb24a452f21ef5af4b85cf6198c533b0ff2b21.webp': 'pwmedia376/1812d8a305ac0e42d226e665d3fb24a452f21ef5af4b85cf6198c533b0ff2b21.webp',
    '/pwmedia376/97ca09666702d12a95ccdd3a39014c295a3aa15821445afc335945ad952c9d64.webp': 'pwmedia376/97ca09666702d12a95ccdd3a39014c295a3aa15821445afc335945ad952c9d64.webp',
    '/pwmedia376/e43cbf8749532073d30009bb802c65f2c3ee7779d1f2436d911a521c59fcd50f.webp': 'pwmedia376/e43cbf8749532073d30009bb802c65f2c3ee7779d1f2436d911a521c59fcd50f.webp',
    '/pwmedia376/d18e8014374e70c7b006b099c1ec12b1bd64b644e4faa571b98279b1a9eb4195.webp': 'pwmedia376/d18e8014374e70c7b006b099c1ec12b1bd64b644e4faa571b98279b1a9eb4195.webp',
    '/pwmedia376/2ae86711926d1ab66ccf42dbec152638abea0fa55fe32b35a9f4cf677f17fe9d.webp': 'pwmedia376/2ae86711926d1ab66ccf42dbec152638abea0fa55fe32b35a9f4cf677f17fe9d.webp',
    '/pwmedia376/bc063cf5aa87bff3079eaaee591173215fd72fe3685e734e17321edc06f92c16.webp': 'pwmedia376/bc063cf5aa87bff3079eaaee591173215fd72fe3685e734e17321edc06f92c16.webp',
})
PATHS.update({
 '/deepsea/':'deepsea/index.html',
 '/deepsea/index.html':'deepsea/index.html',
 '/deepsea/style.css':'deepsea/style.css',
 '/deepsea/engine.js':'deepsea/engine.js',
 '/deepsea/ui.js':'deepsea/ui.js',
 '/deepsea/cover.webp':'deepsea/cover.webp',
})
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
  if (name.startswith(("pwmedia376/","avatars377a/")) and path.stem==digest) or (name=="sgs/art.js" and asset_hash==[digest]):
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
