import fs from 'node:fs';
const game=fs.readFileSync('dist/game.js','utf8');
const section=(from,to)=>{let a=game.indexOf(from),b=game.indexOf(to,a+1);if(a<0||b<0)throw Error('Geometry section missing '+from);return game.slice(a,b)};
const layout=section('const W=','const colors=')+section('function isFree(','function refreshSight()').split('function visible(')[0];
const assets=Object.fromEntries([['index.html','text/html; charset=utf-8'],['game.js','text/javascript; charset=utf-8'],['style.css','text/css; charset=utf-8'],['network.js','text/javascript; charset=utf-8'],['solo-ai.js','text/javascript; charset=utf-8']].map(([f,type])=>['/'+f,{type,body:fs.readFileSync('dist/'+f,'utf8')}]));
const body=layout+'\n'+fs.readFileSync('worker/server.mjs','utf8')+'\n'+fs.readFileSync('worker/mixed-ai.mjs','utf8')+'\nconst ASSETS='+JSON.stringify(assets)+';\nexport default makeHandler(ASSETS);\nexport {isFree,lineVisible,SPAWN_POINTS};\n';
fs.mkdirSync('dist/server',{recursive:true});
fs.writeFileSync('dist/server/index.js',body);
console.log('Worker built:',body.length,'bytes');
