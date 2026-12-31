import {solve, at, parseInput} from './engine.mjs'
import {cases} from './cases.mjs'

const $ = id => document.getElementById(id)
const labels = {
  local:['Calculates on this device','仅在当前设备计算'],
  lab:['Spherical geometry','球面几何'],
  guide:['Trace a telescope’s line of sight from A to B around the shaded regions.','望远镜的视线如何绕开阴影区，从 A 转向 B？'],
  title:['A detour across the sky','视线如何绕行'],
  example:['Sky scenario','星空场景'],
  edit:['Edit data','编辑数据'],
  paste:['Change the sky geometry · JSON','修改星空几何 · JSON'],
  rules:['All angles in degrees. Use [right ascension 0–360, declination −90–90] for center, start and end. In caps, append a radius to each pair. Use up to 32 masks, each with a distinct center. Each radius must be at least 0.05° and stay below 89.99° with margin. Keep everything inside the front hemisphere, endpoints outside masks, and avoid tangent masks.','角度单位为度。center、start 和 end 均填写 [赤经 0–360，赤纬 −90–90]。caps 中每组坐标后附半径，最多 32 个不同中心的遮罩。半径至少 0.05°，加余量后须小于 89.99°。全部对象须位于正面半球内，端点须在遮罩外，各遮罩不能恰好相切。'],
  apply:['Apply data','应用数据'], cancel:['Cancel','取消'],
  chart:['Sky chart','星图'], route:['Path','绕行路径'], masks:['Masks','遮罩'],
  direct:['Direct','直达'], probe:['Trace the path','沿路径查看'], solution:['Shortest path','最短路径'],
  straight:['Direct arc','直达弧长'],extra:['Added length','增加弧长'],gap:['Direct clearance','直达净距'],
  buffer:['Add margin to each mask (°)','各遮罩增加余量 (°)'],calculate:['Recalculate','重新计算'],
  hint:['Enter 0–30°. The solid gold edge includes this margin.','输入 0–30°。金色实线边缘已包含余量。'],
  save:['Download report · JSON','下载报告 · JSON'],
  privacy:['Includes the applied input. Refresh to reset.','含已应用的输入。刷新即可重置。'],
  legs:['Explore each segment','逐段查看'],audit:['Closest approach','最近距离'],
  mask:['Mask','遮罩'],radius:['Radius','半径'],
  explain:['Signed angular clearance from the expanded edge. A negative value means the arc crosses inside. A zero can be a tangent or a stretch along the rim.','到外扩边缘的有符号角距。负值表示路径穿入遮罩，零值可能表示相切或沿边缘行进。'],
  scope:['Geometry exercise only. The gold masks are synthetic and fixed. This model permits rim contact and ignores time, rotation and telescope hardware. Never use it to control a telescope.','仅供几何教学。金色遮罩为模拟的静态区域。此模型允许触碰边缘，忽略时间、姿态旋转及硬件限制。请勿用于控制望远镜。'],
  projection:['Stereographic projection. North is up and east is left at chart center. Rings mark angular distance from center. Background specks are decorative. All lengths are measured on the sphere.','立体投影，图心处上北左东。同心圆表示离图心的角距。星点仅为装饰。所有长度均按球面计算。']
}
let zh = false, choice = 0, full = false, report, segments, project, precise
const t = (en,cn) => zh ? cn : en
const deg = x => {
  if (x == null || !Number.isFinite(x)) return '—'
  if (Math.abs(x) < 1e-8) return '0.000°'
  if (Math.abs(x) < 0.0005) return x.toExponential(1) + '°'
  return x.toFixed(3)+'°'
}
const min = gaps => Math.min(...gaps)
const pad = n => String(n).padStart(2,'0')
const token = k => k+1
const name = seg => seg.kind==='great' ? t('Great circle','大圆弧') : t('Rim ','边缘 ') + token(seg.cap)

// In chart-local Cartesian coordinates, stereographic projection maps
// (x,y,z) to (x,y)/(1+z). A spherical cap then projects to an exact disc.
const rad = Math.PI/180
function sky([lon,lat]) {
  const [ra,dec] = report.input.center
  const d = (lon-ra)*rad, c = Math.cos(lat*rad), s = Math.sin(lat*rad)
  const u = Math.cos(dec*rad), v = Math.sin(dec*rad)
  return [-c*Math.sin(d), v*c*Math.cos(d)-u*s, v*s+u*c*Math.cos(d)]
}
function disc(p,r) {
  const [x,y,z] = sky(p), k = 1/(Math.cos(r*rad)+z)
  return [k*x,k*y,k*Math.sin(r*rad)]
}

function draw() {
  const chart = $('chart'), W = chart.clientWidth, H = chart.clientHeight
  if (!W || !H) return
  const {input,legs,direct} = report
  const caps = input.caps.map(p=>disc(p,p[2]+input.margin))
  const extents = [disc(input.start,0),disc(input.end,0),...caps]
  const extent = k => Math.max(1e-6,...extents.map(p=>Math.abs(p[k])+p[2]))
  // A cap far from the endpoints can dominate the window. Keep the
  // center fixed and offer a full hemisphere for context.
  const px = Math.min(W,H)/2-16
  const scale = full ? px : Math.max(px,Math.min((W/2-34)/extent(0),(H/2-34)/extent(1)))
  const screen = ([x,y])=>[W/2+scale*x,H/2+scale*y]
  project = p=>screen(disc(p,0))
  const curve = (leg,color,width,dash='') => {
    const steps = Math.max(8,Math.ceil(Math.abs(leg.turn || leg.length)),Math.ceil(leg.length*rad*scale/4))
    const points = Array.from({length:steps+1},(_,i)=>project(at(leg,i/steps)).map(x=>x.toFixed(3)).join(','))
    return `<polyline points="${points.join(' ')}" fill="none" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash || 'none'}" stroke-linecap="round" stroke-linejoin="round"/>`
  }
  const ring = (x,y,r,attrs='')=>`<circle cx="${x}" cy="${y}" r="${r}" ${attrs}/>`
  const label = (x,y,s,c='#e7f3fc',align='middle')=>`<text text-anchor="${align}" x="${x}" y="${y}" font-size="12" font-family="monospace" font-weight="600" fill="${c}" stroke="#081422" stroke-width="3" paint-order="stroke">${s}</text>`
  chart.setAttribute('viewBox',`0 0 ${W} ${H}`)
  const gold='#ffd37a', aqua='#71f4db'
  let html = `<title id="desc">${t('Sky path from A to B','从 A 到 B 的视线路径')} · ${$('status').textContent} · ${deg(report.length)}</title>
  <defs><clipPath id="dome">${ring(W/2,H/2,scale)}</clipPath>
  <pattern id="pattern" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M0 7L7 0" stroke="#ffd37a" opacity=".19" stroke-width="1"/></pattern></defs>
  <g clip-path="url(#dome)">`
  let seed=87
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  for (let i=0;i<W*H/950;i++) {
    html+=ring(rand()*W,rand()*H,0.3+rand()**4*1.2,`fill="#e6f1ff" opacity="${0.16+rand()*0.62}"`)
  }
  const interval = [30,15,10,5,2,1,.5,.2,.1,.05,.02,.01,.005,.002,.001,.0005,.0002,.0001,.00005,.00002,.00001]
    .find(d=>scale*Math.tan(d*rad/2)<H/5) || .00001
  for (let i=1;i*interval<90;i++) {
    const r=scale*Math.tan(i*interval*rad/2)
    if (r>Math.hypot(W,H)/2) break
    html+=ring(W/2,H/2,r,'fill="none" stroke="#243c50"')
    // Put scale labels below the origin, away from the travel trace.
    const clear=extents.every(([x,y,radius])=>Math.hypot(x*scale-18,y*scale-r-9)>radius*scale+18)
    if (clear && r<H/2-18 && r>22) html+=label(W/2+7,H/2+r+14,Number((i*interval).toFixed(5))+'°','#9aafc3','start')
  }
  for (let i=0;i<360;i+=15) {
    const x=W/2+scale*Math.cos(i*rad),y=H/2+scale*Math.sin(i*rad)
    html+=`<path d="M${W/2} ${H/2}L${x} ${y}" stroke="${i%90 ? '#1d3446':'#385064'}"/>`
  }
  html+='</g>'+ring(W/2,H/2,scale,'stroke="#516678" fill="none"')
  html+=label(19,24,'N ↑','#adbed1','start')+label(19,42,'← E','#adbed1','start')
  caps.forEach(([cx,cy,r],i)=>{
    const [x,y]=screen([cx,cy])
    html+=ring(x,y,r*scale,'fill="#ffb944" fill-opacity=".13"')
    html+=ring(x,y,r*scale,`fill="url(#pattern)" stroke="${gold}" stroke-width="1.5"`)
    if(input.margin){
      const p=input.caps[i], q=disc(p,p[2])
      html+=ring(...screen(q),q[2]*scale,`fill="none" stroke="${gold}" opacity=".6" stroke-dasharray="3 3"`)
    }
  })
  if ($('direct').checked) html+=curve(direct,'#e4d5ff',2,'4 6')
  for(const leg of legs) html+=curve(leg,'#083334',6)+curve(leg,aqua,3)
  for(const seg of segments.slice(1)){
    html+=ring(...project(seg.from),3.2,`fill="#09202b" stroke="${aqua}" stroke-width="1.6"`)
  }
  caps.forEach(([cx,cy,r],i)=>{
    const [x,y]=screen([cx,cy])
    if (r*scale>=9) html+=label(x,y+4,token(i),gold)
  })
  ;[input.start,input.end].forEach((p,i)=>{
    const [x,y]=project(p)
    html+=ring(x,y,6,`fill="#ffffff" stroke="#081928" stroke-width="2"`)
    html+=label(x,y<28?y+24:y-12,i?'B':'A')
  })
  if (segments.length) html+=`<g id="marker">${ring(0,0,11,`fill="${aqua}" fill-opacity=".22" stroke="${aqua}"`)}${ring(0,0,4,'fill="#fff" stroke="#052922"')}</g>`
  chart.innerHTML=html
  probe()
}

function probe() {
  if(!segments.length) {
    $('scrub').removeAttribute('aria-valuetext')
    $('travel').textContent=$('where').textContent=$('point').textContent='—'
    return
  }
  const distance=precise ?? report.length*Number($('scrub').value)/1000
  const seg=segments.find(seg=>seg.end>distance) || segments.at(-1)
  const pos=at(seg,Math.max(0,Math.min(1,(distance-seg.start)/seg.length)))
  $('marker')?.setAttribute('transform',`translate(${project(pos).join(' ')})`)
  $('travel').textContent=deg(distance)+' / '+deg(report.length)
  $('where').textContent=pad(segments.indexOf(seg)+1)+' · '+name(seg)
  $('point').textContent=`${t('RA','赤经')} ${deg(pos[0])}  ${t('Dec','赤纬')} ${deg(pos[1])}`
  $('scrub').setAttribute('aria-valuetext',$('travel').textContent+' '+$('where').textContent)
  Array.from($('steps').children).forEach((b,i)=>b.setAttribute('aria-pressed',segments[i]===seg))
}

function itinerary() {
  let total=0
  segments=report.legs.map(leg=>{
    const start=total
    total+=leg.length
    return {...leg,start,end:total}
  })
  $('scrub').disabled=!segments.length
  $('steps').replaceChildren()
  if (!segments.length) $('steps').textContent=t('No connecting path.','没有连通路径。')
  segments.forEach((seg,i)=>{
    const b=document.createElement('button')
    b.type='button'
    b.innerHTML=`<small>${pad(i+1)}</small> ${name(seg)}<b>${deg(seg.end-seg.start)}</b>`
    b.onclick=()=>{
      // A narrow rim may be shorter than one slider step. Keep its true midpoint.
      precise=(seg.start+seg.end)/2
      $('scrub').value=Math.round(1000*precise/report.length)
      probe()
    }
    $('steps').append(b)
  })
}

function details() {
  const {input, length, direct, clearances, status, stats, limit} = report
  const gap=min(direct.clearances)
  const ok=status==='ok'
  $('status').dataset.state=status
  $('status').textContent=ok ? t('Connected','连通') : t('Separated','阻断')
  $('length').textContent=deg(length)
  $('baseline').textContent=deg(direct.length)
  $('extra').textContent=ok ? '+' + deg(Math.max(0,length-direct.length)) : '—'
  $('gap').textContent=deg(gap)
  $('gap').classList.toggle('cut',gap < -1e-8)
  $('reason').classList.toggle('clear',ok&&gap>=-1e-8)
  const bad=direct.clearances.flatMap((val,i)=>val < -1e-8 ? [token(i)] : []).join(', ')
  $('reason').textContent=!ok
    ? t('A closed chain of masks separates A and B.','遮罩构成闭环，将 A、B 隔开。')
    : bad
      ? t(`The direct arc crosses ${bad.includes(',')?'masks':'mask'} ${bad}.`,`直达弧穿过遮罩 ${bad}。`)
      : t('The direct arc is clear.','直达弧未穿入遮罩。')
  const angle=deg(limit.margin), ids=limit.masks.map(token).join(' · ')
  $('limit').textContent={
    range:t('No separation or domain limit before 30°.','余量达 30° 前无阻断或超界。'),
    ring:limit.margin>0
      ? t(`A barrier forms near ${angle} of margin (${ids}).`,`余量接近 ${angle} 时形成闭环（${ids}）。`)
      : t(`Already separated at 0° (${ids}).`,`余量为 0° 时已被隔开（${ids}）。`),
    chart:t(`Mask ${ids} reaches the chart limit near ${angle} of margin.`,`余量接近 ${angle} 时，遮罩 ${ids} 达到图域上限。`),
    endpoint:t(`Mask ${ids} reaches an endpoint near ${angle} of margin.`,`余量接近 ${angle} 时，遮罩 ${ids} 碰到端点。`)
  }[limit.reason]
  $('counts').textContent=t(`${stats.nodes} nodes · ${stats.edges} edges`,`${stats.nodes} 个节点 · ${stats.edges} 条边`)
  $('audit').innerHTML=input.caps.map((p,i)=>`<tr><th scope="row">${token(i)}</th><td>${deg(p[2]+input.margin)}</td><td class="${direct.clearances[i]<-1e-8?'cut':''}">${deg(direct.clearances[i])}</td><td>${deg(clearances[i])}</td></tr>`).join('') || `<tr><td colspan="4">${t('No masks','无遮罩')}</td></tr>`
}

function render() {
  document.documentElement.lang=zh?'zh-CN':'en'
  document.title='DomeTangent · '+t('Sky geometry','星空几何')
  for (const el of document.querySelectorAll('[data-key]')) el.textContent=t(...labels[el.dataset.key])
  if(choice>=0) $('lab').textContent+='  /  '+pad(choice+1)+' '+t('of','／')+' '+pad(cases.length)
  const prompts=[
    ["Pick a segment below to see where the path changes from a great circle to a mask rim.","选择下方任一段，观察路径从大圆弧转向遮罩边缘的位置。"],
    ["Rigel to Betelgeuse. Mask 1 is centered on Alnilam. Star positions come from the IAU star names table. The radius is illustrative.","从参宿七到参宿四。遮罩 1 以参宿二为中心。恒星坐标取自国际天文学联合会星名表，半径为教学设定。"],
    ["A lies inside a ring, clear of all four masks. Remove any mask in Edit data to open a passage.","A 在闭环内，且不在任何遮罩中。编辑数据，移除任一遮罩即可打开通道。"],
    ["Compare margins of 1.9° and 2.1°. The four gaps close before a mask reaches A.","分别试试 1.9° 和 2.1° 的余量。四个缺口会在遮罩触及 A 之前闭合。"],
    ["Checking the direct arc every 5° suggests 0.147° of clearance. Between samples the path enters the mask by 0.5°.","沿直达弧每隔 5° 检查一次，最小净距为 0.147°。两个采样点之间，路径实际进入遮罩 0.5°。"]
  ]
  $('prompt').textContent=choice<0?t("Use the segment list and the table to inspect your path.","通过分段列表和下方表格核对路径。"):t(...prompts[choice])
  $('lang').textContent=t('简体中文','English')
  $('lang').lang=t('zh-CN','en')
  $('scenario').replaceChildren(...cases.map((c,i)=>new Option(t(c.en,c.zh),String(i))))
  if(choice<0) $('scenario').add(new Option(t('Custom sky','自定义星空'),'-1'))
  $('scenario').value=String(choice)
  $('view').textContent=full ? t('Fit path','适应路径') : t('Full dome','查看半球')
  details()
  itinerary()
  draw()
}

function edit(on) {
  $('editor').hidden=!on
  $('edit').setAttribute('aria-expanded',String(on))
  $('error').hidden=true
  if(on) {
    const {center,start,end,caps,margin}=report.input
    const row=p=>'['+p.join(', ')+']'
    const lines=caps.map(p=>'    '+row(p)).join(',\n')
    $('source').value=[
      '{',
      '  "center": '+row(center)+',',
      '  "start": '+row(start)+',',
      '  "end": '+row(end)+',',
      '  "caps": '+(lines?'[\n'+lines+'\n  ]':'[]')+',',
      '  "margin": '+margin,
      '}'
    ].join('\n')
    $('source').focus()
  }
}
const reasons={
  "Expected center, start, end, caps, margin":"请只填写 center、start、end、caps 和 margin。",
  "Margin must be 0 to 30 degrees":"余量须为 0 至 30 度。",
  "Expected at most 32 caps":"遮罩须为数组，最多 32 个。",
  "Check RA, declination and row length":"请检查赤经、赤纬和每行元素个数。",
  "Radius must be at least 0.05 and stay below 89.99 with margin":"半径至少 0.05 度，加余量后低于 89.99 度。",
  "Keep all points and masks inside the front hemisphere":"端点及遮罩须完全位于正面半球内。",
  "Coincident or very close centers":"端点或遮罩中心重合或过近。",
  "Endpoint inside or too close to mask":"端点落入或太靠近遮罩。",
  "Nearly tangent masks. Adjust the margin":"两个遮罩接近相切，请调整余量。",
  "Duplicate JSON key":"JSON 键重复。"
}
function fail(e,container) {
  $(container).append($('error'))
  $('error').hidden=false
  $('error').textContent=t('Not applied. ','未应用更改，请检查输入。')+t(e.message,e instanceof SyntaxError?'JSON 语法错误。':reasons[e.message]||e.message)
}
function select(input,index,reset=true) {
  const result=solve(input)
  precise=null
  choice=index
  report=result
  $('margin').value=input.margin
  if(reset){
    full=false
    $('scrub').value=430
    $('direct').checked=true
  }
  edit(false)
  render()
}
$('scenario').onchange=e=>{const n=Number(e.target.value);if(n>=0)select(cases[n].input,n)}
$('lang').onclick=()=>{zh=!zh;render()}
$('view').onclick=()=>{full=!full;render()}
$('scrub').oninput=()=>{precise=null;probe()}
$('direct').onchange=draw
$('edit').onclick=()=>edit($('editor').hidden)
$('cancel').onclick=()=>{edit(false);$('edit').focus()}
$('editor').onsubmit=e=>{
  e.preventDefault()
  try {
    if($('source').value.length>65536)throw Error(t("Limit the input to 65,536 characters.","请将输入限制在 65,536 个字符以内。"))
    select(parseInput($('source').value),-1)
    $('edit').focus()
  } catch (error) { fail(error,'editMessage') }
}
$('adjust').onsubmit=e=>{
  e.preventDefault()
  try {
    select({...report.input,margin:$('margin').valueAsNumber},-1,false)
  } catch(error){ fail(error,'marginMessage') }
}
$('download').onclick=()=>{
  const blob=new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'})
  const link=document.createElement('a')
  link.download='dometangent.json'
  link.href=URL.createObjectURL(blob)
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
select(cases[0].input,0)
new ResizeObserver(draw).observe($('chart'))
