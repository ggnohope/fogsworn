/** What every surface shares: the air between it and you, and how light becomes a colour on screen. */
const AIR = `
uniform vec3 uEye, uMoonDir, uMoon, uWarm, uFog; uniform vec4 uMood; uniform float uVeil; // mood: blood, dawn, time, exposure
vec3 tone(vec3 c){
  c*=1.95*uMood.w; c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.); c=pow(c,vec3(1./2.2));
  float l=dot(c,vec3(.3,.6,.1)); c=mix(vec3(l),c,1.10); c=mix(c,c*vec3(.93,1.,1.07),(1.-smoothstep(0.,.5,l))*(1.-uMood.x));
  return c+(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/200.;
}
vec3 air(vec3 c,vec3 p){
  vec3 d=p-uEye; float D=length(d); d/=D; float far=max(D-9.,0.);
  float low=exp(-max(p.y+.2,0.)*.55), f=1.-exp(-far*(.006+.014*low)-max(length(p.xz)-8.,0.)*.040*low);
  float g=max(dot(d,vec3(-.1786,.1701,-.9640)),0.); g*=g*g; vec3 fog=uFog*(1.+1.3*g*g); // brighter toward the moon
  if(uVeil>0.){ // mist climbing over the table: its top is uneven and drifts
    float w=sin(p.x*1.3+uMood.z*.5)*sin(p.z*1.1-uMood.z*.4)*.22, h=uVeil*3.4+w; f=1.-(1.-f)*(1.-smoothstep(h,h-1.5,p.y)*min(uVeil*1.6,1.)*(1.-exp(-D*(.18+.55*uVeil)))); fog*=1.+uVeil*(1.1-1.55*uMood.x); }
  return mix(c,fog,f);
}`;
/** Up to six moving lights: lanterns, shining swords, the red glow of the last phase. */
const LAMPS = `uniform int uLamps; uniform vec4 uLampAt[6]; uniform vec3 uLampCol[6];`;
const SHADE = `uniform sampler2DShadow uShadow; uniform mat4 uSun; uniform float uShade;
float shade(vec3 p){ if(uShade<.5) return 1.; vec3 s=(uSun*vec4(p,1.)).xyz*.5+.5; if(any(lessThan(s,vec3(0.)))||any(greaterThan(s,vec3(1.)))) return 1.;
  const float e=1./1024.; s.z-=.0022; return (texture(uShadow,s+vec3(-e,-.4*e,0.))+texture(uShadow,s+vec3(e,.4*e,0.))+texture(uShadow,s+vec3(-.4*e,e,0.))+texture(uShadow,s+vec3(.4*e,-e,0.)))*.25; }`;

export const RUINS_V = `layout(location=0) in vec3 aP; layout(location=1) in vec2 aUv; layout(location=2) in vec4 aN; layout(location=3) in float aId;
uniform mat4 uVP; uniform vec4 uBox; uniform float uWide; uniform vec2 uShift[13]; out vec3 wp, wn; out vec2 uv;
// the table is stretched to seat everyone; its candles only move outward
void main(){ wp=aP*uBox.w+uBox.xyz; if(aId<.5) wp.xz*=uWide; else wp.xz+=uShift[int(aId+.5)]; wn=aN.xyz; uv=aUv; gl_Position=uVP*vec4(wp,1.); }`;
export const RUINS_F = `in vec3 wp, wn; in vec2 uv; out vec4 o;
uniform sampler2D uMoonMap, uWarmMap, uFloor; uniform vec2 uFloorMap, uTable; uniform vec3 uPools[5];
${AIR}${LAMPS}${SHADE}
void main(){
  vec3 m=texture(uMoonMap,uv).rgb, w=texture(uWarmMap,uv).rgb; m*=m*1.2; w*=w*2.;
  vec3 n=normalize(wn), v=normalize(uEye-wp); float wet=0.; float s=1.;
  if(n.y>.5&&wp.y<1.1){ s=shade(wp+vec3(0.,.02,0.));
    if(wp.y<.12){ vec3 t=texture(uFloor,(wp.xz+uFloorMap.x)*uFloorMap.y).rgb; vec2 q=t.rg*2.-1.; n=vec3(q.x,sqrt(max(.05,1.-dot(q,q))),q.y); wet=t.b;
      // the table's own shadow, worked out here because the table changes size
      s=min(s,smoothstep(uTable.x-.14,uTable.x+.14,length(wp.xz-uMoonDir.xz*-1./uMoonDir.y*(1.-wp.y)))); float under=smoothstep(uTable.x*.6,uTable.x*1.12,length(wp.xz)); m*=mix(.32,1.,under); w*=mix(.5,1.,under); } }
  float lit=smoothstep(.012,.05,dot(m,vec3(.33)));
  vec3 c=m*uMoon*mix(1.,mix(.34,1.,s),lit)+w*uWarm;
  if(dot(wp.xz,wp.xz)<64.) for(int i=0;i<uLamps;i++){ vec3 d=uLampAt[i].xyz-wp; float q=dot(d,d); c+=uLampCol[i]*vec3(.17,.155,.14)*max(dot(n,d)/sqrt(q),0.)/(1.+q*uLampAt[i].w*2.2)*(uLampAt[i].y>1.&&wp.y<.9?smoothstep(uTable.x*.86,uTable.x*1.2,length(wp.xz)):1.); }
  if(wet>.04){ vec3 r=reflect(-v,normalize(mix(vec3(0.,1.,0.),n,.55))); float g=pow(max(dot(r,uMoonDir),0.),40.)*.5*s;
    vec3 k=uMoon*vec3(.75,1.13,1.45)*g+uFog*.35*pow(1.-max(v.y,0.),3.); for(int i=0;i<5;i++){ vec3 d=uPools[i]-wp; float q=dot(d,d); k+=uWarm*vec3(1.,.42,.13)*pow(max(dot(r,d)/sqrt(q),0.),46.)*3./(1.+q*.5); } c+=k*wet; }
  o=vec4(tone(air(c,wp)),1.);
}`;

/** Knights, chairs and props. Arms bend at the shoulder in the vertex shader; the weight sits in the normal's fourth byte. */
const BEND = `uniform vec4 uBox, uArm; uniform float uBreath, uPalms;
vec3 bend(vec3 p,inout vec3 n,float w){ if(uBreath>0.) p.xz*=1.+uBreath*smoothstep(.6,1.1,p.y)*smoothstep(1.45,1.2,p.y); float a=abs(w); if(a<.01) return p;
  float s=sign(w); if(uPalms>0.&&a>.5){ float t=-uPalms*s*1.5*smoothstep(.54,.74,p.z), c1=cos(t), s1=sin(t); vec2 h=vec2(.31*s,1.035); mat2 r=mat2(c1,s1,-s1,c1); p.xy=r*(p.xy-h)+h; n.xy=r*n.xy; } // palms turn to face each other
  vec2 k=(w>0.?uArm.xy:uArm.zw)*a; vec3 c=vec3(.40*s,1.14,0.); p-=c; float cy=cos(k.y*s),sy=sin(k.y*s),cx=cos(k.x),sx=sin(k.x);
  mat3 R=mat3(cy,0.,-sy,0.,1.,0.,sy,0.,cy)*mat3(1.,0.,0.,0.,cx,-sx,0.,sx,cx); n=R*n; return R*p+c; }`;
export const MODEL_V = `layout(location=0) in vec3 aP; layout(location=1) in vec2 aAoMat; layout(location=2) in vec4 aN; layout(location=3) in vec3 aC;
uniform mat4 uVP, uW; out vec3 wp, op, wn, vc; out float ao; out vec3 rp; flat out int mt; ${BEND}
void main(){ rp=aP*uBox.w+uBox.xyz; vec3 n=aN.xyz, p=bend(aP*uBox.w+uBox.xyz,n,aN.w); op=aP*uBox.w; vec4 w=uW*vec4(p,1.); wp=w.xyz; wn=mat3(uW)*n; vc=aC*aC; ao=aAoMat.x/255.; mt=int(aAoMat.y+.5); gl_Position=uVP*w; }`;
export const MODEL_F = `in vec3 wp, op, wn, vc; in float ao; in vec3 rp; flat in int mt; out vec4 o;
uniform sampler2D uGrain; uniform vec3 uCloak, uFur, uEyes; uniform float uFade, uGlow, uRim, uBump, uOnlyArms; uniform vec2 uTable;
${AIR}${LAMPS}${SHADE}
vec3 lamp(vec3 n,vec3 v,vec3 l,vec3 a,vec3 f0,float r,float me){ vec3 h=normalize(l+v); float nl=max(dot(n,l),0.), nh=max(dot(n,h),0.), vh=max(dot(v,h),0.), k=r*r; k*=k; float d=nh*nh*(k-1.)+1.; return (a*(1.-me)+f0*k/(d*d*max(vh*vh,.1)*(4.*r+2.)))*nl; }
void main(){
#ifdef FADE
  if(uOnlyArms>.5&&(rp.z<.34||rp.y<.86)) discard; // your own forearms, cut off cleanly at the sleeve
  if(uFade<1.){ float d=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); if(d>=uFade) discard; }
#endif
  vec3 n=normalize(wn), v=normalize(uEye-wp); if(!gl_FrontFacing) n=-n;
  if(mt==6){ vec3 e=uGlow>0.?vec3(1.,.42,.10)*2.6*uGlow:uEyes; o=vec4(tone(e),1.); return; }
  vec3 b=abs(n); vec2 t=b.y>b.x&&b.y>b.z?op.xz:b.x>b.z?op.zy:op.xy; vec4 g=texture(uGrain,t*1.7), f=texture(uGrain,t*vec2(3.4,3.4)+.37);
  vec3 a=vc; float r=.8, me=0., sh=0., H=0.;
  if(mt==0){ a=uCloak*(.42+.62*g.r)*(.8+.4*f.g); r=.88; sh=.55; H=.010*g.r+.002*f.g; float q=atan(op.x-.55,op.z-.62)*7., y=op.y; float tr=smoothstep(.012,0.,abs(y-.095))+smoothstep(.012,0.,abs(y-.185))+smoothstep(.2,.12,abs(fract(q)-.5)+abs(y-.14)*9.-.1); tr=clamp(tr,0.,1.)*step(op.y,.21); a=mix(a,vec3(.42,.23,.065),tr*.85); r=mix(r,.42,tr); me=tr*.7; }
  else if(mt==1){ float u=smoothstep(.5,.72,g.r); me=1.-.5*u; r=mix(.34,.6,u)+.10*f.g; a=mix(a*1.2,a*vec3(.55,.42,.34),u*.7); H=.004*f.a+.002*f.g; }
  else if(mt==2){ me=1.; r=.28+.18*f.g; a*=1.15*(.7+.55*g.r); H=.002*f.a; }
  else if(mt==3){ float k=texture(uGrain,vec2(atan(op.x-.45,op.z-.6)*1.3,op.y*2.2)).b; a=(uFur.x<0.?vc:uFur)*(.35+1.2*k); r=.95; sh=.8; H=.016*k; }
  else if(mt==4){ r=.5; a*=.6+.7*g.r; H=.004*f.b; }
  else if(mt==5){ r=.6; a*=.6+.8*g.r; H=.003*f.g; }
  else if(mt==7){ r=.45; }
  else if(mt==8){ float c=smoothstep(.007,0.,abs(g.r-.47)); a*=(.75+.95*g.r)*(1.-.4*c)*(.8+.4*f.g); r=.82; H=.012*g.r+.003*f.g-.003*c; }
  else if(mt==12){ me=1.; r=.2+.14*f.b; a*=1.1; }
  if(uBump>0.){ vec3 px=dFdx(wp), py=dFdy(wp), r1=cross(py,n), r2=cross(n,px); float dt=dot(px,r1); vec3 gr=(dFdx(H)*r1+dFdy(H)*r2)*sign(dt); n=normalize(abs(dt)*n-gr*uBump); }
  if(!gl_FrontFacing) a*=.12;
  vec3 f0=mix(vec3(.04),a,me); float s=shade(wp+normalize(wn)*.05);
  vec3 c=uMoon*vec3(.754,1.134,1.45)*lamp(n,v,uMoonDir,a,f0,r,me)*s*mix(.6,1.,ao);
  vec3 d=vec3(0.,1.55,.02)-wp; float q=dot(d,d), oc=1.; if(wp.y<.96) oc=smoothstep(uTable.x*.875,uTable.x*1.15,length(mix(wp.xz,vec2(0.),(1.-wp.y)/(1.55-wp.y))));
  c+=uWarm*uTable.y*vec3(1.,.332,.063)*6.6*oc/(1.+q*.88)*(lamp(n,v,d/sqrt(q),a,f0,r,me)+a*(1.-me)*.08)*mix(.45,1.,ao);
  for(int i=0;i<uLamps;i++){ d=uLampAt[i].xyz-wp; q=dot(d,d); c+=uLampCol[i]/(1.+q*uLampAt[i].w*2.2)*lamp(n,v,d/sqrt(q),a,f0,r,me); }
  vec3 up=mix(vec3(.014,.018,.022),vec3(.050,.078,.108),n.y*.5+.5); up=mix(up,up*vec3(2.,.6,.65),uMood.x); up=mix(up,up*vec3(1.9,1.35,1.),uMood.y); c+=a*(1.-me*.8)*up*1.15*ao;
  float nv=max(dot(n,v),0.); vec3 R=reflect(-v,n), F=f0+(max(vec3(1.-r),f0)-f0)*pow(1.-nv,5.);
  vec3 E=mix(vec3(.010,.016,.024),mix(vec3(.05,.085,.12),vec3(.018,.03,.05),smoothstep(0.,.9,R.y)),smoothstep(-.25,.3,R.y))+uMoon*vec3(.75,1.13,1.45)*.09*pow(max(dot(R,uMoonDir),0.),mix(60.,3.,r)); E=mix(E,E*vec3(2.2,.6,.6),uMood.x);
  c+=E*F*1.5*ao; if(me>.4) c+=a*uWarm*vec3(1.,.55,.22)*.34*pow(max(dot(R,normalize(vec3(0.,1.25,0.)-wp)),0.),mix(22.,4.,r))*ao;
  c+=a*sh*pow(1.-nv,2.6)*(uMoon*.12*s+vec3(.02,.028,.036)); c+=uEyes*uRim*pow(1.-nv,3.)*.25;
  if(mt==12) c+=vec3(1.,.55,.16)*uGlow*1.1*(.35+.65*nv);
  o=vec4(tone(air(c,wp)),1.);
}`;
/** Throwing pixels away slows every phone down, so only a knight in the mist is drawn with it. */
export const MODEL_FADE_F = `#define FADE\n${MODEL_F}`;
export const DEPTH_V = `layout(location=0) in vec3 aP; layout(location=2) in vec4 aN; uniform mat4 uSun, uW; ${BEND} void main(){ vec3 n=aN.xyz; gl_Position=uSun*uW*vec4(bend(aP*uBox.w+uBox.xyz,n,aN.w),1.); }`;
export const DEPTH_F = `void main(){}`;

export const SKY_V = `out vec2 q; void main(){ q=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); gl_Position=vec4(q,1.,1.); }`;
export const SKY_F = `in vec2 q; out vec4 o; uniform vec3 uRight, uUp, uFwd; uniform float uTurn; uniform sampler2D uSky, uGrain; ${AIR}
void main(){
  vec3 d=normalize(uFwd+uRight*q.x+uUp*q.y); vec3 c; float az=atan(d.x,-d.z)+uTurn, el=asin(d.y); az-=6.2831853*floor(az/6.2831853+.5);
  if(d.y>-.006){ // the picture covers 200 degrees; behind you it folds back on itself, and both ends melt together
    float u=az/3.4907+.5, v=1.-(el+.015)/.95, over=max(abs(az)-1.6,0.), side=sign(az); if(over>0.) u=.5+side*(.4584-over*.16);
    c=texture(uSky,vec2(u,v)).rgb; if(over>.4) c=mix(c,texture(uSky,vec2(1.-u,v)).rgb,.5*smoothstep(.4,1.5416,over)); c*=c*1.6; }
  else{ float t=-(uEye.y+.9)/d.y; vec2 p=uEye.xz+d.xz*t; float T=uMood.z*.018; float a=texture(uGrain,p*vec2(.035,.11)+vec2(T,T*.6)).r, b=texture(uGrain,p*vec2(.09,.26)-vec2(T*1.7,T)).r, w=a+b-1.;
    float path=exp(-pow(abs(az+w*.25)*6.5,2.))*smoothstep(.02,.30,w+.17)*exp(-t*.004); c=vec3(.006,.013,.019)+vec3(.02,.034,.045)*smoothstep(-.1,.35,w)+vec3(.75,1.13,1.45)*uMoon*.30*path; c=mix(c,vec3(.0145,.031,.044),1.-exp(-t*.02)); }
  float disc=smoothstep(.10,.30,dot(c,vec3(.33)))*step(0.,d.y); c*=mix(vec3(1.),uMoon/max(uMoon.b,.01),.8); c=mix(c,c*vec3(1.7,.36,.38)+vec3(.010,0.,0.),uMood.x); c=mix(c,vec3(1.0,.012,.006)*(.35+.65*disc),disc*uMood.x); c=mix(c,c*vec3(1.1,1.,.9)+mix(vec3(.24,.095,.036),vec3(.022,.052,.095),smoothstep(.0,.30,abs(el)))*(d.y>0.?1.:.42),uMood.y);
  float haze=exp(-abs(d.y)*9.)*.35; c=mix(c,uFog*1.2,haze); if(uVeil>0.) c=mix(c,uFog*(2.1-1.55*uMood.x),smoothstep(uVeil*1.15,uVeil*1.15-.7,d.y)*uVeil); o=vec4(tone(c),1.);
}`;

/** Flames, halos, mist and soft contact shadows, all in one instanced draw. Colour is premultiplied; alpha 0 adds light. */
export const SPRITE_V = `layout(location=0) in vec3 aAt; layout(location=1) in vec4 aSize; layout(location=2) in vec4 aCol; // size: w, h, kind, phase
uniform mat4 uVP; uniform vec3 uRight, uUp; uniform vec3 uEye, uMoonDir, uFog; out vec2 q; out vec4 c; out vec3 wp, mist; flat out float kind; flat out float ph;
void main(){ q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; kind=aSize.z; ph=aSize.w; c=aCol; vec3 r=normalize(uRight), u=normalize(uUp); if(kind<.5||kind>5.5){ r=vec3(1.,0.,0.); u=vec3(0.,0.,-1.); } else if(kind<1.5) u=vec3(0.,1.,0.);
  wp=aAt+r*q.x*aSize.x+u*q.y*aSize.y; mist=uFog*aCol.rgb*(1.+pow(max(dot(normalize(wp-uEye),vec3(uMoonDir.x*.3,.1,uMoonDir.z)),0.),6.)); gl_Position=uVP*vec4(wp,1.); }`;
export const SPRITE_F = `in vec2 q; in vec4 c; in vec3 wp, mist; flat in float kind, ph; out vec4 o; uniform sampler2D uGrain; ${AIR}
void main(){
  float r=length(q), T=uMood.z;
  if(kind<.5){ o=vec4(0.,0.,0.,c.a*pow(max(1.-r,0.),1.3)); return; } // contact shadow
  if(kind<1.5){ // flame
    float y=q.y*.5+.5, s=(texture(uGrain,vec2(ph*.37,y*.12-T*.22+ph)).r-.5)*.9*y; float w=.62*pow(max(1.-y,0.),.62)*pow(y+.02,.28); float k=smoothstep(w,w*.35,abs(q.x*.8+s)); vec3 f=mix(vec3(1.,.36,.05),vec3(1.,.78,.34),k*(1.-y*.6)); f=mix(vec3(.12,.2,.75),f,smoothstep(.02,.24,y)); float a=k*smoothstep(0.,.08,y); o=vec4(f*c.rgb*a,a*.25); return; }
  if(kind<2.5){ float g=max(1.-r,0.); o=vec4(c.rgb*(g*g*.55+pow(g,6.)*.9),0.); return; } // halo
  if(kind>4.5&&kind<5.5){ // the red moon behind a strike
    float a=smoothstep(1.,.985,r), k=.35+1.1*texture(uGrain,q*.23+.31).r-.45*texture(uGrain,q*.6+.1).r; vec3 m=c.rgb*k*(.55+.45*sqrt(max(1.-r*r,0.))); o=vec4(tone(m)*a,a); return; }
  vec2 u=kind>5.5?wp.xz*.075:vec2(wp.x*.06+ph,wp.y*.13); float a=texture(uGrain,u+vec2(T*.0055,T*.002+ph)).r, b=texture(uGrain,u*1.9-vec2(T*.008,ph)).r, m=smoothstep(.36,.78,a*.62+b*.5);
  if(kind>6.5) m=smoothstep(.30,.72,a*.62+b*.5)*smoothstep(1.,.62,r);
  else if(kind>5.5){ float R=length(wp.xz); m*=smoothstep(4.2,6.8,R)*smoothstep(15.,9.,R)*smoothstep(6.5,1.5,wp.z); }
  else if(kind>3.5&&kind<4.5){ m=(.35+.65*m)*smoothstep(1.,.2,abs(q.x))*smoothstep(1.,.55,q.y)*smoothstep(-1.,-.2,q.y); o=vec4(c.rgb*uMoon*m,0.); return; } // moon shaft
  else m*=smoothstep(1.,.35,r);
  float k=m*c.a; if(k<.004) discard;
  vec3 f=mist; if(kind>5.5) f+=uWarm*vec3(1.,.42,.13)*.16*exp(-.22*dot(wp.xz,wp.xz));
  o=vec4(tone(f)*k,k);
}`;
