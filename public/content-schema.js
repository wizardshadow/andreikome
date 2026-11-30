(() => {
  // Keep the original CMS fields compatible with already published slides.
  window.heroSlideMedia = slide => /\.(?:mp4|webm)(?:[?#]|$)/i.test(slide.image)
    ? {video:slide.image, poster:slide.thumbnail}
    : {video:'', poster:slide.image};
  const sections = {
    'selected-works':'Работы', about:'Кто я такой', process:'Как я работаю',
    principles:'С кем я работаю', 'site-footer':'Контакты', faq:'FAQ'
  };
  window.heroNavigationSections = sections;
  window.heroNavigationTarget = item => {
    for (const value of [item.title, item.label]) {
      const name = value.trim().replace(/^\[\s*|\s*\]$/g, '').toLowerCase();
      if (Object.hasOwn(sections,name)) return name;
      const match = Object.keys(sections).find(id => sections[id].toLowerCase() === name);
      if (match) return match;
    }
    return '';
  };
  window.normalizeSiteContent = input => {
    const defaults=window.SITE_DEFAULTS;
    const orderDefaults=defaults.order||window.ORDER_DEFAULTS;
    const about = {...defaults.about, ...input.about};
    if (about.image === 'assets/principles/artur.png') {
      about.image = defaults.about.image;
    }
    const hero = {...input.hero};
    hero.slides = hero.slides.map(slide => ({caseUrl:'',previewVideo:'', ...slide}));
    const legacySocials = ['x','threads','in','e-mail'];
    if (hero.socials.length === legacySocials.length &&
        hero.socials.every((item,i) => !item.url && item.label.toLowerCase() === legacySocials[i])) {
      hero.socials = ['IN','X','VK'].map(label => ({label,url:''}));
    }
    const inputWorks=input.works||{};
    const works={...defaults.works,...inputWorks};
    works.pageKicker=typeof inputWorks.pageKicker==='string'&&inputWorks.pageKicker.trim()
      ? inputWorks.pageKicker
      : defaults.works.pageKicker||'Наши работы';
    works.pageTitle=typeof inputWorks.pageTitle==='string'&&inputWorks.pageTitle.trim()
      ? inputWorks.pageTitle
      : defaults.works.pageTitle||'Проекты, в которых идея становится заметной.';
    const items=(Array.isArray(inputWorks.items)?inputWorks.items:defaults.works.items).map(item=>{
      const gallery=Array.isArray(item.gallery)&&item.gallery.length
        ? item.gallery.filter(value=>typeof value==='string'&&value)
        : [item.preview,item.video].filter(Boolean);
      return {...item,gallery,featured:item.featured??item.visible??false};
    });
    const galleryCounts=new Map();
    for(const item of items){const key=JSON.stringify(item.gallery);galleryCounts.set(key,(galleryCounts.get(key)||0)+1)}
    works.items=items.map(item=>{
      const primary=[item.preview,item.video].filter(Boolean),key=JSON.stringify(item.gallery);
      return item.gallery.length&&galleryCounts.get(key)>1&&primary.some(url=>!item.gallery.includes(url))
        ? {...item,gallery:primary}
        : item;
    });
    const inputOrder=input.order||{};
    const questions=(Array.isArray(inputOrder.questions)?inputOrder.questions:orderDefaults.questions).map((question,index)=>({
      id:typeof question.id==='string'&&question.id?question.id:`question-${index+1}`,
      question:typeof question.question==='string'?question.question:'',
      detailsLabel:typeof question.detailsLabel==='string'?question.detailsLabel:'',
      detailsRequired:Boolean(question.detailsRequired),
      options:(Array.isArray(question.options)?question.options:[]).map((option,optionIndex)=>({
        id:typeof option.id==='string'&&option.id?option.id:`option-${optionIndex+1}`,
        label:typeof option.label==='string'?option.label:''
      }))
    }));
    const order={...orderDefaults,...inputOrder,questions};
    return {...input, hero, works, order, about, visibility:{...defaults.visibility,...input.visibility}};
  };
})();
