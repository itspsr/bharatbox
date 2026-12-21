"""Cold copy upgrade for the standard Compose named-volume layout."""
from pathlib import Path
import argparse,os,re,subprocess,datetime,json

ROOT=Path(__file__).resolve().parents[1]
VERSIONS=['2.0','2.1','2.2','2.3']
def run(args,project):
    return subprocess.check_output(args,cwd=ROOT,env=dict(os.environ,COMPOSE_PROJECT_NAME=project),
                                   stderr=subprocess.DEVNULL,text=True).strip()

def migrate(source,target,version,archive,key,dry=False,execute=run):
    if source==target or version not in VERSIONS or not all(re.fullmatch('[a-z0-9][a-z0-9_-]*',p) for p in (source,target)):
        raise ValueError('Choose a supported source and a different new project')
    archive=Path(archive).absolute()
    key=Path(key).resolve(strict=True)
    if archive.resolve().is_relative_to(ROOT) or key.is_relative_to(ROOT) or not key.is_file() or not archive.parent.is_dir():
        raise ValueError('Choose external recovery paths')
    log=archive.with_name(archive.name+'.migration')
    identity=json.dumps([version,source,target])
    def record(step):
        with log.open('a') as out:
            print(datetime.datetime.now(datetime.timezone.utc).isoformat(),step,file=out,flush=True)
            os.fsync(out.fileno())
    def compose(project,*args):
        return execute(['docker','compose','-f','compose.yaml',*args],project)
    if log.is_symlink() or archive.is_symlink():raise ValueError('Unexpected link')
    if log.exists():
        lines=log.read_text().splitlines()
        if lines and lines[0]==identity and lines[-1].endswith(' committed') and archive.is_file():
            compose(target,'ps','--status','running','-q') or fail('Destination offline')
            return 'already upgraded'
        raise ValueError('Review the previous attempt before retrying')
    if archive.exists():raise ValueError('Choose a new archive')
    if not compose(source,'ps','--status','running','-q'):raise ValueError('Source is offline')
    if compose(target,'ps','-a','-q') or execute(['docker','volume','ls','-q','--filter','label=com.docker.compose.project='+target],target):
        raise ValueError('Destination is already in use')
    if dry:return 'ready for cold copy'
    with log.open('x') as f:f.write(identity+'\n')
    record('preparing')
    compose(target,'build')
    staged=False
    try:
        compose(source,'stop')
        execute(['bash','scripts/snapshot.sh','backup',str(archive),str(key)],source)
        record('backup-checked')
        execute(['bash','scripts/snapshot.sh','restore',str(archive),str(key)],target)
        record('restored')
        staged=True
        compose(target,'up','--no-build','--wait','--wait-timeout','180')
        record('committed')
        return 'upgraded'
    except (Exception,KeyboardInterrupt):
        if staged:compose(target,'stop')
        compose(source,'start')
        record('source-restarted')
        raise

def fail(reason):
    raise ValueError(reason)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    for arg in ('source','target','version','archive','key'):parser.add_argument(arg)
    parser.add_argument('--dry-run',action='store_true',dest='dry')
    try:print(migrate(**vars(parser.parse_args())))
    except subprocess.CalledProcessError:raise SystemExit('Upgrade interrupted. Inspect project health and the migration log.')
