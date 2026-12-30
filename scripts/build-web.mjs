import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
// The source build never sends optional Next.js telemetry, including local
// builds invoked outside CI and the Dockerfile.
const result=spawnSync(process.execPath,[require.resolve('next/dist/bin/next'),'build','apps/web'],{
  stdio:'inherit',env:{...process.env,NEXT_TELEMETRY_DISABLED:'1'},
});
if(result.error)throw result.error;
process.exitCode=result.status??1;
