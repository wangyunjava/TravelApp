import {build} from 'esbuild'
import {chromium} from 'playwright'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

function render(world){
  const texture=document.createElement('canvas')
  texture.width=2048
  texture.height=1024
  const paint=texture.getContext('2d')
  paint.fillStyle='#158eda'
  paint.fillRect(0,0,2048,1024)
  const path=geoPath(geoEquirectangular().scale(1024/Math.PI).translate([1024,512]),paint)
  paint.beginPath()
  for(const region of world) path(region.geometry)
  paint.fillStyle='#87db70'
  paint.fill()
  paint.beginPath()
  path(geoGraticule().step([30,30])())
  paint.strokeStyle='#ffffff50'
  paint.lineWidth=3
  paint.stroke()
  const map=new THREE.CanvasTexture(texture)
  map.colorSpace=THREE.SRGBColorSpace
  const scene=new THREE.Scene()
  const camera=new THREE.OrthographicCamera(-1.5,1.5,1.5,-1.5,0.1,20)
  camera.position.set(0,1.4,8)
  camera.lookAt(0,0,0)
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
  renderer.setSize(1024,1024)
  const gold=new THREE.MeshStandardMaterial({color:0xffb047,metalness:0.36,roughness:0.29})
  const bronze=new THREE.MeshStandardMaterial({color:0x994724,metalness:0.28,roughness:0.34})
  function mesh(geometry,material,level,group=scene){
    const part=new THREE.Mesh(geometry,material)
    part.position.y=level
    group.add(part)
    return part
  }
  const axis=new THREE.Group()
  scene.add(axis)
  axis.position.y=0.21
  axis.rotation.z=-0.36
  const sphere=mesh(new THREE.SphereGeometry(0.88,128,96),new THREE.MeshStandardMaterial({map,roughness:0.31}),0,axis)
  sphere.rotation.y=-Math.PI*0.86
  mesh(new THREE.CylinderGeometry(0.06,0.06,2.22,32),gold,0,axis)
  mesh(new THREE.TorusGeometry(1.008,0.055,24,128,Math.PI-axis.rotation.z),gold,0,axis).rotation.z=Math.PI/2
  mesh(new THREE.CylinderGeometry(0.115,0.16,0.34,48),gold,-0.93)
  const bracket=mesh(new THREE.CylinderGeometry(0.058,0.058,0.43,32),gold,-0.79)
  bracket.rotation.z=Math.PI/2-0.14
  bracket.position.x=-0.18
  mesh(new THREE.CylinderGeometry(0.33,0.59,0.14,96),gold,-1.075)
  mesh(new THREE.CylinderGeometry(0.59,0.61,0.085,96),bronze,-1.185)
  mesh(new THREE.TorusGeometry(0.58,0.037,20,96),gold,-1.15).rotation.x=Math.PI/2
  scene.add(new THREE.HemisphereLight(0xfffaff,0x6d8aca,1.35))
  for(const [left,top,depth,intensity] of [[-4,6,5,3.3],[3,2,-2,4],[2,0,5,0.45]]){
    const light=new THREE.DirectionalLight(0xffffff,intensity)
    light.position.set(left,top,depth)
    scene.add(light)
  }
  renderer.render(scene,camera)
  document.body.append(renderer.domElement)
  return renderer.domElement.toDataURL().length
}

const bundle=await build({stdin:{contents:`import * as THREE from 'three';import {geoPath,geoEquirectangular,geoGraticule} from 'd3';window.render=${render}`,resolveDir:process.cwd()},bundle:true,write:false})
const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage()
  await page.setContent('<style>body{margin:0;background:radial-gradient(ellipse at 50% 87%,#126251 0%,#06483f 28%,#0b6153 70%,#167f6a)}canvas{width:100vw!important;height:100vh!important;display:block;filter:drop-shadow(0 2vw 1.5vw #022e3077)}</style>')
  await page.addScriptTag({content:bundle.outputFiles[0].text})
  const world=JSON.parse(readFileSync('public/maps/world.json'))
  assert(await page.evaluate(data=>window.render(data),world)>50000)
  for(const size of [180,192,512]){
    await page.setViewportSize({width:size,height:size})
    const png=await page.screenshot({path:`public/globe-stand-${size}.png`})
    assert.equal(png.readUInt32BE(16),size)
    console.log(size,png.length)
  }
}finally{await browser.close()}