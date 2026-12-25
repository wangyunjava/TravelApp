import {readFileSync,writeFileSync} from 'node:fs'
import {geoCentroid,geoContains,geoDistance} from 'd3'
import {Converter} from 'opencc-js'
import assert from 'node:assert/strict'
import timezone from 'tz-lookup'

const load=name=>JSON.parse(readFileSync(`public/maps/${name}.json`))
const catalog=load('catalog')
const labels=JSON.parse(readFileSync('city-labels.json'))
const order=JSON.parse(readFileSync('city-order.json'))
const simplify=Converter({from:'tw',to:'cn'})
const clean=name=>name.toLowerCase().replace(/(?:广域市|市)$/,'')
const countries=new Map(readFileSync('references/countryInfo.txt','utf8').split('\n').map(line=>line.split('\t').slice(0,2)))
const byName=new Map(),byId=new Map(),points={}
const wanted=new Set(Object.values(labels).map(clean))
for(const {properties} of JSON.parse(readFileSync('references/places.json')).features){
  if(!properties.NAME_ZH||!(properties.GEONAMESID>0)) continue
  const name=clean(simplify(properties.NAME_ZH))
  if(wanted.has(name)) byName.set(properties.ADM0_A3+'/'+name,[{point:null,id:String(properties.GEONAMESID),population:0}])
}
for(const province of catalog.CHN){
  for(const city of catalog[province.id]||[]) wanted.add(clean(city.name))
}
for(const line of readFileSync('references/cities500/cities500.txt','utf8').split('\n')){
  const [id,local,ascii,aliases,lat,lon,,kind,iso,,,,,,population]=line.split('\t')
  if(!iso||kind==='PPLX') continue
  const code=({SS:'SDS',XK:'KOS',PS:'PSX',TW:'CHN',HK:'CHN',MO:'CHN'})[iso]||countries.get(iso)
  const city={point:[+lon,+lat],population:+population}
  byId.set(id,city.point)
  const names=[local,ascii,...aliases.split(',').filter(name=>/^[\p{Script=Han}·]+$/u.test(name)).map(name=>simplify(name))]
  for(const name of new Set(names.map(clean))){
    if(!wanted.has(name)) continue
    const key=code+'/'+name
    if(!byName.has(key)) byName.set(key,[])
    byName.get(key).push(city)
  }
}
const cityIds={'EGY-1556':'361291','EGY-1538':'358619','EGY-1534':'349076','EGY-1530':'360829'}
function locate(code,id,name,geometry){
  const center=geoCentroid(geometry)
  const candidates=(byName.get(code+'/'+clean(name))||[]).map(city=>city.point?city:{...city,point:byId.get(city.id)}).filter(city=>city.point)
  candidates.sort((first,second)=>second.population-first.population)
  const city=candidates.find(entry=>geoContains(geometry,entry.point))||candidates.find(entry=>geoDistance(center,entry.point)<0.025)
  const point=byId.get(cityIds[id]||id.split(':')[1])||city?.point||center
  assert(point.every(Number.isFinite),id)
  points[id]=point.map(value=>+value.toFixed(4))
  points[id].push(timezone(point[1],point[0]))
}
for(const {id:code} of catalog.world){
  const regions=new Map(load(code).map(region=>[region.id,region.geometry]))
  for(const id of order[code]) locate(code,id,labels[id],regions.get(id.split(':')[0]))
}
for(const {id} of catalog.CHN){
  if(['110000','120000','310000','500000','810000','820000'].includes(id)) continue
  for(const city of load(id)) locate('CHN',city.id,city.name,city.geometry)
}
assert.equal(points['420100'][2],'Asia/Shanghai')
assert.equal(points['RUS-2365'][2],'Europe/Moscow')
assert.equal(points['JPN-1847:2130188'][2],'Asia/Tokyo')
console.log('Locations:',Object.keys(points).length)
writeFileSync('public/profile-points.json',JSON.stringify(points))