import {test,beforeEach,afterEach} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import {LocalBucket} from '../scripts/local-bucket.mjs';import worker from '../dist/server/index.js';
let folder,store,defaults;beforeEach(async()=>{folder=await fs.mkdtemp(path.join(os.tmpdir(),'andreiko-cms-'));store=new LocalBucket(folder);defaults=JSON.parse(await fs.readFile('server/default-content.json','utf8'))});afterEach(()=>fs.rm(folder,{recursive:true,force:true}));
function request(url,{user='owner',method='GET',body,headers={},mailer}={}){const h=new Headers(headers);if(user){h.set('oai-authenticated-user-id',user);h.set('oai-authenticated-user-email',user==='owner'?'wsandreiko@gmail.com':'other@example.com')}if(!['GET','HEAD'].includes(method)&&!h.has('Origin'))h.set('Origin','https://test.example');if(body&&typeof body!=='string'&&!(body instanceof Uint8Array)){body=JSON.stringify(body);h.set('Content-Type','application/json')}return worker.fetch(new Request('https://test.example'+url,{method,headers:h,body}),{BUCKET:store,MAILER:mailer})}
test('about section has correct order and all editable fields survive publication',async()=>{const state=await(await request('/api/admin/content')).json();const content=structuredClone(state.draft.content);content.about.name='Новое имя\nНовая фамилия';content.about.priority='Обновлённый тезис';content.about.accent='#00ffcc';content.visibility.about=false;const saved=await request('/api/admin/content',{method:'PUT',body:{content,baseRevision:state.draft.revision}});assert.equal(saved.status,200);const {draft}=await saved.json();assert.deepEqual(draft.content.about,content.about);assert.equal((await request('/api/admin/publish',{method:'POST',body:{revision:draft.revision}})).status,200);const live=await(await request('/api/content',{user:null})).json();assert.deepEqual(live.about,content.about);assert.equal(live.visibility.about,false);const html=await(await request('/',{user:null})).text();assert(html.indexOf('id="process"')<html.indexOf('id="about"'));assert(html.indexOf('id="about"')<html.indexOf('id="faq"'))});
test('older stored content gains about, works and order fields while preserving edited text',async()=>{const old=structuredClone(defaults);delete old.about;delete old.order;delete old.visibility.about;delete old.works.pageKicker;delete old.works.pageTitle;delete old.works.pageIntro;for(const item of old.works.items){delete item.gallery;delete item.featured}old.hero.intro='Сохранённый текст клиента';const legacy={revision:'legacy',content:old};const bucket={get:async key=>key==='cms/published.json'?{json:async()=>legacy}:null};const response=await worker.fetch(new Request('https://test.example/api/content'),{BUCKET:bucket});const live=await response.json();assert.equal(live.hero.intro,old.hero.intro);assert.deepEqual(live.about,defaults.about);assert.deepEqual(live.order,defaults.order);assert.equal(live.visibility.about,true);assert.equal(live.works.pageKicker,defaults.works.pageKicker);assert.equal(live.works.pageTitle,defaults.works.pageTitle);assert.equal(live.works.pageIntro,defaults.works.pageIntro);assert.deepEqual(live.works.items[0].gallery,[old.works.items[0].preview,old.works.items[0].video]);assert.equal(live.works.items[0].featured,true)});
test('music page resolves relative assets and audio supports seeking',async()=>{const redirect=await request('/music',{user:null});assert.equal(redirect.status,301);assert.equal(redirect.headers.get('location'),'https://test.example/music/');const page=await request('/music/',{user:null});assert.equal(page.status,200);assert((await page.text()).includes('music.js'));const audio=await request('/music/paints.mp3',{user:null,headers:{Range:'bytes=0-31'}});assert.equal(audio.status,206);assert.equal((await audio.arrayBuffer()).byteLength,32)});
test('unknown public routes show the designed 404 page',async()=>{const response=await request('/route-that-does-not-exist',{user:null});assert.equal(response.status,404);assert.match(response.headers.get('content-type'),/text\/html/);const html=await response.text();assert(html.includes('Системная ошибка'));assert(html.includes('НАЧАТЬ С НАЧАЛА'));assert(html.includes('404.js'))});
test('anonymous and non-owner cannot read or write admin state; public page remains accessible',async()=>{assert.equal((await request('/api/admin/content',{user:null})).status,401);assert.equal((await request('/api/admin/content',{user:'other'})).status,403);assert.equal((await request('/api/admin/content',{user:'other',method:'PUT',body:{content:defaults}})).status,403);const login=await request('/admin',{user:null});assert.equal(login.status,302);assert(login.headers.get('location').includes('/signin-with-chatgpt?return_to='));assert.equal((await request('/',{user:null})).status,200);assert.equal((await request('/preview',{user:'other'})).status,403)});
test('draft, publication, concurrency and restore survive a new bucket instance',async()=>{const config=structuredClone(defaults);config.hero.intro='Проверенный новый текст';const saved=await request('/api/admin/content',{method:'PUT',body:{content:config,baseRevision:null}});assert.equal(saved.status,200);const {draft}=await saved.json();assert.notEqual((await(await request('/api/content',{user:null})).json()).hero.intro,config.hero.intro);assert.equal((await request('/api/admin/content',{method:'PUT',body:{content:config,baseRevision:null}})).status,409);const result=await request('/api/admin/publish',{method:'POST',body:{revision:draft.revision}});assert.equal(result.status,200);const live=await result.json();assert.equal((await(await request('/api/content',{user:null})).json()).hero.intro,config.hero.intro);const fresh=new LocalBucket(folder);const response=await worker.fetch(new Request('https://test.example/api/content'),{BUCKET:fresh});assert.equal((await response.json()).hero.intro,config.hero.intro);const history=await(await request('/api/admin/history')).json();assert.equal(history.items[0].revision,live.revision);const restored=await request('/api/admin/restore',{method:'POST',body:{revision:live.revision,baseRevision:draft.revision}});assert.equal(restored.status,200);assert.notEqual((await restored.json()).draft.revision,draft.revision)});
test('server rejects cross-origin writes, unsafe links and invalid timing ranges',async()=>{assert.equal((await request('/api/admin/publish',{method:'POST',headers:{Origin:'https://attacker.example'},body:{}})).status,403);let state=await(await request('/api/admin/content')).json();const bad=structuredClone(defaults);bad.contacts.telegram='javascript:alert(1)';assert.equal((await request('/api/admin/content',{method:'PUT',body:{content:bad,baseRevision:state.draft.revision}})).status,400);bad.contacts.telegram='http://example.com';const insecure=await request('/api/admin/content',{method:'PUT',body:{content:bad,baseRevision:state.draft.revision}});assert.equal(insecure.status,400);assert.equal((await insecure.json()).error,'Недопустимая ссылка: contacts.telegram');bad.contacts.telegram='https://t.me/test';bad.effects.heroTextMs=-1;assert.equal((await request('/api/admin/content',{method:'PUT',body:{content:bad,baseRevision:state.draft.revision}})).status,400)});
test('media upload validates content, supports byte ranges and protects referenced files',async()=>{const bad=await request('/api/admin/media',{method:'POST',headers:{'Content-Type':'image/svg+xml'},body:'<svg><script>alert(1)</script></svg>'});assert.equal(bad.status,400);const data=new Uint8Array([137,80,78,71,13,10,26,10]);const response=await request('/api/admin/media',{method:'POST',headers:{'Content-Type':'image/png','X-File-Name':'test.png'},body:data});assert.equal(response.status,201);const item=await response.json();const media=await request(item.url,{user:null,headers:{Range:'bytes=1-3'}});assert.equal(media.status,206);assert.deepEqual(new Uint8Array(await media.arrayBuffer()),data.slice(1,4));let state=await(await request('/api/admin/content')).json();state.draft.content.principles.portrait=item.url;assert.equal((await request('/api/admin/content',{method:'PUT',body:{content:state.draft.content,baseRevision:state.draft.revision}})).status,200);assert.equal((await request('/api/admin/media/'+item.id,{method:'DELETE'})).status,409)});

test('works page uses unified CMS items, repairs stale repeated galleries and accepts WEBM uploads',async()=>{const state=await(await request('/api/admin/content')).json();const content=structuredClone(state.draft.content);content.works.pageKicker='Избранные проекты';content.works.pageTitle='Новый главный заголовок';content.works.pageIntro='Новый вводный текст';content.works.items[0].featured=false;content.works.items[1].gallery=[...content.works.items[0].gallery];const saved=await request('/api/admin/content',{method:'PUT',body:{content,baseRevision:state.draft.revision}});assert.equal(saved.status,200);const draft=(await saved.json()).draft;assert.equal((await request('/api/admin/publish',{method:'POST',body:{revision:draft.revision}})).status,200);const live=await(await request('/api/content',{user:null})).json();assert.equal(live.works.pageKicker,content.works.pageKicker);assert.equal(live.works.pageTitle,content.works.pageTitle);assert.equal(live.works.pageIntro,content.works.pageIntro);assert.equal(live.works.items[0].featured,false);assert.deepEqual(live.works.items[1].gallery,[content.works.items[1].preview,content.works.items[1].video]);assert.notDeepEqual(live.works.items[1].gallery,live.works.items[0].gallery);const worksPage=await request('/works/',{user:null});assert.equal(worksPage.status,200);assert((await worksPage.text()).includes('data-works-kicker'));const webm=new Uint8Array([0x1a,0x45,0xdf,0xa3,0x00]);const uploaded=await request('/api/admin/media',{method:'POST',headers:{'Content-Type':'video/webm','X-File-Name':'clip.webm'},body:webm});assert.equal(uploaded.status,201);assert.match((await uploaded.json()).url,/\.webm$/)});

test('works page inherits the shared shell and uses autoplaying pixel slider media',async()=>{
  const html=await(await request('/works/',{user:null})).text();
  assert(html.includes('/site-shell.css'));
  assert(html.includes('/site-shell.js'));
  assert(html.includes('class="site-footer"'));
  const script=await(await request('/works/works-page.js',{user:null})).text();
  assert(script.includes('video.autoplay=!reduced'));
  assert(script.includes('video.loop=true'));
  assert(script.includes('work-slide-pixel'));
  assert(script.includes('work-slider-viewport'));
  assert(script.includes("node.naturalWidth||node.videoWidth"));
  assert(script.includes("--slide-width"));
  assert(script.includes("'/content-defaults.js?cms='+Date.now()"));
  assert(script.includes("cache:'no-store'"));
  assert(script.includes("JSON.parse(source.slice(prefix.length)"));
  assert(script.includes("event.pointerType!=='mouse'||event.button!==0"));
  assert(script.includes("const from=viewport.scrollLeft,target=clamp(from+velocity*420)"));
  assert(script.includes("1-Math.pow(1-progress,3)"));
  assert(script.includes("gallery.animate(frames,{duration:400"));
  assert(script.includes('video.controls=false'));
  assert(script.includes('video.disablePictureInPicture=true'));
  assert(!script.includes('work-slider-count'));
  assert(script.includes('const firstAddedMedia=media.slice(0,3)'));
  assert(script.includes("make('button','work-teaser')"));
  assert(script.includes("frame.addEventListener('click',()=>toggle.click())"));
  const shell=await(await request('/site-shell.js',{user:null})).text();
  assert(shell.includes("text.classList.add('site-footer-code-slots')"));
  assert(shell.includes("cell.classList.toggle('is-decoded'"));
  assert(shell.includes("button.addEventListener('pointerenter',update)"));
  const css=await(await request('/works/works-page.css',{user:null})).text();
  assert.match(css, /\.work-slider\{[^}]*width:calc\(100% \+ 2 \* var\(--page-gutter\)\)[^}]*margin-left:calc\(-1 \* var\(--page-gutter\)\)/);
  assert.match(css, /\.work-slider-viewport\{height:560px/);
  assert.match(css, /\.work-slider-track\{[^}]*gap:8px[^}]*width:max-content/);
  assert.match(css, /\.work-slide\{[^}]*flex:0 0 var\(--slide-width,996px\)/);
  assert.match(css, /\.work-slide img,\.work-slide video\{[^}]*object-fit:cover/);
  assert.match(css,/\.work-teasers\{[^}]*display:flex[^}]*justify-content:flex-end/);
  assert.match(css,/\.work-teaser\{[^}]*padding:0[^}]*border:0/);
  assert.match(css,/\.work-slider-viewport\{[^}]*cursor:grab[^}]*touch-action:pan-y/);
  assert(css.includes('.work-slider-viewport.is-dragging,.work-slider-viewport.is-gliding{user-select:none'));
  assert(css.includes('.work-gallery.is-transitioning{overflow:hidden}'));
  assert(!css.includes('scroll-snap-type'));
  assert(!css.includes('scroll-snap-align'));
  assert.match(css,/\.work-slide img,\.work-slide video\{[^}]*pointer-events:none/);
  assert.match(css,/\.work-facts\{[^}]*font-size:14px/);
  assert.match(css,/\.works-index\{padding:0 var\(--page-gutter\) 100px/);
  assert.match(css,/\.work-description\{[^}]*margin:-5px 0 0/);
  assert(css.includes('font:600 56px/.98 Sonko'));
  assert(css.includes('max-width:860px'));
  assert(css.includes('letter-spacing:0'));
  assert(css.includes('font-size:24px'));
  assert.match(css,/\.works-intro h1\{[^}]*grid-row:2[^}]*align-self:start/);
  assert.match(css,/\.works-intro-copy\{[^}]*grid-row:2[^}]*align-self:start/);
  assert.match(css,/\.work-toggle span\{[^}]*inset:0[^}]*place-items:center[^}]*font:400 24px\/1/);
  const admin=await(await request('/admin.js',{user:null})).text();
  assert(admin.includes("['works.pageKicker','Подпись над заголовком /works']"));
  assert(admin.includes('syncWorkGallery(path,value)'));
});

test('legacy slides accept project URLs and publish edited social links', async () => {
  const content = structuredClone(defaults);
  content.hero.slides.forEach(slide => {delete slide.caseUrl;delete slide.previewVideo});
  content.hero.slides[0].caseUrl = 'https://example.com/project';
  content.hero.socials = [{label:'VK',url:'https://example.com/profile'}];
  const saved = await request('/api/admin/content', {method:'PUT',body:{content,baseRevision:null}});
  assert.equal(saved.status, 200);
  const {draft} = await saved.json();
  assert.equal(draft.content.hero.slides[1].caseUrl, '');
  assert.equal((await request('/api/admin/publish',{method:'POST',body:{revision:draft.revision}})).status, 200);
  const live = await (await request('/api/content',{user:null})).json();
  assert.equal(live.hero.slides[0].caseUrl, content.hero.slides[0].caseUrl);
  assert.equal(live.hero.slides[1].previewVideo, '');
  assert.deepEqual(live.hero.socials, content.hero.socials);
});

test('order page keeps global effects without the shared header or footer',async()=>{
  const redirect=await request('/order',{user:null});assert.equal(redirect.status,301);assert.equal(redirect.headers.get('location'),'https://test.example/order/');
  const html=await(await request('/order/',{user:null})).text();
  assert(html.includes('/site-shell.css'));assert(!html.includes('/footer.css'));assert(!html.includes('class="site-footer"'));assert(!html.includes('class="sticky-header'));assert(html.includes('data-progress-cells'));assert(html.includes('data-order-close'));assert(html.includes('doom.exe'));assert(html.includes('pentagon_hacking.com'));assert(html.includes('brifing.exe'));assert(html.includes('/order/order.js'));
  const orderCss=await(await request('/order/order.css',{user:null})).text();assert(orderCss.includes('transform:translateY(var(--sonko-optical-y))'));assert(orderCss.includes('padding:14px 20px 10px'));
  assert.equal(defaults.order.questions.length,5);assert(defaults.order.questions.every(question=>question.options.length>=3));
  const admin=await(await request('/admin.js',{user:null})).text();assert(admin.includes("order:'Форма заявки'"));assert(admin.includes("'+ Добавить вопрос'"));assert(admin.includes("'+ Добавить вариант'"));
  const schema=await(await request('/content-schema.js',{user:null})).text();assert(schema.includes('const order={...orderDefaults,...inputOrder,questions}'));
});

test('decrypt split keeps wrapping spaces on the previous word',async()=>{
  const [app,shell]=await Promise.all([request('/app.js',{user:null}).then(response=>response.text()),request('/site-shell.js',{user:null}).then(response=>response.text())]);
  assert(!app.includes("gap.className='word space-word'"));
  assert(app.includes('appendSpace(lastWord'));
  assert(app.includes("if(reduced){settleReveal(el);return Promise.resolve()}"));
  assert(shell.includes('if(space&&lastWord)'));
  assert(shell.includes("if(reduced){el.textContent=value;el.dataset.revealing='';return Promise.resolve()}"));
});

test('footer application calls to action point to the order page',async()=>{
  const [home,works]=await Promise.all([request('/',{user:null}).then(response=>response.text()),request('/works/',{user:null}).then(response=>response.text())]);
  assert(home.includes('class="site-footer-cta" href="/order/"'));
  assert(works.includes('class="site-footer-cta" href="/order/"'));
});

test('PHP order endpoint falls back to the public form questions',async()=>{
  const php=await fs.readFile(new URL('../public/api/order.php',import.meta.url),'utf8');
  assert(php.includes('$staticOrder ='));
  assert(php.includes("$order['questions'] = is_array($staticOrder['questions'] ?? null)"));
  assert(php.includes("'Return-Path: ' . $fromAddress"));
  assert(php.includes("'-f' . $fromAddress"));
});

test('order answers are validated and delivered to the email configured in CMS',async()=>{
  const state=await(await request('/api/admin/content')).json(),content=structuredClone(state.draft.content);content.order.recipientEmail='briefs@example.com';content.order.questions[0].question='Какой формат нужен?';
  const saved=await request('/api/admin/content',{method:'PUT',body:{content,baseRevision:state.draft.revision}}),draft=(await saved.json()).draft;assert.equal(await (await request('/api/admin/publish',{method:'POST',body:{revision:draft.revision}})).status,200);
  const answers=content.order.questions.map(question=>({questionId:question.id,optionId:question.options[0].id,value:'',details:question.detailsRequired?'@client':''}));
  const sent=[],mailer={send:async message=>sent.push(message)};
  const response=await request('/api/order.php',{user:null,method:'POST',mailer,body:{startedAt:Date.now()-1500,company:'',answers}});assert.equal(response.status,200);assert.equal(sent.length,1);assert.equal(sent[0].to,'briefs@example.com');assert.match(sent[0].text,/Какой формат нужен\?/);assert.match(sent[0].text,/@client/);
  const rejected=await request('/api/order',{user:null,method:'POST',mailer,headers:{Origin:'https://attacker.example'},body:{startedAt:Date.now()-1500,company:'',answers}});assert.equal(rejected.status,403);
});
