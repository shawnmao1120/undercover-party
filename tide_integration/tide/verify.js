'use strict'
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
function file(name){return fs.readFileSync(path.join(__dirname,name))}
const checked=new Set()
for(const line of file('SHA256SUMS.txt').toString().trim().split(/\r?\n/)){
 const m=/^([0-9a-f]{64})  ((?:faces\/)?[.A-Za-z0-9_-]+)$/.exec(line)
 assert(m,'校驗清單格式有誤')
 const [,expected,name]=m
 assert(!checked.has(name),'重複項目 '+name)
 assert.equal(createHash('sha256').update(file(name)).digest('hex'),expected,'檔案內容不符 '+name)
 checked.add(name)
}
for(let i=0;i<120;i++)assert(checked.has('faces/'+i+'.webp'))
for(const name of ['index.html','lobby.html','server.js','engine.js','package.json','party-world.json','mount-tide.js','preview.js','ROLLBACK.md','INTEGRATION.md','VALIDATION.txt','start_lobby.js'])assert(checked.has(name),name)
assert.equal(require('./package.json').version,'1.1.0')
assert.equal(require('./party-world.json').version,'1.1.0')
for(const name of ['index.html','lobby.html'])assert(file(name).toString().includes('V1.1 Final'))
console.log('潮汐圖騰 V1.1 Final · '+checked.size+' 個檔案核對完成，含 120 款頭像。')
