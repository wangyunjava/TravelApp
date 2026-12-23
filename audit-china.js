import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs'
import {geoArea,geoBounds} from 'd3'
import assert from 'node:assert/strict'

const load=key=>JSON.parse(readFileSync(`public/maps/${key}.json`))
const catalog=load('catalog')
mkdirSync('references',{recursive:true})
let total=0
for(const province of load('CHN')){
  const {id,name}=province
  const regions=load(id)
  total+=regions.length
  assert.deepEqual(regions.map(({id,name})=>({id,name})),catalog[id])
  const ratio=regions.reduce((sum,item)=>sum+geoArea(item.geometry),0)/geoArea(province.geometry)
  const anomalies=regions.filter(({geometry})=>geoBounds(geometry)[0][1]<0 || !geoArea(geometry))
  const file=`references/${id}.json`
  if(!existsSync(file)){
    try{
      const response=await fetch(`https://geojson.cn/api/china/${id}.json`,{signal:AbortSignal.timeout(12000)})
      const data=await response.json()
      if(data.features?.length) writeFileSync(file,JSON.stringify(data))
    }catch{console.log('No reference:',id)}
  }
  const reference=existsSync(file)?JSON.parse(readFileSync(file)).features:[]
  if(['650000','540000','620000','710000'].includes(id)) console.log(reference.at(-1)?.properties)
  const missing=reference.filter(({properties})=>!regions.some(item=>item.name===(properties.fullname||properties.name)||item.id===String(properties.code)))
  console.log(name,regions.length,reference.length,ratio.toFixed(4),anomalies.map(item=>item.name).join(','),missing.map(item=>item.properties.name).join(','))
}
console.log('Total:',total)