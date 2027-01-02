import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync,mkdirSync,chmodSync,existsSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {createHash} from 'node:crypto';

export function openDatabase(path, migrations){
 const file=path===':memory:'?path:resolve(path);
 if(file!==':memory:')mkdirSync(dirname(file),{recursive:true,mode:0o700});
 const existingFile=file!==':memory:'&&existsSync(file);
 const sql=new DatabaseSync(file);
 try{
  if(existingFile){const row=sql.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='sw_remake_isolation'").get();if(!row||!sql.prepare("SELECT version FROM sw_remake_isolation WHERE version='remake-beta1'").get())throw Error('Refusing a non-Beta1 database; use a new dedicated file.');}
  if(file!==':memory:')chmodSync(file,0o600);
  sql.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;');
  if(file!==':memory:')sql.exec('PRAGMA journal_mode=WAL;');
  sql.exec('CREATE TABLE IF NOT EXISTS sw_remake_isolation (version TEXT PRIMARY KEY)');
  sql.exec("INSERT OR IGNORE INTO sw_remake_isolation VALUES ('remake-beta1')");
  sql.exec('CREATE TABLE IF NOT EXISTS sw_portable_migrations (name TEXT PRIMARY KEY, sha256 TEXT NOT NULL)');
  for(const name of readdirSync(migrations).filter(x=>/^\d{4}_.+\.sql$/.test(x)).sort()){
   const source=readFileSync(resolve(migrations,name),'utf8'),hash=createHash('sha256').update(source).digest('hex');
   const existing=sql.prepare('SELECT sha256 FROM sw_portable_migrations WHERE name=?').get(name);
   if(existing){if(existing.sha256!==hash)throw Error('Migration changed: '+name);continue}
   sql.exec('BEGIN IMMEDIATE');
   try{sql.exec(source);sql.prepare('INSERT INTO sw_portable_migrations VALUES (?,?)').run(name,hash);sql.exec('COMMIT')}
   catch(err){sql.exec('ROLLBACK');throw err}
  }
 }catch(e){sql.close();throw e}
 // The HTTP worker runs synchronous statements on one connection.
 // Cache compiled SQL, never bound parameters, with a bounded LRU.
 const cache=new Map(),limit=160;let prepared=0,hits=0;
 function compiled(query){
  if(/^\s*(?:CREATE|DROP|ALTER|PRAGMA|REINDEX|ANALYZE|VACUUM|ATTACH|DETACH)\b/i.test(query)){cache.clear();prepared++;return sql.prepare(query)}
  if(cache.has(query)){const stmt=cache.get(query);cache.delete(query);cache.set(query,stmt);hits++;return stmt}
  const stmt=sql.prepare(query);prepared++;cache.set(query,stmt);
  if(cache.size>limit)cache.delete(cache.keys().next().value);return stmt;
 }
 class Statement{
  constructor(query,args=[]){this.query=query;this.args=args}
  bind(...args){return new Statement(this.query,args)}
  firstSync(){return compiled(this.query).get(...this.args)??null}
  allSync(){return {results:compiled(this.query).all(...this.args)}}
  runSync(){const r=compiled(this.query).run(...this.args);return {meta:{changes:Number(r.changes)}}}
  async first(){return this.firstSync()}
  async all(){return this.allSync()}
  async run(){return this.runSync()}
 }
 const DB={prepare:query=>new Statement(query),async batch(stmts){
  sql.exec('BEGIN IMMEDIATE');
  try{
   // No await inside the transaction: requests cannot interleave the batch.
   const result=stmts.map(s=>{if(!(s instanceof Statement))throw Error('Invalid statement');return /^\s*SELECT\b/i.test(s.query)?s.allSync():s.runSync()});
   sql.exec('COMMIT');return result;
  }catch(e){sql.exec('ROLLBACK');throw e}
 }};
 return {DB,stats:()=>({prepared,hits,cached:cache.size,limit}),close:()=>{cache.clear();sql.close()}};
}
