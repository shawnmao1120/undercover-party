/* Build the small lobby sprite atlas with the actual original REMAKE painter.
 * Optional build-time dependency: @napi-rs/canvas (not required by Render).
 */
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {createCanvas,Image}=require('@napi-rs/canvas');
const {DatabaseSync}=require('node:sqlite');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'dist');
const database=new DatabaseSync(':memory:');
database.exec('CREATE TABLE sw_rooms(code TEXT); CREATE TABLE sw_players(id TEXT,room_code TEXT,color TEXT,outfit TEXT,appearance_style TEXT)');
database.exec(fs.readFileSync(path.join(root,'drizzle/0016_remake_characters.sql'),'utf8'));
const roster=database.prepare('SELECT * FROM sw_character_catalog ORDER BY id').all();database.close();
const game=fs.readFileSync(path.join(dir,'game.js'),'utf8');
const ctx=vm.createContext({console,Image:function(){const im=new Image();const desc=Object.getOwnPropertyDescriptor(Image.prototype,'src');Object.defineProperty(im,'src',{set(v){desc.set.call(im,typeof v==='string'&&v.startsWith('data:')?Buffer.from(v.split(',')[1],'base64'):v)},get(){return desc.get.call(im)}});return im},document:{createElement(tag){if(tag!=='canvas')throw Error(tag);return createCanvas(1,1)}}});
const run=s=>vm.runInContext(s,ctx);
run(game.slice(game.indexOf('const OUTFITS='),game.indexOf('const SPECIALTIES=')));
run(game.slice(game.indexOf('function poly('),game.indexOf('function astronaut(')));
run(game.slice(game.indexOf('function validOutfit('),game.indexOf('function validOutfit(')+game.slice(game.indexOf('function validOutfit(')).indexOf('\n')));
run('function motionReduced(){return true}');
for(const f of ['art-data.js','remake-acting.js','remake-art.js'])run(fs.readFileSync(path.join(dir,f),'utf8'));
(async()=>{
 await ctx.RemakeArt.ready;
 if(ctx.RemakeArt.status().failed)throw Error('missing art');
 const w=152,h=180,C=createCanvas(w*5,h*3),g=C.getContext('2d');
 for(const p of roster){
  if(run('validLook('+JSON.stringify(p.look)+')')!==p.look)throw Error('invalid look '+p.id);
  const x=p.id%5*w,y=Math.floor(p.id/5)*h;
  if(!ctx.RemakeArt.astronautSprite(g,x+w/2,y+h-12,p.color,.35,false,1,1.43,p.outfit,p.look,'idle',null))throw Error('sprite unavailable');
 }
 fs.writeFileSync(path.join(dir,'assets/characters-beta2.webp'),C.toBuffer('image/webp',90));
 console.log('Rendered '+roster.length+' exact in-game sprites');
})().catch(e=>{console.error(e);process.exitCode=1});
