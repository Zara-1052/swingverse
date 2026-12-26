// scripts/traversal.mjs
// Run node scripts/traversal.mjs from the repository root.
// Compare the same inputs at 60 Hz. Timings exclude level creation and rendering.
import {createMotor} from '../src/game/motor.js'
import {performance} from 'node:perf_hooks'

const dt = 1/60
const tower = (x,z,w,d,h) => ({tag:'building',grip:true,x,y:h/2,z,w,d,h})
const street = [{tag:'building',x:0,y:-1,z:0,w:800,d:800,h:2}]
for (let i=-6; i<=6; i++) for (const side of [-1,1]) {
  street.push(tower(side*26,i*40,24,30,120+20*(i%3)))
}
const wall = [...street,tower(0,-50,120,40,240)]
const scenarios = [
  ['wall',wall,[0,50,60],[0,0,-45],480,()=>({grip:true,y:1})],
  ['let go on contact',wall,[0,50,60],[0,0,-45],300,i=>({grip:i<118,y:1})],
  ['turn',[],[0,100,0],[0,0,-50],30,()=>({x:1,run:true})],
  ['street',street,[0,0,60],[0,0,0],180,i=>({y:1,run:true,grip:i%80<65})],
  ['launch',street,[0,0,60],[0,0,0],180,i=>({boost:i===0})]
]
console.log(process.version,process.platform,process.arch)
for (const [name,shapes,start,speed,count,press] of scenarios) {
  const motor = createMotor({shapes})
  const times = [], changes = []
  let peak = 0
  for (let trial=0; trial<80; trial++) {
    motor.reset(start,0,0)
    motor.velocity.set(...speed)
    let previous
    for (let i=0; i<count; i++) {
      const input = {...press(i),freestyle:process.argv.includes('--roam')}
      const began = performance.now()
      motor.step((i+1)*dt,dt,input,0,0)
      if (trial>=20) times.push((performance.now()-began)*1000)
      if (trial) continue
      const {mode,move,ascent} = motor.action
      const state = ascent ? 'ascent' : move || mode
      peak = Math.max(peak,motor.position.y)
      if (state!==previous) changes.push([i+1,state,+motor.position.y.toFixed(2)])
      previous = state
    }
  }
  times.sort((a,b)=>a-b)
  const us = [.5,.95,.99].map(q=>+times[Math.floor(times.length*q)].toFixed(2))
  const velocity = motor.velocity.toArray().map(v=>+v.toFixed(2))
  console.log(JSON.stringify({name,changes,peak:+peak.toFixed(2),velocity,microseconds_p50_p95_p99:us}))
}
