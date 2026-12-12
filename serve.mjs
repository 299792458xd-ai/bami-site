import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
const types={html:'text/html',css:'text/css',js:'text/javascript',webmanifest:'application/manifest+json',svg:'image/svg+xml',png:'image/png'}
createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname.replace(/^\/bami-site\//,'') || 'index.html'
 const type=types[path.split('.').pop()]
 if(!type||!/^([\w-]+\/)*[\w-]+\.\w+$/.test(path))return res.writeHead(404).end()
 try{const bytes=await readFile(new URL(path,import.meta.url));res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-cache'}).end(bytes)}
 catch{res.writeHead(404).end()}
}).listen(4173,'127.0.0.1',()=>console.log('http://127.0.0.1:4173/bami-site/?mock=1'))
