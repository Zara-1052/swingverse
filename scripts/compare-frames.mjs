// scripts/compare-frames.mjs
// Run node scripts/compare-frames.mjs performance reverse to summarize
// the two orders. Do not average FPS. Pool equal-length runs by elapsed time.
import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'

const labels=process.argv.slice(2)
assert(labels.length && labels.every(s=>/^[a-z0-9-]+$/.test(s)))
const results={}
for(const label of labels) {
  const path='out/traversal/'+label
  for(const file of readdirSync(path).filter(name=>name.endsWith('.json'))) {
    const key=file.startsWith('reference-')?'original':'updated'
    const data=JSON.parse(readFileSync(path+'/'+file))
    assert(data.width===1280 && data.height===720 && data.error===0)
    for(const {name,frames} of data.runs) {
      const pair=results[name]??={original:[],updated:[]}
      pair[key].push(frames)
    }
  }
}
const fps=frames=>+(1000*frames.length/frames.reduce((sum,f)=>sum+f.dt,0)).toFixed(2)
function summary(series) {
  const frames=series.flat()
  const sorted=frames.map(f=>f.dt).sort((a,b)=>a-b)
  return {fps:fps(frames),passes:series.map(fps),p95ms:+sorted[Math.floor(.95*frames.length)].toFixed(2),
    over25ms:sorted.filter(dt=>dt>25).length,frames:frames.length}
}
for(const [name,{original,updated}] of Object.entries(results)) {
  assert(original.length===updated.length && updated.length===2*labels.length)
  const first=original[0].findIndex((f,i)=>f.position.some((v,k)=>v!==updated[0][i].position[k]))
  console.log(JSON.stringify({name,matchingTicks:first<0?original[0].length:first,
    original:summary(original),updated:summary(updated)}))
}
