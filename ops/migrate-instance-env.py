#!/usr/bin/env python3
"""One-time, reversible instance env key rename. Never echo configuration values.

Prepare: add SUPER_AGENT_* while retaining old values for the previous release.
Finalize: remove old entries after new release health is verified.
Backups are root/private only and support rollback if an older release is needed.
"""
import argparse
import os
from pathlib import Path
import re
import tempfile
from datetime import datetime, timezone

OLD = ('MOROIS_', 'MOROISI_')
PATTERN = re.compile(r'^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=')


def migration(path, phase):
    source = path.read_text()
    lines = source.splitlines(keepends=True)
    entries = {}
    for line in lines:
        match=PATTERN.match(line)
        if match:
            key=match.group(1)
            if key in entries: raise RuntimeError(f'duplicate key: {key}')
            entries[key]=line.split('=',1)[1].strip()
    old_count=sum(k.startswith(OLD) for k in entries)
    canonical_count=sum(k.startswith('SUPER_AGENT_') for k in entries)
    print(f'legacy_keys={old_count} canonical_keys={canonical_count} phase={phase}')
    if phase=='status':return
    translated={}
    # The active deployed reader used MOROIS_ values; MOROISI_ was a historical
    # parallel configuration with occasionally DIFFERENT installation paths.
    # Never implicitly prefer the older MOROISI_ paths.
    for prefix in ('MOROISI_', 'MOROIS_'):
        for name,value in entries.items():
            if name.startswith(prefix):translated['SUPER_AGENT_'+name[len(prefix):]]=value
    for name,value in translated.items():
        if name in entries and entries[name]!=value:
            raise RuntimeError(f'conflicting canonical setting: {name} (no changes written)')
    if phase=='prepare':
        add=[f'{name}={value}\n' for name,value in sorted(translated.items()) if name not in entries]
        output=source+('' if source.endswith('\n') or not add else '\n')+''.join(add)
    elif phase=='finalize':
        for name in translated:
            if name not in entries:
                raise RuntimeError(f'missing canonical key: {name}; run prepare first')
        output=''.join(l for l in lines if not (PATTERN.match(l) and PATTERN.match(l).group(1).startswith(OLD)))
    else:raise ValueError(phase)
    if output==source:
        print('unchanged');return
    backupdir=path.parent/'.instance-env-migration-backups'
    backupdir.mkdir(mode=0o700,exist_ok=True)
    os.chmod(backupdir,0o700)
    stamp=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    backup=backupdir/f'{path.name}.{phase}.{stamp}.bak'
    fd=os.open(backup,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,'w') as stream:stream.write(source)
    staging_fd, staging_path=tempfile.mkstemp(prefix=f'.{path.name}-',dir=str(path.parent))
    try:
        with os.fdopen(staging_fd,'w') as stream:
            stream.write(output);stream.flush();os.fsync(stream.fileno())
        stat=path.stat()
        os.chown(staging_path,stat.st_uid,stat.st_gid)
        old_mode=stat.st_mode & 0o777
        secure_mode = (old_mode & 0o660) if not (old_mode & 0o007) else 0o600
        os.chmod(staging_path,secure_mode or 0o600)
        os.replace(staging_path,path)
    finally:
        if os.path.exists(staging_path):os.unlink(staging_path)
    print(f'migrated_keys={len(translated)} backup_created=yes')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--path',type=Path,default=Path('/etc/super-agent/instance.env'))
    parser.add_argument('--phase',choices=('status','prepare','finalize'),default='status')
    args=parser.parse_args()
    migration(args.path,args.phase)
