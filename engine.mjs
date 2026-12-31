// All geometry is on the unit sphere. Internally use radians and Cartesian vectors.
const D = Math.PI/180, TAU = 2*Math.PI
const dot = (a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross = (a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const mix = (a,s,b,t)=>[a[0]*s+b[0]*t,a[1]*s+b[1]*t,a[2]*s+b[2]*t]
const norm = a=>Math.sqrt(dot(a,a))
const unit = a=>{const n=norm(a); if(!(n>0)) throw Error("Degenerate direction"); return a.map(x=>x/n)}
const dist = (a,b)=>Math.atan2(norm(cross(a,b)),dot(a,b))
const wrap = x=>x<0 ? x+TAU : x
function xyz([a,d]){
  const r=Math.cos(d*D)
  return [r*Math.cos(a*D),r*Math.sin(a*D),Math.sin(d*D)]
}
function sky([x,y,z]){
  return [wrap(Math.atan2(y,x))/D,Math.atan2(z,Math.hypot(x,y))/D]
}
function validate(input) {
  const check=(ok,why)=>{if(!ok)throw Error(why)}
  check(input && Object.keys(input).sort().join()==="caps,center,end,margin,start","Expected center, start, end, caps, margin")
  const {center,start,end,caps,margin}=input
  check(Number.isFinite(margin)&&margin>=0&&margin<=30,"Margin must be 0 to 30 degrees")
  check(Array.isArray(caps)&&caps.length<=32,"Expected at most 32 caps")
  function coord(p,n=2){
    check(Array.isArray(p)&&p.length===n&&Array.from(p).every(Number.isFinite)&&p[0]>=0&&p[0]<=360&&Math.abs(p[1])<=90,"Check RA, declination and row length")
    return xyz(p)
  }
  const view=coord(center)
  const rows=[start,end,...caps].map((p,i)=>{
    const c=coord(p,i<2?2:3), radius=i<2?0:p[2]+margin
    if(i>=2)check(p[2]>=0.05&&radius<89.99,"Radius must be at least 0.05 and stay below 89.99 with margin")
    check(dist(view,c)/D+radius<89.9999,"Keep all points and masks inside the front hemisphere")
    return {c,r:radius*D,s:Math.sin(radius*D),k:Math.cos(radius*D)}
  })
  for(let i=0;i<rows.length;i++)for(let j=0;j<i;j++){
    const a=rows[i],b=rows[j],d=dist(a.c,b.c)
    check(d>0.0001*D,"Coincident or very close centers")
    if(j<2)check(d>a.r+1e-6*D,"Endpoint inside or too close to mask")
    else check(Math.min(Math.abs(d-a.r-b.r),Math.abs(d-Math.abs(a.r-b.r)))>1e-6*D,"Nearly tangent masks. Adjust the margin")
  }
  return rows
}

// An oriented leg is a rotation of p by theta about axis, possibly off the equator.
function frame(axis,p,theta){
  const v=cross(axis,p), u=cross(v,axis)
  return {axis,p,u,v,h:dot(axis,p),theta}
}
function point(f,t){
  const w=mix(f.u,Math.cos(t),f.v,Math.sin(t))
  return mix(f.axis,f.h,w,1)
}
export function at(leg,t){
  if(!Number.isFinite(t)||t<0||t>1)throw Error("Fraction outside [0,1]")
  if(t===0)return leg.from.slice()
  if(t===1)return leg.to.slice()
  return sky(point(frame(leg.axis,xyz(leg.from),leg.turn*D),t*leg.turn*D))
}
// Maximize dot(center,x(t)) over the whole arc. Only one possible interior maximum.
function clearance(f,q,mask){
  const c=mask.c
  let x=dot(f.p,c)>dot(q,c)?f.p:q
  const phase=wrap(Math.atan2(dot(f.v,c)*Math.sign(f.theta),dot(f.u,c)))
  if(phase<Math.abs(f.theta))x=point(f,phase*Math.sign(f.theta))
  return dist(c,x)-mask.r
}
function describe(f,q,cap,masks){
  return {kind:cap===null?"great":"rim",cap,from:sky(f.p),to:sky(q),axis:f.axis,
          turn:f.theta/D,length:Math.abs(f.theta)/D*norm(f.u),
          clearances:masks.map(m=>clearance(f,q,m)/D)}
}

// Solve n.a = sin(ra), n.b = +/- sin(rb) in an orthonormal frame.
// Endpoints are radius-zero circles. Project each center onto the tangent plane.
function tangents(a,b,visit){
  const w=unit(cross(a.c,b.c)), v=cross(w,a.c)
  for(const sign of a.r?[1,-1]:[1]){
    const y=(sign*b.s-a.s*dot(a.c,b.c))/dot(v,b.c)
    const z2=a.k*a.k-y*y
    if(z2<=0)continue
    const foot=mix(a.c,a.s,v,y)
    for(const z of [Math.sqrt(z2),-Math.sqrt(z2)]){
      const n=unit(mix(foot,1,w,z))
      visit(unit(mix(a.c,1,n,-a.s)),unit(mix(b.c,1,n,-sign*b.s)))
    }
  }
}
function shortest(nodes){
  const cost=new Float64Array(nodes.length).fill(Infinity), prev=[],heap=[]
  function push(i,d){
    let k=heap.length
    while(k>0){
      const p=(k-1)>>1
      if(heap[p].d<=d)break
      heap[k]=heap[p];k=p
    }
    heap[k]={i,d}
  }
  function pop(){
    const top=heap[0],last=heap.pop()
    if(!heap.length)return top
    let k=0
    while(2*k+1<heap.length){
      let c=2*k+1
      if(c+1<heap.length&&heap[c+1].d<heap[c].d)c++
      if(last.d<=heap[c].d)break
      heap[k]=heap[c];k=c
    }
    heap[k]=last
    return top
  }
  cost[0]=0;push(0,0)
  while(heap.length){
    const {i,d}=pop()
    if(d!==cost[i])continue
    if(i===1){
      const chain=[]
      for(let k=1;k!==0;k=prev[k].i)chain.push(prev[k])
      return chain.reverse()
    }
    for(const edge of nodes[i].edges){
      const next=d+edge.length
      if(next<cost[edge.j]){
        cost[edge.j]=next;prev[edge.j]=edge;push(edge.j,next)
      }
    }
  }
  return null
}

// Topology cross-check, independent of the tangent graph. As margins grow,
// add edges in order of first cap overlap. Maintain a spanning forest.
// A cycle winds differently about the endpoints iff it separates them.
function limitFor(input,rows){
  const [a,b,...masks]=rows, center=xyz(input.center), links=[]
  let limit={margin:30,reason:"range",masks:[]}
  for(const [i,m] of masks.entries()){
    const radius=input.caps[i][2]
    const chart=Math.min(89.99,89.9999-dist(center,m.c)/D)-radius
    const endpoint=Math.min(dist(a.c,m.c),dist(b.c,m.c))/D-radius
    if(chart<limit.margin)limit={margin:chart,reason:"chart",masks:[i]}
    if(endpoint<limit.margin)limit={margin:endpoint,reason:"endpoint",masks:[i]}
    for(let j=0;j<i;j++){
      links.push({i,j,margin:(dist(m.c,masks[j].c)/D-radius-input.caps[j][2])/2})
    }
  }
  const forest=masks.map(()=>[])
  function path(i,j,parent=-1){
    if(i===j)return [i]
    for(const k of forest[i]){
      if(k===parent)continue
      const rest=path(k,j,i)
      if(rest)return [i,...rest]
    }
  }
  function winding(p,cycle){
    let turn=0
    for(let k=0;k<cycle.length;k++){
      const u=cross(p,masks[cycle[k]].c)
      const v=cross(p,masks[cycle[(k+1)%cycle.length]].c)
      turn+=Math.atan2(dot(p,cross(u,v)),dot(u,v))
    }
    return Math.round(turn/TAU)
  }
  for(const {i,j,margin} of links.sort((x,y)=>x.margin-y.margin)){
    if(margin>=limit.margin)break
    const cycle=path(i,j)
    if(!cycle){
      forest[i].push(j);forest[j].push(i)
    }else if(winding(a.c,cycle)!==winding(b.c,cycle)){
      return {margin:Math.max(0,margin),reason:"ring",masks:cycle}
    }
  }
  return limit
}

export function solve(input){
  const rows=validate(input), masks=rows.slice(2), limit=limitFor(input,rows)
  const nodes=[], groups=rows.map(()=>[])
  let edges=0
  function add(k,p){
    for(const idx of groups[k]){
      const q=nodes[idx].p
      if(Math.abs(p[0]-q[0])+Math.abs(p[1]-q[1])+Math.abs(p[2]-q[2])<1e-12)return idx
    }
    groups[k].push(nodes.length)
    return nodes.push({p,edges:[]})-1
  }
  add(0,rows[0].c);add(1,rows[1].c)
  function connect(i,j,axis,theta,cap){
    const length=Math.abs(theta)*(cap===null?1:masks[cap].s)
    nodes[i].edges.push({i,j,axis,theta,cap,length})
    nodes[j].edges.push({i:j,j:i,axis,theta:-theta,cap,length});edges++
  }
  function clear(f,q){
    for(const m of masks){
      // The full supporting circle bounds every subarc. Skip the trig and
      // allocation when even its peak is safely below the collision threshold.
      const x=dot(f.u,m.c), y=dot(f.v,m.c), bound=m.k-f.h*dot(f.axis,m.c)-1e-12
      if(bound>0&&x*x+y*y<bound*bound)continue
      if(clearance(f,q,m)<-1e-11)return false
    }
    return true
  }
  function great(p,q){return frame(unit(cross(p,q)),p,dist(p,q))}
  const direct=describe(great(rows[0].c,rows[1].c),rows[1].c,null,masks)
  function report(legs){
    const ok=legs.length>0
    const sealed=limit.reason==="ring" && input.margin>=limit.margin
    if(sealed===ok)throw Error("Topology and tangent search disagree. Check near-degenerate masks")
    return {input:structuredClone(input),limit,status:ok?"ok":"disconnected",direct,legs,
      length:ok?legs.reduce((s,l)=>s+l.length,0):null,
      clearances:ok?masks.map((_,i)=>Math.min(...legs.map(l=>l.clearances[i]))):[],
      stats:{nodes:nodes.length,edges}}
  }
  if(direct.clearances.every(x=>x>=-1e-11/D)){edges++;return report([direct])}
  for(let i=0;i<rows.length;i++)for(let j=Math.max(2,i+1);j<rows.length;j++){
    tangents(rows[i],rows[j],(p,q)=>{
      const f=great(p,q)
      if(clear(f,q))connect(add(i,p),add(j,q),f.axis,f.theta,null)
    })
  }
  // Connect consecutive surviving contacts only. A covered gap cannot be crossed.
  for(let k=2;k<groups.length;k++){
    const ids=groups[k]
    if(ids.length<2)continue
    const c=rows[k].c, v=unit(cross(c,nodes[ids[0]].p)),u=cross(v,c)
    const angles=ids.map(i=>[i,wrap(Math.atan2(dot(v,nodes[i].p),dot(u,nodes[i].p)))]).sort((a,b)=>a[1]-b[1])
    for(let t=0;t<ids.length;t++){
      const [i,a]=angles[t], [j,b]=angles[(t+1)%ids.length], theta=wrap(b-a)
      const f=frame(c,nodes[i].p,theta)
      if(clear(f,nodes[j].p))connect(i,j,c,theta,k-2)
    }
  }
  const chain=shortest(nodes)
  if(!chain)return report([])
  const parts=[]
  for(const edge of chain){
    const last=parts.at(-1)
    if(edge.cap!==null&&edge.cap===last?.cap&&last.theta*edge.theta>0){
      last.theta+=edge.theta;last.j=edge.j
    }else parts.push({...edge})
  }
  const legs=parts.map(({i,j,axis,theta,cap})=>describe(frame(axis,nodes[i].p,theta),nodes[j].p,cap,masks))
  if(legs.some(l=>l.clearances.some(x=>!(x>=-1e-7))))throw Error("Numerical clearance check failed")
  return report(legs)
}

// Parse grammar first, then walk only object delimiters and string tokens.
// Decoding key escapes catches equivalent spellings before any result is used.
export function parseInput(text){
  const result=JSON.parse(text), objects=[]
  for(const token of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}]/g)){
    if(token[0]==="{")objects.push(new Set())
    else if(token[0]==="}")objects.pop()
    else {
      let i=token.index+token[0].length
      while(/\s/.test(text[i]))i++
      if(text[i]!==":")continue
      const key=JSON.parse(token[0]), keys=objects.at(-1)
      if(keys.has(key))throw Error("Duplicate JSON key")
      keys.add(key)
    }
  }
  return result
}

// Shared primitives keep the comparison mesh on exactly the same collision test.
export const geometry={validate,dist,cross,unit,frame,point,clearance,shortest}

// Regenerate a segment from the requested start and rotation. Neither the
// claimed finish nor the supplied clearances are trusted. The CLI can thus
// replay a different tied optimum produced by another math library.
export function replayLeg(input,leg,from){
  const p=xyz(from), masks=validate(input).slice(2)
  if(!Number.isFinite(leg.turn)||!leg.turn||Math.abs(leg.turn)>360)throw Error("Invalid turn")
  const theta=leg.turn*D
  let axis
  if(leg.cap===null){
    if(!Array.isArray(leg.axis)||leg.axis.length!==3||!leg.axis.every(Number.isFinite))throw Error("Invalid axis")
    axis=unit(leg.axis)
    if(Math.abs(dot(axis,p))>1e-10||Math.abs(leg.turn)>=180)throw Error("Invalid geodesic")
  }else{
    if(!Number.isInteger(leg.cap)||!masks[leg.cap])throw Error("Invalid mask")
    const m=masks[leg.cap]
    if(Math.abs(dist(m.c,p)-m.r)>1e-10)throw Error("Off rim")
    axis=m.c
  }
  const f=frame(axis,p,theta), q=point(f,theta)
  const result=describe(f,q,leg.cap,masks)
  if(result.clearances.some(g=>g < -1e-7))throw Error("Obstructed leg")
  return result
}
