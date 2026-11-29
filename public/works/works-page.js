(() => {
  const q=s=>document.querySelector(s),make=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node};
  const isVideo=url=>/\.(mp4|webm)(?:[?#]|$)/i.test(url||'');
  const mediaNode=(url,item,preview=false)=>{
    const src=url?.startsWith('assets/')?'/'+url:url;
    if(isVideo(url)){
      const video=make('video');video.src=src;video.muted=true;video.playsInline=true;video.preload='metadata';
      if(!preview)video.controls=true;
      video.setAttribute('aria-label','Видео проекта '+item.title);
      return video;
    }
    const image=make('img');image.src=src;image.alt=item.previewAlt||('Проект '+item.title);image.loading='lazy';return image;
  };
  function renderNavigation(content){
    const nav=q('.sticky-navigation');nav.replaceChildren();
    const links=[[content.hero.worksLabel||'Наши работы','/works/','page'],['Кто я такой','/#about'],['Как я работаю','/#process'],['С кем я работаю','/#principles'],['Контакты','/#site-footer']];
    for(const [label,href,current] of links){const link=make('a','',label);link.href=href;if(current)link.setAttribute('aria-current',current);nav.append(link)}
    const socials=q('.sticky-socials');socials.replaceChildren();for(const item of content.hero.socials||[]){if(!item.label?.trim()||!item.url)continue;const link=make('a','',item.label);link.href=item.url;link.target='_blank';link.rel='noopener noreferrer';socials.append(link)}
    const toggle=q('.hero-menu-toggle'),header=q('.sticky-header');toggle.addEventListener('click',()=>{const open=toggle.getAttribute('aria-expanded')!=='true';toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?'Закрыть меню':'Открыть меню');header.classList.toggle('is-menu-open',open)});nav.addEventListener('click',()=>{toggle.setAttribute('aria-expanded','false');header.classList.remove('is-menu-open')});
  }
  function renderWork(item,index){
    const article=make('article','work-item'),row=make('div','work-row'),title=make('h2','work-name',item.title),type=make('p','work-type',item.category),toggle=make('button','work-toggle'),plus=make('span','', '+'),teasers=make('div','work-teasers'),gallery=make('div','work-gallery');
    const galleryId='work-gallery-'+index;toggle.type='button';toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls',galleryId);toggle.setAttribute('aria-label','Открыть галерею проекта '+item.title);toggle.append(plus);gallery.id=galleryId;gallery.hidden=true;
    const media=item.gallery?.length?item.gallery:[item.preview,item.video].filter(Boolean);
    media.slice(0,3).forEach(url=>{const frame=make('div','work-teaser');frame.append(mediaNode(url,item,true));teasers.append(frame)});
    const meta=make('div','work-meta'),client=make('p','work-client',item.client),description=make('p','work-description',item.description),facts=make('p','work-facts');facts.append(make('span','',item.number),make('span','',item.duration));
    if(item.caseUrl){const link=make('a','work-case','[ полный кейс ↗ ]');link.href=item.caseUrl;link.target='_blank';link.rel='noopener noreferrer';facts.append(link)}
    meta.append(client,description,facts);const grid=make('div','work-media-grid');media.forEach(url=>{const figure=make('figure','work-media');figure.append(mediaNode(url,item));grid.append(figure)});gallery.append(meta,grid);
    toggle.addEventListener('click',()=>{const open=toggle.getAttribute('aria-expanded')!=='true';toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',(open?'Закрыть':'Открыть')+' галерею проекта '+item.title);gallery.hidden=!open});
    row.append(title,type,toggle,teasers);article.append(row,gallery);return article;
  }
  function render(content){
    document.documentElement.style.setProperty('--accent',content.meta.accent);q('[data-works-intro]').textContent=content.works.pageIntro;renderNavigation(content);
    const list=q('.works-list');list.replaceChildren();const items=content.works.items.filter(item=>item.visible);items.forEach((item,index)=>list.append(renderWork(item,index)));q('.works-empty').hidden=items.length>0;
    const email=content.contacts.email?.replace(/^mailto:/i,'')||'info@andreiko.me';const emailLink=q('.works-footer-email');emailLink.textContent=email;emailLink.href='mailto:'+email;if(content.contacts.telegram){q('.works-footer-action').href=content.contacts.telegram}
  }
  async function load(){
    let content=window.normalizeSiteContent(structuredClone(window.SITE_DEFAULTS));
    try{const response=await fetch('/api/content',{cache:'no-store'});if(response.ok)content=window.normalizeSiteContent(await response.json())}catch{}
    render(content);
  }
  load();
})();
