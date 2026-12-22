import {execFileSync} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {build} from 'esbuild'

const out=process.argv[2]||'dist-pages'
// Use a fresh directory so old content hashes cannot enter a new deployment.
await mkdir(out)
execFileSync(process.execPath,['tools/build-site.mjs',out,'--pages'],{stdio:'inherit'})
await build({
  entryPoints:['server/worker.js'],outfile:join(out,'_worker.js'),
  platform:'browser',format:'esm',bundle:true
})
await writeFile(join(out,'_routes.json'),JSON.stringify({
  version:1,include:['/api/metrics'],exclude:[]
},null,2)+'\n')
await writeFile(join(out,'_headers'),`/assets/*
  Cache-Control: public, max-age=31536000, immutable
/sw.js
  Cache-Control: no-cache
/
  Cache-Control: no-cache
/mobile
  Cache-Control: no-cache
/desktop
  Cache-Control: no-cache
`)
