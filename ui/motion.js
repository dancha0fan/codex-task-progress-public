const shapes={
 search:'<g transform="translate(10.35 10.35) rotate(45)"><ellipse class="magnifier" rx="6" ry="6"/><path d="M6 0h6"/></g>',
 read:'<path d="M12 7Q9 4.4 3.2 5Q2.3 5 2.3 6V17Q2.3 18.2 3.4 18.1Q8.7 17.4 12 20.3Q15.3 17.4 20.6 18.1Q21.7 18.2 21.7 17V6Q21.7 5 20.8 5Q15 4.4 12 7V20.3"/><path class="leaf next" d="M12 7Q15 4 19 3V16Q15 17 12 20.3Z"/><path class="leaf front" d="M12 7Q15 4 19 3V16Q15 17 12 20.3Z"/>',
 terminal:'<rect x="3" y="3" width="18" height="18" rx="3.5"/><clipPath id="console-clip"><rect x="5" y="6" width="14" height="12"/></clipPath><g clip-path="url(#console-clip)"><g class="terminal"><path d="m7.5 9 3 3-3 3m5.5 0h4M7.5 20h9M7.5 25h6.5M7.5 30h9M7.5 35h8m-8 4 3 3-3 3m5.5 0h4"/></g></g>',
 verify:'<rect x="3" y="3" width="18" height="18" rx="3.5"/><clipPath id="document-clip"><rect x="5" y="6.6" width="14" height="10.8"/></clipPath><g clip-path="url(#document-clip)"><g class="document"><path d="M7.5 8h3.7m3 0h2.3M7.5 12.5h5.6M7.5 17h8.8M7.5 21.5h2.2m3 0h3M7.5 26h3.7m3 0h2.3M7.5 30.5h5.6M7.5 35h8.8M7.5 39.5h2.2m3 0h3"/></g></g>'
}
function leafFrame(u){
 const a=u*Math.PI,x=12+9*Math.cos(a),rise=Math.sin(a)
 const y=5-4.5*rise
 const mid=(12+x)/2+1.45*rise
 const path='M12 7 Q'+mid+' '+(4.2-4.3*rise)+' '+x+' '+y+' V'+(y+13.1)+' Q'+mid+' '+(16.7-4.3*rise)+' 12 20.3 Z'
 return {d:'path("'+path+'")',opacity:Math.min(1,Math.sin(a)*7)}
}
// Each animated part uses the panel's visibility and reduced-motion lifecycle.
const part=(name,body)=>'<g data-fx="'+name+'" style="transform-origin:12px 12px">'+body+'</g>'
const solid=body=>'<g fill="currentColor" stroke="none">'+body+'</g>'
const ball=(x,y,r)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'"/>'
const stroke=(name,d)=>'<path data-fx="'+name+'" d="'+d+'" pathLength="1" stroke-dasharray="1"/>'
Object.assign(shapes,{
 writing:[5,12,19].map((y,i)=>stroke('line'+i,'M3 '+y+'H'+(i===2?15:20))).join('')+part('caret','<path d="M5 2v6" opacity=".8"/>'),
 sorting:solid([3,9,15,21].map((x,i)=>part('sort'+i,ball(x,12,2.3))).join('')),
 uploading:'<path d="M3 16v3q0 2 2 2h14q2 0 2-2v-3"/>'+part('lift','<path d="M12 16V5m-5 5 5-5 5 5"/>'),
 branching:'<path opacity=".4" d="M2 12h4c6 0 6-6 12-6h4M6 12c6 0 6 6 12 6h4"/>'+solid([-1,1].map(s=>[0,1,2].map(i=>part((s<0?'up':'down')+i,ball(2,12,1.7))).join('')).join('')),
 waiting:part('flip','<path d="M4 3h16M4 21h16M6 3c0 10 12 8 12 18M18 3c0 10-12 8-12 18"/>'+solid(part('upper','<path d="M8 5h8l-4 5Z"/>')+part('lower','<path d="M8 19h8l-4-5Z"/>')+part('grain',ball(12,12,1)))),
 checking:'<circle cx="12" cy="12" r="9.5" opacity=".25"/>'+stroke('orbit','M12 2.5a9.5 9.5 0 1 1-.01 0')+stroke('tick','m7 12 3.5 3.5 6.5-7')
})
function animatePart(el){
 const key=el.dataset.fx
 const run=(frames,ms=3000,delay=0)=>timed(el,frames,ms,delay)
 const index=Number(key.slice(-1))
 const draw=(a,b)=>run([{strokeDashoffset:1,opacity:0},{offset:a,strokeDashoffset:1,opacity:0},{offset:a+.01,opacity:1,strokeDashoffset:1},{offset:b,opacity:1,strokeDashoffset:0},{offset:.88,opacity:1,strokeDashoffset:0},{opacity:0,strokeDashoffset:0}])
 if(key.startsWith('line'))return draw(.02+.25*index,.22+.25*index)
 if(key==='caret')return run([{offset:0,opacity:0}].concat([0,1,2].flatMap(i=>{
  const x=i===2?12:17, y=i*7
  return [[.01,0,0],[.02,0,1],[.22,x,1],[.24,x,0]].map(([t,v,opacity])=>({offset:t+i*.25,opacity,transform:'translate('+v+'px,'+y+'px)'}))
 })).concat([{offset:1,opacity:0,transform:'translate(12px,14px)'}]))
 if(key.startsWith('sort')){
  el.style.transformOrigin=(3+index*6)+'px 12px'
  return run([{opacity:.35,transform:'scale(.55)'},{opacity:1,transform:'scale(1.2)'},{opacity:.35,transform:'scale(.55)'}],1400,-350*index)
 }
 if(/^(up|down)\d/.test(key))return run([0,4,10,16,20].map((x,i)=>({transform:'translate('+x+'px,'+([0,0,3,6,6][i]*(key.startsWith('up')?-1:1))+'px)',opacity:[0,1,1,1,0][i]})),1800,-600*index)
 if(key==='lift')return run([{transform:'translateY(3px)'},{offset:.55,transform:'translateY(-3px)',opacity:1},{offset:.78,opacity:.35},{transform:'translateY(3px)',opacity:1}],1000)
 if(key==='orbit')return draw(.01,.6)
 if(key==='tick')return draw(.59,.74)
 if(key==='flip')return run([{transform:'rotate(0deg)',offset:.74,easing:'ease-in-out'},{transform:'rotate(180deg)',offset:.98},{transform:'rotate(180deg)'}])
 if(key==='grain')return run([{transform:'translateY(-3px)',opacity:0},{opacity:1},{transform:'translateY(3px)',opacity:0}],500)
 const top=key==='upper'
 el.style.transformOrigin=top?'12px 5px':'12px 19px'
 run([{transform:top?'scaleY(1)':'scaleY(0)'},{offset:.72,transform:top?'scaleY(0)':'scaleY(1)'},{transform:top?'scaleY(0)':'scaleY(1)'}])
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const fx=new Map()
function timed(el,keys,duration,delay=0){
 if(!fx.has(el))fx.set(el,el.animate(keys,{duration,delay,iterations:Infinity,easing:'linear'}))
}
function refreshMotion(){
 const hidden=document.hidden||$('tree').hidden
 for(const [el,a] of fx){
  if(!el.isConnected||reduced.matches){a.cancel();fx.delete(el)}
  else if(hidden||el.closest('[inert]'))a.pause()
  else if(a.playState==='paused')a.play()
 }
 if(reduced.matches||hidden)return
 for(const el of $('groups').querySelectorAll('.magnifier,.leaf,.terminal,.document,[data-fx]')){
  if(fx.has(el)||el.closest('[inert]'))continue
  if(el.dataset.fx)animatePart(el)
  if(el.matches('.magnifier'))timed(el,lensKeys,400)
  if(el.matches('.leaf'))timed(el,pageKeys,1200,el.matches('.front')?-600:0)
  if(el.matches('.terminal'))timed(el,consoleKeys,1666.67)
  if(el.matches('.document'))timed(el,scanKeys,1200)
 }
}
document.addEventListener('visibilitychange',refreshMotion)
reduced.addEventListener('change',refreshMotion)
function scrollKeys(steps){
 return steps.map(([offset,y])=>({offset,transform:'translateY('+y+'px)',easing:'cubic-bezier(.33,0,.24,1)'}))
}
const consoleKeys=scrollKeys([[0,0],[.26,0],[.39,-5],[.43,-5],[.53,-15],[.58,-15],[.7,-30],[1,-30]])
const scanKeys=scrollKeys([[0,0],[.25,-4.5],[.5,-9],[.75,-13.5],[1,-18]])
const lensKeys=Array.from({length:61},(_,i)=>{
 const t=Math.min(1,Math.max(0,(1-Math.abs(i/30-1)-1/6)*1.2))
 return {ry:Math.max(.12,6*Math.sqrt(1-t*t))+'px'}
})
const pageKeys=Array.from({length:101},(_,i)=>{
 const t=Math.min(1,Math.max(0,(i/100-.11)/.78))
 return leafFrame(.5-.5*Math.cos(Math.PI*t))
})
function stepAction(text){
 if(/^(编写|撰写|写入|起草|改写|书写)/.test(text))return 'writing'
 if(/^(排序|整理|归类|梳理)/.test(text))return 'sorting'
 if(/^(上传|推送)/.test(text))return 'uploading'
 if(/^(派发|分派|分发|并行|拆分)/.test(text))return 'branching'
 if(/^(检查|校验|回归测试)/.test(text))return 'checking'
 if(/^等待/.test(text))return 'waiting'
 if(/^(查找|检索|搜索|调查|调研|研究)/.test(text))return 'search'
 if(/^(阅读|读取|查阅|浏览文档)/.test(text))return 'read'
 if(/^(核对|核查|比对|验证|复核|审查|验收)/.test(text))return 'verify'
 if(/^(运行测试|执行命令|编译|构建)/.test(text))return 'terminal'
 return null
}
function activity(a){
 const kind=a.status==='waiting'?'waiting':a.status==='running'?a.activity:null
 const shape=Object.hasOwn(shapes,kind)?shapes[kind]:null
 const graphic=shape?'<svg viewBox="0 0 24 24">'+shape.replaceAll('-clip','-clip-'+a.id)+'</svg>':icon(a.status)
 return '<span class="activity" aria-hidden="true">'+graphic+'</span>'
}
function move(el,keys,duration,delay=0){
 if(!reduced.matches&&!document.hidden)el.animate(keys,{duration,delay,easing:'cubic-bezier(.2,.8,.25,1)',fill:'backwards'})
}
function complete(row,prev){
 const current=row.querySelector('.activity')
 const check=current.querySelector('path')
 if(!check||row.closest('[inert]')||$('tree').hidden||reduced.matches||document.hidden)return
 const old=prev.querySelector('.activity')
 if(old){
  old.classList.add('outgoing')
  old.style.color='#d4d4d2'
  row.append(old)
  const fade=old.animate([{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(.65)'}],{duration:130,easing:'ease-out'})
  fade.onfinish=()=>{old.remove();refreshMotion()}
 }
 move(current,[{opacity:0,transform:'scale(.68)'},{opacity:1,transform:'scale(1.07)',offset:.68},{transform:'scale(1)'}],320,65)
 check.setAttribute('pathLength','1');check.style.strokeDasharray='1'
 move(check,[{strokeDashoffset:'1'},{strokeDashoffset:'0'}],245,130)
 move(row,[{backgroundColor:'transparent'},{backgroundColor:'rgba(145,207,175,.095)',offset:.28},{backgroundColor:'transparent'}],730)
 move(row.querySelector('small'),[{opacity:0,transform:'translateY(3px)'},{opacity:1,transform:'none'}],240,85)
}
function updateGroups(html,continuous){
 const groups=$('groups')
 if(continuous&&groups._html===html)return
 const staged=document.createElement('template')
 staged.innerHTML=html
 const old=new Map(Array.from(groups.querySelectorAll('.task'),r=>[r.dataset.key,r]))
 const finished=[]
 for(const row of staged.content.querySelectorAll('.task')){
  const before=continuous&&old.get(row.dataset.key)
  if(!before)continue
  if(row.dataset.status==='completed'&&['running','waiting','pending'].includes(before.dataset.status)){
   if(row.querySelector('strong').textContent===before.querySelector('strong').textContent)finished.push([row,before])
  }else if(before.dataset.status===row.dataset.status&&before.dataset.action===row.dataset.action){
   row.querySelector('.activity').replaceWith(before.querySelector('.activity'))
  }
 }
 groups.replaceChildren(staged.content);groups._html=html
 for(const [row,before] of finished)complete(row,before)
 refreshMotion()
}
function updateStats(markup,continuous){
 const old=new Map(Array.from($('stats').querySelectorAll('b'),b=>[b.dataset.state,b.dataset.value]))
 sync('stats',markup)
 if(!continuous||reduced.matches||document.hidden)return
 for(const b of $('stats').querySelectorAll('b')){
  const prior=old.get(b.dataset.state)
  if(prior==null||prior===b.dataset.value)continue
  const direction=Number(b.dataset.value)>Number(prior)?1:-1
  const ghost=document.createElement('i')
  ghost.setAttribute('aria-hidden','true')
  ghost.textContent=prior
  b.append(ghost)
  move(b.firstElementChild,[{opacity:.3,transform:'translateY('+direction*100+'%)'},{opacity:1,transform:'translateY(0)'}],350,75)
  const exit=ghost.animate([{transform:'none'},{opacity:0,transform:'translateY('+(-direction*100)+'%)'}],{duration:260,delay:75,fill:'both',easing:'ease-out'})
  exit.onfinish=()=>ghost.remove()
 }
}
