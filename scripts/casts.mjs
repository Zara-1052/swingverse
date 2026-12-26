// scripts/casts.mjs
// Run node scripts/casts.mjs. Measure grip selection on a dense synthetic
// street. Print every chosen grip so changes to timing can be checked against aim.
import {Vector3} from 'three'
import {geometry} from '../src/game/motion/geometry.js'
import {hooks} from '../src/game/motion/hooks.js'

const shapes = []
for (let row=-6; row<=6; row++) for (let col=-6; col<=6; col++) {
  if (!col) continue
  const x = col*21, z = row*23, h = 52+Math.abs(17*col+11*row)%55
  shapes.push({tag:'building',grip:true,x,y:h/2,z,w:16,d:18,h})
  for (let i=0; i<12; i++)
    shapes.push({tag:'prop',x:x-6+i,y:1,z:z+10,w:.6,d:.6,h:2})
}
const where = new Vector3(), direction = new Vector3(0,.15,-1)
const {pick,found} = hooks(geometry({shapes},where))
const velocity = new Vector3(0,-6,-42)
const times = []
for (let trial=0; trial<40; trial++) {
  const choices = []
  const start = performance.now()
  for (let i=0; i<64; i++) {
    where.set(4*Math.sin(i),6+i,32-i)
    const grip = pick(where,direction,velocity,null,i%2 ? 1 : -1)
    choices.push([found(),grip?.toArray()])
  }
  const elapsed = performance.now()-start
  if (trial>=10) times.push(elapsed)
  if (!trial) console.log(JSON.stringify(choices))
}
times.sort((a,b)=>a-b)
console.log(process.version,shapes.length,'solids. Milliseconds for 64 casts, p50/p95:',times[15],times[28])
