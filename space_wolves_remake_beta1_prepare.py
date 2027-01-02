"""Expand checked, version-specific assets. No external download."""
import base64, hashlib, io, json, os, re, zipfile
from pathlib import Path
FILES={'dist/art-data.js','dist/fx-audio-data.js','dist/assets/ship-concept.webp','dist/assets/crew-concept.webp','dist/assets/gameplay-hall.webp','dist/assets/gameplay-crew.webp'}
def prepare(root):
    root=Path(root)
    pack=root/'packed'
    m=json.loads((pack/'manifest.json').read_text())
    assert set(m['files'])==FILES
    parts=m['parts']
    assert 0<len(parts)<=64 and len(parts)==len(set(parts)) and all(re.fullmatch(r'[0-9]{3}\.b64',p) for p in parts)
    raw=base64.b64decode(''.join((pack/p).read_text() for p in parts),validate=True)
    assert len(raw)==m['size']<=8_000_000 and hashlib.sha256(raw).hexdigest()==m['sha256']
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        assert set(z.namelist())==FILES and len(z.namelist())==len(FILES)
        for name,meta in m['files'].items():
            assert z.getinfo(name).file_size==meta['size']<=4_000_000
            data=z.read(name)
            assert hashlib.sha256(data).hexdigest()==meta['sha256']
            dest=root/name;dest.parent.mkdir(parents=True,exist_ok=True)
            tmp=dest.with_suffix(dest.suffix+'.tmp');tmp.write_bytes(data);os.replace(tmp,dest)
