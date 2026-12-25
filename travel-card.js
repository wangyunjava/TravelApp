import {geoConicConformal,geoNaturalEarth1,geoPath} from 'd3'

const palettes={
  forest:['#103f38','#f7f4df','#acd8c8','#32675e','#ffbc62','#174b42'],
  paper:['#fff9ea','#173d3d','#506d68','#c6d8d0','#c34e32','#f3ead5']
}

const pin=document.createElement('canvas')
pin.width=160
pin.height=224
const brush=pin.getContext('2d')
brush.scale(4,4)
brush.translate(8,51)
function oval(left,top,width,height,color){
  brush.beginPath()
  brush.ellipse(left,top,width,height,0,0,2*Math.PI)
  brush.fillStyle=color
  brush.fill()
}
oval(4,1,7,2,'#69382040')
brush.rotate(.36)
brush.fillStyle='#363b46'
brush.fill(new Path2D('M0 0L-2 -33H2Z'))
brush.fillStyle='#e5eef1'
brush.fill(new Path2D('M0 -3L-1 -32H.4Z'))
brush.fillStyle='#a41324'
brush.fill(new Path2D('M-10 -42H10L8 -30L15 -22Q0 -16 -15 -22L-8 -30Z'))
brush.fillStyle='#ff5448'
brush.fill(new Path2D('M-7 -41L-3 -40L-3 -30L-8 -22L-12 -23L-6 -30Z'))
oval(0,-43,13,5,'#bd1829')
oval(0,-45,13,4,'#ff4b40')
oval(-3,-46,7,1,'#ffb3a2')
export const pinImage=pin.toDataURL()

export function travelCard(scope,theme,regions,marked,metrics,locations){
  const china=scope==='CHN'
  const canvas=document.createElement('canvas')
  canvas.width=1080
  canvas.height=1350
  const context=canvas.getContext('2d')
  const [base,ink,muted,land,accent,tint]=palettes[theme]
  const background=context.createLinearGradient(0,0,1080,1350)
  background.addColorStop(0,base)
  background.addColorStop(1,tint)
  context.fillStyle=background
  context.fillRect(0,0,1080,1350)
  function text(value,left,top,size,color,align='left',font='600'){
    context.fillStyle=color
    context.textAlign=align
    context.font=`${font} ${size}px Georgia, "Songti SC", SimSun, serif`
    context.fillText(value,left,top)
  }
  function rule(top){
    context.fillStyle=muted
    context.fillRect(72,top,936,2)
  }
  context.strokeStyle=muted
  context.lineWidth=2
  context.strokeRect(34,34,1012,1282)
  text('足迹   /   TRAVEL ATLAS',72,110,27,muted)
  const today=new Date()
  const date=[today.getFullYear(),today.getMonth()+1,today.getDate()].map(part=>String(part).padStart(2,'0')).join('.')
  text(date,1008,110,28,muted,'right')
  rule(144)
  text(china?'我的中国足迹':'我的世界足迹',72,262,82,ink)
  text(china?'CHINA   /   PROVINCES':'WORLD   /   COUNTRIES & REGIONS',76,321,24,muted)
  context.save()
  context.translate(942,247)
  context.strokeStyle=accent
  context.beginPath()
  context.arc(0,0,49,0,Math.PI*2)
  context.stroke()
  for(let index=0;index<8;index++){
    context.beginPath()
    context.moveTo(-9,0)
    context.lineTo(0,index%2?-35:-70)
    context.lineTo(9,0)
    context.fillStyle=index%2?muted:accent
    context.fill()
    context.rotate(Math.PI/4)
  }
  context.restore()
  context.fillStyle=muted
  context.globalAlpha=0.32
  for(let left=72;left<=1008;left+=26){
    for(let top=374;top<=998;top+=26) context.fillRect(left,top,3,3)
  }
  context.globalAlpha=1
  const projection=china?geoConicConformal().parallels([25,47]).rotate([-105,0]):geoNaturalEarth1()
  projection.fitExtent([[66,366],[1014,1006]],{type:'GeometryCollection',geometries:regions.map(region=>region.geometry)})
  const path=geoPath(projection,context)
  context.strokeStyle=base
  context.lineWidth=china?2:1.2
  context.lineJoin='round'
  for(const region of regions){
    context.beginPath()
    path(region.geometry)
    context.fillStyle=marked.has(region.id)?accent:land
    context.fill()
    context.stroke()
  }
  for(const region of regions){
    if(!marked.has(region.id)||path.area(region.geometry)>35) continue
    const [left,top]=path.centroid(region.geometry)
    context.beginPath()
    context.arc(left,top,5,0,2*Math.PI)
    context.fillStyle=accent
    context.fill()
  }
  if(china){
    for(const location of locations){
      const [left,top]=projection(location)
      context.drawImage(pin,left-6,top-38.25,30,42)
    }
  }
  rule(1052)
  metrics.forEach(([label,value],index)=>{
    const center=228+index*312
    text(value,center,1182,78,accent,'center')
    text(label,center,1247,31,ink,'center')
  })
  return canvas.toDataURL('image/png')
}