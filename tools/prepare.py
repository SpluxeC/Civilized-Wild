import hashlib, json, subprocess, sys, tarfile, tempfile
from pathlib import Path

out = Path('.generated')
out.mkdir(exist_ok=True)
with tempfile.TemporaryDirectory() as tmp, tarfile.open('content/inputs.tar.gz') as archive:
    for entry in archive:
        if not (entry.isfile() and Path(entry.name).name == entry.name and entry.name.endswith('.json')):
            raise ValueError(entry.name)
        (Path(tmp) / entry.name).write_bytes(archive.extractfile(entry).read())
    subprocess.run([sys.executable, 'tools/compiler.py', tmp, str(out)], check=True)
report = json.loads((out / 'New_Game_Content_Validation.json').read_text())
digest = hashlib.sha256((out / 'New_Game_Compiled_Content.json').read_bytes()).hexdigest()
if report['total_checks'] != 20697 or report['issues'] or digest != '69a1cfaeab3b6dbfb93c635c5625fa7b40114c9c022d27b63d7c62d317f536a4':
    sys.exit('P6 drift: review the provenance before changing the baseline')
