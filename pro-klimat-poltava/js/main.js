const TG_URL = "https://t.me/IT";

(() => {
  'use strict';
  const $ = (s,root=document) => root.querySelector(s);
  const $$ = (s,root=document) => [...root.querySelectorAll(s)];
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width:859px)');
  const gs = window.gsap, st = window.ScrollTrigger;
  if (gs && st) gs.registerPlugin(st);
  const scene = window.ClimateScene;
  const stage = $('.stage');
  const header = $('header'), burger = $('.burger'), floating = $('.floating');
  const navLinks = $$('nav a');
  const links = navLinks.map(a=>$(a.hash));
  const phoneObstacles = $$('.switch, .order a, #quote, .result .text-link, .arrows, .compare, .questions summary, #length');
  let phoneZones=[];
  const clamp = (x,a=0,b=1) => Math.max(a,Math.min(x,b));
  const lerp = (a,b,t) => a+(b-a)*t;
  const topOf = el=>el.getBoundingClientRect().top + scrollY;
  $$('[data-tg]').forEach(a=>a.href=TG_URL);

  function menu(open) {
    header.classList.toggle('open',open);
    burger.setAttribute('aria-expanded',open);
    burger.setAttribute('aria-label',open?'Закрити меню':'Відкрити меню');
  }
  burger.addEventListener('click',()=>menu(!header.classList.contains('open')));
  document.addEventListener('click',e=>{
    if(!burger.contains(e.target))menu(false);
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && header.classList.contains('open')) {menu(false);burger.focus()}
  });
  header.addEventListener('focusout',e=>{if(e.relatedTarget && !header.contains(e.relatedTarget))menu(false)});
  matchMedia('(min-width:1020px)').addEventListener('change',()=>menu(false));
  function updateBar() {
    header.classList.toggle('scrolled',scrollY>20);
    const phoneCenter=scrollY+innerHeight-47;
    let lift=0;
    if(compact.matches){
      for(const [y1,y2] of phoneZones){
        if(phoneCenter-lift>=y1 && phoneCenter-lift<=y2)lift=phoneCenter-y1;
      }
    }
    const hide=scrollY<Math.min(innerHeight*.57,450) || $('#contacts').getBoundingClientRect().top<innerHeight*.68 || lift>144;
    floating.style.transform='translateY(-'+Math.min(144,lift)+'px)';
    floating.classList.toggle('hidden',hide);
    let active=-1;
    links.forEach((section,i)=>{
      const r=section.getBoundingClientRect();
      if(r.top<innerHeight*.4 && r.bottom>innerHeight*.4)active=i;
    });
    navLinks.forEach((a,i)=>{
      if(i===active)a.setAttribute('aria-current','location');
      else a.removeAttribute('aria-current');
    });
  }

  // Синхронні перемикачі на першому екрані та у секції режимів.
  function measureSwitch(){
    $$('.switch').forEach(s=>{
      const button=$('[aria-pressed=true]',s);
      s.style.setProperty('--active-width',button.offsetWidth+'px');
    });
  }
  function selectMode(warm) {
    root.classList.toggle('warm',warm);
    $$('[data-mode]').forEach(button=>button.setAttribute('aria-pressed',(button.dataset.mode==='warm')===warm));
    $('#degrees').textContent=warm?'26°C':'18°C';
    $('#mode-text').textContent=warm?'М’яке тепло для прохолодного вечора.':'Прохолодне повітря для спекотного дня.';
    measureSwitch();
    scene?.mode(warm);
  }
  $$('[data-mode]').forEach(b=>b.addEventListener('click',()=>selectMode(b.dataset.mode==='warm')));

  // Базові ціни майстра. Коефіцієнти доплат і метраж — демонстраційні.
  const estimates = {
    install:{base:7000, power:[0,800,2000], included:3, perMeter:750},
    clean:{base:2000, power:[0,300,600]}
  };
  const choices=$('#choices'), distance=$('#length');
  const money=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,' ')+' грн';
  function calculate(){
    const service=choices.elements.service.value, tier=Number(choices.elements.power.value);
    const meters=Number(distance.value);
    const install=service==='install', rate=estimates[service];
    $('#run').hidden=!install;
    distance.disabled=!install;
    distance.style.setProperty('--fill',(meters-1)/9*100+'%');
    $('#meters').value=meters+' м';
    distance.setAttribute('aria-valuetext',meters+' м');
    let price='Договірна', formula='Ціну узгоджуємо після діагностики. Вона залежить від причини несправності, типу й кількості фреону.';
    if(rate) {
      const extra=install?Math.max(0,meters-rate.included):0;
      const add=rate.power[tier];
      price=money(rate.base+add+extra*(rate.perMeter||0));
      formula='Базова ціна '+money(rate.base)+' + '+money(add)+' за потужність';
      if(install)formula+=' + '+extra+' м × '+money(rate.perMeter)+'/м. У прикладі враховано до '+rate.included+' м траси';
      formula+='.';
    }
    $('#price').value=price;
    $('#formula').textContent=formula;
    $('#estimate-note').textContent=rate?'Це приклад розрахунку. Доплати орієнтовні. Уточніть ціну в майстра до початку робіт.':'Для консультації підготуйте модель кондиціонера й опишіть проблему.';
    const serviceName=$('input[name=service]:checked + span',choices).textContent;
    const capacity=$('input[name=power]:checked + span',choices).textContent;
    const text='Добрий день, Олександре Юрійовичу! Хочу узгодити вартість послуги «'+serviceName+'». Потужність '+capacity+' тис. БТО/год.'+(install?' Довжина траси '+meters+' м.':'')+(rate?' Орієнтовна ціна на сайті — '+price+'.':'');
    const quote = new URL(TG_URL);
    quote.searchParams.set('text',text);
    $('#quote').href=quote.href;
  }
  choices.addEventListener('input',calculate);
  choices.addEventListener('submit',e=>e.preventDefault());
  calculate();

  const compare=$('.compare'), range=$('input',compare);
  function compareImages(){
    compare.style.setProperty('--cut',range.value+'%');
    range.setAttribute('aria-valuetext','До чистки '+range.value+' %, після чистки '+(100-range.value)+' %');
  }
  range.addEventListener('input',compareImages);
  compareImages();

  const quotes = $('#quotes');
  const [prev,next]=$$('.arrows button');
  function checkQuotes(){
    prev.disabled=quotes.scrollLeft<2;
    next.disabled=quotes.scrollLeft>=quotes.scrollWidth-quotes.clientWidth-2;
  }
  [prev,next].forEach((button,i)=>button.addEventListener('click',()=>{
    const step=quotes.children[1].offsetLeft-quotes.children[0].offsetLeft;
    quotes.scrollBy({left:step*(i?1:-1),behavior:reduce.matches?'instant':'smooth'});
  }));
  quotes.addEventListener('scroll',checkQuotes,{passive:true});
  $$('.questions details').forEach(item=>item.addEventListener('toggle',()=>{
    if(item.open)$$('.questions details[open]').forEach(other=>{if(other!==item)other.open=false});
  }));

  if(gs && matchMedia('(hover:hover) and (pointer:fine)').matches) {
    $$('.service').forEach(card=>{
      const rotateX=gs.quickTo(card,'rotationX',{duration:.45,ease:'power2.out'});
      const rotateY=gs.quickTo(card,'rotationY',{duration:.45,ease:'power2.out'});
      card.addEventListener('pointerenter',()=>gs.set(card,{transformPerspective:950}));
      card.addEventListener('pointermove',e=>{
        if(reduce.matches)return;
        const r=card.getBoundingClientRect();
        const x=(e.clientX-r.left)/r.width, y=(e.clientY-r.top)/r.height;
        card.style.setProperty('--mx',x*100+'%');card.style.setProperty('--my',y*100+'%');
        rotateX((.5-y)*9);rotateY((x-.5)*10);
      });
      card.addEventListener('pointerleave',()=>{
        rotateX(0);rotateY(0);
        gs.delayedCall(.5,()=>{if(!card.matches(':hover'))gs.set(card,{clearProps:'transform'})});
        card.style.removeProperty('--mx');card.style.removeProperty('--my');
      });
    });
  }
  if(gs && !reduce.matches && !scrollY && !location.hash) {
    gs.from('.location, h1, .hero-copy p, .hero .actions',{
      y:20,opacity:.08,duration:.77,stagger:.065,ease:'power3.out',clearProps:'transform,opacity'
    });
  }
  const countObserver = new IntersectionObserver(entries=>{
    if(!entries[0].isIntersecting)return;
    countObserver.disconnect();
    if(!gs || reduce.matches)return;
    $$('[data-count]').forEach((el,i)=>{
      const end=Number(el.dataset.count);
      const counter={n:end?0:10};
      gs.to(counter,{n:end,duration:1.45,delay:.08*i,ease:'power2.out',onUpdate(){el.textContent=Math.round(counter.n)}});
    });
  },{threshold:.14});
  countObserver.observe($('.numbers'));

  const timeline=$('.timeline'), steps=$$('li',timeline);
  function progress() {
    const length=steps.at(-1).offsetTop;
    const p=reduce.matches?1:clamp((innerHeight*.68-timeline.getBoundingClientRect().top-21)/Math.max(length,1));
    timeline.style.setProperty('--progress',p);
    steps.forEach(step=>step.classList.toggle('lit',step.offsetTop<=p*length+1));
  }

  // Позиції задаються відносно реальних блоків сторінки, зокрема після зміни висоти FAQ.
  const navy=[4,13,26], deep=[11,30,54], graphite=[7,9,15];
  let keys=[], readableAreas=[], endScroll=1, scrollTween, manual=false;
  const position={scroll:0};
  function layoutScene(){
    const w=innerWidth,h=innerHeight, narrow=compact.matches;
    const wrap=$('#home').getBoundingClientRect();
    const span=wrap.width;
    const mid=el=>topOf(el)+el.offsetHeight*.5;
    const heroBottom=$('#home').offsetHeight;
    const about=mid($('#about')), heading=mid($('.service-heading'));
    const climate=mid($('#climate')), calc=mid($('#calculator'));
    const cleaning=mid($('#cleaning')), steps=mid($('#steps'));
    const reviews=mid($('#reviews')), faq=mid($('#faq'));
    const end=document.documentElement.scrollHeight-h;
    const short=h<w*.59;
    keys=[];
    readableAreas=['.about-copy','.climate-copy','.service-heading','.hero-copy'].map((selector,index)=>{
      const rect=$(selector).getBoundingClientRect();
      return {top:rect.top+scrollY+(index===3?45:0), bottom:rect.bottom+scrollY-(index===3?100:0),
        left:rect.left,right:index<2?rect.right:rect.left+.47*span};
    });
    function key(scroll,x,y,size,rx,ry,rz,alpha,air,glow,bg){
      keys.push({scroll,x:wrap.left+x*span,y,w:size*span,rx,ry,rz,alpha,air,glow,bg});
    }
    if(narrow){
      const first=mid($('.mobile-object')), second=mid($('#about .object-space'));
      const third=mid($('#climate .object-space'));
      const crossing=(first+second-h)*.5;
      const size=Math.min(.942,580/span);
      function mobileKey(center,at,alpha,ry,rz,bg) {
        key(at,.49,center-at,size*(.81+.19*alpha),-.15,ry,rz,alpha,alpha,alpha*.87,bg);
      }
      mobileKey(first,0,1,-.5,.11,navy);
      mobileKey(first,Math.max(1,crossing-h*.14),1,-.55,.09,navy);
      mobileKey(first,crossing-10,0,-.77,.15,navy);
      mobileKey(second,crossing+10,0,.88,-.16,deep);
      mobileKey(second,crossing+h*.14,1,.72,-.11,deep);
      mobileKey(second,second-h*.19,1,.6,-.085,deep);
      mobileKey(second,second+90,0,.84,-.17,deep);
      key(heading-h*.27,.86,h*.19,.6,-.16,-.76,.22,.075,0,.2,graphite);
      mobileKey(third,third-h-100,0,-.7,.17,deep);
      mobileKey(third,third-h*.83,1,-.54,.117,deep);
      mobileKey(third,third-h*.19,1,-.44,.11,deep);
      mobileKey(third,third+135,0,-.71,.14,deep);
    }else{
      const heroY=Math.min(h*.46,heroBottom*.47);
      const heroScale=Math.min(.504, h*1.05/span);
      key(0,.752,heroY,heroScale,-.183,-.515,.105,1,1,1,navy);
      key(heroBottom*.13,.765,heroY-h*.057,heroScale*.95,-.09,-.61,.1,1,.87,.97,navy);
      key(heroBottom-h*.58,.484,h*.491,.355,-.26,-.02,-.03,.63,.31,.76,deep);
      key(about-h*.646,.223,h*.48,.476,-.128,.68,-.136,1,.77,.76,deep);
      key(about-h*.30,.22,h*.435,.438,-.035,.85,-.116,.94,.58,.59,deep);
      key((about+heading)*.5-h*.51,.478,h*.595,.314,-.14,.18,-.03,.70,.32,.55,deep);
      key(heading-h*.75,.765,h*.74,.295,-.13,-.47,.11,.86,.4,.42,graphite);
      key(heading-h*.27,.765,h*.255,.295,-.1,-.7,.12,.89,.38,.37,graphite);
      key(heading+h*.05,.87,h*.04,.26,.035,-1.08,.24,.12,.1,.18,graphite);
      key(climate-h*.97,.855,h*.77,.36,-.29,-.98,.28,.15,.25,.33,graphite);
      key(climate-h*.54,.754,h*.49,.488,-.145,-.39,.155,1,1,1,navy);
      key(climate-h*.35,.754,h*.35,.473,-.19,-.54,.18,1,.8,.83,navy);
    }
    key(calc-h*.62,.855,h*.27,.479,-.26,-.84,.32,.115,.21,.22,graphite);
    key(cleaning-h*.5,.32,h*.73,.63,.05,.64,-.35,.074,0,.13,navy);
    key(steps-h*.54,.18,h*.72,.37,-.1,.77,-.25,.125,.21,.24,navy);
    key(reviews-h*.46,.79,h*.32,.46,-.32,-.68,.18,.09,.13,.22,graphite);
    key(faq-h*.5,.18,h*.75,.4,-.12,.6,-.24,.12,.15,.21,graphite);
    key(end,.865,h*.52,short?.38:.47,-.28,-.78,.24,.19,.43,.66,deep);
    keys.sort((a,b)=>a.scroll-b.scroll);
    endScroll=Math.max(end,1);
  }
  function drawScene(scroll){
    if(!keys.length)return;
    const adjusted=compact.matches ? lerp(scrollY,scroll,.18) : scroll;
    const s=clamp(adjusted,keys[0].scroll,keys.at(-1).scroll);
    let i=1;
    while(i<keys.length-1 && s>keys[i].scroll)i++;
    const a=keys[i-1], b=keys[i];
    const p=clamp((s-a.scroll)/Math.max(.01,b.scroll-a.scroll));
    const eased=p*p*(3-2*p);
    const result={};
    for(const prop of ['x','y','w','rx','ry','rz','alpha','air','glow']){
      const linearY=prop==='y' && (compact.matches || (a.bg===graphite && b.bg===graphite));
      result[prop]=lerp(a[prop],b[prop],linearY?p:eased);
    }
    // На телефоні модель точно тримається у вільному місці між текстовими блоками.
    if(compact.matches)result.y+=s-scrollY;
    if(!compact.matches && result.alpha>.2) {
      // Зменшуємо контраст під текстом, якщо швидкий скрол випереджає анімацію.
      const x=result.x, y=result.y+scrollY, w=result.w;
      for(const area of readableAreas) {
        const overlap=Math.min(x+w*.489-area.left,area.right-x+w*.459,
          y+w*.226-area.top,area.bottom-y+w*.241);
        const dim=clamp((overlap+5)/Math.max(35,w*.125));
        result.alpha=lerp(result.alpha,.13,dim);
      }
    }
    if(!compact.matches && Math.abs(scrollY-s)>innerHeight*.1) {
      const skip=clamp((Math.abs(scrollY-s)/innerHeight-.1)*2);
      result.alpha*=1-skip*.88;
    }
    stage.style.backgroundColor='rgb('+a.bg.map((v,j)=>Math.round(lerp(v,b.bg[j],eased))).join(',')+')';
    scene?.place(result);
  }
  function makeScroll(){
    scrollTween?.scrollTrigger?.kill();
    scrollTween?.kill();
    manual=reduce.matches || !gs || !st;
    position.scroll=0;
    if(!manual){
      scrollTween=gs.to(position,{
        scroll:()=>endScroll, ease:'none',
        onUpdate(){drawScene(position.scroll)},
        scrollTrigger:{start:0,end:()=>endScroll,scrub:1.2,invalidateOnRefresh:true}
      });
    }
    drawScene(scrollY);
  }
  function refresh(){
    phoneZones=phoneObstacles.map(el=>el.getBoundingClientRect()).filter(rect=>rect.right>innerWidth-74 && rect.width>0)
      .map(rect=>[rect.top+scrollY-31,rect.bottom+scrollY+31]).sort((a,b)=>b[0]-a[0]);
    measureSwitch();checkQuotes();progress();updateBar();
    timeline.style.setProperty('--rail',steps.at(-1).offsetTop+'px');
    scene?.resize();layoutScene();
    if(scrollTween && !manual)st.refresh();
    drawScene(scrollY);
  }
  let pending=false;
  function onScroll(){
    if(pending)return;
    pending=true;
    requestAnimationFrame(()=>{
      pending=false;updateBar();progress();
      if(manual || compact.matches)drawScene(manual?scrollY:position.scroll);
    });
  }
  addEventListener('scroll',onScroll,{passive:true});
  addEventListener('resize',refresh,{passive:true});
  reduce.addEventListener('change',()=>{refresh();makeScroll()});
  const observer=new ResizeObserver(()=>refresh());
  observer.observe(document.body);
  refresh();
  makeScroll();
  document.fonts.ready.then(refresh);
  addEventListener('pageshow',()=>{calculate();compareImages();refresh()});
})();
