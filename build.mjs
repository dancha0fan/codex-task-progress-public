import {cpSync,mkdirSync,rmSync,writeFileSync,readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const market='dist/progress-local',dest=market+'/plugins/task-progress'
rmSync(market,{recursive:true,force:true})
mkdirSync(market+'/.agents/plugins',{recursive:true})
mkdirSync(dest+'/ui',{recursive:true})
writeFileSync('ui/panel.html',readFileSync('ui/template.html','utf8')+'<script>'+readFileSync('ui/motion.js','utf8')+'\n'+readFileSync('ui/app.js','utf8')+'</script></html>')
for(const file of ['LICENSE','plugin.json','.codex-plugin','mcp.json','server.mjs','src','ui/panel.html'])cpSync(file,dest+'/'+file,{recursive:true})
const entry={name:'task-progress',source:{source:'local',path:'./plugins/task-progress'},policy:{installation:'AVAILABLE',authentication:'ON_USE'},category:'Productivity'}
writeFileSync(market+'/.agents/plugins/marketplace.json',JSON.stringify({name:'progress-local',interface:{displayName:'本地进度工具'},plugins:[entry]},null,2))
