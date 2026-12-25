import {readFileSync,writeFileSync} from 'node:fs'
import {geoBounds,geoContains,geoCircle} from 'd3'
import assert from 'node:assert/strict'
import {Converter} from 'opencc-js'

const simplify=Converter({from:'tw',to:'cn'})

const load=key=>JSON.parse(readFileSync(`public/maps/${key}.json`))
const catalog=load('catalog')
const countries=new Map(readFileSync('references/countryInfo.txt','utf8').split('\n').filter(line=>line&&!line.startsWith('#')).map(line=>line.split('\t').slice(0,2)))
const places=new Map(catalog.world.map(item=>[item.id,[]]))
const capitals=new Map(JSON.parse(readFileSync('references/capitals.json')).map(item=>[item.cca3,item.capital]))
const major=new Map()
for(const line of readFileSync('references/major/cities15000.txt','utf8').split('\n')){
  const [id,local,ascii,aliases,lat,lon,,kind,iso,,,,,,population]=line.split('\t')
  const code=({SS:'SDS',XK:'KOS',AX:'ALD',PS:'PSX',EH:'SAH'})[iso]||countries.get(iso)
  if(!places.has(code)||kind==='PPLX') continue
  if(!major.has(code)) major.set(code,[])
  major.get(code).push({id,local,ascii,aliases,kind,point:[+lon,+lat],capital:kind==='PPLC',population:+population})
}
const chinese=name=>name && /^[\p{Script=Han}·]+$/u.test(name) && !/[省縣县区區郡邦]$/u.test(name)
const egyptTowns={
  '352736':['马萨阿拉姆','EGY-1556'],'6692512':['艾尔古纳','EGY-1556'],
  '358245':['达哈卜','EGY-1557'],'347702':['塔巴','EGY-1557'],'350893':['努韦巴','EGY-1557'],
  '362041':['阿布辛贝','EGY-1548'],'347863':['西瓦','EGY-1540'],'361612':['阿拉曼','EGY-1540'],
  '7799991':['新开罗','EGY-1533'],'353219':['十月六日城','EGY-1544']
}
for(const line of readFileSync('references/cities500/cities500.txt','utf8').split('\n')){
  const [id,local,ascii,aliases,lat,lon,,kind,iso,,,,,,population]=line.split('\t')
  const bucket=places.get(({SS:'SDS',XK:'KOS',AX:'ALD'})[iso]||countries.get(iso))
  if(!bucket || !['PPL','PPLA','PPLA2','PPLA3','PPLA4','PPLC','PPLG'].includes(kind)) continue
  const translated=aliases.split(',').find(chinese)
  if(iso==='EG'&&egyptTowns[id]&&!major.get('EGY').some(city=>city.id===id)){
    major.get('EGY').push({id,local,ascii,aliases,kind,point:[+lon,+lat],capital:false,population:+population})
  }
  bucket.push({id,point:[+lon,+lat],name:translated||ascii||local,score:kind==='PPLC'?1e10:+population,translated:Boolean(translated)})
}
const naturalNames=new Map()
for(const {properties,geometry} of JSON.parse(readFileSync('references/places.json')).features){
  const bucket=places.get(properties.ADM0_A3)
  if(!bucket) continue
  const translated=chinese(properties.NAME_ZH)
  const id=properties.GEONAMESID>0?String(properties.GEONAMESID):undefined
  if(id) naturalNames.set(id,[properties.NAME_EN,properties.NAME,translated?simplify(properties.NAME_ZH):null,properties.NAME_ZHT].filter(Boolean))
  bucket.push({id,point:geometry.coordinates,name:translated?properties.NAME_ZH:properties.NAME,score:properties.POP_MAX,translated})
}
const labels={
  'KOR-2507':'釜山','KOR-2510':'济州','KOR-2495':'仁川','KOR-2498':'水原','KOR-2503':'大田',
  'NZL-3398':'奥克兰','ZAF-1189':'开普敦','MYS-1139':'乔治市（槟城）','IDN-1233':'泗水','IDN-1223':'万隆',
  'DEU-1574':'法兰克福','VNM-479':'芽庄',
  'BDI-5588':'穆瓦洛','ITA-5461':'威尼斯','RUS-2337':'圣彼得堡',
  '110000':'北京','120000':'天津','130000':'石家庄','140000':'太原','150000':'呼和浩特','210000':'沈阳','220000':'长春','230000':'哈尔滨',
  '310000':'上海','320000':'南京','330000':'杭州','340000':'合肥','350000':'福州','360000':'南昌','370000':'济南','410000':'郑州',
  '420000':'武汉','430000':'长沙','440000':'广州','450000':'南宁','460000':'海口','500000':'重庆','510000':'成都','520000':'贵阳',
  '530000':'昆明','540000':'拉萨','610000':'西安','620000':'兰州','630000':'西宁','640000':'银川','650000':'乌鲁木齐','710000':'台北','810000':'香港','820000':'澳门',
  'KAZ-3207':'科纳耶夫','KAZ-4829':'阿拉木图','KAZ-4830':'阿斯塔纳','KAZ-3203':'卡拉干达',
  'USA-3559':'纽约','USA-3556':'华盛顿','JPN-3502':'那霸','JPN-1858':'埼玉','THA-377':'普吉',
  'IDN-1227':'雅加达','ARE-350':'迪拜','ITA-5422':'罗马','KOR-5129':'世宗','SGP-4874':'榜鹅',
  'BOL-1938':'科维哈','MNG-3330':'乔伊尔','KOS-5907':'格尼拉内','KOS-5894':'米特罗维察',
  'CHE-171':'沙夫豪森','BDI-3364':'布琼布拉','BIH-2891':'戈拉日代','GAB-2624':'让蒂尔港',
  'PNG-1240':'马当','PHL-2543':'巴斯科','SLB-1261':'蒂戈阿','SLB-1934':'拉塔','SLB-1260':'奥基',
  'SLB-1262':'图拉吉','SLB-3507':'吉佐','SLB-1264':'布阿拉','SLB-3508':'塔罗',
  'FSM-4941':'帕利基尔','FSM-4942':'韦诺','FSM-4943':'科洛尼亚','VUT-562':'伊桑格尔','VUT-564':'萨拉塔马塔','VUT-560':'索拉',
  'PLW-5249':'科罗尔','PLW-5256':'埃米约尔','PLW-5244':'蒙加米','PLW-5245':'艾拉伊',
  'PLW-5252':'蒙格邦','PLW-5253':'乌尔德芒','PLW-5247':'哈托博海伊',
  'LBN-3025':'巴卜达','LVA-5796':'鲁伊耶纳','LVA-5799':'劳纳','LVA-5787':'新皮耶巴尔加','LVA-5790':'卢巴纳',
  'LVA-1066':'马尔塔','LVA-1085':'扎萨','ARE-344':'中立区（1）','ARE-347':'中立区（2）',
  'AZE-1735':'利曼','AZE-1694':'哈吉加布尔','AZE-1688':'阿兰','HUN-3172':'森特什','HUN-3163':'埃斯泰尔戈姆','HUN-3164':'瓦茨',
  'GBR-2758':'赖德','GBR-2033':'蒂斯河畔斯托克顿','SVN-939':'克尔什科周边','SMR-4883':'博尔戈·马吉欧雷',
  'UGA-5613':'布兰布利','AIA-5124':'法灵顿','BMU-5139':'彭布罗克','MLT-5950':'麦基基',
  'MYS-4833':'维多利亚','IND-2443':'卡瓦拉蒂','FRA-4602':'马穆楚'
}
const missing=[]
const representatives={}
for(const [code,bucket] of places){
  const used=new Set(catalog[code].map(item=>labels[item.id]).filter(Boolean))
  bucket.sort((first,second)=>second.score-first.score)
  for(const {id,name,geometry} of load(code)){
    if(labels[id]) continue
    const [[west,south],[east,north]]=geoBounds(geometry)
    const inside=city=>{
      const [lon,lat]=city.point
      if(lat<south||lat>north||(west<=east?lon<west||lon>east:lon<west&&lon>east)) return false
      return geoContains(geometry,city.point)
    }
    const best=bucket.find(city=>!used.has(city.name)&&inside(city))
    if(!best){
      missing.push([code,id,name])
      labels[id]=simplify(name)
      used.add(labels[id])
      continue
    }
    const translation=!best.translated && bucket.find(city=>city.translated&&Math.abs(city.point[0]-best.point[0])<0.04&&Math.abs(city.point[1]-best.point[1])<0.04&&inside(city)&&!used.has(city.name))
    labels[id]=simplify(translation?translation.name:best.name)
    if(best.id) representatives[id]=best.id
    used.add(labels[id])
  }
}
assert.equal(catalog.KAZ.filter(item=>labels[item.id]==='阿拉木图').length,1)
for(const {id} of catalog.world){
  const names=catalog[id].map(item=>labels[item.id])
  assert(names.every(Boolean),id)
  assert.equal(new Set(names).size,names.length,id+': '+names.filter((name,index)=>names.indexOf(name)!==index))
}
const capitalRegions={
  ISR:['ISR-3058','耶路撒冷'],PSX:['WEB+00?','东耶路撒冷'],SUR:['SUR-72','帕拉马里博'],URY:['URY-21','蒙得维的亚'],
  ARE:['ARE-349','阿布扎比'],DNK:['DNK-3419','哥本哈根'],LBY:['LBY-2978','的黎波里'],GBR:['GBR-2080','伦敦'],
  SLE:['SLE-761','弗里敦'],LBR:['LBR-788','蒙罗维亚'],DJI:['DJI-1567','吉布提'],SEN:['SEN-759','达喀尔'],
  SMR:['SMR-4884','圣马力诺'],KWT:['KWT-1663','科威特城'],MOZ:['MOZ-5854','马普托'],GMB:['GMB-2153','班珠尔'],
  GRL:['GRL-2739','努克'],ISL:['ISL-5131','雷克雅未克'],MHL:['MHL-4969','马朱罗'],GRD:['GRD-5072','圣乔治'],
  VCT:['VCT-5067','金斯敦'],BRB:['BRB-1996','布里奇敦'],MSR:['MSR-5087','普利茅斯'],ATG:['ATG-5098','圣约翰'],
  AIA:['AIA-5126','瓦利'],BMU:['BMU-5137','哈密尔顿'],COM:['COM-4935','莫罗尼'],STP:['STP-4861','圣多美'],
  CPV:['CPV-5053','普拉亚'],TON:['TON-4945','努库阿洛法'],NRU:['NRU-4983','亚伦'],FSM:['FSM-4941','帕利基尔'],BHR:['BHR-4929','麦纳麦'],
  RUS:['RUS-2365','莫斯科'],USA:['USA-3556','华盛顿'],CAN:['CAN-682','渥太华'],KAZ:['KAZ-4830','阿斯塔纳'],CHN:['110000','北京'],
  LKA:['LKA-2470','斯里贾亚瓦德纳普拉科特'],AUS:['AUS-2653','堪培拉'],NZL:['NZL-5469','惠灵顿']
}
const capitalNames={SDS:'朱巴',PRK:'平壤',MAR:'拉巴特',COD:'金沙萨',SXM:'菲利普斯堡',BEN:'波多诺伏',GTM:'危地马拉城',BDI:'基特加',RWA:'基加利',MMR:'内比都',BIH:'萨拉热窝',LSO:'马塞卢',SPM:'圣皮埃尔',PCN:'亚当斯敦',BLM:'古斯塔维亚',JAM:'金斯敦',JEY:'圣赫利尔',PLW:'恩吉鲁穆德',CYN:'北尼科西亚',KIR:'南塔拉瓦',CYM:'乔治敦',GGY:'圣彼得港',IMN:'道格拉斯',TUV:'富纳富提',SAH:'阿尤恩'}
const priority={RUS:['圣彼得堡','新西伯利亚','叶卡捷琳堡','喀山'],USA:['纽约','洛杉矶','芝加哥','旧金山','拉斯维加斯','西雅图'],KAZ:['阿拉木图'],JPN:['大阪','京都','横滨','札幌','福冈'],ARE:['迪拜'],CAN:['多伦多','温哥华','蒙特利尔'],AUS:['悉尼','墨尔本'],TUR:['伊斯坦布尔'],THA:['清迈','普吉'],GBR:['曼彻斯特','爱丁堡'],ITA:['米兰','威尼斯','佛罗伦萨'],ESP:['巴塞罗那'],LKA:['科伦坡']}
Object.assign(priority,{
  KOR:['釜山','济州','仁川','大邱'],NZL:['奥克兰','克赖斯特彻奇'],ZAF:['开普敦','布隆方丹','约翰内斯堡','德班'],
  MYS:['乔治市（槟城）','亚庇','马六甲','新山','古晋'],IDN:['泗水','万隆','登巴萨'],THA:['清迈','普吉','芭提雅','清莱'],
  DEU:['慕尼黑','法兰克福','汉堡'],VNM:['胡志明市','岘港','芽庄'],CHE:['苏黎世','日内瓦'],NLD:['鹿特丹','海牙'],MAR:['卡萨布兰卡','马拉喀什']
})
const extra={
  'GBR-5668':{'2644210':'利物浦'},'CAN-633':{'6174041':'维多利亚'},
  'ZAF-1208':{'993800':'约翰内斯堡'},'THA-430':{'1614295':'芭提雅'},'NLD-3485':{'2747891':'鹿特丹'},
  'AUS-2657':{'2165087':'黄金海岸'},'USA-3542':{'4167147':'奥兰多'},
  'CAN-682':{'6167865':'多伦多'},'USA-3521':{'5391959':'旧金山','5391811':'圣迭戈','5392171':'圣何塞'},
  'LKA-2470':{'1248991':'科伦坡'},'USA-3559':{'5110629':'水牛城'},'CAN-683':{'6325494':'魁北克城'},
  'ARE-349':{'292913':'艾因'},'RUS-2364':{'496638':'谢尔吉耶夫镇'},
  'USA-3536':{'4699066':'休斯敦','4671654':'奥斯汀','4726206':'圣安东尼奥'}
}
const destinations=JSON.parse(readFileSync('destinations.json','utf8'))
const cityNames={'DEU-1572:2886242':'科隆','USA-3558:5101798':'纽瓦克','AUS-2660':'霍巴特','ESP-5849':'瓦伦西亚','IDN-1796':'巴淡','HND-641':'罗阿坦'}
const aliases={
  '卢克索':'乐蜀 樂蜀 Luxor','塞得港':'塞德港 Port Said','西瓦':'Siwa Siwah','阿拉曼':'阿莱曼 El Alamein','努韦巴':'Nuweiba',
  '赫尔格达':'洪加达 洪加達 胡尔加达 赫嘎达 赫爾格達 Hurghada Hurgada Al Ghardaqah','沙姆沙伊赫':'沙姆谢赫 Sharm el Sheikh Sharm el-Sheikh','达哈卜':'达哈布 Dahab','艾尔古纳':'埃尔古纳 El Gouna','马萨阿拉姆':'马尔萨阿拉姆 Marsa Alam',
  '科隆':'Cologne Köln Koeln','纽瓦克':'纽华克 Newark','霍巴特':'荷巴特 Hobart','瓦伦西亚':'巴伦西亚 Valencia','卧龙岗':'伍伦贡 Wollongong','哈密尔顿':'汉密尔顿 Hamilton',
  '普吉':'Phuket','芭提雅':'芭堤雅 Pattaya','东京':'Tokyo','大阪':'Osaka','京都':'Kyoto','曼谷':'Bangkok','罗马':'Rome Roma','米兰':'Milan','莫斯科':'Moscow','圣彼得堡':'Saint Petersburg'
}
const searchNames={}
const order={}
const audit=[]
const added=new Map(),unmatched=[]
const retired=new Set(JSON.parse(readFileSync('retired-places.json','utf8')))
const normalize=name=>name.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[\s.'’·-]/g,'').replace(/市$/,'')
function addAliases(key,values){
  const terms=new Set([searchNames[key],...values].filter(Boolean).map(value=>value.toLowerCase()))
  terms.delete(labels[key].toLowerCase())
  if(terms.size) searchNames[key]=[...terms].join(' ')
}
for(const {id:code} of catalog.world){
  const regions=load(code)
  const cities=major.get(code)||[]
  cities.sort((first,second)=>Number(second.capital)-Number(first.capital)||second.population-first.population)
  const ranked=new Set(capitalRegions[code]?[capitalRegions[code][0]]:[])
  for(const city of cities){
    const region=regions.find(item=>geoContains(item.geometry,city.point))
    city.region=region?.id
    if(region) ranked.add(region.id)
  }
  order[code]=[...new Set([...ranked,...regions.map(item=>item.id)])]
  const first=order[code][0]
  labels[first]=capitalRegions[code]?.[1]||capitalNames[code]||labels[first]
  const names=new Map()
  for(const id of order[code]){
    labels[id]=({'横浜':'横滨','伊斯坦堡':'伊斯坦布尔','布里司班':'布里斯班','卡加利':'卡尔加里','阿德来得':'阿德莱德','波隆那':'博洛尼亚'})[labels[id]]||labels[id]
    if(cityNames[id]) labels[id]=cityNames[id]
    names.set(labels[id],id)
    for(const [cityId,name] of Object.entries(extra[id]||{})){
      assert(cities.some(city=>city.id===cityId),`${code}: ${name}`)
      const key=`${id}:${cityId}`
      labels[key]=name
      names.set(name,key)
    }
  }
  const source=destinations[code]
  const ids=new Set(names.values())
  for(const [key,original] of Object.entries(source.places)){
    const name=cityNames[key]||original
    assert(ids.has(key.split(':')[0]),key)
    assert(!names.has(name)||names.get(name)===key,`${code}: ${name}`)
    labels[key]=name
    names.set(name,key)
    ids.add(key)
  }
  const english=new Map(cities.map(city=>[city.id,city.ascii]))
  if(code==='EGY'){
    for(const [key,name] of Object.entries({'EGY-1556':'赫尔格达','EGY-1534':'舒卜拉海迈','EGY-1530':'大迈哈莱'})){
      names.delete(labels[key])
      searchNames[key]=labels[key].toLowerCase()
      labels[key]=name
      names.set(name,key)
    }
    representatives['EGY-1538']='358619'
    representatives['EGY-1556']='361291'
  }
  for(const [name,id] of names){
    const alternate=aliases[name]||english.get(id.split(':')[1])
    if(alternate) addAliases(id,[alternate])
  }
  const indexed=new Map(),known=new Map()
  for(const [name,key] of names){
    const cityId=key.split(':')[1]||representatives[key]
    if(cityId) indexed.set(cityId,key)
    known.set(normalize(name),key)
  }
  for(const city of cities){
    if(code==='CHN'||!/^PPL(?:A[2-5]?|C|G)?$/.test(city.kind)) continue
    const natural=naturalNames.get(city.id)||[]
    const translations=[...natural,...city.aliases.split(',')].filter(chinese)
    const simplified=translations.map(name=>simplify(name))
    const terms=[city.ascii,city.local,...natural,...simplified,...translations]
    const existing=indexed.get(city.id)||terms.map(term=>known.get(normalize(term))).find(Boolean)
    if(existing){
      if(indexed.has(city.id)||existing.split(':')[0]===city.region||!city.region) addAliases(existing,terms)
      continue
    }
    const custom=egyptTowns[city.id]
    if(!custom&&!city.capital&&city.kind!=='PPLA'&&city.population<100000&&(!simplified.length||city.population<30000)) continue
    if(custom) city.region=custom[1]
    if(!city.region){
      const samples=geoCircle().center(city.point).radius(.027).precision(30)().coordinates[0]
      const nearby=regions.filter(item=>samples.some(point=>geoContains(item.geometry,point)))
      if(nearby.length!==1){unmatched.push([code,city.ascii]);continue}
      city.region=nearby[0].id
    }
    const key=`${city.region}:${city.id}`
    if(retired.has(`${code}/${key}`)) continue
    const name=custom?.[0]||simplified[0]||city.ascii
    names.set(name,key)
    known.set(normalize(name),key)
    labels[key]=name
    addAliases(key,[...terms,aliases[name]])
    added.set(code,(added.get(code)||0)+1)
  }
  const preferred=(code==='EGY'?['亚历山大港','吉萨','赫尔格达','卢克索','阿斯旺','沙姆沙伊赫','达哈卜','马萨阿拉姆','艾尔古纳','西瓦','阿布辛贝','阿拉曼','塔巴','努韦巴']:priority[code]||[]).map(name=>names.get(name)).filter(Boolean)
  assert(source.featured.every(id=>ids.has(id)),code)
  order[code]=[...new Set([first,...(code==='EGY'?preferred:[]),...source.featured,...preferred,...names.values()])]
  assert(regions.every(item=>order[code].includes(item.id)),code)
  assert.equal(new Set(order[code].map(id=>labels[id])).size,order[code].length,code+': '+labels[first])
  const expected=capitals.get(({SDS:'SSD',KOS:'UNK',PSX:'PSE',ALD:'ALA',SAH:'ESH'})[code]||code)
  audit.push([code,expected?.join('/'),cities.find(city=>city.capital)?.ascii,labels[order[code][0]]])
}
console.log('Added',added.size,[...added.values()].reduce((sum,num)=>sum+num,0),'outside boundaries',unmatched.length,unmatched.slice(0,15))
assert.equal(labels['EGY-1556'],'赫尔格达')
assert(Object.keys(egyptTowns).every(id=>labels[`${egyptTowns[id][1]}:${id}`]===egyptTowns[id][0]))
assert(searchNames['EGY-1556'].includes('hurghada'))
for(const token of retired){
  const [code,id]=token.split('/')
  assert(!order[code].includes(id),token)
}
for(const name of Object.keys(aliases)) assert(Object.values(labels).includes(name),name)
writeFileSync('city-search.json',JSON.stringify(searchNames))
console.log(audit.filter(([,expected])=>expected).length,'capital entries')
assert.deepEqual(order.RUS.slice(0,2).map(id=>labels[id]),['莫斯科','圣彼得堡'])
console.log(order.RUS.slice(0,8).map(id=>labels[id]))
writeFileSync('references/capital-audit.json',JSON.stringify(audit))
writeFileSync('city-order.json',JSON.stringify(order))
writeFileSync('references/unmatched.json',JSON.stringify(missing))
writeFileSync('city-labels.json',JSON.stringify(labels))
console.log('Labels',Object.keys(labels).length,'fallbacks',missing.length)
console.log(catalog.KAZ.map(item=>labels[item.id]))