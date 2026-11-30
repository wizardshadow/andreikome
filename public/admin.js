(() => {
  const $=s=>document.querySelector(s),create=(tag,className,text)=>{const el=document.createElement(tag);if(className)el.className=className;if(text!==undefined)el.textContent=text;return el};
  const adminPath=location.pathname.startsWith('/cpanel')?'/cpanel':'/admin';
  const returnTo=encodeURIComponent(adminPath);
  let config=null,revision=null,published=null,dirty=false,busy=false,tab='home';
  const titles={home:'Главная',slides:'Слайдер',principles:'Принципы',process:'Процесс',about:'Обо мне',faq:'FAQ',works:'Работы',order:'Форма заявки',contacts:'Контакты',navigation:'Меню',effects:'Анимации и оформление',media:'Медиафайлы',history:'История публикаций'};
  function notice(message,error=false){const node=$('#notice');node.hidden=!message;node.textContent=message;node.className=error?'error':''}
  const date=value=>value?new Intl.DateTimeFormat('ru-RU',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Moscow'}).format(new Date(value)):'ещё не опубликован';
  function state(){ $('#save-state').textContent=busy?'Сохраняю…':dirty?'Есть несохранённые изменения':revision?'Черновик сохранён':'Контент загружен';$('#published-state').textContent='Последняя публикация: '+date(published?.createdAt);for(const id of ['save','publish','preview','import'])$('#'+id).disabled=busy||!config; }
  function clearFieldError(path){
    const input=document.querySelector('[data-path="'+CSS.escape(path)+'"]');
    if(!input)return;
    input.removeAttribute('aria-invalid');
    const wrap=input.closest('.field');
    wrap?.classList.remove('has-error');
    wrap?.querySelector('.field-error')?.remove();
  }
  function changed(path){if(path)clearFieldError(path);dirty=true;notice('');state()}
  let cmsApi='auto';
  function apiUrl(path){
    if(cmsApi==='php')return '/api/admin/index.php?path='+encodeURIComponent(path);
    return '/api/admin/'+path;
  }
  async function api(path,options={}){
    const headers={...(options.body&&typeof options.body==='string'?{'Content-Type':'application/json'}:{}),...options.headers};
    const exec=async url=>{
      const response=await fetch(url,{credentials:'same-origin',...options,headers});
      const text=await response.text();
      return {response,text};
    };
    let {response,text}=await exec(apiUrl(path));
    // mchost nginx HTML 404 → retry through PHP front controller.
    if(cmsApi!=='php'&&text.trimStart().startsWith('<')){
      cmsApi='php';
      ({response,text}=await exec(apiUrl(path)));
    }else if(cmsApi==='auto')cmsApi='worker';
    let data=null;
    if(text){
      try{data=JSON.parse(text)}
      catch{
        throw new Error(response.ok
          ? 'Сервер вернул некорректный JSON'
          : 'API админки недоступно (HTTP '+response.status+'). На статическом хостинге нужен PHP CMS.');
      }
    }
    if(!response.ok)throw new Error((data&&data.error)||('Не удалось выполнить запрос (HTTP '+response.status+')'));
    return data||{};
  }
  function apply(data){config=window.normalizeSiteContent(structuredClone(data.draft.content));revision=data.draft.revision;published=data.published;dirty=false;state()}
  const linkPathPattern=/\.(image|thumbnail|cardImage|preview|video|previewVideo|portrait|cursor|telegram|caseUrl|url)$/i;
  const firstHttpPath=(value,path='')=>{
    if(typeof value==='string')return /^http:\/\//i.test(value)&&linkPathPattern.test('.'+path)?path:'';
    if(!value||typeof value!=='object')return '';
    for(const [key,item] of Object.entries(value)){const found=firstHttpPath(item,path?path+'.'+key:key);if(found)return found}
    return '';
  };
  const pathTab=path=>path.startsWith('works.')?'works':path.startsWith('order.')?'order':path.startsWith('hero.slides.')?'slides':path.startsWith('hero.socials.')||path.startsWith('contacts.')?'contacts':path.startsWith('principles.')?'principles':path.startsWith('about.')?'about':path.startsWith('effects.')||path.startsWith('meta.')?'effects':'';
  async function revealFieldError(path,message){
    const targetTab=pathTab(path);
    if(targetTab&&targetTab!==tab){tab=targetTab;await render()}
    const input=document.querySelector('[data-path="'+CSS.escape(path)+'"]');
    if(input){
      const wrap=input.closest('.field');
      input.setAttribute('aria-invalid','true');
      wrap?.classList.add('has-error');
      let detail=wrap?.querySelector('.field-error');
      if(wrap&&!detail){detail=create('small','field-error');wrap.append(detail)}
      if(detail)detail.textContent=message;
      input.focus({preventScroll:true});
      wrap?.scrollIntoView({behavior:'smooth',block:'center'});
    }
    notice(message,true);
  }
  async function save(){
    if(busy)return false;
    const httpPath=firstHttpPath(config);
    if(httpPath){await revealFieldError(httpPath,'Замените http:// на https://. Админка публикует только защищённые ссылки.');return false}
    busy=true;state();
    try{const data=await api('content',{method:'PUT',body:JSON.stringify({content:config,baseRevision:revision})});apply(data);notice('Черновик сохранён. Посетители увидят изменения после публикации.');return true}
    catch(error){const path=/^Недопустимая ссылка:\s*(.+)$/.exec(error.message)?.[1];if(path)await revealFieldError(path,'Проверьте ссылку: используйте https:// или оставьте поле пустым.');else notice(error.message,true);return false}
    finally{busy=false;state()}
  }
  async function publish(){if(dirty||!revision){if(!await save())return}busy=true;state();try{published=await api('publish',{method:'POST',body:JSON.stringify({revision})});notice('Изменения опубликованы. Обновите сайт, чтобы увидеть новую версию.')}catch(error){notice(error.message,true)}finally{busy=false;state()}}
  const read=path=>path.split('.').reduce((obj,key)=>obj[key],config);
  function syncWorkGallery(path,value){
    const match=/^works\.items\.(\d+)\.(preview|video)$/.exec(path);
    if(!match)return;
    const item=config.works.items[Number(match[1])],previous=item?.[match[2]];
    if(!previous||!Array.isArray(item.gallery))return;
    const index=item.gallery.indexOf(previous);
    if(index>=0)item.gallery[index]=value;
  }
  const write=(path,value)=>{syncWorkGallery(path,value);const parts=path.split('.');const key=parts.pop();parts.reduce((obj,k)=>obj[k],config)[key]=value;changed(path)};
  function section(title){const panel=create('section','section'),heading=create('h2','',title),fields=create('div','fields');panel.append(heading,fields);$('#content').append(panel);return{panel,fields,heading}}
  const mediaUrl=value=>value?.startsWith('assets/')?'/'+value:value||'';
  function field(target,path,label,type='text',hint=''){
    const wrap=create('label','field'+(type==='checkbox'?' checkbox':''));wrap.append(create('span','',label));const value=read(path);let input;
    if(type==='section'){
      input=create('select');
      input.append(new Option('Выберите блок',''));
      for(const [id,title] of Object.entries(window.heroNavigationSections))input.append(new Option(title,id));
      input.value=window.heroNavigationTarget({title:value,label:read(path.replace(/title$/,'label'))});
    }
    else if(type==='textarea'){input=create('textarea');input.rows=3;input.value=value}
    else{input=create('input');input.type=type==='checkbox'?'checkbox':type==='number'?'number':type==='color'?'color':'text';if(type==='checkbox')input.checked=value;else input.value=value;if(type==='number')input.step=path.endsWith('grainOpacity')?'0.001':'1'}
    input.dataset.path=path;const update=()=>write(path,type==='checkbox'?input.checked:type==='number'?Number(input.value):input.value);input.addEventListener(type==='checkbox'||type==='section'?'change':'input',update);
    if(type==='media'||type==='video'){
      const row=create('div','media-input'),button=create('button','secondary','Загрузить'),picker=create('input');button.type='button';picker.type='file';picker.hidden=true;picker.accept=type==='video'?'video/mp4,video/webm':'image/*';button.onclick=event=>{event.preventDefault();picker.click()};picker.onchange=async()=>{const file=picker.files[0];if(!file)return;button.disabled=true;button.textContent='Загружаю…';try{const item=await upload(file);input.value=item.url;write(path,item.url);preview.src=item.url;preview.hidden=false;notice('Файл загружен. Сохраните черновик, чтобы закрепить его в контенте.')}catch(error){notice(error.message,true)}finally{button.disabled=false;button.textContent='Загрузить'}};row.append(input,button,picker);wrap.append(row);const preview=create(type==='video'?'video':'img','media-preview');preview.src=mediaUrl(value);preview.hidden=!value;if(type==='video'){preview.controls=true;preview.preload='metadata';preview.muted=true}else preview.alt=label;input.addEventListener('change',()=>{preview.src=mediaUrl(input.value);preview.hidden=!input.value});wrap.append(preview)
    }else wrap.append(input);
    if(hint)wrap.append(create('small','hint',hint));target.append(wrap);return input;
  }
  function fields(target,list){for(const [path,label,type,hint] of list)field(target,path,label,type,hint)}
  function intro(copy){$('#content').append(create('p','intro-copy',copy))}
  function listItem(title,index,items,{remove=true,slide=false}={}){
    const {panel,fields:body,heading}=section(title),head=create('div','item-head'),controls=create('div','item-controls');heading.remove();head.append(heading,controls);panel.prepend(head);
    function move(direction){const to=index+direction;if(to<0||to>=items.length)return;const active=slide?config.hero.slides[config.hero.initialSlide]?.id:null;[items[index],items[to]]=[items[to],items[index]];if(slide)config.hero.initialSlide=items.findIndex(item=>item.id===active);changed();render()}
    for(const [text,direction] of [['↑',-1],['↓',1]]){const b=create('button','small-button',text);b.type='button';b.setAttribute('aria-label',direction<0?'Переместить выше':'Переместить ниже');b.disabled=index+direction<0||index+direction>=items.length;b.onclick=()=>move(direction);controls.append(b)}
    if(remove){const b=create('button','small-button danger','Удалить');b.type='button';b.onclick=()=>{if(slide&&items.length===1){notice('В слайдере должен остаться хотя бы один слайд.',true);return}if(!confirm('Удалить «'+title+'» из черновика?'))return;const active=slide?config.hero.slides[config.hero.initialSlide]?.id:null;items.splice(index,1);if(slide)config.hero.initialSlide=Math.max(0,items.findIndex(item=>item.id===active));changed();render()};controls.append(b)}return body;
  }
  function addButton(label,action){const row=create('div','list-actions'),button=create('button','secondary',label);button.onclick=action;row.append(button);$('#content').append(row)}
  function home(){
    const s=section('Название и описание');
    fields(s.fields,[['hero.brand','Первая часть названия'],['hero.agency','Вторая часть названия'],['hero.intro','Вводный текст','textarea'],['hero.footerLocation','Подпись внизу'],['hero.footerSince','Год / дополнительная подпись']]);
    const services=section('Услуги');
    config.hero.services.forEach((item,i)=>{
      field(services.fields,`hero.services.${i}.title`,'Услуга '+(i+1));
    });
  }
  async function capturePoster(file){
    const url=URL.createObjectURL(file);
    const video=create('video');
    video.muted=true;
    video.playsInline=true;
    video.preload='auto';
    try{
      await new Promise((resolve,reject)=>{
        const failed=()=>reject(new Error('Не удалось прочитать первый кадр. Проверьте, что видео воспроизводится в браузере.'));
        const timeout=setTimeout(failed,12000);
        video.onloadeddata=()=>{clearTimeout(timeout);resolve()};
        video.onerror=()=>{clearTimeout(timeout);failed()};
        video.src=url;
      });
      const canvas=create('canvas');
      const scale=Math.min(1,1920/Math.max(video.videoWidth,video.videoHeight));
      canvas.width=Math.round(video.videoWidth*scale);
      canvas.height=Math.round(video.videoHeight*scale);
      canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.88));
      if(!blob)throw new Error('Не удалось создать превью.');
      return new File([blob],file.name.replace(/\.(mp4|webm)$/i,'')+'-poster.jpg',{type:'image/jpeg'});
    }finally{
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
    }
  }
  function slideUpload(target,item){
    const group=create('div','slide-media');
    const preview=create('img','media-preview');
    const source=create('a','slide-source');
    source.target='_blank';source.rel='noopener';
    function showMedia(){
      const {poster}=window.heroSlideMedia(item);
      preview.src=mediaUrl(poster||'');
      preview.alt=item.title;
      preview.hidden=!poster;
      source.hidden=!item.image;
      if(item.image){
        source.href=mediaUrl(item.image);
        source.textContent=item.image.split('/').at(-1);
      }
    }
    const controls=create('div','slide-upload-controls');
    const button=create('button','secondary','Загрузить фон слайда');
    const picker=create('input');
    button.type='button';
    picker.type='file';
    picker.accept='image/jpeg,image/png,image/gif,image/webp,image/avif,image/svg+xml,video/mp4,video/webm';
    picker.hidden=true;
    button.onclick=()=>picker.click();
    picker.onchange=async()=>{
      const file=picker.files[0];
      picker.value='';
      if(!file||busy)return;
      busy=true;state();
      button.disabled=true;
      button.textContent='Загружаю…';
      const uploaded=[];
      try{
        if(file.size>25*1024*1024)throw new Error('Максимальный размер файла — 25 МБ.');
        const isVideo=file.type==='video/mp4'||file.type==='video/webm';
        const poster=isVideo?await capturePoster(file):null;
        const media=await upload(file);
        uploaded.push(media);
        if(poster)uploaded.push(await upload(poster));
        if(!config.hero.slides.includes(item))throw new Error('Слайд был удалён во время загрузки.');
        const previewUrl=uploaded.at(-1).url;
        Object.assign(item,{image:media.url,thumbnail:previewUrl,cardImage:previewUrl,thumbnailAlt:'',thumbnailCrop:false,cardCrop:false});
        if(tab==='slides'&&!target.isConnected)await render();
        else showMedia();
        changed();
        notice('Слайд загружен. Сохраните черновик и опубликуйте изменения.');
      }catch(error){
        await Promise.allSettled(uploaded.map(media=>api('media/'+media.id,{method:'DELETE'})));
        notice(error.message,true);
      }
      finally{busy=false;state();button.disabled=false;button.textContent='Загрузить фон слайда'}
    };
    controls.append(button,picker,source);
    group.append(preview,controls);
    showMedia();
    target.append(group);
  }
  function slides(){
    intro('Загрузите изображение или MP4. Превью видео создаётся из первого кадра.');
    config.hero.slides.forEach((item,i)=>{
      const target=listItem(item.title||'Слайд '+(i+1),i,config.hero.slides,{slide:true});
      target.classList.add('slide-fields');
      const details=create('div','slide-details');
      const label=create('label','slide-initial');
      const radio=create('input');
      radio.type='radio';
      radio.name='initial-slide';
      radio.checked=config.hero.initialSlide===i;
      radio.onchange=()=>{config.hero.initialSlide=i;changed()};
      label.append(radio,create('span','','Показывать первым'));
      field(details,`hero.slides.${i}.title`,'Название слайда');
      field(details,`hero.slides.${i}.caseUrl`,'Ссылка на проект','text','Используйте https://. Открывается в новой вкладке.');
      field(details,`hero.slides.${i}.previewVideo`,'Видео крупного превью справа','video','MP4 или WEBM. Если поле пустое, крупное превью не показывается.');
      details.append(label);
      target.append(details);
      slideUpload(target,item);
    });
    addButton('+ Добавить слайд',()=>{
      if(config.hero.slides.length>=20){notice('Максимум 20 слайдов.',true);return}
      config.hero.slides.push({id:crypto.randomUUID(),title:'Новый слайд',image:'',thumbnail:'',thumbnailAlt:'',thumbnailCrop:false,cardImage:'',cardCrop:false,previewVideo:'',caseUrl:''});
      changed();render();
    });
  }
  function principles(){intro('Тексты второго экрана. Три части основного текста позволяют сохранить выделение оранжевым.');let s=section('Основной блок');fields(s.fields,[['visibility.principles','Показывать раздел на сайте','checkbox'],['principles.label','Подпись раздела'],['principles.before','Текст до акцента','textarea'],['principles.highlight','Оранжевый фрагмент','textarea'],['principles.after','Текст после акцента','textarea'],['principles.description','Нижний абзац','textarea']]);s=section('Основатель');fields(s.fields,[['principles.name','Имя'],['principles.role','Должность'],['principles.portrait','Портрет','media'],['principles.quote','Цитата','textarea']]);config.principles.directions.forEach((item,i)=>{const p=section('Направление: '+item.label);fields(p.fields,[[`principles.directions.${i}.label`,'Подпись кнопки'],[`principles.directions.${i}.title`,'Заголовок окна'],[`principles.directions.${i}.body`,'Текст окна','textarea']])})}
  function process(){
    if(!config.process)config.process={label:'',titleAccent:'',title:'',term:'',cost:'',background:'assets/process/bg.jpg',steps:[]};
    if(!Array.isArray(config.process.steps))config.process.steps=[];
    intro('Блок «Как мы работаем»: заголовки, summary и карточки этапов. Оранжевый акцент на сайте появляется только при наведении или тапе.');
    let s=section('Раздел');
    fields(s.fields,[['visibility.process','Показывать раздел на сайте','checkbox'],['process.label','Подпись раздела'],['process.titleAccent','Оранжевая строка заголовка'],['process.title','Вторая строка заголовка'],['process.term','Средний срок (нижняя полоса)'],['process.cost','Средняя стоимость (нижняя полоса)'],['process.background','Фон раздела','media']]);
    config.process.steps.forEach((item,i)=>{
      const target=listItem((item.index||'')+' '+(item.title||('Шаг '+(i+1))),i,config.process.steps);
      fields(target,[[`process.steps.${i}.index`,'Номер, например [01]'],[`process.steps.${i}.title`,'Заголовок карточки'],[`process.steps.${i}.body`,'Текст','textarea'],[`process.steps.${i}.days`,'Срок на бейдже']]);
    });
    addButton('+ Добавить этап',()=>{
      if(config.process.steps.length>=12){notice('Максимум 12 этапов.',true);return}
      const n=String(config.process.steps.length+1).padStart(2,'0');
      const example=config.process.steps[0];
      config.process.steps.push(example?{...structuredClone(example),index:'['+n+']',title:'новый этап',body:'',days:''}:{index:'['+n+']',title:'новый этап',body:'',days:''});
      changed();render();
    });
  }
  function about(){
    intro('Портретный блок между Процессом и FAQ. Все тексты и фото можно менять; перенос строки в имени сохранится на сайте.');
    let s=section('Отображение и фото');
    fields(s.fields,[['about.image','Фотография','media'],['about.imageAlt','Описание фотографии'],['visibility.about','Показывать блок','checkbox'],['about.accent','Цвет акцентного заголовка','color']]);
    s=section('Основатель');fields(s.fields,[['about.name','Имя и фамилия','textarea'],['about.role','Должность']]);
    s=section('Тезисы');fields(s.fields,[['about.priority','Слева сверху','textarea'],['about.ambition','Справа сверху','textarea'],['about.tools','Справа в центре','textarea'],['about.audience','Слева в центре','textarea']]);
    s=section('Итог');fields(s.fields,[['about.headline','Акцентный заголовок','textarea'],['about.description','Описание','textarea']]);
  }
  function faq(){
    if(!config.faq)config.faq={title:'FAQ',items:[]};
    if(!Array.isArray(config.faq.items))config.faq.items=[];
    intro('Блок FAQ после «Процесс»: заголовок и аккордеон вопросов. На сайте одновременно открыт один пункт.');
    let s=section('Раздел');
    fields(s.fields,[['visibility.faq','Показывать раздел на сайте','checkbox'],['faq.title','Заголовок блока']]);
    config.faq.items.forEach((item,i)=>{
      const target=listItem(item.question||('Вопрос '+(i+1)),i,config.faq.items);
      fields(target,[[`faq.items.${i}.question`,'Вопрос'],[`faq.items.${i}.answer`,'Ответ','textarea']]);
    });
    addButton('+ Добавить вопрос',()=>{
      if(config.faq.items.length>=30){notice('Максимум 30 вопросов.',true);return}
      config.faq.items.push({question:'Новый вопрос',answer:''});
      changed();render();
    });
  }
  function workGallery(target,item,index){
    const wrap=create('div','work-gallery-admin'),heading=create('div','work-gallery-heading'),title=create('strong','','Галерея /works'),button=create('button','secondary','+ Загрузить медиа'),picker=create('input');
    picker.type='file';picker.multiple=true;picker.hidden=true;picker.accept='image/jpeg,image/gif,video/mp4,video/webm';
    button.type='button';button.onclick=event=>{event.preventDefault();picker.click()};heading.append(title,button,picker);wrap.append(heading);
    const list=create('div','work-gallery-list');
    (item.gallery||[]).forEach((url,mediaIndex)=>{
      const card=create('div','work-gallery-item'),isVideo=/\.(mp4|webm)(?:[?#]|$)/i.test(url),preview=create(isVideo?'video':'img','media-preview'),controls=create('div','item-controls');
      preview.src=mediaUrl(url);if(isVideo){preview.muted=true;preview.controls=true;preview.preload='metadata'}else preview.alt=item.previewAlt||item.title;
      for(const [label,direction] of [['↑',-1],['↓',1]]){const move=create('button','small-button',label);move.type='button';move.disabled=mediaIndex+direction<0||mediaIndex+direction>=item.gallery.length;move.onclick=()=>{const to=mediaIndex+direction;[item.gallery[mediaIndex],item.gallery[to]]=[item.gallery[to],item.gallery[mediaIndex]];changed();render()};controls.append(move)}
      const remove=create('button','small-button danger','Удалить');remove.type='button';remove.onclick=()=>{item.gallery.splice(mediaIndex,1);changed();render()};controls.append(remove);card.append(preview,controls);list.append(card);
    });
    if(!item.gallery?.length)list.append(create('p','muted','Добавьте JPG, GIF, MP4 или WEBM. Пока галерея пуста, страница использует основное превью и видео.'));
    picker.onchange=async()=>{const files=[...picker.files];if(!files.length)return;button.disabled=true;button.textContent='Загружаю…';try{item.gallery??=[];for(const file of files){const media=await upload(file);item.gallery.push(media.url)}changed();notice('Медиа добавлены в галерею. Сохраните черновик.');await render()}catch(error){notice(error.message,true)}finally{button.disabled=false;button.textContent='+ Загрузить медиа'}};
    wrap.append(list);target.append(wrap);
  }
  function works(){
    intro('Все данные работы заполняются здесь один раз. Работа отображается в /works, а чекбокс «Отображать на главной» дополнительно выводит её в существующем блоке главной страницы.');
    let s=section('Настройки раздела');fields(s.fields,[['visibility.works','Показывать раздел','checkbox'],['works.pageKicker','Подпись над заголовком /works'],['works.pageTitle','Главный заголовок /works','textarea'],['works.pageIntro','Второй заголовок /works','textarea'],['works.allLabel','Подпись ссылки на все работы'],['works.caseLabel','Подпись кнопки кейса']]);
    config.works.items.forEach((item,i)=>{const target=listItem(item.title||'Работа '+(i+1),i,config.works.items);fields(target,[[`works.items.${i}.visible`,'Показывать в /works','checkbox'],[`works.items.${i}.featured`,'Отображать на главной','checkbox'],[`works.items.${i}.title`,'Название'],[`works.items.${i}.client`,'Подпись клиента'],[`works.items.${i}.category`,'Тип работы'],[`works.items.${i}.number`,'Номер'],[`works.items.${i}.duration`,'Срок проекта'],[`works.items.${i}.description`,'Описание','textarea'],[`works.items.${i}.caseUrl`,'Ссылка на полный кейс','text','Используйте https:// или оставьте поле пустым, чтобы открывалось встроенное видео.'],[`works.items.${i}.preview`,'Основное превью','media'],[`works.items.${i}.video`,'Основное видео','video'],[`works.items.${i}.previewAlt`,'Описание изображения']]);workGallery(target,item,i)});
    addButton('+ Добавить работу',()=>{if(config.works.items.length>=30){notice('Максимум 30 работ.',true);return}const example=config.works.items[0]||window.SITE_DEFAULTS?.works.items[0];config.works.items.push(example?{...structuredClone(example),id:crypto.randomUUID(),title:'Новая работа',visible:true,featured:false,gallery:[]}:{id:crypto.randomUUID(),title:'Новая работа',client:'',category:'web',number:'',description:'',duration:'',preview:'assets/works/render-courses.jpg',previewAlt:'',video:'',gallery:[],caseUrl:'',visible:true,featured:false});changed();render()})
  }
  function order(){
    intro('Настройте адрес получателя, вводный экран и последовательность вопросов. Варианты и вопросы можно добавлять, удалять и менять местами.');
    let s=section('Настройки формы');
    fields(s.fields,[['order.recipientEmail','Email для заявок'],['order.intro','Вводное сообщение','textarea'],['order.introTime','Подпись о времени'],['order.startLabel','Кнопка начала'],['order.nextLabel','Кнопка продолжения'],['order.submitLabel','Кнопка отправки'],['order.otherLabel','Подпись своего варианта'],['order.successTitle','Заголовок после отправки'],['order.successText','Сообщение после отправки','textarea']]);
    config.order.questions.forEach((question,i)=>{
      const target=listItem(question.question||('Вопрос '+(i+1)),i,config.order.questions,{remove:config.order.questions.length>1});
      target.classList.add('order-question-fields');
      fields(target,[[`order.questions.${i}.question`,'Текст вопроса','textarea'],[`order.questions.${i}.detailsLabel`,'Подпись уточняющего поля','text','Оставьте пустым, если отдельное уточнение не требуется.'],[`order.questions.${i}.detailsRequired`,'Обязательно заполнить уточнение','checkbox']]);
      const options=create('div','order-options-admin'),head=create('div','order-options-head'),title=create('strong','','Варианты ответа'),add=create('button','secondary','+ Добавить вариант');
      add.type='button';
      add.onclick=()=>{if(question.options.length>=20){notice('Максимум 20 вариантов ответа.',true);return}question.options.push({id:crypto.randomUUID(),label:'Новый вариант'});changed();render()};
      head.append(title,add);options.append(head);
      question.options.forEach((option,optionIndex)=>{
        const row=create('div','order-option-row'),holder=create('div','order-option-field'),controls=create('div','item-controls');
        field(holder,`order.questions.${i}.options.${optionIndex}.label`,'Вариант '+(optionIndex+1));
        for(const [label,direction] of [['↑',-1],['↓',1]]){const button=create('button','small-button',label);button.type='button';button.disabled=optionIndex+direction<0||optionIndex+direction>=question.options.length;button.onclick=()=>{const to=optionIndex+direction;[question.options[optionIndex],question.options[to]]=[question.options[to],question.options[optionIndex]];changed();render()};controls.append(button)}
        const remove=create('button','small-button danger','Удалить');remove.type='button';remove.disabled=question.options.length<=1;remove.onclick=()=>{question.options.splice(optionIndex,1);changed();render()};controls.append(remove);row.append(holder,controls);options.append(row);
      });
      target.append(options);
    });
    addButton('+ Добавить вопрос',()=>{if(config.order.questions.length>=30){notice('Максимум 30 вопросов.',true);return}config.order.questions.push({id:crypto.randomUUID(),question:'Новый вопрос',detailsLabel:'',detailsRequired:false,options:[{id:crypto.randomUUID(),label:'Новый вариант'}]});changed();render()});
  }
  function navigation(){
    const s=section('Навигация');
    field(s.fields,'hero.worksLabel','Пункт меню «Работы»');
    config.hero.navigation.forEach((item,i)=>{
      const target=section(item.label||'Пункт меню');
      fields(target.fields,[[`hero.navigation.${i}.label`,'Подпись пункта'],[`hero.navigation.${i}.title`,'Раздел страницы','section']]);
    });
  }
  function contacts(){
    const s=section('Контакты');
    fields(s.fields,[['contacts.telegram','Telegram — полная ссылка'],['contacts.email','Email'],['contacts.buttonLabel','Подпись кнопки связи']]);
    intro('Социальные ссылки отображаются в первом экране, закреплённом меню и подвале.');
    config.hero.socials.forEach((item,i)=>{
      const target=listItem(item.label||'Социальная ссылка',i,config.hero.socials);
      fields(target,[[`hero.socials.${i}.label`,'Подпись'],[`hero.socials.${i}.url`,'Ссылка','text','Поддерживаются https://, mailto: и tel:.']]);
    });
    addButton('+ Добавить ссылку',()=>{
      if(config.hero.socials.length>=12){notice('Максимум 12 ссылок.',true);return}
      config.hero.socials.push({label:'Новая ссылка',url:''});
      changed();render();
    });
  }
  function effects(){intro('Длительности указаны в миллисекундах. Настройки применяются вместе с публикацией контента.');let s=section('Оформление и метаданные');fields(s.fields,[['meta.accent','Акцентный цвет','color'],['effects.grainOpacity','Интенсивность шума, от 0 до 0,3','number'],['meta.title','Название вкладки'],['meta.description','Описание для поисковиков','textarea'],['effects.cursor','Курсор SVG','media']]);s=section('Главный экран');fields(s.fields,[['effects.heroSlideMs','Сборка первого слайда, мс','number'],['effects.heroTextMs','Появление текстового блока, мс','number'],['effects.heroPreviewMs','Сборка миниатюр, мс','number'],['effects.slideMs','Переход между слайдами, мс','number']]);s=section('Второй экран');fields(s.fields,[['effects.principlesMainMs','Построчное появление основного текста, мс','number'],['effects.principlesDescriptionMs','Нижний абзац, мс','number'],['effects.principlesOtherMs','Остальные элементы, мс','number']]);s=section('Работы и видео');fields(s.fields,[['effects.workTextMs','Расшифровка текста, мс','number'],['effects.videoTransitionMs','Пиксельный переход видео, мс','number'],['effects.videoScale','Размер видео, от 30 до 100%','number'],['effects.videoDim','Затемнение превью, от 0 до 100%','number']])}
  async function upload(file){return api('media',{method:'POST',headers:{'Content-Type':file.type||'application/octet-stream','X-File-Name':encodeURIComponent(file.name)},body:file})}
  async function media(){intro('Загруженные файлы хранятся на сервере. Для использования вставьте ссылку в нужный слайд, работу или текстовый блок. Максимальный размер — 25 МБ.');const button=create('button','secondary','+ Загрузить файлы'),picker=create('input');picker.type='file';picker.multiple=true;picker.accept='image/*,video/mp4,video/webm,audio/mpeg';picker.hidden=true;button.onclick=()=>picker.click();picker.onchange=async()=>{button.disabled=true;try{for(const file of picker.files)await upload(file);notice('Файлы загружены.');await render()}catch(error){notice(error.message,true)}finally{button.disabled=false}};$('#content').append(button,picker);const data=await api('media');if(tab!=='media')return;if(!data.items.length){$('#content').append(create('p','empty','Здесь появятся загруженные вами файлы. Исходные изображения сайта уже доступны в полях контента.'));return}const grid=create('div','media-grid');grid.style.marginTop='24px';for(const item of data.items){const card=create('article','media-card');if(item.type.startsWith('image/')){const img=create('img');img.src=item.url;img.alt=item.name;img.loading='lazy';card.append(img)}else card.append(create('div','media-placeholder',item.type.startsWith('video/')?'Видео':'Аудио'));const body=create('div','media-card-content');body.append(create('strong','',item.name),create('small','',(item.size/1024/1024).toFixed(2)+' МБ'));const actions=create('div'),copy=create('button','small-button','Ссылка'),remove=create('button','small-button danger','Удалить');copy.onclick=async()=>{try{await navigator.clipboard.writeText(new URL(item.url,location.origin).href);notice('Ссылка скопирована.')}catch{prompt('Ссылка на файл',new URL(item.url,location.origin).href)}};remove.onclick=async()=>{if(!confirm('Удалить файл «'+item.name+'»?'))return;try{await api('media/'+item.id,{method:'DELETE'});await render()}catch(error){notice(error.message,true)}};actions.append(copy,remove);body.append(actions);card.append(body);grid.append(card)}$('#content').append(grid)}
  async function history(){intro('Восстановление переносит выбранную версию в черновик. Чтобы показать её посетителям, нажмите «Опубликовать».');const data=await api('history');if(tab!=='history')return;const s=section('Опубликованные версии');if(!data.items.length){s.panel.append(create('p','muted','Публикаций через админку пока нет.'));return}for(const item of data.items){const row=create('div','history-row'),description=create('div');description.append(create('strong','',date(item.createdAt)),create('small','',item.revision===published?.revision?'Текущая публикация':'Сохранённая версия'));const button=create('button','secondary','Восстановить в черновик');button.onclick=async()=>{if(!confirm('Восстановить эту версию в черновик? Несохранённые изменения будут заменены.'))return;try{apply(await api('restore',{method:'POST',body:JSON.stringify({revision:item.revision,baseRevision:revision})}));notice('Версия восстановлена в черновик. Проверьте её в предпросмотре.');await render()}catch(error){notice(error.message,true)}};row.append(description,button);s.panel.append(row)}}
  async function render(){if(!config)return;$('#page-title').textContent=titles[tab];document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('selected',b.dataset.tab===tab));$('#content').replaceChildren();try{await({home,slides,principles,process,about,faq,works,order,contacts,navigation,effects,media,history}[tab])()}catch(error){notice(error.message,true)}}
  document.querySelectorAll('[data-tab]').forEach(button=>button.onclick=()=>{tab=button.dataset.tab;render()});$('#save').onclick=save;$('#publish').onclick=publish;
  let authMode='chatgpt';
  const signout=$('#signout-link');
  if(signout){
    signout.href='/signout-with-chatgpt?return_to='+returnTo;
    signout.addEventListener('click',async event=>{
      if(authMode!=='password')return;
      event.preventDefault();
      try{await api('logout',{method:'POST',body:'{}'})}catch{}
      location.reload();
    });
  }
  function showLogin(message){
    notice(message||'Войдите, чтобы редактировать сайт.',true);
    $('#content').replaceChildren();
    const form=create('form','login-form');
    form.append(create('p','intro-copy','На этом хостинге вход по паролю владельца. ChatGPT OAuth работает только на Cloudflare Worker.'));
    const label=create('label','field');label.append(create('span','','Пароль админки'));
    const input=create('input');input.type='password';input.name='password';input.autocomplete='current-password';input.required=true;label.append(input);
    const button=create('button','primary','Войти');button.type='submit';
    form.append(label,button);
    form.onsubmit=async event=>{
      event.preventDefault();
      busy=true;state();
      try{
        const session=await api('login',{method:'POST',body:JSON.stringify({password:input.value})});
        authMode='password';
        $('#account').textContent=session.user.email;
        if(signout)signout.textContent='Выйти';
        apply(await api('content'));
        notice('');
        await render();
      }catch(error){notice(error.message,true)}
      finally{busy=false;state()}
    };
    const chatgpt=create('a','notice-link','Войти через ChatGPT');chatgpt.href='/signin-with-chatgpt?return_to='+returnTo;chatgpt.target='_top';
    $('#content').append(form,create('p','muted','или'),chatgpt);
    state();
  }
  function previewSrc(){return (cmsApi==='php'?'/api/admin/preview.php':'/preview')+'?t='+Date.now()}
  $('#preview').onclick=async()=>{if(dirty||!revision){if(!await save())return}const dialog=$('#preview-dialog');dialog.querySelector('iframe').src=previewSrc();dialog.showModal()};$('#close-preview').onclick=()=>$('#preview-dialog').close();$('#preview-dialog').addEventListener('close',()=>$('#preview-dialog iframe').src='about:blank');
  $('#export').onclick=()=>{if(!config)return;const url=URL.createObjectURL(new Blob([JSON.stringify(config,null,2)],{type:'application/json'})),link=create('a');link.href=url;link.download='andreiko-content.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
  $('#import').onclick=()=>$('#import-file').click();$('#import-file').onchange=async()=>{const file=$('#import-file').files[0];if(!file)return;if(dirty&&!confirm('Импорт заменит несохранённый черновик. Продолжить?'))return;busy=true;state();try{const content=JSON.parse(await file.text());apply(await api('content',{method:'PUT',body:JSON.stringify({content:content.content||content,baseRevision:revision})}));await render();notice('Контент импортирован в черновик. Проверьте его перед публикацией.')}catch(error){notice(error.message,true)}finally{busy=false;state();$('#import-file').value=''}};
  window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue=''}});document.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'){event.preventDefault();save()}});
  (async()=>{
    try{
      const session=await api('session');
      authMode=session.auth==='password'?'password':'chatgpt';
      $('#account').textContent=session.user.email;
      if(authMode==='password'&&signout)signout.textContent='Выйти';
      apply(await api('content'));
      await render();
    }catch(error){
      showLogin(error.message);
    }
  })();
})();
