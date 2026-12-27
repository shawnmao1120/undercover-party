import {readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const files=readdirSync('tests').filter(file=>/\.(mjs|cjs)$/.test(file)&&file!=='run-all.mjs').sort();
for(const file of files){console.log('=== '+file+' ===');const r=spawnSync(process.execPath,['tests/'+file],{stdio:'inherit'});if(r.status!==0)process.exit(r.status||1)}
console.log('ALL PASS '+files.length+' test scripts');
