// scripts/frame-times.mjs
// Run node scripts/frame-times.mjs LABEL after building both captures.
// Record actual animation-frame intervals and JS submission time separately.
import {chromium} from 'playwright-core'
import {existsSync, mkdirSync, writeFileSync} from 'node:fs'
import {resolve,extname} from 'node:path'
import assert from 'node:assert/strict'

const [label,changed='capture',order='original-first']=process.argv.slice(2)
assert(['original-first','changed-first','shader'].includes(order))
assert(/^[a-z0-9-]+$/.test(changed))
assert(label && /^[a-z0-9-]+$/.test(label),'Supply a new label')
const folder=resolve('out/traversal',label)
mkdirSync(folder)
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal']})
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css',
  '.woff2':'font/woff2','.mp3':'audio/mpeg','.webp':'image/webp'}
async function measure(build,round) {
  const root=resolve('out',build)
  const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1,serviceWorkers:'block'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>{
    const url=new URL(route.request().url())
    const path=resolve(root,url.pathname==='/'?'index.html':'.'+url.pathname)
    if(url.origin!=='http://localhost'||!path.startsWith(root+'/')||!existsSync(path))return route.abort()
    return route.fulfill({path,contentType:types[extname(path)]||'application/octet-stream'})
  })
  await page.goto('http://localhost/?proof&level=0&effort=0&quality=high&radio=0')
  await page.waitForFunction(()=>window.study||document.querySelector('#dawn.error'),null,{timeout:120000})
  const record=await page.evaluate(async compareShader=>{
    const gl=study.ctx.renderer.getContext()
    const renderer=gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(performance.now())))
    const runs=[]
    // In the shader check, submit the same city twice on one live GPU
    // context. Only the 120 m guard on the outline work changes.
    let plane, guarded, unguarded, useFull
    if(compareShader){
      const renderer=study.ctx.renderer
      const draw=renderer.render
      renderer.render=function(object,camera){
        if (object.material?.fragmentShader?.includes('if(z<120.){')) plane=object
        return draw.call(this,object,camera)
      }
      study.draw({steps:1})
      renderer.render=draw
      if(!plane)throw Error('Outline pass not found')
      guarded=plane.material
      unguarded=new guarded.constructor({vertexShader:guarded.vertexShader,defines:guarded.defines,
        fragmentShader:guarded.fragmentShader.replace('if(z<120.){','{'),uniforms:guarded.uniforms,
        depthTest:false,depthWrite:false})
      renderer.render=function(object,camera){
        if(!useFull || object!==plane || object.material!==guarded)return draw.call(this,object,camera)
        object.material=unguarded
        try{return draw.call(this,object,camera)}finally{object.material=guarded}
      }
    }
    const scenarios=compareShader ? ['street','summit'] : ['summit','street','swing']
    for(const name of scenarios) {
      const pan=name==='summit'
      const start=pan ? {position:[94,460,294],view:{yaw:-2.8149,pitch:.3,zoom:6.1}} :
        {position:[-1.5,name==='swing'?30:0,13.5],view:{yaw:0,pitch:.1,zoom:6.1}}
      const input=pan ? {locked:true,dx:2*Math.PI/180} :
        {y:1,run:true,locked:true,grip:name==='swing'}
      const passes=compareShader ? ['full','skip','skip','full','skip','full','full','skip'] : ['client']
      for(const pass of passes) for(const count of [40,180]) {
        useFull = pass==='full'
        study.draw({...start,reset:true,steps:0,width:1280,height:720})
        study.game.race.roam()
        const frames=[]
        let began=await frame()
        for(let i=0;i<count;i++) {
          const {position,calls,triangles,mode}=study.draw({input,hide:true})
          const cpu=performance.now()-began
          const now=await frame()
          frames.push({dt:now-began,cpu,position,calls,triangles,mode})
          began=now
        }
        if(count===180)runs.push({name,pass,frames})
      }
    }
    return {renderer,width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,error:gl.getError(),runs}
  },order==='shader')
  assert.deepEqual(errors,[])
  assert.equal(record.error,0)
  assert.match(record.renderer,/Apple/)
  writeFileSync(resolve(folder,build+'-'+round+'.json'),JSON.stringify(record))
  console.log(build,round,record.renderer,record.width,record.height)
  for(const {name,pass,frames} of record.runs) {
    const times=frames.map(f=>f.dt).sort((a,b)=>a-b)
    const cpu=frames.map(f=>f.cpu).sort((a,b)=>a-b)
    const mean=times.reduce((a,b)=>a+b)/times.length
    console.log(name,pass,{fps:1000/mean,p95:times[171],cpuMedian:cpu[90],over25ms:times.filter(t=>t>25).length})
  }
  await page.close()
  return record.runs.map(r=>r.frames.map(f=>f.position))
}
try {
  if(order==='shader')await measure(changed,1)
  else {
    const [first,second]=order==='changed-first' ? [changed,'reference'] : ['reference',changed]
    const baseline=await measure(first,1)
    for(const [build,round] of [[second,1],[second,2],[first,2]]) {
      const paths=await measure(build,round)
      for(let i=0;i<paths.length;i++) console.log('Identical path',i,JSON.stringify(paths[i])===JSON.stringify(baseline[i]))
    }
  }
}finally{await browser.close()}
