(() => {
  const q=selector=>document.querySelector(selector),make=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node};
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let content,questions=[],answers=[],index=0,startedAt=0,busy=false;

  function updateProgress(done=answers.filter(answer=>answer?.optionId).length){
    const total=questions.length||1,percent=Math.round(done/total*100);
    q('[data-progress-label]').textContent=`${String(done).padStart(2,'0')} / ${String(questions.length).padStart(2,'0')}`;
    q('.order-progress').style.setProperty('--progress',percent+'%');
    const cells=q('[data-progress-cells]');
    if(cells){
      if(cells.children.length!==questions.length)cells.replaceChildren(...questions.map(()=>make('span','order-progress-cell')));
      [...cells.children].forEach((cell,cellIndex)=>cell.classList.toggle('is-filled',cellIndex<done));
      cells.setAttribute('aria-label',`Заполнено ${done} из ${questions.length} вопросов`);
    }
  }
  function showError(message=''){
    const node=q('[data-order-error]');node.hidden=!message;node.textContent=message;
  }
  function currentAnswer(){return answers[index]||(answers[index]={questionId:questions[index].id,optionId:'',value:'',details:''})}
  function choose(optionId){const answer=currentAnswer();answer.optionId=optionId;if(optionId!=='other')answer.value='';updateProgress();showError()}
  function renderQuestion(animate=true){
    const question=questions[index],answer=currentAnswer(),host=q('[data-question-host]');
    const fieldset=make('fieldset','order-question'),legend=make('legend','order-question-legend',question.question),options=make('div','order-options');
    fieldset.append(legend,options);
    for(const option of question.options){
      const label=make('label','order-option'),radio=make('input'),mark=make('span','order-radio'),copy=make('span','order-option-copy',option.label);
      radio.type='radio';radio.name='order-answer';radio.value=option.id;radio.checked=answer.optionId===option.id;radio.addEventListener('change',()=>choose(option.id));
      label.append(radio,mark,copy);options.append(label);
    }
    const other=make('label','order-option order-option-other'),otherRadio=make('input'),otherMark=make('span','order-radio'),otherCopy=make('span','order-option-copy',content.order.otherLabel),own=make('input','order-own-input');
    otherRadio.type='radio';otherRadio.name='order-answer';otherRadio.value='other';otherRadio.checked=answer.optionId==='other';own.type='text';own.maxLength=1000;own.placeholder=content.order.otherLabel;own.value=answer.optionId==='other'?answer.value:'';
    otherRadio.addEventListener('change',()=>{choose('other');own.focus()});own.addEventListener('focus',()=>{otherRadio.checked=true;choose('other')});own.addEventListener('input',()=>{const state=currentAnswer();state.optionId='other';state.value=own.value;updateProgress();showError()});
    other.append(otherRadio,otherMark,otherCopy,own);options.append(other);
    if(question.detailsLabel){
      const details=make('label','order-details'),title=make('span','',question.detailsLabel+(question.detailsRequired?' *':'')),input=make('input');
      input.type='text';input.maxLength=1000;input.value=answer.details;input.placeholder=question.detailsLabel;input.addEventListener('input',()=>{currentAnswer().details=input.value;showError()});details.append(title,input);fieldset.append(details);
    }
    host.replaceChildren(fieldset);
    q('[data-question-counter]').textContent=`ВОПРОС ${String(index+1).padStart(2,'0')} / ${String(questions.length).padStart(2,'0')}`;
    q('[data-next]').textContent=index===questions.length-1?content.order.submitLabel:content.order.nextLabel;
    showError();
    if(animate&&!reduced)fieldset.animate([{opacity:0,transform:'translateX(18px)'},{opacity:1,transform:'translateX(0)'}],{duration:240,easing:'cubic-bezier(.2,.8,.2,1)'});
    requestAnimationFrame(()=>legend.focus?.());
  }
  function validateAnswer(){
    const question=questions[index],answer=currentAnswer();
    if(!answer.optionId)return 'Выберите один из вариантов ответа.';
    if(answer.optionId==='other'&&!answer.value.trim())return 'Заполните свой вариант ответа.';
    if(question.detailsRequired&&!answer.details.trim())return `Заполните поле «${question.detailsLabel}».`;
    return '';
  }
  async function submit(){
    if(busy)return;
    const error=validateAnswer();if(error){showError(error);return}
    if(index<questions.length-1){index+=1;renderQuestion();return}
    busy=true;const button=q('[data-next]');button.disabled=true;button.textContent='Отправляю...';q('[data-order-form]').setAttribute('aria-busy','true');
    try{
      const response=await fetch('/api/order.php',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({startedAt,company:q('[name=company]').value,answers})});
      const data=await response.json().catch(()=>({error:'Сервер вернул некорректный ответ.'}));
      if(!response.ok)throw new Error(data.error||'Не удалось отправить заявку.');
      q('[data-order-form]').hidden=true;q('[data-order-success]').hidden=false;q('[data-order-success]').focus({preventScroll:true});updateProgress(questions.length);
    }catch(error){showError(error.message);button.disabled=false;button.textContent=content.order.submitLabel}
    finally{busy=false;q('[data-order-form]').removeAttribute('aria-busy')}
  }
  function render(input){
    content=input;questions=content.order.questions;answers=questions.map(question=>({questionId:question.id,optionId:'',value:'',details:''}));
    document.title='Заявка на проект — '+content.hero.brand;
    q('[data-intro-copy]').textContent=content.order.intro;q('[data-intro-time]').textContent=content.order.introTime;q('[data-start]').textContent=content.order.startLabel;q('[data-success-title]').textContent=content.order.successTitle;q('[data-success-text]').textContent=content.order.successText;
    updateProgress(0);
    q('[data-start]').addEventListener('click',()=>{if(!questions.length)return;startedAt=Date.now();q('[data-order-intro]').hidden=true;q('[data-order-form]').hidden=false;renderQuestion(false)});
    q('[data-order-form]').addEventListener('submit',event=>{event.preventDefault();submit()});
  }

  function initSignal(){
    const canvas=q('#order-codefield'),ctx=canvas?.getContext('2d');if(!ctx)return;
    const glyphs='01ABCDEF<>[]{}#%/\\-=+*:_ЖДЛИВАЦЯ',states=['HANDSHAKE','TOKEN_SCAN','PACKET_DECODE','KEY_EXCHANGE','CHANNEL_OPEN'];
    let width=0,height=0,dpr=1,columns=[],running=!reduced,last=0;
    function resize(){const box=q('.order-main').getBoundingClientRect();dpr=Math.min(devicePixelRatio||1,2);width=Math.max(1,box.width);height=Math.max(1,box.height);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);canvas.style.width=width+'px';canvas.style.height=height+'px';ctx.setTransform(dpr,0,0,dpr,0,0);const count=Math.max(28,Math.floor(width/24));columns=Array.from({length:count},(_,i)=>({x:i*width/count,y:Math.random()*height,speed:12+Math.random()*30,length:4+Math.floor(Math.random()*12),seed:Math.floor(Math.random()*glyphs.length)}))}
    function panel(x,y,w,label,value){ctx.strokeStyle='rgba(255,90,31,.16)';ctx.strokeRect(x,y,w,40);ctx.fillStyle='rgba(255,90,31,.45)';ctx.font='9px Sonko,Arial,sans-serif';ctx.fillText(label,x+8,y+13);ctx.fillStyle='rgba(255,122,69,.65)';ctx.font='11px Sonko,Arial,sans-serif';ctx.fillText(value,x+8,y+29)}
    function draw(time=0){ctx.fillStyle='#0d0503';ctx.fillRect(0,0,width,height);ctx.font='10px Sonko,Arial,sans-serif';columns.forEach((column,columnIndex)=>{for(let i=0;i<column.length;i++){ctx.fillStyle=`rgba(255,90,31,${(1-i/column.length)*.16})`;ctx.fillText(glyphs[(column.seed+i+columnIndex+Math.floor(time/240))%glyphs.length],column.x,column.y-i*14)}if(running){column.y+=column.speed/30;if(column.y-column.length*14>height){column.y=-20;column.seed=Math.floor(Math.random()*glyphs.length)}}});if(width>980){panel(34,150,190,'SIGNAL PROCESS',states[Math.floor(time/1000)%states.length]);panel(width-224,height-126,190,'PACKET SEQUENCE',String(Math.floor(time/23)%1e7).padStart(7,'0'))}ctx.fillStyle='rgba(255,90,31,.22)';for(let i=0;i<14;i++)ctx.fillRect((i*137+Math.floor(time/90)*19)%width,(i*83+71)%height,2+(i%3)*2,2)}
    function frame(time){if(time-last>40){draw(time);last=time}if(running)requestAnimationFrame(frame)}
    addEventListener('resize',()=>{resize();draw(last)},{passive:true});resize();draw();if(running)requestAnimationFrame(frame);
  }
  function initClock(){const node=q('[data-signal-clock]');if(!node)return;const tick=()=>{const now=new Date();node.textContent=[now.getHours(),now.getMinutes(),now.getSeconds()].map(value=>String(value).padStart(2,'0')).join(':')};tick();setInterval(tick,1000)}
  function initClose(){
    q('[data-order-close]')?.addEventListener('click',()=>{
      let previous='';
      try{const referrer=new URL(document.referrer);if(referrer.origin===location.origin)previous=referrer.href}catch{}
      if(previous&&history.length>1)history.back();else location.assign('/');
    });
  }
  async function freshStaticContent(){const response=await fetch('/content-defaults.js?cms='+Date.now(),{cache:'no-store'});if(!response.ok)throw new Error('CMS content unavailable');const source=(await response.text()).trim(),prefix='window.SITE_DEFAULTS=';if(!source.startsWith(prefix))throw new Error('Unexpected CMS content');return JSON.parse(source.slice(prefix.length).replace(/;\s*$/,''))}
  async function load(){
    let input=structuredClone(window.SITE_DEFAULTS),loaded=false;
    try{const response=await fetch('/api/content',{cache:'no-store'});if(response.ok){input=await response.json();loaded=true}}catch{}
    if(!loaded)try{input=await freshStaticContent()}catch{}
    const normalized=window.normalizeSiteContent(input);render(normalized);initSignal();initClock();initClose();clearTimeout(window._loaderFallback);await window.AndreikoShell.boot(normalized);
  }
  load();
})();
