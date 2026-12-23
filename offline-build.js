import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'

const maps={}
for(const file of readdirSync('public/maps').sort()){
  if(!file.endsWith('.json')||['CHN.json','world.json','catalog.json'].includes(file)) continue
  maps[`/maps/${file}`]=JSON.parse(readFileSync(`public/maps/${file}`))
}
const archive=gzipSync(JSON.stringify(maps),{level:9})
const mapVersion=createHash('sha256').update(archive).digest('hex').slice(0,16)
writeFileSync('public/offline-maps.gz',archive)
const html=readFileSync('public/index.html','utf8')
const shell=['/',...html.matchAll(/(?:src|href)="(\/[^"\s]+)"/g)].map(entry=>typeof entry==='string'?entry:entry[1])
shell.push('/maps/catalog.json','/maps/CHN.json','/maps/world.json','/profile-points.json')
const hash=createHash('sha256').update(archive)
for(const file of shell) hash.update(readFileSync('public'+(file==='/'?'/index.html':file.split('?')[0])))
const version=hash.digest('hex').slice(0,16)
writeFileSync('public/offline-assets.js',`const version=${JSON.stringify(version)},mapVersion=${JSON.stringify(mapVersion)},shell=${JSON.stringify([...new Set(shell)])},mapCount=${Object.keys(maps).length}\n`)
console.log(version,Object.keys(maps).length,archive.length,shell)