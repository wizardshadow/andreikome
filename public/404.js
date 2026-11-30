(() => {
  const canvas=document.querySelector('#codefield'),ctx=canvas.getContext('2d'),pause=document.querySelector('.error-pause'),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(!ctx)return;
  const glyphs='01ABCDEF<>[]{}#%/\\-=+*:_ЖДЛИВАЦЯ';
  const auth=['HANDSHAKE','TOKEN_SCAN','ROUTE_LOOKUP','IDENTITY_CHECK','ACCESS_DENIED','RETRYING'];
  let width=0,height=0,dpr=1,columns=[],running=!reduced,last=0,authStep=0;
  function resize(){dpr=Math.min(devicePixelRatio||1,2);width=innerWidth;height=innerHeight;canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);canvas.style.width=width+'px';canvas.style.height=height+'px';ctx.setTransform(dpr,0,0,dpr,0,0);const count=Math.max(24,Math.floor(width/22));columns=Array.from({length:count},(_,i)=>({x:i*width/count,y:Math.random()*height,speed:18+Math.random()*44,length:5+Math.floor(Math.random()*16),seed:Math.random()*glyphs.length}))}
  function glyph(index,seed){return glyphs[(index+Math.floor(seed))%glyphs.length]}
  function panel(x,y,w,label,value){ctx.strokeStyle='rgba(255,75,23,.22)';ctx.strokeRect(x,y,w,42);ctx.fillStyle='rgba(255,75,23,.65)';ctx.font='9px ui-monospace,Consolas,monospace';ctx.fillText(label,x+8,y+13);ctx.fillStyle='rgba(255,113,63,.86)';ctx.font='12px ui-monospace,Consolas,monospace';ctx.fillText(value,x+8,y+31);ctx.fillRect(x+w-34,y+8,24,3)}
  function draw(time=0){ctx.fillStyle='#100704';ctx.fillRect(0,0,width,height);ctx.fillStyle='rgba(255,75,23,.05)';for(let y=0;y<height;y+=4)ctx.fillRect(0,y,width,1);
    ctx.font='11px ui-monospace,Consolas,monospace';columns.forEach((col,columnIndex)=>{for(let i=0;i<col.length;i++){const alpha=(1-i/col.length)*.36;ctx.fillStyle=`rgba(255,75,23,${alpha})`;ctx.fillText(glyph(i+columnIndex,col.seed+Math.floor(time/180)),col.x,col.y-i*15)}if(running){col.y+=col.speed/30;if(col.y-col.length*15>height){col.y=-20;col.seed=Math.random()*glyphs.length}}});
    const side=Math.min(250,width*.2);if(width>760){panel(42,120,side,'AUTH CHANNEL',auth[authStep%auth.length]);panel(width-side-42,height-178,side,'DECRYPT SEQUENCE',String((time/37)%1e6|0).padStart(6,'0'));ctx.strokeStyle='rgba(255,75,23,.14)';ctx.beginPath();ctx.moveTo(42,176);ctx.lineTo(42+side,176);ctx.lineTo(42+side+54,230);ctx.stroke()}
    ctx.fillStyle='rgba(255,75,23,.18)';for(let i=0;i<18;i++){const x=(i*83+Math.floor(time/70)*17)%Math.max(width,1),y=(i*137+53)%Math.max(height,1);ctx.fillRect(x,y,2+(i%4)*3,2)}
  }
  function frame(time){if(time-last>33){draw(time);last=time;if(Math.floor(time/900)!==authStep)authStep=Math.floor(time/900)}if(running)requestAnimationFrame(frame)}
  pause.addEventListener('click',()=>{running=!running;pause.setAttribute('aria-pressed',String(!running));pause.textContent=running?'[ пауза ]':'[ продолжить ]';if(running)requestAnimationFrame(frame);else draw(last)});
  addEventListener('resize',()=>{resize();draw(last)},{passive:true});resize();draw(0);if(running)requestAnimationFrame(frame);
})();
clearTimeout(window._loaderFallback);
window.AndreikoShell?.boot(window.normalizeSiteContent(structuredClone(window.SITE_DEFAULTS)));
