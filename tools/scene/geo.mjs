// Tiny mesh kit: everything in the scene is generated, nothing is loaded.
export const M = {
  id: () => [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1],
  mul(a,b){const o=new Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o},
  t:(x,y,z)=>[1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1], s:(x,y=x,z=x)=>[x,0,0,0,0,y,0,0,0,0,z,0,0,0,0,1],
  rx(a){const c=Math.cos(a),s=Math.sin(a);return[1,0,0,0,0,c,s,0,0,-s,c,0,0,0,0,1]}, ry(a){const c=Math.cos(a),s=Math.sin(a);return[c,0,-s,0,0,1,0,0,s,0,c,0,0,0,0,1]}, rz(a){const c=Math.cos(a),s=Math.sin(a);return[c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1]},
  p:(m,v)=>[m[0]*v[0]+m[4]*v[1]+m[8]*v[2]+m[12],m[1]*v[0]+m[5]*v[1]+m[9]*v[2]+m[13],m[2]*v[0]+m[6]*v[1]+m[10]*v[2]+m[14]],
  persp(f,a,n,r){const k=1/Math.tan(f/2);return[k/a,0,0,0,0,k,0,0,0,0,(r+n)/(n-r),-1,0,0,2*r*n/(n-r),0]},
  ortho(s,n,f){return[1/s,0,0,0,0,1/s,0,0,0,0,-2/(f-n),0,0,0,-(f+n)/(f-n),1]},
  look(e,c,u=[0,1,0]){const z=norm(sub(e,c)),x=norm(cross(u,z)),y=cross(z,x);return[x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,e),-dot(y,e),-dot(z,e),1]},
};
export const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]], mulS=(a,s)=>[a[0]*s,a[1]*s,a[2]*s], dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], norm=a=>{const l=Math.hypot(...a)||1;return[a[0]/l,a[1]/l,a[2]/l]};
export const hex=h=>{const n=parseInt(h.slice(1),16);return[(n>>16)/255,(n>>8&255)/255,(n&255)/255].map(c=>Math.pow(c,2.2))};
export const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
let seed=7; export const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647; export const reseed=s=>{seed=s};
export class Mesh{
  constructor(){this.p=[];this.n=[];this.c=[];this.m=[M.id()];this.smooth=false;this.jit=0}
  push(m){this.m.push(M.mul(this.m.at(-1),m));return this} pop(){this.m.pop();return this}
  at(m,f){this.push(m);f();this.pop();return this}
  tri(a,b,c,col,mat=[.8,0],nn){const m=this.m.at(-1);a=M.p(m,a);b=M.p(m,b);c=M.p(m,c);const f=norm(cross(sub(b,a),sub(c,a)));
    const j=this.jit?1+(rnd()-.5)*this.jit:1;const o=M.p(m,[0,0,0]);
    const N=nn?nn.map(v=>norm(sub(M.p(m,v),o))):[f,f,f];
    for(const[i,v]of[a,b,c].entries()){this.p.push(...v);this.n.push(...N[i]);this.c.push(col[0]*j,col[1]*j,col[2]*j,mat[0]*0+mat[1])}}
  quad(a,b,c,d,col,mat,nn){this.tri(a,b,c,col,mat,nn&&[nn[0],nn[1],nn[2]]);this.tri(a,c,d,col,mat,nn&&[nn[0],nn[2],nn[3]])}
  lathe(pr,seg,col,mat,o={}){const{sx=1,sz=1,from=0,to=1,cols}=o;
    for(let i=0;i<pr.length-1;i++){const[r0,y0]=pr[i],[r1,y1]=pr[i+1];const k=cols?cols[i]:col;
      const nr=(j)=>{const p=pr[Math.max(0,j-1)],q=pr[Math.min(pr.length-1,j+1)];return norm([q[1]-p[1],-(q[0]-p[0]),0])};const n0=nr(i),n1=nr(i+1);
      for(let s=0;s<seg;s++){const a=(from+(to-from)*s/seg)*6.28318,b=(from+(to-from)*(s+1)/seg)*6.28318,ca=Math.sin(a),sa=Math.cos(a),cb=Math.sin(b),sb=Math.cos(b);
        const P=(r,y,c,s)=>[r*c*sx,y,r*s*sz],A=P(r0,y0,ca,sa),B=P(r0,y0,cb,sb),C=P(r1,y1,cb,sb),D=P(r1,y1,ca,sa);
        const Nn=this.smooth&&[[n0[0]*ca,n0[1],n0[0]*sa],[n0[0]*cb,n0[1],n0[0]*sb],[n1[0]*cb,n1[1],n1[0]*sb],[n1[0]*ca,n1[1],n1[0]*sa]];
        if(r0>1e-4)this.tri(A,B,C,k,mat,Nn&&[Nn[0],Nn[1],Nn[2]]);if(r1>1e-4)this.tri(A,C,D,k,mat,Nn&&[Nn[0],Nn[2],Nn[3]])}}return this}
  box(w,h,d,col,mat,tw=1,td=1){const x=w/2,z=d/2,X=x*tw,Z=z*td;const a=[-x,0,-z],b=[x,0,-z],c=[x,0,z],e=[-x,0,z],A=[-X,h,-Z],B=[X,h,-Z],C=[X,h,Z],E=[-X,h,Z];
    this.quad(e,c,C,E,col,mat);this.quad(b,a,A,B,col,mat);this.quad(c,b,B,C,col,mat);this.quad(a,e,E,A,col,mat);this.quad(E,C,B,A,col,mat);this.quad(a,b,c,e,col,mat);return this}
  cone(r,h,seg,col,mat){return this.lathe([[r,0],[0,h]],seg,col,mat)}
  ball(r,col,mat,seg=8){const pr=[];const k=Math.max(4,seg*.6|0);for(let i=0;i<=k;i++){const a=-1.5708+3.14159*i/k;pr.push([Math.cos(a)*r,Math.sin(a)*r])}return this.lathe(pr,seg,col,mat)}
  tube(pts,r0,r1,seg,col,mat){for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1],d=norm(sub(b,a)),u=norm(cross(d,Math.abs(d[1])>.9?[1,0,0]:[0,1,0])),v=cross(d,u);const ra=r0+(r1-r0)*i/(pts.length-1),rb=r0+(r1-r0)*(i+1)/(pts.length-1);
      for(let s=0;s<seg;s++){const q=t=>add(mulS(u,Math.cos(t)),mulS(v,Math.sin(t)));const s0=q(s/seg*6.28318),s1=q((s+1)/seg*6.28318);const nn=this.smooth&&[s0,s1,s1,s0].map(x=>mulS(x,-1));
        this.quad(add(a,mulS(s1,ra)),add(a,mulS(s0,ra)),add(b,mulS(s0,rb)),add(b,mulS(s1,rb)),col,mat)}}return this}
  /** A thin blade: a flat leaf with thickness, base on the origin, pointing up. */
  blade(w,h,th,col,mat,lean=0){const p=[[-w/2,0],[w/2,0],[w*.62+lean,h*.45],[lean*1.6,h],[-w*.5+lean,h*.45]];for(let i=1;i<p.length-1;i++){this.tri([...p[0],th],[...p[i],th],[...p[i+1],th],col,mat);this.tri([...p[i+1],-th],[...p[i],-th],[...p[0],-th],col,mat)}
    for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];this.quad([...b,th],[...a,th],[...a,-th],[...b,-th],col,mat)}return this}
}
