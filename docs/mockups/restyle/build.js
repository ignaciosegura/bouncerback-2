// Source of the restyle proposal mockups (Phase 83). Not game code.
// In an empty folder outside the repo: node <repo>/docs/mockups/restyle/build.js <repo>
// It writes m.html there; open it at 1920x1080 with #game, #danger or #menu and screenshot it.
const fs=require('fs'),R=process.argv[2];
const b=p=>fs.readFileSync(R+'/'+p).toString('base64');
fs.writeFileSync('m.html',`<!doctype html><body style="margin:0"><canvas id=c width=1920 height=1080></canvas><script>
const FONT='data:font/ttf;base64,${b('assets/fonts/c64_angled.ttf')}',LOGO='data:image/svg+xml;base64,${b('assets/images/game_logo_white.svg')}';
const mode=location.hash.slice(1)||'game';
const g=c.getContext('2d'),TAU=Math.PI*2;
let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
const danger=mode==='danger';
function bg(){const gr=g.createLinearGradient(0,0,0,1080);
 const s=danger?[[0,'#12060a'],[.55,'#22070d'],[.8,'#4a0710'],[1,'#7a0f14']]:[[0,'#07121c'],[.55,'#0b1424'],[.8,'#0b2a57'],[1,'#0a6f9e']];
 s.forEach(a=>gr.addColorStop(...a));g.fillStyle=gr;g.fillRect(0,0,1920,1080);
 for(let i=0;i<1500;i++){const r=rnd()**6*3+.5;g.fillStyle='rgba(225,240,255,'+(.15+rnd()*.5)+')';g.beginPath();g.arc(rnd()*1920,rnd()*1080,r,0,TAU);g.fill();}}
function glow(color,blur,fn,n=2){g.save();g.shadowColor=color;g.shadowBlur=blur;for(let i=0;i<n;i++)fn();g.restore();}
function dome(x,y,s,a){g.save();g.translate(x,y);g.scale(s,s);g.translate(-1623,-925);g.globalAlpha=a;
 const outer=new Path2D();outer.moveTo(1623,925);outer.bezierCurveTo(900,960,300,1700,180,2500);outer.lineTo(1623,2500);outer.closePath();
 g.save();g.clip(outer);g.strokeStyle=danger?'#ffd9d9':'#fff';g.shadowColor=danger?'#ff2238':'#11b8ff';g.shadowBlur=22;g.lineWidth=9;
 for(let k=0;k<13;k++){const lx=1375-k*92,ey=1420+k*165,my=(928+ey)/2;g.beginPath();g.moveTo(1575,928);
  g.bezierCurveTo(1575-(1575-lx)*.55,945,lx,my-(my-928)*.55,lx,my);g.bezierCurveTo(lx,my+(ey-my)*.55,1623-(1623-lx)*.55,ey,1623,ey);g.stroke();}
 for(let k=0;k<8;k++){const d=k*170;g.beginPath();g.moveTo(1623,925+d);g.bezierCurveTo(900,960+d,300,1700+d,180,2500+d);g.stroke();}
 g.restore();g.lineWidth=16;g.stroke(outer);g.restore();}
function atom(x,y,r,fill,halo,ang,len){ // ang: direction of travel
 const dx=Math.cos(ang),dy=Math.sin(ang),tx=x-dx*len,ty=y-dy*len;
 const gr=g.createLinearGradient(x,y,tx,ty);gr.addColorStop(0,halo);gr.addColorStop(1,halo+'00');
 g.fillStyle=gr;g.beginPath();g.moveTo(x-dy*r*.55,y+dx*r*.55);g.lineTo(tx,ty);g.lineTo(x+dy*r*.55,y-dx*r*.55);g.fill();
 g.fillStyle=fill;for(let i=0;i<5;i++){const t=r*1.6+rnd()*len*.4,o=(rnd()-.5)*r;g.beginPath();g.arc(x-dx*t-dy*o,y-dy*t+dx*o,1.5+rnd()*3,0,TAU);g.fill();}
 glow(halo,34,()=>{g.fillStyle=halo;g.beginPath();g.arc(x,y,r+5,0,TAU);g.fill();},3);
 g.fillStyle=fill;g.beginPath();g.arc(x,y,r,0,TAU);g.fill();}
const CY=danger?'#ff3348':'#18e0e0',MG='#c0469e';
function arc(r,a0,a1,w,col,dy=0){g.strokeStyle=col;g.lineWidth=w;g.beginPath();g.arc(960,540+dy,r,a0*TAU/360,a1*TAU/360);g.stroke();}
function paddle(a0,a1){arc(335,a0,a1,20,MG,7);glow(CY,28,()=>arc(335,a0,a1,20,'#fff'),3);}
function text(t,x,y,px,col='#fff'){g.font=px+'px C64';g.textAlign='center';g.textBaseline='top';g.fillStyle=MG;g.fillText(t,x,y+3);glow(CY,12,()=>{g.fillStyle=col;g.fillText(t,x,y);});}
(async()=>{const f=new FontFace('C64','url('+FONT+')');await f.load();document.fonts.add(f);
const logo=new Image();logo.src=LOGO;await logo.decode();bg();
if(mode==='menu'){
 const w=1300,h=w*221/2500,x=110,y=110;
 const t=document.createElement('canvas');t.width=w;t.height=h+2;const tg=t.getContext('2d');tg.drawImage(logo,0,0,w,h);tg.globalCompositeOperation='source-in';tg.fillStyle=MG;tg.fillRect(0,0,w,h+2);
 g.drawImage(t,x,y+9);glow(CY,30,()=>g.drawImage(logo,x,y,w,h),3);
 ['PLAY','SETTINGS','HOW TO PLAY','CREDITS'].forEach((s,i)=>{const by=390+i*100;g.fillStyle='rgba(7,18,28,.75)';g.fillRect(110,by,420,64);
  glow(CY,i?6:22,()=>{g.strokeStyle=i?'rgba(255,255,255,.7)':'#fff';g.lineWidth=2;g.strokeRect(110,by,420,64);});text(s,320,by+16,32);});
 atom(700,800,48,'#fff','#c0469e',-2.4,420);
}else{

 glow(CY,18,()=>arc(335,0,360,3,'#fff'),2);
 paddle(-114,-90);paddle(-42,-17);
 glow(CY,20,()=>arc(25,0,360,3,'#fff'),2);
 const at=(a,d)=>[960+Math.cos(a)*d,540+Math.sin(a)*d];
 let p=at(-2.25,190);atom(...p,20,'#fff','#c0469e',-2.25,150);
 p=at(-.5,262);atom(...p,20,'#ffff00','#d6b800',-.5,170);
 p=at(1.35,185);atom(...p,20,'#ff7a00','#e04a00',1.35,140);
 p=at(2.75,215);atom(...p,20,'#bb00ff','#8a00d0',2.75,210);
 const hud=(t,x,y)=>{g.font='24px C64';g.textAlign='center';g.textBaseline='top';g.fillStyle='#fff';g.fillText(t,x,y);};hud('SCORE',143,96,24);hud('240',143,120,24);hud('TIME',960,96,24);hud('720',960,120,24);hud('HI-SCORE',1748,96,24);hud('14790',1748,120,24);
 for(let i=0;i<(danger?1:4);i++){g.fillStyle='#fff';g.beginPath();g.arc(110+i*35,969,12,0,TAU);g.fill();}
}
document.title='ok';})();
</script>`);
