import {createStudio} from "./scene.js";
import {initHeader} from "./header.js";
import "./about.js";
import "./price.js";

const content = {
  overview:{
    title:["Счётчики БЕТАР","оптом"],
    text:["Бытовые и промышленные","приборы учёта для организаций"]
  },
  water:{
    title:["Счётчики воды"],
    text:[
      "Счётчики воды предназначены для измерения объёма холодной и горячей питьевой воды. Выпускаются в моделях: СХВ, СГВ, СХВМ, СГВМ, СХВЭ, СГВЭ.",
      "Промышленные счётчики холодной и горячей воды предназначены для измерения объёмов питьевой воды по СанПиН 2.1.4.1074-2001. Выпускаются в моделях: СВМ и СВМТ."
    ],
    item:"счётчики воды БЕТАР СХВМ / СГВМ"
  },
  gas:{
    title:["Счётчики газа"],
    text:["Счётчики газа бытовые предназначены для измерения объёма газа при учёте потребления газа индивидуальными потребителями в жилищно-коммунальном и бытовом хозяйстве. Выпускаются в моделях: СГБМ, СГК."],
    item:"счётчики газа БЕТАР СГБМ с радиоканалом LoRaWAN «Лартех»"
  },
  electric:{
    title:["Счётчики","электроэнергии"],
    text:["Электросчётчики предназначены для многотарифного учёта активной электрической энергии в двухпроводных сетях переменного тока. Выпускаются в моделях: ЭСО-211, МУР 1001.5 SmartOn EE1."],
    item:"однофазные многотарифные электросчётчики БЕТАР ЭСО‑211"
  }
};
const studio=createStudio();
const hero=document.querySelector(".hero");
const copy=document.querySelector("#copy");
const title=document.querySelector("#title");
const description=document.querySelector("#description");
const categories=[...document.querySelectorAll(".category")];
const reduce=matchMedia("(prefers-reduced-motion:reduce)");
let selected="overview",copyTimer=0,copyFrame=0;

const iconDuration=560;
const categoryIcons=new Map(categories.map(button=>{
  const glyph=button.querySelector(".end g");
  const [shaft,tip]=glyph.querySelectorAll("path");
  const timing={duration:iconDuration,fill:"both"};
  const morph=(path,plus)=>path.animate([
    {d:`path("${path.getAttribute("d")}")`,easing:"ease-in-out"},
    {d:`path("${plus}")`,offset:.57},
    {d:`path("${plus}")`}
  ],timing);
  const animations=[
    morph(shaft,"M 5 12 L 23 12"),
    morph(tip,"M 14 3 L 14 12 L 14 21"),
    glyph.animate([
      {transform:"rotate(0deg)"},
      {transform:"rotate(0deg)",offset:.66,easing:"ease-in-out"},
      {transform:"rotate(45deg)"}
    ],timing)
  ];
  for(const animation of animations){
    animation.pause();
    animation.currentTime=0;
  }
  return [button,animations];
}));

function setCategoryPressed(button,pressed){
  const value=String(pressed);
  if(button.getAttribute("aria-pressed")===value)return;
  button.setAttribute("aria-pressed",value);
  const target=pressed?iconDuration:0;
  for(const animation of categoryIcons.get(button)){
    if(reduce.matches||animation.currentTime===target){
      animation.pause();
      animation.currentTime=target;
    }else{
      animation.updatePlaybackRate(pressed?1:-1);
      animation.play();
    }
  }
}

function setLines(el,lines){
  const nodes=[];
  lines.forEach((s,i)=>{if(i)nodes.push(document.createElement("br"));nodes.push(document.createTextNode(s))});
  el.replaceChildren(...nodes);
}

function select(id){
  if(!Object.hasOwn(content,id)||selected===id)return;
  selected=id;studio.select(id);
  const rangeLink=document.querySelector("#range-link");
  rangeLink.hidden=id==="overview";
  rangeLink.href="./catalog.html#"+id;
  for(const button of categories)setCategoryPressed(button,button.dataset.type===id);
  clearTimeout(copyTimer);cancelAnimationFrame(copyFrame);
  copy.classList.remove("entering");
  const swap=()=>{
    if(id!==selected)return;
    setLines(title,content[id].title);setLines(description,content[id].text);
    hero.classList.toggle("selected",id!=="overview");
    copy.classList.remove("leaving");
    if(reduce.matches)return;
    copy.classList.add("entering");void copy.offsetWidth;
    copyFrame=requestAnimationFrame(()=>copy.classList.remove("entering"));
  };
  if(reduce.matches)swap();else{copy.classList.add("leaving");copyTimer=setTimeout(swap,185)}
}

for(const button of document.querySelectorAll("[data-type]")){
  button.addEventListener("click",()=>{
    const id=button.dataset.type;
    select(button.classList.contains("category")&&selected===id?"overview":id);
  });
}
categories.forEach((button,index)=>button.addEventListener("keydown",e=>{
  const step=e.key==="ArrowRight"?1:e.key==="ArrowLeft"?-1:0;if(!step)return;
  e.preventDefault();const next=categories[(index+step+categories.length)%categories.length];
  next.focus({preventScroll:true});select(next.dataset.type);
}));

initHeader({getSelection:()=>selected,getItem:()=>content[selected].item,onEscape:()=>select("overview")});
document.querySelector(".brand").addEventListener("click",()=>select("overview"));

function initCompanyAnimation(){
  if(reduce.matches)return;

  const company=document.querySelector(".company");
  const [intro,work,clients]=company.querySelectorAll(".company-story section");
  const [year,volume]=company.querySelectorAll(".company-metrics li");
  const benefits=company.querySelector(".company-benefits");
  const heading=benefits.previousElementSibling;
  const cards=[...benefits.children];
  const fadeDuration=1500;
  const slideDuration=400;
  const cardStagger=150;
  const fade=[{opacity:0},{opacity:1}];
  const slide=[{opacity:0,translate:"40px 0"},{opacity:1,translate:"0 0"}];
  const entrance=[];
  let delay=0;

  function reveal(element,keyframes,duration,step=duration){
    const animation=element.animate(keyframes,{duration,delay,fill:"backwards",easing:"ease-out"});
    animation.pause();
    animation.currentTime=0;
    entrance.push(animation);
    delay+=step;
  }

  reveal(intro,fade,fadeDuration);
  reveal(year,slide,slideDuration);
  reveal(volume,slide,slideDuration);
  reveal(work,fade,fadeDuration);
  reveal(clients,fade,fadeDuration);
  reveal(heading,fade,fadeDuration);
  for(const card of cards)reveal(card,slide,slideDuration,cardStagger);

  const focusAnimations=[];
  let entered=false;
  let advantagesVisible=false;
  function syncFocus(){
    for(const animation of focusAnimations){
      if(advantagesVisible&&!document.hidden)animation.play();
      else animation.pause();
    }
  }

  function startFocus(){
    const step=2500;
    const cycle=step*cards.length;
    const scale="var(--benefit-focus-scale)";
    cards.forEach((card,index)=>{
      const animation=card.animate([
        {scale:1,offset:0,easing:"ease-in-out"},
        {scale,offset:250/cycle},
        {scale,offset:2250/cycle,easing:"ease-in-out"},
        {scale:1,offset:step/cycle},
        {scale:1,offset:1}
      ],{duration:cycle,delay:index*step,iterations:Infinity});
      animation.pause();
      animation.currentTime=0;
      focusAnimations.push(animation);
    });
    syncFocus();
  }

  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries){
      if(entry.target===benefits){
        advantagesVisible=entry.isIntersecting;
        syncFocus();
      }else if(entry.isIntersecting&&!entered){
        entered=true;
        observer.unobserve(company);
        for(const animation of entrance)animation.play();
        Promise.all(entrance.map(animation=>animation.finished)).then(startFocus,()=>{});
      }
    }
  },{threshold:.12});
  observer.observe(company);
  observer.observe(benefits);
  document.addEventListener("visibilitychange",syncFocus);
  reduce.addEventListener("change",()=>{
    if(!reduce.matches)return;
    observer.disconnect();
    for(const animation of [...entrance,...focusAnimations])animation.cancel();
    document.removeEventListener("visibilitychange",syncFocus);
  });
}

initCompanyAnimation();
