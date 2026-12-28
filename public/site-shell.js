(() => {
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const chars='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!<>-_[]{}—+=*';
  const q=s=>document.querySelector(s),make=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node};
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  function revealText(el,duration=600){
    if(!el||el.dataset.revealing==='1')return Promise.resolve();
    const value=el.dataset.original||el.textContent;el.dataset.original=value;el.dataset.revealing='1';el.setAttribute('aria-label',value);el.textContent='';
    const letters=[];let lastWord=null;value.split(/(\s+)/u).filter(Boolean).forEach(token=>{const space=/^\s+$/u.test(token);if(space&&lastWord){[...token].forEach(char=>{const cell=make('span','letter');cell.dataset.char=char===' '?'\u00a0':char;const glyph=make('span','glyph',cell.dataset.char);cell.append(glyph);lastWord.append(cell);letters.push(cell)});return}lastWord=make('span','word');[...token].forEach(char=>{const cell=make('span','letter');cell.dataset.char=space?(char===' '?'\u00a0':char):char;const glyph=make('span','glyph',cell.dataset.char);cell.append(glyph);lastWord.append(cell);letters.push(cell)});el.append(lastWord)});
    if(reduced){el.textContent=value;el.dataset.revealing='';return Promise.resolve()}
    const start=performance.now(),step=Math.max(4,(duration-140)/Math.max(1,letters.length));return new Promise(resolve=>{const tick=now=>{const elapsed=now-start;letters.forEach((cell,index)=>{const phase=elapsed-index*step,glyph=cell.firstElementChild;if(phase<0)glyph.textContent='\u00a0';else if(phase<140){glyph.textContent=chars[Math.floor(Math.random()*chars.length)];cell.classList.add('flash')}else{glyph.textContent=cell.dataset.char;cell.classList.remove('flash')}});if(elapsed<duration)requestAnimationFrame(tick);else{el.textContent=value;el.dataset.revealing='';resolve()}};requestAnimationFrame(tick)});
  }
  function renderNavigation(content,current='/'){
    const nav=q('.sticky-navigation');if(!nav)return;nav.replaceChildren();const links=[[content.hero.worksLabel||'Наши работы','/works/'],['Кто я такой','/#about'],['Как я работаю','/#process'],['С кем я работаю','/#principles'],['Контакты','/#site-footer']];
    for(const [label,href] of links){const link=make('a','fx',label);link.href=href;if(href===current)link.setAttribute('aria-current','page');nav.append(link)}
    const socials=q('.sticky-socials');if(socials){socials.replaceChildren();for(const item of content.hero.socials||[]){if(!item.label?.trim())continue;const node=make(item.url?'a':'span','',item.label);if(item.url){node.href=item.url;node.target='_blank';node.rel='noopener noreferrer'}socials.append(node)}}
  }
  function renderFooter(content){
    const footer=q('.site-footer');if(!footer)return;const email=footer.querySelector('.site-footer-email'),address=content.contacts.email?.replace(/^mailto:/i,'')||'info@andreiko.me';email.textContent=address;email.href='mailto:'+address;footer.querySelector('.site-footer-cta').href='/order/';if(content.contacts.telegram)footer.querySelector('.site-footer-telegram').href=content.contacts.telegram;
    const socials=footer.querySelector('.site-footer-socials');socials.replaceChildren();for(const item of content.hero.socials||[]){if(!item.label?.trim())continue;const node=make(item.url?'a':'span','',item.label);if(item.url){node.href=item.url;node.target='_blank';node.rel='noopener noreferrer'}socials.append(node)}
  }
  function initMenu(){
    const header=q('.sticky-header');if(!header||header.dataset.ready)return;header.dataset.ready='1';const toggle=header.querySelector('.hero-menu-toggle'),menu=header.querySelector('.sticky-menu');if(!toggle||!menu)return;const pixels=make('div','sticky-menu-pixels');pixels.setAttribute('aria-hidden','true');for(let i=0;i<80;i++){const tile=make('span');tile.style.setProperty('--pixel-delay',`${Math.round(((i*37)%80)*299/79)}ms`);pixels.append(tile)}menu.append(pixels);const set=open=>{if(open)void menu.offsetHeight;header.classList.toggle('is-menu-open',open);toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?'Закрыть меню':'Открыть меню')};toggle.addEventListener('click',()=>set(toggle.getAttribute('aria-expanded')!=='true'));menu.addEventListener('click',event=>{if(event.target.closest('a'))set(false)});document.addEventListener('pointerdown',event=>{if(toggle.getAttribute('aria-expanded')==='true'&&!header.contains(event.target))set(false)});document.addEventListener('keydown',event=>{if(event.key==='Escape')set(false)})
  }
  function initFooterDecoder(){
    const button=q('.site-footer-code');
    if(!button||button.dataset.ready)return;
    const text=button.querySelector('span'),encoded=Array.from(text.textContent.trim());
    let decoded='';
    try{decoded=new TextDecoder().decode(Uint8Array.from(atob(encoded.join('')),char=>char.charCodeAt(0)))}catch{return}
    button.dataset.ready='1';
    const slots=encoded.map(char=>{const cell=make('span','',char);return cell});
    text.replaceChildren(...slots);
    text.classList.add('site-footer-code-slots');
    const scrambleWidth=18,guesses=encoded.map(original=>{const choices=Array.from(chars).filter(char=>char!==original),count=1+Math.floor(Math.random()*3);return Array.from({length:count},()=>choices.splice(Math.floor(Math.random()*choices.length),1)[0])});
    let clearText=Array.from(decoded),position=0,target=0,frame;
    function render(){
      const edge=position*(slots.length-1+scrambleWidth);
      slots.forEach((cell,index)=>{const phase=edge-index,clear=clearText[index]??'';let char=encoded[index];if(phase>=scrambleWidth)char=clear;else if(phase>0){const candidates=guesses[index];char=candidates[Math.floor(phase/scrambleWidth*candidates.length)]}if(cell.textContent!==char)cell.textContent=char;cell.classList.toggle('is-decoded',phase>=scrambleWidth);cell.style.opacity=!clear&&phase>0&&phase<scrambleWidth?String(1-phase/scrambleWidth):''});
    }
    function wrapDecoded(){
      const columns=getComputedStyle(text).gridTemplateColumns.split(' ').length;
      if(columns<2)return;
      const aligned=[];
      for(const word of decoded.split(' ')){const letters=Array.from(word),space=aligned.length%columns;if(space&&space+letters.length>columns)aligned.push(...Array(columns-space).fill(' '));aligned.push(...letters);if(aligned.length%columns)aligned.push(' ')}
      clearText=aligned;render();
    }
    function update(){
      const showDecoded=button.matches(':hover, :focus-visible'),next=Number(showDecoded);
      if(target===next)return;
      target=next;cancelAnimationFrame(frame);button.setAttribute('aria-label',showDecoded?decoded:'Зашифрованный текст');
      if(reduced){position=target;render();return}
      const start=performance.now(),from=position,duration=2000*Math.abs(target-from);
      const draw=now=>{const progress=duration?Math.min(1,(now-start)/duration):1;position=from+(target-from)*progress;render();if(progress<1)frame=requestAnimationFrame(draw)};
      frame=requestAnimationFrame(draw);
    }
    wrapDecoded();
    if('ResizeObserver'in window)new ResizeObserver(wrapDecoded).observe(text);
    button.addEventListener('pointerenter',update);button.addEventListener('pointerleave',update);button.addEventListener('focus',update);button.addEventListener('blur',update);
  }
  function initGrain(){
    const canvas=q('#grain');if(!canvas||canvas.dataset.ready)return;canvas.dataset.ready='1';const context=canvas.getContext('2d');if(!context)return;const size=192,frames=Array.from({length:6},()=>{const tile=document.createElement('canvas');tile.width=tile.height=size;const ctx=tile.getContext('2d'),pixels=ctx.createImageData(size,size);for(let i=0;i<pixels.data.length;i+=4){const value=Math.random()<.5?0:255;pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=value;pixels.data[i+3]=80+Math.floor(Math.random()*176)}ctx.putImageData(pixels,0,0);return context.createPattern(tile,'repeat')});const draw=()=>{context.clearRect(0,0,canvas.width,canvas.height);context.fillStyle=frames[Math.floor(Math.random()*frames.length)];context.fillRect(0,0,canvas.width,canvas.height)};const resize=()=>{canvas.width=Math.min(innerWidth,2560);canvas.height=Math.min(innerHeight,1600);draw()};resize();addEventListener('resize',resize,{passive:true});if(!reduced)setInterval(()=>{if(!document.hidden)draw()},80)
  }
  function initKineticScroll(){
    if(reduced||!matchMedia('(hover:hover) and (pointer:fine)').matches||window.__andreikoKineticScroll)return;window.__andreikoKineticScroll=true;let target=scrollY,position=scrollY,frame=0,last=0;const limit=()=>Math.max(0,document.documentElement.scrollHeight-innerHeight),stop=()=>{cancelAnimationFrame(frame);frame=0;position=target=scrollY};const tick=now=>{const dt=Math.min(50,Math.max(1,now-last));last=now;target=Math.max(0,Math.min(limit(),target));const distance=target-position;if(Math.abs(distance)<.5){scrollTo({top:target,behavior:'instant'});frame=0;return}position+=distance*(1-Math.exp(-dt/180));scrollTo({top:position,behavior:'instant'});frame=requestAnimationFrame(tick)};addEventListener('wheel',event=>{if(event.ctrlKey||event.metaKey||Math.abs(event.deltaX)>Math.abs(event.deltaY)||!event.deltaY||document.documentElement.classList.contains('loading'))return;for(let el=event.target;el&&el!==document.body;el=el.parentElement){const overflow=getComputedStyle(el).overflowY;if(/auto|scroll/.test(overflow)&&el.scrollHeight>el.clientHeight)return}event.preventDefault();const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?innerHeight:1);if(!frame)position=target=scrollY;target=Math.max(0,Math.min(limit(),target+delta));if(!frame){last=performance.now();frame=requestAnimationFrame(tick)}},{passive:false});addEventListener('pointerdown',stop,{passive:true});addEventListener('resize',stop,{passive:true})
  }
  function initCursor(){
    if(reduced||!matchMedia('(hover:hover) and (pointer:fine)').matches||q('.cursor-trail'))return;const trail=make('canvas','cursor-trail');trail.setAttribute('aria-hidden','true');document.body.append(trail);const context=trail.getContext('2d');let points=[],frame=0,previous=null;const resize=()=>{const ratio=Math.min(devicePixelRatio||1,2);trail.width=Math.ceil(innerWidth*ratio);trail.height=Math.ceil(innerHeight*ratio);context.setTransform(ratio,0,0,ratio,0,0)};const draw=now=>{context.clearRect(0,0,innerWidth,innerHeight);points=points.filter(point=>now-point.born<252);context.fillStyle='#ff4500';for(const point of points){context.globalAlpha=.65*Math.pow(1-(now-point.born)/252,2);context.fillRect(point.x,point.y,point.size,point.size)}context.globalAlpha=1;frame=points.length?requestAnimationFrame(draw):0};addEventListener('pointermove',event=>{if(event.pointerType!=='mouse')return;const point={x:event.clientX,y:event.clientY};if(previous){const dx=point.x-previous.x,dy=point.y-previous.y,distance=Math.hypot(dx,dy);if(distance>=5){const now=performance.now();for(let i=0;i<Math.min(5,Math.floor(distance/5));i++){const t=i/Math.min(5,Math.floor(distance/5));points.push({x:Math.round((previous.x+dx*t)/2)*2,y:Math.round((previous.y+dy*t)/2)*2,size:Math.random()<.7?2:3,born:now})}points=points.slice(-24);if(!frame)frame=requestAnimationFrame(draw)}}previous=point},{passive:true});addEventListener('resize',resize,{passive:true});resize()
  }
  function loaderParts(){return q('.preloader')}
  function showTransition(){const loader=loaderParts();if(!loader)return;loader.querySelectorAll('.preloader-item,.preloader-progress,.preloader-text').forEach(node=>node.getAnimations().forEach(animation=>animation.cancel()));loader.hidden=false;loader.classList.remove('is-exit');loader.querySelector('.preloader-progress').textContent='( transition )';document.documentElement.classList.add('loading')}
  function initTransitions(){
    if(window.__andreikoTransitions)return;window.__andreikoTransitions=true;document.addEventListener('click',event=>{const link=event.target.closest('a[href]');if(!link||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||link.target==='_blank'||link.hasAttribute('download'))return;const url=new URL(link.href,location.href);if(url.origin!==location.origin||url.pathname===location.pathname)return;event.preventDefault();showTransition();setTimeout(()=>{location.href=url.href},reduced?0:260)})
  }
  async function runPreloader(){
    const loader=loaderParts();if(!loader){document.documentElement.classList.remove('loading');return}loader.hidden=false;const progress=loader.querySelector('.preloader-progress'),message=loader.querySelector('.preloader-text'),items=[...loader.querySelectorAll('.preloader-item')];message.classList.add('is-typing');const start=performance.now();let itemFrame=0;const animateItems=now=>{const elapsed=now-start,index=Math.floor(elapsed/320)%Math.max(1,items.length);items.forEach((item,i)=>item.classList.toggle('is-active',i===index));if(!loader.hidden)itemFrame=requestAnimationFrame(animateItems)};itemFrame=requestAnimationFrame(animateItems);const ready=Promise.allSettled([document.fonts.ready,...[...document.images].map(image=>image.complete?Promise.resolve():image.decode().catch(()=>{}))]);const minimum=wait(reduced?0:900);let value=0,timer=setInterval(()=>{value=Math.min(94,value+Math.ceil(Math.random()*8));progress.textContent=`( ${value}% )`},80);await Promise.all([ready,minimum]);clearInterval(timer);progress.textContent='( done )';await revealText(message,reduced?0:520);await wait(reduced?0:180);cancelAnimationFrame(itemFrame);loader.classList.add('is-exit');await wait(reduced?0:280);loader.hidden=true;loader.classList.remove('is-exit');message.classList.remove('is-typing');document.documentElement.classList.remove('loading')
  }
  function mount(content,{current='/'}={}){document.documentElement.style.setProperty('--accent',content.meta.accent);document.documentElement.style.setProperty('--grain-opacity',content.effects.grainOpacity);document.documentElement.style.setProperty('--site-cursor',`url(${JSON.stringify(content.effects.cursor)})`);renderNavigation(content,current);renderFooter(content);initMenu();initFooterDecoder()}
  async function boot(content,options={}){if(content)mount(content,options);initGrain();initKineticScroll();initCursor();initTransitions();await runPreloader();await Promise.all([...document.querySelectorAll('.shell-reveal')].map(node=>revealText(node,content?.effects?.heroTextMs||600)))}
  initTransitions();
  window.AndreikoShell={boot,mount,revealText,showTransition,reduced};
})();
