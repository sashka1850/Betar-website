function initHeaderNavigation(){
  const navigation=[...document.querySelectorAll(".masthead :is(.desktop-nav,.mobile-pop)")].map(nav=>{
    const links=[...nav.querySelectorAll('a[href]:not([href^="tel:"])')];
    const indicator=document.createElement("span");
    indicator.className="header-nav-indicator";
    indicator.setAttribute("aria-hidden","true");
    nav.prepend(indicator);

    function positionIndicator(){
      const link=links.find(item=>item.hasAttribute("aria-current"));
      indicator.hidden=!link;
      if(!link||!nav.offsetWidth)return;
      indicator.style.setProperty("--nav-x",link.offsetLeft+"px");
      indicator.style.setProperty("--nav-y",link.offsetTop+"px");
      indicator.style.width=link.offsetWidth+"px";
      indicator.style.height=link.offsetHeight+"px";
    }

    new ResizeObserver(positionIndicator).observe(nav);
    return {links,positionIndicator};
  });
  const isLanding=document.documentElement.classList.contains("landing");
  const sectionLinks=navigation[0].links.filter(link=>link.hash);
  let current;
  function activate(key){
    if(key===current)return;
    current=key;
    for(const {links,positionIndicator} of navigation){
      for(const link of links){
        if((link.hash||link.pathname)===key)link.setAttribute("aria-current",link.hash?"location":"page");
        else link.removeAttribute("aria-current");
      }
      positionIndicator();
    }
  }

  if(!isLanding){
    activate(location.pathname);
    return;
  }

  function syncSection(){
    const threshold=document.querySelector(".masthead").offsetHeight+24;
    let visible=sectionLinks[0];
    for(const link of sectionLinks){
      const section=document.getElementById(link.hash.slice(1));
      if(section?.getBoundingClientRect().top<=threshold)visible=link;
    }
    activate(visible.hash);
  }

  const syncHash=()=>activate(sectionLinks.find(link=>link.hash===location.hash)?.hash||sectionLinks[0].hash);
  syncHash();
  window.addEventListener("hashchange",syncHash);
  let scrollTimer;
  window.addEventListener("scroll",()=>{
    clearTimeout(scrollTimer);
    scrollTimer=setTimeout(syncSection,150);
  },{passive:true});
}

export function initHeader({getSelection=()=> "overview",getItem=()=>"",onEscape=()=>{}}={}){
  initHeaderNavigation();
  const menus=[...document.querySelectorAll("[data-menu]")].map(b=>[b,document.getElementById(b.dataset.menu)]);
  function closeMenus(){
    for(const [button,menu] of menus){button.setAttribute("aria-expanded","false");menu.hidden=true}
  }
  for(const [button,menu] of menus){
    button.addEventListener("click",()=>{
      const opening=menu.hidden;closeMenus();
      if(opening){menu.hidden=false;button.setAttribute("aria-expanded","true")}
    });
  }
  document.addEventListener("click",e=>{
    if(e.target.closest(".mobile-pop a")||!menus.some(([b,m])=>b.contains(e.target)||m.contains(e.target)))closeMenus();
  });
  const quote=document.querySelector("#quote");
  const draft=document.querySelector("#draft"),status=document.querySelector("#status");
  const drafts=new Map();
  for(const button of document.querySelectorAll("[data-quote]")){
    button.addEventListener("click",()=>{
      closeMenus();
      const item=getItem() || "приборы учёта БЕТАР";
      draft.value=drafts.get(getSelection())??`Добрый день! Прошу подготовить коммерческое предложение на ${item}.\n\nКоличество: \nГород поставки: \nЖелаемый срок: `;
      status.textContent="";quote.showModal();
    });
  }
  draft.addEventListener("input",()=>{drafts.set(getSelection(),draft.value);status.textContent=""});
  document.querySelector("#copy-draft").addEventListener("click",async()=>{
    try{await navigator.clipboard.writeText(draft.value);status.textContent="Текст запроса скопирован."}
    catch{draft.select();status.textContent="Текст выделен. Используйте команду «Копировать»."}
  });
  quote.querySelector("[data-close]").addEventListener("click",()=>quote.close());
  quote.addEventListener("click",e=>{
    if(e.target!==quote)return;
    const r=quote.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)quote.close();
  });
  document.addEventListener("keydown",e=>{
    if(e.key!=="Escape"||quote.open)return;
    const open=menus.find(([,m])=>!m.hidden);
    if(open){closeMenus();open[0].focus({preventScroll:true})}else onEscape();
  });
}
