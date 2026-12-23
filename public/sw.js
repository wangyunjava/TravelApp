importScripts('/offline-assets.js')
const prefix='journey-atlas-'
const cacheName=prefix+version
const detailName=prefix+'maps-'+mapVersion
const shellPaths=new Map(shell.map(path=>[path.split('?')[0],path]))
const isMap=path=>/^\/maps\/[A-Za-z0-9_-]+\.json$/.test(path)
let preparing

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName)
    await cache.addAll(shell.map(path=>new Request(path,{cache:'reload'})))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    await self.clients.claim()
    const names=await caches.keys()
    await Promise.all(names.filter(name=>name.startsWith(prefix)&&name!==cacheName&&name!==detailName).map(name=>caches.delete(name)))
  })())
})

self.addEventListener('fetch',event=>{
  const request=event.request
  const url=new URL(request.url)
  if(request.method!=='GET'||url.origin!==location.origin) return
  const path=url.pathname==='/index.html'?'/':url.pathname
  const key=shellPaths.get(path)||path
  if(!shellPaths.has(path)&&!isMap(path)) return
  event.respondWith((async()=>{
    const cache=await caches.open(shellPaths.has(path)?cacheName:detailName)
    const cached=await cache.match(key)
    if(cached) return cached
    const response=await fetch(request)
    if(response.ok) await cache.put(key,response.clone()).catch(()=>{})
    return response
  })())
})

async function prepareMaps(){
  const cache=await caches.open(detailName)
  const paths=new Set((await cache.keys()).map(request=>new URL(request.url).pathname))
  if([...paths].filter(path=>isMap(path)&&!shellPaths.has(path)).length===mapCount) return
  const response=await fetch('/offline-maps.gz?v='+mapVersion)
  if(!response.ok) throw Error('maps')
  const blob=await response.blob()
  const compressed=new Uint8Array(await blob.slice(0,1).arrayBuffer())[0]===31
  const stream=compressed?blob.stream().pipeThrough(new DecompressionStream('gzip')):blob.stream()
  const maps=Object.entries(await new Response(stream).json())
  if(maps.length!==mapCount||maps.some(([path,data])=>!isMap(path)||!Array.isArray(data))) throw Error('invalid maps')
  for(let index=0;index<maps.length;index+=8){
    await Promise.all(maps.slice(index,index+8).map(([path,data])=>{
      if(!paths.has(path)) return cache.put(path,new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}}))
    }))
  }
}

self.addEventListener('message',event=>{
  if(event.data!=='prepare-maps') return
  if(!preparing) preparing=prepareMaps().finally(()=>{preparing=null})
  event.waitUntil(preparing.then(()=>event.source.postMessage('maps-ready'),()=>event.source.postMessage('maps-incomplete')))
})