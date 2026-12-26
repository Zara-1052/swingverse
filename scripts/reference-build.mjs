// scripts/reference-build.mjs
// Run node scripts/reference-build.mjs after npm run capture. Compile the
// original client against the current pack without switching branches.
import {build} from 'vite'
import {execFileSync} from 'node:child_process'
import {existsSync} from 'node:fs'
import {relative} from 'node:path'
const base='07bde5128ee1e475f23efbf1d4ca7fb609e8ec3a'
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'})
const original=new Map()
for(const path of git('diff','--name-only','--diff-filter=M',base,'--','src').trim().split('\n')){
  if(path)original.set(path,git('show',base+':'+path))
}
const outDir='out/reference'
if(existsSync(outDir))throw Error('Reference already exists at '+outDir)
console.log('Original client',base,[...original.keys()])
await build({mode:'capture',build:{outDir,emptyOutDir:false},plugins:[{
  name:'original-source',enforce:'pre',
  load(id){
    const [file,query]=id.split('?')
    const source=original.get(relative(process.cwd(),file))
    if(source===undefined)return null
    return query==='raw'?'export default '+JSON.stringify(source):source
  }
}]})
