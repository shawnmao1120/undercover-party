import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync,mkdirSync,chmodSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {createHash} from 'node:crypto';

export function openDatabase(path, migrations){
 const file=path===':memory:'?path:resolve(path);
 if(file!==':memory:')mkdirSync(dirname(file),{recursive:true,mode:0o700});
 const sql=new DatabaseSync(file);
 try{
  if(file!==':memory:')chmodSync(file,0o600);
  sql.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;');
  if(file!==':memory:')sql.exec('PRAGMA journal_mode=WAL;');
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
 class Statement{
  constructor(query,args=[]){this.query=query;this.args=args}
  bind(...args){return new Statement(this.query,args)}
  firstSync(){return sql.prepare(this.query).get(...this.args)??null}
  allSync(){return {results:sql.prepare(this.query).all(...this.args)}}
  runSync(){const r=sql.prepare(this.query).run(...this.args);return {meta:{changes:Number(r.changes)}}}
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
 return {DB,close:()=>sql.close()};
}
