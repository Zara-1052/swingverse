// test/solo.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.__SOLO__=true
globalThis.__SITE__={origin:'https://example.com',title:'swingverse'}
const stored=new Map([['swing-multiplayer','on'],['swing-map','sunset']])
globalThis.localStorage={getItem:key=>stored.get(key)??null,setItem:(key,value)=>stored.set(key,value)}

const {multiplayer}=await import('../src/game/multiplayer.js')
const {chosenMap}=await import('../src/map.js')
const {list:guide}=await import('../src/game/input/guide.js')
const {leaderboard}=await import('../src/game/routes/board.js')
const {savedBest}=await import('../src/game/routes.js')
const {course}=await import('../src/game/routes/chosen.js')
const {ticket,list}=await import('../src/game/courses/net.js')

test('solo ignores invites and leaves the saved multiplayer preference alone',()=>{
  assert.equal(multiplayer().on,false)
  assert.equal(stored.get('swing-multiplayer'),'on')
  assert.equal(chosenMap('','#room=manhattan-1'),'sunset')
  assert.equal(chosenMap('','#c=1m.course'),'manhattan')
  assert.equal(chosenMap('?map=melbourne'),'melbourne')
  assert.equal(chosenMap('?map=hongkong'),'hongkong')
  assert.equal(chosenMap('?map=melbourne','#c=1h.course'),'hongkong')
  assert.equal(chosenMap('?map=hongkong','#c=1b.course'),'melbourne')
  assert.doesNotMatch(guide('keyboard'),/Leaderboard/)
})

test('solo keeps local bests and names without requesting a leaderboard or community courses',async t=>{
  const calls=t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:204}))
  const splits=course.rings.map((_,i)=>(i+1)*100)
  stored.set('rook-race-'+course.version,JSON.stringify(splits))
  const board=leaderboard()
  assert.equal(await board.probe(),false)
  assert.equal(board.available,false)
  assert.equal(await board.retry(),false)
  assert.deepEqual(await board.rename('Heron'),{name:'Heron'})
  assert.equal(board.name,'Heron')
  assert.deepEqual(savedBest(),splits)
  assert.equal(await ticket('1m.course'),null)
  assert.deepEqual(await list(),{error:'none'})
  assert.equal(calls.mock.callCount(),0)
})
