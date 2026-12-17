"""Local SQLite diagnostics and consistent backup utility. No remote backup access."""
import argparse,os,sqlite3,tempfile,time
from pathlib import Path
from contextlib import closing
import career

def readonly(path):
 return sqlite3.connect(Path(path).resolve().as_uri()+'?mode=ro',uri=True,timeout=1)

def status(path=None):
 path=Path(career.DB if path is None else path)
 if not path.is_file():return 'uninitialized'
 try:
  with closing(readonly(path)) as c:
   c.execute('SELECT count(*) FROM sqlite_master').fetchone()
   return 'readable'
 except (OSError,sqlite3.Error):return 'unavailable'

def verify(path):
 with closing(readonly(path)) as c:
  result=c.execute('PRAGMA quick_check').fetchall()
  if result!=[('ok',)]:raise RuntimeError('SQLite integrity check failed')
 return True

def backup(dest,source=None):
 source=Path(career.DB if source is None else source).resolve();dest=Path(dest).resolve()
 if source==dest or dest.exists():raise ValueError('備份目的檔已存在或與使用中的資料庫相同')
 if not source.is_file():raise FileNotFoundError('原資料庫不存在')
 dest.parent.mkdir(parents=True,exist_ok=True)
 fd,tmp=tempfile.mkstemp(prefix='.party-backup-',dir=dest.parent);os.close(fd)
 try:
  with closing(readonly(source)) as src, closing(sqlite3.connect(tmp,timeout=5)) as dst:
   src.backup(dst,pages=128,sleep=.05)
  verify(tmp)
  # Atomic no-overwrite publication on the same filesystem.
  os.link(tmp,dest);return dest
 finally:
  if os.path.exists(tmp):os.unlink(tmp)
if __name__=='__main__':
 parser=argparse.ArgumentParser(description='PARTY WORLD SQLite backup / verify (never restores or overwrites existing DB)')
 parser.add_argument('--database',choices=('career','ranked'),default='career',help='Select career or ranked SQLite database')
 sub=parser.add_subparsers(dest='cmd',required=True)
 sub.add_parser('status')
 b=sub.add_parser('backup');b.add_argument('destination')
 v=sub.add_parser('verify');v.add_argument('file')
 a=parser.parse_args()
 import ranked
 os.chdir(Path(__file__).resolve().parent)
 source=career.DB if a.database=='career' else ranked.DB
 if a.cmd=='status':print(status(source))
 elif a.cmd=='backup':print('Backup verified:',backup(a.destination,source))
 else:verify(a.file);print('Database integrity verified')
