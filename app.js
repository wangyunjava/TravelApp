import {select,geoPath,geoMercator,geoNaturalEarth1,geoConicConformal,zoom,zoomIdentity,geoDistance} from 'd3'
import cityLabels from './city-labels.json'
import cityOrder from './city-order.json'
import citySearch from './city-search.json'
import retiredPlaces from './retired-places.json'
import {travelCard,pinImage} from './travel-card.js'
import {createIcons,Map,List,Earth,Plus,Minus,LocateFixed,ArrowLeft,BookmarkCheck,Search,Download,Upload,X,UserRound,House,ChevronRight,ImagePlus,Pin,PinOff} from 'lucide'
createIcons({icons:{Map,List,Earth,Plus,Minus,LocateFixed,ArrowLeft,BookmarkCheck,Search,Download,Upload,X,UserRound,House,ChevronRight,ImagePlus,Pin,PinOff}})
const get=id=>document.getElementById(id)
const svg=select('#atlas'), layer=svg.select('g')
const search=get('search'),list=get('list'),tip=get('tip')
const storage='atlas.visits.v1'
let catalog, records, root='CHN', parent=null, onlyVisited=false, shapes=[], request=0, timer
let selected=null
let preview=null
let openGroup=null
const continents=['亚洲','欧洲','北美洲','南美洲','非洲','大洋洲','南极洲']
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
const key=()=>parent?.id||root
const domestic=()=>root==='CHN'
const municipalities=new Set(['110000','120000','310000','500000','810000','820000'])
const token=(owner,item)=>`${municipalities.has(owner)?'CHN':owner}/${item.id}`
const retired=new Set(retiredPlaces)
const canonicalCity=code=>code==='EGY/EGY-5494:360502'?'EGY/EGY-5494':code
function readRecords(saved){
  return new Set(saved.filter(code=>!retired.has(code)).map(code=>{
    const owner=code.split('/')[0]
    return municipalities.has(owner)?`CHN/${owner}`:canonicalCity(code)
  }))
}
const recorded=(owner,item)=>records.has(token(owner,item))
const worldRows={}
const additionalCities={}
const regionId=id=>id?.split(':')[0]
const recordedExtras=(owner,item)=>additionalCities[item.id]?.filter(city=>recorded(owner,city))||[]
const hasCity=province=>!municipalities.has(province.id) && catalog[province.id].some(city=>recorded(province.id,city))
const visited=(owner,item)=>recorded(owner,item) || (owner==='CHN' && hasCity(item)) || (!item.cityRow && additionalCities[item.id]?.some(city=>recorded(owner,city))===true)
const count=owner=>catalog[owner].filter(item=>visited(owner,item)).length
const lit=item=>parent?visited(parent.id,item):count(item.id)>0 || (domestic() && visited('CHN',item))
const query=async name=>{
  if(municipalities.has(name)) return (await query('CHN')).filter(item=>item.id===name)
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),15000)
  try{
    const response=await fetch(`/maps/${name}.json?v=5`,{signal:controller.signal})
    if(!response.ok) throw Error(name)
    return await response.json()
  }finally{clearTimeout(timeout)}
}
function notify(text){
  clearTimeout(timer)
  get('message').textContent=text
  get('message').hidden=false
  timer=setTimeout(()=>get('message').hidden=true,3500)
}
function save(next){
  try{localStorage.setItem(storage,JSON.stringify([...next]))}
  catch{return notify('保存失败，请检查浏览器存储权限')}
  records=next
  refresh()
  return true
}
function setupBackup(){
  const panel=get('dataPanel'),status=get('dataStatus'),input=get('dataFile')
  const filename='我的足迹数据.json'
  let lastTap=null
  get('dataOpen').onclick=event=>{
    if(event.detail!==0 && event.detail!==2 && (lastTap===null || event.timeStamp-lastTap>420)){
      lastTap=event.timeStamp
      return
    }
    lastTap=null
    get('dataCount').textContent=`本机共 ${records.size} 条足迹`
    status.textContent=filename+' · 明文 JSON'
    panel.showModal()
  }
  get('dataClose').onclick=()=>panel.close()
  get('backup').onclick=async()=>{
    const blob=new Blob([JSON.stringify({version:1,visits:[...records]},null,2)],{type:'application/json'})
    try{
      if(window.showSaveFilePicker){
        const handle=await window.showSaveFilePicker({suggestedName:filename,types:[{description:'JSON',accept:{'application/json':['.json']}}]})
        const writer=await handle.createWritable()
        await writer.write(blob)
        await writer.close()
        status.textContent=`已备份至 ${handle.name}`
      }else{
        const link=document.createElement('a')
        link.download=filename
        link.href=URL.createObjectURL(blob)
        link.click()
        setTimeout(()=>URL.revokeObjectURL(link.href),60000)
        status.textContent='已发起下载，同名文件由浏览器处理。'
      }
    }catch(error){status.textContent=error.name==='AbortError'?'已取消备份':'备份失败，请检查文件写入权限。'}
  }
  get('restore').onclick=()=>input.click()
  input.onchange=async()=>{
    const file=input.files[0]
    input.value=''
    if(!file) return
    let next,skipped
    try{
      if(file.size>2*1024*1024) throw Error()
      const data=JSON.parse(await file.text())
      if(data?.version!==1 || !Array.isArray(data.visits)) throw Error()
      const valid=new Set()
      for(const [owner,ids] of Object.entries(cityOrder)){
        for(const id of ids) valid.add(token(owner,{id}))
      }
      for(const province of catalog.CHN){
        for(const city of catalog[province.id]) valid.add(token(province.id,city))
      }
      if(!data.visits.every(code=>valid.has(code)||retired.has(code))) throw Error()
      skipped=data.visits.filter(code=>retired.has(code)).length
      next=readRecords(data.visits)
      if(skipped&&!next.size){
        status.textContent='备份中只有已移除的景点，本机数据未更改。'
        return
      }
    }catch{
      status.textContent='文件无效或含无法识别的足迹，本机数据未更改。'
      return
    }
    if(!panel.open) return
    const notice=skipped?`已跳过 ${skipped} 条旧景点记录。`:''
    if(!confirm(`${notice}将恢复 ${next.size} 条足迹，完全替换本机的 ${records.size} 条足迹。确定恢复吗？`)){
      status.textContent='已取消导入，本机数据未更改。'
      return
    }
    if(!save(next)){
      status.textContent='恢复失败，请检查浏览器存储权限。'
      return
    }
    panel.close()
    notify(`已恢复 ${next.size} 条足迹`)
  }
}
function toggle(owner,item){
  const next=new Set(records), code=token(owner,item)
  const extras=item.cityRow?[]:recordedExtras(owner,item)
  if(extras.length){
    if(!confirm(`取消点亮${item.name}也将移除该地区的城市足迹，确定吗？`)) return
    extras.forEach(city=>next.delete(token(owner,city)))
    next.delete(code)
  }else if(owner==='CHN' && hasCity(item)){
    const cities=catalog[item.id].filter(city=>recorded(item.id,city))
    if(!confirm(`取消点亮${item.name}也将移除 ${cities.length} 条市区足迹，确定吗？`)) return
    cities.forEach(city=>next.delete(token(item.id,city)))
    next.delete(code)
  }else if(recorded(owner,item)){
    next.delete(code)
  }
  else next.add(code)
  save(next)
}
function pickMap(item){
  if(preview===item.id){
    preview=null
    return choose(item,parent?.id,false)
  }
  preview=item.id
  if(!parent && !domestic()) openGroup=item.group
  selected=item.id
  search.value=''
  onlyVisited=false
  showName(item)
  refresh()
  list.querySelector('.current')?.scrollIntoView({block:'nearest'})
}
function choose(item,owner,fromList){
  const searching=!domestic() && search.value.trim()!==''
  preview=null
  if(!owner && !fromList && domestic() && municipalities.has(item.id)) owner='CHN'
  else if(!owner) return navigate(root,item)
  else if(parent?.id!==owner){
    const region=catalog[root].find(entry=>entry.id===owner)
    navigate(root,region)
  }
  selected=item.id
  search.value=''
  onlyVisited=false
  toggle(owner,item)
  if(!fromList || searching) list.querySelector('.current')?.scrollIntoView({block:'center'})
  showName(item)
  if(fromList && shapes.length) focusRegion()
}
function showName(item){
  tip.hidden=!item
  tip.textContent=item?.name||''
}
function focusRegion(){
  const region=layer.selectAll('path').filter(item=>item.id===regionId(selected)).node()
  if(!region) return
  const bounds=region.getBBox(), {clientWidth:width,clientHeight:height}=svg.node()
  const scale=Math.min(24,0.56*width/bounds.width,0.56*height/bounds.height)
  const transform=zoomIdentity.translate(width/2,height/2+10).scale(Math.max(1,scale))
    .translate(-bounds.x-bounds.width/2,-bounds.y-bounds.height/2)
  svg.call(pan.transform,pan.constrain()(transform,pan.extent()(),pan.translateExtent()))
}
function row(item,owner,subtitle='',container=list){
  const button=document.createElement('button')
  const province=domestic()&&!owner
  const expanded=!owner && parent?.id===item.id
  const active=owner?visited(owner,item):province?visited('CHN',item):count(item.id)>0
  button.className='row'+(active?' active':'')
  button.classList.toggle('current',item.id===selected && !expanded)
  if(!owner){
    button.setAttribute('aria-expanded',Boolean(expanded))
    button.dataset[province?'province':'country']=item.id
  }
  if(owner) button.setAttribute('aria-pressed',active)
  const title=document.createElement('span'), detail=document.createElement('small'),mark=document.createElement('b')
  title.textContent=item.name
  if(owner) detail.textContent=subtitle
  else if(province) detail.textContent=`${count(item.id)} / ${catalog[item.id].length}`
  else{
    const places=worldRows[item.id]
    detail.textContent=`${places.filter(place=>visited(item.id,place)).length} / ${places.length}`
  }
  mark.textContent=owner?(active?'✓':''):'›'
  button.append(title,detail,mark)
  button.onclick=()=>expanded?navigate(root):choose(item,owner,true)
  container.append(button)
}
function provinceList(term,matches){
  for(const province of catalog.CHN){
    const expanded=parent?.id===province.id
    if(!expanded && (term || onlyVisited&&!visited('CHN',province))) continue
    const block=document.createElement('div')
    row(province,null,'',block)
    if(expanded){
      block.className='cities'
      const cities=catalog[province.id].filter(city=>matches(city)&&(!onlyVisited||lit(city)))
      for(const city of cities) row(city,province.id,'',block)
      if(!cities.length) block.append(term?'没有匹配的地点':'暂无点亮记录')
    }
    list.append(block)
  }
}
function worldList(term,matches){
  for(const group of continents){
    const countries=catalog.world.filter(country=>country.group===group&&worldRows[country.id].length)
    const total=countries.filter(country=>count(country.id)>0).length
    if(!countries.length || (onlyVisited&&!total)) continue
    const block=document.createElement('div')
    const expanded=term!=='' || group===openGroup
    if(expanded) for(const country of countries){
      if(onlyVisited&&!count(country.id)) continue
      const match=group.includes(term)||matches(country)
      const children=worldRows[country.id].filter(city=>(match||matches(city)||citySearch[city.id]?.includes(term))&&(!onlyVisited||visited(country.id,city)))
      if(!match&&!children.length) continue
      const region=document.createElement('div')
      region.className='country'
      row(country,null,'',region)
      if(parent?.id===country.id || !match){
        region.firstChild.setAttribute('aria-expanded','true')
        region.firstChild.onclick=()=>{
          search.value=''
          openGroup=group
          if(parent) navigate(root)
          else renderList()
        }
        for(const city of children) row(city,country.id,'',region)
      }
      block.append(region)
    }
    if(term&&!block.children.length) continue
    const heading=document.createElement('button')
    heading.className='row continent'
    heading.dataset.group=group
    heading.setAttribute('aria-expanded',expanded)
    heading.innerHTML=`<span>${group}</span><small>${total} / ${countries.length}</small><b>›</b>`
    heading.onclick=()=>{
      openGroup=expanded?null:group
      search.value=''
      if(parent) navigate(root)
      else renderList()
      list.querySelector(`[data-group="${group}"]`)?.scrollIntoView({block:expanded?'nearest':'start'})
    }
    block.prepend(heading)
    list.append(block)
  }
}
function renderList(){
  const offset=list.scrollTop
  list.replaceChildren()
  const term=search.value.trim().toLowerCase()
  const matches=item=>item.name.toLowerCase().includes(term)
  if(!domestic()) worldList(term,matches)
  else if(parent || !term){
    provinceList(term,matches)
  }else for(const item of catalog.CHN){
    if(onlyVisited&&!lit(item)) continue
    if(matches(item)) row(item,null)
    else if(!municipalities.has(item.id)){
      for(const child of catalog[item.id]){
        if(matches(child)&&(!onlyVisited||visited(item.id,child))) row(child,item.id,item.name)
      }
    }
  }
  if(!list.children.length) list.textContent=term?'没有匹配的地点':'暂无点亮记录'
  list.scrollTop=offset
}
function refresh(){
  const items=catalog[key()],total=items.filter(lit).length
  const unit=parent?(domestic()?'行政区':'地区'):(domestic()?'省级地区':'国家和地区')
  const sub=parent?'':`<i></i><strong>${items.reduce((sum,item)=>sum+count(item.id),0)}</strong>${domestic()?'行政区':'地区'}`
  get('stats').innerHTML=`<strong>${total}</strong> / ${items.length} ${unit}${sub}`
  get('filter').setAttribute('aria-pressed',onlyVisited)
  layer.selectAll('path:not(.outgoing)').classed('lit',lit).classed('current',item=>item.id===regionId(selected))
  layer.selectAll('.current').raise()
  updatePins()
  renderList()
  if(!get('profileView').hasAttribute('inert')) renderProfile()
}
const pan=zoom().scaleExtent([1,24]).on('zoom',event=>{
  layer.attr('transform',event.transform)
  positionPins(event.transform)
})
const constrain=pan.constrain()
pan.constrain((transform,viewport,bounds)=>transform.k===1?zoomIdentity:constrain(transform,viewport,bounds))
svg.call(pan).on('dblclick.zoom',null)
document.addEventListener('dblclick',event=>{
  if(!event.target.closest('input')) event.preventDefault()
})
const homeKey='atlas.home.v1'
let profileCities,pointTable,home,profileVersion=0
function loadPoints(){
  if(!pointTable) pointTable=fetch('/profile-points.json?v=26').then(response=>{
    if(!response.ok) throw Error()
    return response.json()
  }).catch(error=>{pointTable=null;throw error})
  return pointTable
}
const pins=svg.append('g').attr('pointer-events','none').attr('aria-hidden','true')
const pinToggle=get('pinToggle'),pinKey='atlas.pins.v1'
let showPins=true
try{showPins=localStorage.getItem(pinKey)!=='false'}catch{}
pinToggle.onclick=()=>{
  showPins=!showPins
  try{localStorage.setItem(pinKey,String(showPins))}catch{notify('图钉设置仅本次有效')}
  updatePins()
}
let pinProjection,pinVersion=0
function positionPins(transform){
  pins.attr('transform',transform)
  pins.selectAll('image').attr('transform',`scale(${Math.min(0.5,1/transform.k)})`)
}
async function updatePins(){
  const version=++pinVersion
  pinToggle.hidden=!domestic()
  pinToggle.setAttribute('aria-pressed',showPins)
  pinToggle.title=showPins?'隐藏图钉':'显示图钉'
  if(!showPins||!domestic()||!shapes.length||!pinProjection||!records.size){
    pins.selectAll('*').remove()
    return
  }
  const cities=visitedCities().filter(city=>city.china&&(!parent||city.code.startsWith(`${parent.id}/`)||regionId(city.id)===parent.id))
  let points
  try{points=await loadPoints()}catch{return}
  if(version!==pinVersion) return
  const markers=pins.selectAll('g').data(cities.filter(city=>points[city.id]),city=>city.id).join(enter=>{
    const marker=enter.append('g').attr('class','city-pin')
    marker.append('image').attr('href',pinImage).attr('x',-4).attr('y',-25.5).attr('width',20).attr('height',28)
    return marker
  })
  markers.attr('data-city',city=>city.name).attr('transform',city=>`translate(${pinProjection(points[city.id])})`)
  positionPins(svg.property('__zoom')||zoomIdentity)
}
function profileCatalog(){
  const cities=[]
  for(const province of catalog.CHN){
    if(municipalities.has(province.id)) continue
    for(const city of catalog[province.id]) cities.push({...city,area:province.name,code:token(province.id,city),china:true})
  }
  for(const country of catalog.world){
    for(const city of worldRows[country.id]) cities.push({...city,area:country.name,code:token(country.id,city),china:country.id==='CHN'})
  }
  return cities
}
function recordLine(label,value){
  const line=document.createElement('div')
  line.className='recordLine'
  const title=document.createElement('span'),result=document.createElement('strong')
  title.textContent=label
  result.textContent=value
  line.append(title,result)
  return line
}
function showHomeResults(){
  const term=get('homeQuery').value.trim().toLowerCase()
  const matches=profileCities.filter(city=>term?city.name.toLowerCase().includes(term)||citySearch[city.id]?.includes(term):records.has(city.code))
  const results=get('homeResults')
  results.replaceChildren()
  for(const city of matches.slice(0,80)){
    const button=document.createElement('button'),area=document.createElement('small')
    area.textContent=city.area
    button.append(city.name,area)
    button.onclick=()=>setHome(city)
    results.append(button)
  }
  if(!matches.length) results.textContent=term?'没有匹配的城市':'暂无已点亮的城市'
  results.scrollTop=0
}
function setHome(city){
  try{
    if(city) localStorage.setItem(homeKey,city.code)
    else localStorage.removeItem(homeKey)
  }catch{get('homeResults').textContent='保存失败，请检查浏览器存储权限';return}
  get('homePanel').close()
  renderProfile()
}
get('homeOpen').onclick=()=>{
  get('homeQuery').value=''
  get('homeClear').hidden=!home
  showHomeResults()
  get('homePanel').showModal()
}
get('homeQuery').oninput=showHomeResults
get('homeClear').onclick=()=>setHome(null)
get('homeClose').onclick=()=>get('homePanel').close()
const cardPanel=get('cardPanel')
let cardVersion=0
async function previewCard(cities,countries){
  const version=++cardVersion
  const scope=cardPanel.querySelector('input[name=scope]:checked').value
  const china=scope==='CHN'
  const theme=cardPanel.querySelector('input[name=theme]:checked').value
  const image=get('cardImage'),status=get('cardStatus'),saveLink=get('cardSave')
  image.hidden=saveLink.hidden=true
  status.textContent='正在生成…'
  try{
    const regions=await query(scope)
    if(version!==cardVersion||!cardPanel.open) return
    const marked=new Set((china?catalog.CHN.filter(item=>visited('CHN',item)):countries).map(item=>item.id))
    const metrics=china?
      [['省级地区',marked.size],['城市',cities.filter(city=>city.china).length],['点亮比例',`${Math.round(100*marked.size/catalog.CHN.length)}%`]]:
      [['国家和地区',marked.size],['城市',cities.length],['大洲',new Set(countries.map(item=>item.group)).size]]
    const points=china&&showPins?await loadPoints():null
    if(version!==cardVersion||!cardPanel.open) return
    const locations=points?cities.filter(city=>city.china).map(city=>points[city.id]).filter(Boolean):[]
    image.src=travelCard(scope,theme,regions,marked,metrics,locations)
    image.alt=metrics.map(([label,value])=>`${label} ${value}`).join('，')
    saveLink.href=image.src
    saveLink.download=china?'我的中国足迹.png':'我的世界足迹.png'
    status.textContent=''
    saveLink.hidden=image.hidden=false
  }catch{status.textContent='地图加载失败，请重新打开卡片。'}
}
get('cardClose').onclick=()=>cardPanel.close()
function visitedCities(){
  if(!profileCities) profileCities=profileCatalog()
  const seen=new Set()
  return profileCities.filter(city=>{
    if(!records.has(city.code)) return false
    const identity=city.china?city.name.replace(/市$/,''):city.code
    if(seen.has(identity)) return false
    seen.add(identity)
    return true
  })
}
async function renderProfile(){
  const version=++profileVersion
  const cities=visitedCities()
  const savedHome=canonicalCity(localStorage.getItem(homeKey))
  home=profileCities.find(city=>city.code===savedHome)
  get('homeLabel').textContent=home?`家乡 · ${home.name}`:'设置家乡'
  const countries=catalog.world.filter(country=>count(country.id)>0)
  cardPanel.onchange=()=>previewCard(cities,countries)
  get('cardOpen').onclick=()=>{
    cardPanel.querySelector(`input[value="${root}"]`).checked=true
    cardPanel.showModal()
    previewCard(cities,countries)
  }
  if(cardPanel.open) previewCard(cities,countries)
  const provinces=catalog.CHN.filter(item=>visited('CHN',item)).length
  get('countryTotal').textContent=countries.length
  get('worldPercent').textContent=`${+(100*countries.length/catalog.world.length).toFixed(1)}%`
  get('cityTotal').textContent=cities.length
  get('continentTotal').textContent=new Set(countries.map(country=>country.group)).size
  const progress=get('progressRows')
  progress.replaceChildren()
  function bar(name,done,total){
    if(!total) return
    const row=document.createElement('div')
    row.className='progressRow'
    row.innerHTML=`<span>${name}</span><i><b style="width:${100*done/total}%"></b></i><span>${done} / ${total}</span>`
    progress.append(row)
  }
  bar('中国',provinces,catalog.CHN.length)
  for(const group of continents) bar(group,countries.filter(country=>country.group===group).length,catalog.world.filter(country=>country.group===group).length)
  get('progressNote').textContent=`已点亮中国 ${+(100*provinces/catalog.CHN.length).toFixed(1)}% 的省级地区。世界按 ${catalog.world.length} 个国家和地区统计。`
  get('zoneTotal').textContent=cities.length?'…':'0'
  get('furthest').replaceChildren()
  get('pointNote').textContent=''
  get('extremes').textContent=cities.length?'正在计算…':'还没有点亮的城市'
  if(!cities.length) return
  try{
    const points=await loadPoints()
    if(version!==profileVersion) return
    const located=cities.filter(city=>points[city.id])
    if(!located.length) throw Error()
    const zones=new Set(located.map(city=>points[city.id][2]))
    const offsets=new Set(),now=new Date()
    for(const timeZone of zones){
      try{offsets.add(new Intl.DateTimeFormat('en-GB',{timeZone,hour:'2-digit',minute:'2-digit',day:'2-digit'}).format(now))}catch{}
    }
    get('zoneTotal').textContent=offsets.size||'—'
    get('extremes').replaceChildren()
    for(const [label,index,sign] of [['最北',1,1],['最南',1,-1],['最东',0,1],['最西',0,-1]]){
      const city=located.reduce((best,next)=>sign*points[next.id][index]>sign*points[best.id][index]?next:best)
      get('extremes').append(recordLine(label,city.name))
    }
    if(home&&points[home.id]){
      const distance=city=>geoDistance(points[city.id],points[home.id])*6371
      const far=located.reduce((best,next)=>distance(next)>distance(best)?next:best)
      get('furthest').append(recordLine('距家乡最远',`${far.name} · 约 ${Math.round(distance(far)).toLocaleString('zh-CN')} 公里`))
    }
    get('pointNote').textContent='方位和直线距离按城市或地区中心估算，时区按当前 UTC 时差统计。'
  }catch{
    get('zoneTotal').textContent='—'
    get('extremes').textContent='位置数据加载失败，请重新打开此页。'
  }
}
function switchView(view){
  document.body.classList.toggle('profile',view==='profile')
  for(const name of ['map','list','profile']){
    const active=name===view
    const panel=get(`${name}View`)
    panel.toggleAttribute('inert',!active)
    panel.setAttribute('aria-hidden',!active)
    get(`${name}Tab`).setAttribute('aria-pressed',active)
  }
  if(view==='profile') renderProfile()
}
get('profileTab').onclick=()=>switchView('profile')
get('mapTab').onclick=()=>switchView('map')
get('listTab').onclick=()=>switchView('list')
get('plus').onclick=()=>svg.call(pan.scaleBy,1.5)
get('minus').onclick=()=>svg.call(pan.scaleBy,1/1.5)
get('reset').onclick=()=>{
  preview=null
  selected=null
  showName(parent)
  refresh()
  svg.call(pan.transform,zoomIdentity)
}
function draw(){
  if(!shapes.length) return
  const {clientWidth:width,clientHeight:height}=svg.node()
  if(width<=24 || height<=24) return
  const projection=key()==='world'?geoNaturalEarth1():key()==='CHN'?geoConicConformal().parallels([25,47]).rotate([-105,0]):geoMercator()
  const viewport=[[10,12],[width-10,height-12]]
  const geometry={type:'GeometryCollection',geometries:shapes.map(item=>item.geometry)}
  projection.fitExtent(viewport,geometry)
  pinProjection=domestic()?projection:null
  const path=geoPath(projection)
  pan.extent(viewport).translateExtent(path.bounds(geometry))
  svg.call(pan.transform,zoomIdentity)
  layer.selectAll('path').data(shapes,item=>item.id).join('path').attr('d',item=>path(item.geometry)).attr('data-name',item=>item.name).classed('lit',lit)
    .classed('current',item=>item.id===regionId(selected))
    .on('click',(_,item)=>pickMap(item))
  layer.selectAll('.current').raise()
  updatePins()
}
async function navigate(mode,item=null){
  const version=++request
  const atlas=svg.node()
  atlas.getAnimations?.().forEach(animation=>animation.cancel())
  const animate=shapes.length>0 && !get('mapView').hasAttribute('inert') && !reducedMotion.matches && Boolean(atlas.animate)
  const entering=Boolean(item)
  const exit=animate?atlas.animate([{opacity:1,transform:'scale(1)'},{opacity:0,transform:`scale(${entering?1.12:0.9})`}],{duration:170,easing:'ease-in',fill:'forwards'}):null
  preview=null
  const previous=parent
  const target=item||previous
  const current=mode===root && !domestic() && target && !get('listView').hasAttribute('inert') && list.querySelector(`[data-country="${target.id}"]`)
  const before=current && current.getBoundingClientRect().top-list.getBoundingClientRect().top
  if(mode!==root) openGroup=null
  else if(item?.group) openGroup=item.group
  parent=item
  root=mode
  shapes=[]
  layer.selectAll('path').on('click',null).classed('outgoing',true)
  selected=null
  showName(item)
  onlyVisited=false
  search.value=''
  list.scrollTop=0
  get('china').setAttribute('aria-pressed',domestic())
  get('world').setAttribute('aria-pressed',!domestic())
  get('back').hidden=!parent || !domestic()
  get('mapBack').hidden=!parent
  document.querySelector('h2').textContent=domestic()?'省市列表':'国家和地区'
  search.placeholder=domestic()?'搜索省份、城市':'搜索大洲、国家、城市'
  refresh()
  if(domestic() && (item || previous && !previous.group)){
    list.querySelector(item?'.cities':`[data-province="${previous.id}"]`)?.scrollIntoView({block:'start'})
  }else if(!domestic() && openGroup){
    const country=target?.group===openGroup && list.querySelector(`[data-country="${target.id}"]`)
    if(current && country){
      const offset=Math.max(48,Math.min(before,list.clientHeight-country.offsetHeight-(item?45:0)))
      list.scrollTop+=country.parentElement.getBoundingClientRect().top-list.getBoundingClientRect().top-offset
    }else (country||list.querySelector(`[data-group="${openGroup}"]`))?.scrollIntoView({block:'start'})
  }
  try{
    const [data]=await Promise.all([query(key()),exit?.finished])
    if(version!==request) return
    layer.selectAll('*').remove()
    shapes=data
    draw()
    if(selected && !preview) focusRegion()
    if(animate) atlas.animate([{opacity:0,transform:`scale(${entering?0.88:1.1})`},{opacity:1,transform:'scale(1)'}],{duration:280,easing:'ease-out'})
  }catch{
    if(version===request){
      layer.selectAll('*').remove()
      notify('地图加载失败，仍可使用列表')
    }
  }finally{exit?.cancel()}
}
async function start(){
  try{catalog=await query('catalog')}
  catch{
    get('startupText').textContent='地区列表加载失败，请检查网络'
    return
  }
  for(const country of catalog.world){
    worldRows[country.id]=cityOrder[country.id].filter(id=>{
      if(id==='EGY-5494:360502') return false
      if(id.includes(':')||country.id==='JPN') return true
      return !/国家公园|群岛|冰原|环礁|浅滩|中立区|海军基地|岛$|缓冲区|埃斯佩兰萨站/.test(cityLabels[id])
    }).map(id=>{
      const city={id,name:cityLabels[id],cityRow:true}
      if(id.includes(':')){
        const region=regionId(id)
        if(!additionalCities[region]) additionalCities[region]=[]
        additionalCities[region].push(city)
      }
      return city
    })
  }
  for(const province of catalog.CHN){
    if(municipalities.has(province.id)) catalog[province.id]=[province]
  }
  try{
    const saved=JSON.parse(localStorage.getItem(storage)||'[]')
    if(!Array.isArray(saved)) throw Error()
    records=readRecords(saved)
    if(saved.some(code=>retired.has(code))){
      try{localStorage.setItem(storage,JSON.stringify([...records]))}
      catch{notify('旧景点已隐藏，本机存储未更新')}
    }
  }catch{
    get('startupText').textContent='无法读取足迹，请检查浏览器存储权限。请勿清除网站数据。'
    return
  }
  setupBackup()
  get('china').onclick=()=>navigate('CHN')
  get('world').onclick=()=>navigate('world')
  get('back').onclick=get('mapBack').onclick=()=>navigate(root)
  get('filter').onclick=()=>{onlyVisited=!onlyVisited;refresh()}
  search.oninput=()=>{list.scrollTop=0;renderList()}
  window.onstorage=event=>{
    if(event.key===storage){records=readRecords(JSON.parse(event.newValue||'[]'));refresh()}
    if(event.key===pinKey){
      showPins=event.newValue!=='false'
      updatePins()
      if(cardPanel.open) cardPanel.onchange()
    }
  }
  if(window.ResizeObserver) new ResizeObserver(draw).observe(svg.node())
  else window.addEventListener('resize',draw)
  navigate('CHN')
  get('startup').hidden=true
}
function setupOffline(){
  const status=get('offlineStatus')
  if(!('serviceWorker' in navigator)){
    status.textContent='当前浏览器不支持离线缓存'
    return
  }
  const service=navigator.serviceWorker
  const prepare=()=>{
    if(!service.controller) return
    status.textContent='正在准备离线地图…'
    service.controller.postMessage('prepare-maps')
  }
  service.addEventListener('message',event=>{
    if(event.source!==service.controller) return
    if(event.data==='maps-ready') status.textContent='离线就绪 · 全部地图已缓存'
    if(event.data==='maps-incomplete') status.textContent='部分地图未缓存，联网后将重试'
  })
  service.addEventListener('controllerchange',prepare)
  async function register(){
    try{
      await service.register('/sw.js',{updateViaCache:'none'})
      await service.ready
      prepare()
    }catch{
      status.textContent='离线缓存暂不可用，联网后将重试'
    }
  }
  window.addEventListener('online',register)
  register()
}
start().catch(()=>{get('startupText').textContent='启动失败，请重试或更换浏览器'})
window.addEventListener('load',setupOffline)