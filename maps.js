import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {geoArea,geoContains} from 'd3'
import assert from 'node:assert/strict'

mkdirSync('public/maps',{recursive:true})
const save=(key,data)=>writeFileSync(`public/maps/${key}.json`,JSON.stringify(data))
const load=key=>JSON.parse(readFileSync(`${key}.json`)).features
const states=load('states').filter(({properties})=>properties.name_zh || properties.name)
const continents={'Asia':'亚洲','Europe':'欧洲','Africa':'非洲','North America':'北美洲','South America':'南美洲','Oceania':'大洋洲','Antarctica':'南极洲'}
function region(id,name,geometry,group){
  if(geoArea(geometry)>2*Math.PI){
    const polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates
    for(const polygon of polygons) for(const ring of polygon) ring.reverse()
  }
  return {id:String(id),name,geometry,group}
}
const updated=new Map([['650000',26],['540000',7],['620000',14],['500000',37]])
async function revisedRegions(code){
  const response=await fetch(`https://geojson.cn/api/china/1.6.3/${code}.json`)
  if(!response.ok) throw Error(`${code}: ${response.status}`)
  const {features}=await response.json()
  assert.equal(features.length,updated.get(code),code)
  return features.map(({properties,geometry})=>{
    const polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates
    for(const polygon of polygons){
      for(const [index,ring] of polygon.entries()){
        const inverted=geoArea({type:'Polygon',coordinates:[ring]})>2*Math.PI
        if(inverted===(index===0)) ring.reverse()
      }
    }
    assert(properties.code.startsWith(code.slice(0,2)))
    assert(geoContains(geometry,properties.center),properties.fullname)
    return region(properties.code,properties.fullname,geometry)
  })
}
async function china(code){
  if(updated.has(code)) return revisedRegions(code)
  const response=await fetch(`https://geo.datav.aliyun.com/areas_v3/bound/${code}_full.json`)
  if(!response.ok) throw Error(`${code}: ${response.status}`)
  const {features}=await response.json()
  return features.filter(item=>item.properties.name && /^\d{6}$/.test(item.properties.adcode)).map(({properties,geometry})=>region(properties.adcode,properties.name,geometry))
}
function divisions(code){
  return states.filter(item=>item.properties.adm0_a3===code).map(({properties,geometry})=>region(properties.adm1_code,properties.name_zh||properties.name,geometry))
}
const catalog={}
function store(key,items){
  assert(items.length && items.every(item=>item.name && item.geometry && item.id!=='undefined'),key)
  assert.equal(new Set(items.map(item=>item.id)).size,items.length,key)
  save(key,items)
  catalog[key]=items.map(({id,name,group})=>({id,name,group}))
}
if(process.argv.includes('--revised')){
  Object.assign(catalog,JSON.parse(readFileSync('public/maps/catalog.json')))
  const layers=await Promise.all([...updated.keys()].map(async code=>[code,await revisedRegions(code)]))
  for(const [code,items] of layers){
    store(code,items)
    console.log(code,items.length)
  }
  save('catalog',catalog)
  process.exit(0)
}
const provinces=await china(100000)
assert.equal(provinces.length,34)
store('CHN',provinces)
for(const province of provinces){
  store(province.id,province.id==='710000'?divisions('TWN'):await china(province.id))
}
const world=[]
for(const {properties,geometry} of load('countries')){
  const {ADM0_A3:code,CONTINENT,NAME_ZH,NAME}=properties
  if(!continents[CONTINENT] || ['TWN','HKG','MAC'].includes(code)) continue
  const country=region(code,code==='CHN'?'中国':NAME_ZH||NAME,geometry,continents[CONTINENT])
  world.push(country)
  if(code==='CHN'){
    for(const extra of load('countries').filter(item=>['TWN','HKG','MAC'].includes(item.properties.ADM0_A3))){
      const part=region('','',extra.geometry).geometry
      geometry.coordinates.push(...(part.type==='Polygon'?[part.coordinates]:part.coordinates))
    }
  }else{
    const parts=divisions(code)
    store(code,parts.length?parts:[country])
  }
}
store('world',world)
assert.equal(catalog['440000'].length,21)
assert(catalog.USA.length>=50 && world.length>=190)
save('catalog',catalog)
console.log(world.length,catalog.USA.length,catalog['710000'].length,provinces.reduce((total,item)=>total+catalog[item.id].length,0))