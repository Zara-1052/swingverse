// test/cities-browser.mjs
// node test/cities-browser.mjs BUILD LABEL [city ...] (BUILD=live for the personal site)
import {chromium} from 'playwright-core'
import {serve} from '../scripts/serve.mjs'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'

const [build,label,...selected]=process.argv.slice(2)
assert([build,label].every(s=>s && /^[a-z0-9-]+$/.test(s)))
const folder='out/checks/'+label
mkdirSync(folder)
const names={melbourne:'Melbourne CBD',hongkong:'Hong Kong',manhattan:'Manhattan',sunset:'Sunset City'}
const server=build==='live'?null:await serve(build,0)
const origin=server?'http://127.0.0.1:'+server.address().port:'https://swingverse.zalibhai.com'
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=metal']})
const problems=[]
try{
  const cities=selected.length?selected:Object.keys(names)
  const page=await browser.newPage({viewport:{width:1280,height:720},serviceWorkers:'block'})
  page.setDefaultTimeout(120000)
  const requests=[]
  page.on('pageerror',e=>{console.log(e);problems.push(e.message)})
  page.on('console',m=>{if(m.type()==='error') console.log(m.text().slice(0,350))})
  page.on('websocket',ws=>problems.push(ws.url()))
  page.on('response',r=>{
    const url=new URL(r.url())
    if(url.origin!==origin)return
    requests.push(url.pathname)
    if(r.status()>=400 || /^\/(crowd|play|race|courses|vitals)\b/.test(url.pathname))problems.push([url.pathname,r.status()])
  })
  await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort())
  const shot=name=>page.screenshot({path:folder+'/'+name+'.png'})
  for(const [index,city] of cities.entries()){
    const start=Date.now()
    try{
      requests.length=0
      console.log('Loading',city)
      if(index===0)await page.goto(origin+'/?map='+city)
      else await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.locator('[data-city="'+city+'"]').click()])
      await page.locator('.ink-controls,#dawn.error').first().waitFor({state:'attached'})
      assert.equal(await page.locator('#dawn.error').count(),0)
      await page.waitForTimeout(550)
      const current=await page.locator('.ink-city .toggle .name').innerText()
      console.log(city,current,Date.now()-start,'ms',requests.filter(p=>p.startsWith('/scene/')).length,'scenes')
      assert.equal(current.toLowerCase(),names[city].toLowerCase())
      assert.equal(await page.locator('.ink-live').count(),0)
      assert(await page.locator('.ink-controls.roaming').isVisible())
      await shot(city+'-start')
      await page.keyboard.press('x')
      await page.waitForTimeout(720)
      await page.keyboard.press('g')
      await page.waitForTimeout(850)
      await shot(city+'-glide')
      await page.keyboard.down('w')
      await page.keyboard.down('e')
      await page.waitForTimeout(1300)
      await page.keyboard.up('e')
      await page.keyboard.up('w')
      await shot(city+'-swing')
      await page.keyboard.press('y')
      await page.locator('.ink-controls:not(.roaming)').waitFor({timeout:7000})
      await shot(city+'-race')
      await page.keyboard.press('y')
      await page.locator('.ink-controls.roaming').waitFor({timeout:7000})
      await page.keyboard.press('n')
      await page.locator('.atlas .sheet canvas').waitFor({timeout:15000})
      await page.waitForTimeout(650)
      if(['hongkong','melbourne'].includes(city)){
        const source=page.locator('.atlas .source')
        assert(await source.isVisible())
        console.log('Map credit',await source.innerText())
      }
      await shot(city+'-atlas')
      await page.keyboard.press('n')
      await page.locator('.ink-city .toggle').click({timeout:6000})
      await page.locator('.courses [data-city]').first().waitFor({timeout:6000})
      assert.equal(await page.locator('.courses [data-city]').count(),4)
      await shot(city+'-picker')
      const chunks=prefix=>requests.filter(p=>p.startsWith(prefix)).length
      console.log('Requests',city,'Hong Kong',chunks('/hongkong/'),'Manhattan',chunks('/island/'),'Melbourne',chunks('/assets/melbourne-'))
      assert.equal(chunks('/hongkong/')>0,city==='hongkong')
      assert.equal(chunks('/island/')>0,city==='manhattan')
      assert.equal(await page.evaluate(()=>localStorage.getItem('swing-map')),city)
    }catch(e){
      await shot(city+'-error').catch(()=>{})
      console.error('Page',await page.locator('body').innerText({timeout:3000}).catch(()=>''),e)
      throw e
    }
  }
  console.log('Problems',problems)
  assert.deepEqual(problems,[])
}finally{
  await browser.close()
  server?.close()
}
