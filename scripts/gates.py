"""Fail closed even if a mandatory gate is deleted or encoded as a string."""
from pathlib import Path
import json, sys
AUTO='ci dependencies accountParity migration vault4GiB200MiB lighthouse artifactChecksums hygiene assetLicenses languages'.split()
HUMAN='tenFamilyRecoveries thirtyOvernightBackups windows macOS linux android iOS pi pendrive externalHDD hotspot androidDistribution macOSDistribution testFlight languageReview noUnexplainedDataLoss localDocumentReview notificationDelivery'.split()

def check(data, stable=False):
    if data.get('candidate')!='v3.0.0-rc1':
        raise ValueError('Unexpected release')
    pending=[]
    for group,required in [('automated',AUTO),('human',HUMAN)]:
        values=data[group]
        if set(required)!=set(values) or any(type(v) is not bool for v in values.values()):
            raise ValueError('Invalid gate set')
        if group=='automated' or stable:
            pending.extend(k for k in required if values[k] is not True)
    return pending

if __name__=='__main__':
    if sys.argv[1:] not in (['candidate'],['stable']):
        sys.exit('Expected candidate or stable')
    pending=check(json.loads(Path('release-gates.json').read_text()),sys.argv[1]=='stable')
    if pending:
        sys.exit('Blocked by '+', '.join(pending))
