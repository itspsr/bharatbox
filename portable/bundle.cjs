/* eslint-disable @typescript-eslint/no-require-imports */
const esbuild=require('esbuild')
const fs=require('node:fs')
const vault=esbuild.buildSync({entryPoints:['apps/web/app/vault-crypto.ts'],bundle:true,write:false,format:'iife',globalName:'Vault',minify:true}).outputFiles[0].text
const source=vault+'\nconst {newRecoveryKey,stageVault,unseal}=Vault;\n'+fs.readFileSync('portable/tools.js','utf8')
esbuild.buildSync({entryPoints:['portable/server.cjs'],platform:'node',bundle:true,outfile:'dist/portable.cjs',define:{BB_TOOLS:JSON.stringify(source)}})
