// Which city the page builds: the player's last, kept in this browser, else
// Manhattan, which is also what a browser that keeps nothing gets.
// A course link or a room invite names its own city. The personal build
// also accepts a direct ?map= link, as captures do.
// A capture with ?proof and no map keeps
// Sunset City, the city its tools were made for. Changing city reloads the
// page, so only one city is ever in memory.
import { invited } from './crowd/rooms.js'
import { solo } from './game/multiplayer.js'

const key = 'swing-map'
export const cities = [
  {name:'manhattan',label:'Manhattan',course:'Island Run'},
  // Its open data asks to be named with its map.
  {name:'hongkong',label:'Hong Kong',course:'Central Loop',source:'Map data: Lands Department and Transport Department, HKSAR Government (CSDI)'},
  {name:'sunset',label:'Sunset City',course:'Summit Run'},
  {name:'melbourne',label:'Melbourne CBD',course:'Collins Street',source:'Adapted from City of Melbourne and State of Victoria (Vicmap Hydro and Elevation) · CC BY 4.0'}
]
const names = cities.map(c=>c.name)
const capture = () => typeof __CAPTURE__ !== 'undefined' && !!__CAPTURE__
const here = () => typeof location === 'undefined' ? '' : location.search
const fragment = () => typeof location === 'undefined' ? '' : location.hash
// The first letters of a shared course identify its city.
const course = /^#c=1([mhsb])\./
export const linkedMap = (hash=fragment()) => ({m:'manhattan',h:'hongkong',s:'sunset',b:'melbourne'})[course.exec(hash)?.[1]] ?? null

export function chosenMap(search=here(),hash=fragment()) {
  try {
    const asked = new URLSearchParams(search)
    if (capture() && names.includes(asked.get('map'))) return asked.get('map')
    if (linkedMap(hash)) return linkedMap(hash)
    const requested=asked.get('map')
    // The getaway practice starts on the Brooklyn Bridge in either New York map.
    if (solo && asked.get('encounter')==='car') return requested==='manhattan'?'manhattan':'sunset'
    if (solo && names.includes(requested)) return requested
    const room = !solo && invited(hash,names)
    if (room) return room.city
    const stored = typeof localStorage === 'undefined' ? null : localStorage.getItem(key)
    if (names.includes(stored)) return stored
    return capture() && asked.has('proof') ? 'sunset' : 'manhattan'
  } catch {
    return 'manhattan'
  }
}

// Keep the city the page was opened in as the player's last.
export function remember(name=mapName) {
  try { localStorage.setItem(key,name) } catch {}
}

// The address to reload into a city: this page's own, with no city in it,
// nor a course from a link, which belongs to its own city. A capture page
// that was given ?map= has it changed to the new city.
export function cityAddress(name,href=location.href) {
  const url = new URL(href)
  url.searchParams.delete('encounter')
  if (capture() && url.searchParams.has('map')) url.searchParams.set('map',name)
  else url.searchParams.delete('map')
  if (course.test(url.hash) || invited(url.hash,names)) url.hash = ''
  return url.href
}

export function chooseMap(name) {
  if (!names.includes(name) || name === mapName) return
  remember(name)
  const next = cityAddress(name)
  if (next === location.href) location.reload()
  else location.replace(next)
}

export const mapName = chosenMap()
// The cities streamed from survey data (src/island), rather than drawn whole.
export const island = mapName === 'manhattan' || mapName === 'hongkong'
export const cityName = (name=mapName)=>cities.find(c=>c.name === name)?.label ?? ''
