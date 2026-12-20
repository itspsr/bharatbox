"""Optional isolated Apple CI operations. Never emit child output or argument lists."""
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import base64
import secrets
import subprocess
import sys
import plistlib
import shutil

def run(*args):
    result=subprocess.run(args,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL)
    if result.returncode:
        raise RuntimeError('Apple operation failed')
    return result.stdout

def material(directory,name,field):
    path=directory/name
    path.write_bytes(base64.b64decode(os.environ[field],validate=True))
    path.chmod(0o600)
    return path

def operate(mode):
    env=os.environ
    required=['ASC_API_KEY_BASE64','ASC_KEY_ID','ASC_ISSUER_ID',mode+'_P12_BASE64',mode+'_P12_PASSWORD']
    required+=['IOS_PROFILE_BASE64','APPLE_TEAM_ID'] if mode=='IOS' else ['MAC_SIGN_IDENTITY']
    if not all(env.get(k) for k in required):
        print('Developer distribution unavailable. Using preview packaging.')
        return
    with TemporaryDirectory() as d:
        folder=Path(d)
        p12=material(folder,'cert.p12',mode+'_P12_BASE64')
        auth=material(folder,'AuthKey_'+env['ASC_KEY_ID']+'.p8','ASC_API_KEY_BASE64')
        chain=folder/'temp.keychain-db'
        pwd=secrets.token_urlsafe(32)
        run('security','create-keychain','-p',pwd,chain)
        profile=None
        try:
            run('security','unlock-keychain','-p',pwd,chain)
            run('security','import',p12,'-k',chain,'-P',env[mode+'_P12_PASSWORD'],'-T','/usr/bin/codesign')
            run('security','set-key-partition-list','-S','apple-tool:,apple:,codesign:','-s','-k',pwd,chain)
            if mode=='MAC':
                target=next(Path('artifacts').glob('*.dmg')) if env.get('BB_DMG') else Path('dist/Start BharatBox')
                run('codesign','--timestamp','--options','runtime','--force','--keychain',chain,'-s',env['MAC_SIGN_IDENTITY'],target)
                if env.get('BB_DMG'):
                    run('xcrun','notarytool','submit',target,'--key',auth,'--key-id',env['ASC_KEY_ID'],'--issuer',env['ASC_ISSUER_ID'],'--wait')
                    run('xcrun','stapler','staple',target)
                    run('xcrun','stapler','validate',target)
                return
            src=material(folder,'app.mobileprovision','IOS_PROFILE_BASE64')
            meta=plistlib.loads(run('security','cms','-D','-i',src))
            profile=Path.home()/'Library/MobileDevice/Provisioning Profiles'/(meta['UUID']+'.mobileprovision')
            profile.parent.mkdir(parents=True,exist_ok=True)
            shutil.copyfile(src,profile)
            run('security','list-keychains','-d','user','-s',chain)
            team=env['APPLE_TEAM_ID']
            bundle=meta['Entitlements']['application-identifier'].split('.',1)[1]
            options=folder/'export.plist'
            options.write_bytes(plistlib.dumps(dict(method='app-store-connect',teamID=team,signingStyle='manual',provisioningProfiles={bundle:meta['Name']})))
            run('xcodebuild','-workspace','ios/Runner.xcworkspace','-scheme','Runner','-configuration','Release','-destination','generic/platform=iOS','-archivePath',folder/'Runner.xcarchive','archive','DEVELOPMENT_TEAM='+team,'CODE_SIGN_STYLE=Manual','PROVISIONING_PROFILE_SPECIFIER='+meta['Name'],'CODE_SIGN_IDENTITY=Apple Distribution')
            run('xcodebuild','-exportArchive','-archivePath',folder/'Runner.xcarchive','-exportOptionsPlist',options,'-exportPath',folder/'out')
            ipa=next((folder/'out').glob('*.ipa'))
            shutil.copyfile(ipa,Path('../artifacts')/('BharatBox-'+env['TAG']+'.ipa'))
            if env.get('BB_TESTFLIGHT')=='true':
                os.environ['API_PRIVATE_KEYS_DIR']=d
                run('xcrun','altool','--upload-app','--type','ios','--file',ipa,'--apiKey',env['ASC_KEY_ID'],'--apiIssuer',env['ASC_ISSUER_ID'])
        finally:
            if profile:
                profile.unlink(missing_ok=True)
            run('security','delete-keychain',chain)

if __name__=='__main__':
    try:
        operate(sys.argv[1])
    except Exception:
        sys.exit('Apple distribution step failed. Check private runner configuration.')
