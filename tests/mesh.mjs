// Same arc tests, same heap. Replace analytic contacts by a regular rim mesh.
import {geometry} from "../engine.mjs"
const {validate,dist,cross,unit,frame,point,clearance,shortest}=geometry
export function mesh(input,n){
  const [a,b,...caps]=validate(input), nodes=[]
  function add(p){return nodes.push({p,edges:[]})-1}
  function link(i,j,axis=null){
    const p=nodes[i].p,q=nodes[j].p
    const angle=axis?step:dist(p,q)
    if(!axis&&angle<1e-12)return
    const f=frame(axis||unit(cross(p,q)),p,angle)
    if(caps.some(m=>clearance(f,q,m)<-1e-11))return
    const length=angle*Math.hypot(...f.u)
    nodes[i].edges.push({i,j,length})
    nodes[j].edges.push({i:j,j:i,length})
  }
  const step=2*Math.PI/n
  add(a.c);add(b.c);link(0,1)
  if(nodes[0].edges.length)return nodes[0].edges[0].length*180/Math.PI
  for(const {c,s,k} of caps){
    const x=unit(cross(c,Math.abs(c[2])<0.95?[0,0,1]:[1,0,0]))
    const f=frame(c,c.map((v,i)=>k*v+s*x[i]),step)
    const base=nodes.length
    for(let i=0;i<n;i++){
      const id=add(point(f,i*step))
      for(let j=0;j<base;j++)link(j,id)
    }
    for(let i=0;i<n;i++)link(base+i,base+(i+1)%n,c)
  }
  const route=shortest(nodes)
  return route?route.reduce((sum,e)=>sum+e.length,0)*180/Math.PI:null
}
