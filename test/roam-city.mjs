// test/roam-city.mjs
// Run node test/roam-city.mjs LABEL [capture directory name].
// Exercise the production start through the local Worker. Check the crossing
// with the same keys on the capture build, where we can read the velocity.
import {chromium} from 'playwright-core'
import {mkdirSync} from 'node:fs'
import {serve} from '../scripts/serve.mjs'
import assert from 'node:assert/strict'

const [label,capture='capture']=process.argv.slice(2)
assert(label && [label,capture].every(v=>/^[a-z0-9-]+$/.test(v)))
const out='out/traversal/'+label
mkdirSync(out)
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal']})
async function visit(build,proof) {
  const server=await serve(build,0)
  const origin='http://127.0.0.1:'+server.address().port
  const page=await browser.newPage({viewport:{width:1280,height:720},serviceWorkers:'block'})
  const errors=[]
  page.setDefaultTimeout(30000)
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  await page.route('**/*',route=>{
    const url=new URL(route.request().url())
    if (url.origin!==origin) return route.abort()
    // As in scripts/replay.mjs, offline captures load their local blocks as files.
    if(proof && /^\/scene\/[0-9a-f]{16}-\d+$/.test(url.pathname))
      return route.fulfill({path:'out/'+build+url.pathname,contentType:'application/octet-stream'})
    return route.continue()
  })
  const snap=name=>page.screenshot({path:out+'/'+name+'.png'})
  try{
    await page.goto(origin+'/?radio=0'+(proof?'&proof&live&map='+proof:''))
    await page.waitForFunction(()=>document.querySelector('.ink-controls')||document.querySelector('#dawn.error'),null,{timeout:120000})
    assert.equal(await page.locator('#dawn.error').count(),0)
    const press=key=>page.keyboard.press(key)
    if(proof==='manhattan'){
      await press('y')
      await page.locator('.ink-controls.roaming .web-aim').waitFor()
      await page.evaluate(()=>{
        window.trace=[]
        const motor=study.game.motor,step=motor.step
        motor.step=(...args)=>{
          step(...args)
          const input=args[2],a=motor.action
          if(input.boost || input.soar || Math.round(args[0]*60)%9===0)
            trace.push([args[0].toFixed(2),input.boost?'X':input.soar?'G':'',a.mode,a.soaring,motor.position.y.toFixed(1),motor.velocity.y.toFixed(1)])
        }
      })
      await press('x')
      await page.waitForTimeout(750)
      await press('g')
      await page.waitForTimeout(480)
      console.log(await page.evaluate(()=>trace))
      await snap('summit-wing')
      assert(await page.evaluate(()=>study.game.motor.action.soaring &&
        study.game.motor.position.y>study.ctx.summit.position[1]+30))
    }else if(!proof){
      await page.locator('.ink-controls.roaming .web-aim').waitFor()
      await snap('start')
      await press('x')
      await page.waitForTimeout(750)
      await press('g')
      await page.waitForTimeout(480)
      await snap('wing')
      await press('j')
      await page.locator('.ink-controls .patrol').waitFor()
      await page.keyboard.down('z')
      await page.waitForTimeout(360)
      await snap('patrol')
      await page.keyboard.up('z')
      await press('f')
      await press('r')
      await page.locator('.ink-controls.roaming .web-aim').waitFor()
      await press('y')
      await page.locator('.ink-controls:not(.roaming)').waitFor()
      await page.keyboard.down('w')
      await page.keyboard.down('e')
      await page.locator('.ink-route .watch').waitFor()
      await page.keyboard.up('e')
      await page.keyboard.up('w')
      await press('y')
      await page.locator('.ink-controls.roaming .web-aim').waitFor()
      console.log('Production start, X/G, patrol, restart, city race start and return passed')
    }else{
      await press('y')
      await page.locator('.ink-controls.roaming .web-aim').waitFor()
      await page.evaluate(()=>{
        const {game}=study
        game.reset({position:[916,236,0],view:{yaw:-Math.PI/2},start:game.t})
        game.race.roam()
        game.motor.velocity.set(54,0,0)
      })
      await page.locator('.ink-controls output').filter({hasText:'Cross city'}).waitFor()
      await press('b')
      await page.waitForFunction(()=>study.game.motor.position.x<0)
      const after=await page.evaluate(()=>study.draw({steps:0,blind:true}))
      console.log('After B',after.position,after.v)
      assert(after.v[0]>49 && after.position[0]<-720)
    }
    assert.deepEqual(errors,[])
    assert.equal(await page.evaluate(()=>document.querySelector('#scene').getContext('webgl2').getError()),0)
  }catch(e){
    console.log((await page.locator('body').innerText()).slice(0,350))
    await snap('failure')
    throw e
  }finally{
    await page.close()
    server.close()
  }
}
try{
  if(!process.env.ONLY_SUMMIT) {
    await visit('build',false)
    await visit(capture,'sunset')
  }
  await visit(capture,'manhattan')
}finally{await browser.close()}
