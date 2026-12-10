import {initHeader} from "./header.js?v=retail-3";
import "./price.js";

initHeader();

const details = document.querySelector("#catalog-details");
const detailsTitle = document.querySelector("#catalog-details-title");
const detailsDescription = document.querySelector("#catalog-details-description");

document.querySelector("main").addEventListener("click", event => {
  const button = event.target.closest("[data-catalog-details]");
  if (!button) return;

  const product = button.closest("article");
  const specs = product.querySelector("template[data-specs]")?.content.textContent;
  detailsTitle.textContent = product.querySelector("h4").textContent;
  detailsDescription.textContent = specs || product.querySelector("p")?.textContent || "";
  details.showModal();
});

const catalogNav = document.querySelector(".catalog-nav");
const sections = Array.from(document.querySelectorAll("main > section[aria-labelledby]"), section => {
  const heading = document.getElementById(section.getAttribute("aria-labelledby"));
  const link = document.createElement("a");
  link.href = "#" + encodeURIComponent(heading.id);
  link.textContent = heading.textContent;
  return {heading, link};
});
const indicator = document.createElement("span");
indicator.className = "catalog-nav-indicator";
indicator.setAttribute("aria-hidden", "true");
catalogNav.replaceChildren(indicator, ...sections.map(section => section.link));

let activeLink;
let pendingLink;
let scrollTimer;

function positionIndicator() {
  if (!activeLink) return;
  indicator.style.setProperty("--indicator-x", activeLink.offsetLeft + "px");
  indicator.style.setProperty("--indicator-width", activeLink.getBoundingClientRect().width + "px");
}

function activateLink(link) {
  if (link === activeLink) return;

  activeLink?.removeAttribute("aria-current");
  activeLink = link;
  activeLink.setAttribute("aria-current", "location");
  positionIndicator();

  const item = activeLink.getBoundingClientRect();
  const bar = catalogNav.getBoundingClientRect();
  if (item.left < bar.left) catalogNav.scrollBy(item.left - bar.left - 5, 0);
  if (item.right > bar.right) catalogNav.scrollBy(item.right - bar.right + 5, 0);
}

function updateCatalogNavigation() {
  const threshold = parseFloat(getComputedStyle(catalogNav).top) + catalogNav.offsetHeight + 20;
  let current = sections[0];
  for (const section of sections) {
    if (section.heading.getBoundingClientRect().top > threshold) break;
    current = section;
  }
  const page = document.scrollingElement;
  if (page.scrollTop + page.clientHeight >= page.scrollHeight - 2) {
    current = sections.at(-1);
  }
  if (current) activateLink(current.link);
}

function waitForScrollToSettle() {
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(() => {
    pendingLink = null;
    updateCatalogNavigation();
  }, 180);
}

catalogNav.addEventListener("click", event => {
  const link = event.target.closest("a");
  if (!link || event.defaultPrevented || event.button !== 0 ||
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

  // Keep the destination highlighted while native anchor scrolling passes other sections.
  pendingLink = link;
  activateLink(link);
  waitForScrollToSettle();
});

window.addEventListener("scroll", () => {
  if (pendingLink) waitForScrollToSettle();
  else updateCatalogNavigation();
}, {passive: true});

window.addEventListener("resize", () => {
  if (!pendingLink) updateCatalogNavigation();
  positionIndicator();
});

updateCatalogNavigation();

function animateCatalogRows(transition){
  if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;

  // Initial fragment navigation must settle before measuring the visible rows.
  const navigation=performance.getEntriesByType("navigation")[0];
  if(navigation?.type==="navigate"){
    document.querySelector("main :target")?.scrollIntoView({behavior:"instant"});
  }

  const menuBottom=catalogNav.getBoundingClientRect().bottom;
  const rows=[...document.querySelectorAll("main article")].filter(row=>{
    const {top,bottom}=row.getBoundingClientRect();
    return bottom>menuBottom&&top<innerHeight;
  });
  const animations=rows.map((row,index)=>row.animate([
    {opacity:0,translate:"clamp(24px, 6vw, 88px) 0"},
    {opacity:1,translate:"0 0"}
  ],{
    duration:420,
    delay:index*75,
    easing:"cubic-bezier(.22,.7,.25,1)",
    fill:"backwards"
  }));

  if(!transition)return;
  // Keep the rows at the start of their entrance while the page itself slides in.
  for(const animation of animations){
    animation.pause();
    animation.currentTime=0;
  }
  transition.finished.catch(()=>{}).then(()=>{
    for(const animation of animations)animation.play();
  });
}

if("PageRevealEvent" in window){
  window.addEventListener("pagereveal",event=>animateCatalogRows(event.viewTransition),{once:true});
}else{
  window.addEventListener("load",()=>animateCatalogRows(),{once:true});
}

const gallery = document.querySelector("#catalog-gallery");
const galleryTitle = gallery.querySelector("h2");
const galleryImage = gallery.querySelector("img");
const galleryControls = gallery.querySelector(".gallery-controls");
const galleryStatus = galleryControls.querySelector('[role="status"]');
let photos = [];
let photoIndex = 0;

function showGalleryPhoto(index) {
  photoIndex = (index + photos.length) % photos.length;
  galleryImage.src = photos[photoIndex];
  galleryImage.alt = galleryTitle.textContent + " — фото " + (photoIndex + 1);
  galleryStatus.textContent = (photoIndex + 1) + " / " + photos.length;
}

document.querySelector("main").addEventListener("click", event => {
  const button = event.target.closest("[data-gallery]");
  if (!button) return;
  const item = button.closest(".catalog-item");
  const extra = item.querySelector("template[data-gallery-photos]");
  photos = [button.querySelector("img").src,
    ...Array.from(extra?.content.querySelectorAll("[data-src]") ?? [], image => image.dataset.src)];
  galleryTitle.textContent = item.querySelector("h4").textContent;
  galleryControls.hidden = photos.length < 2;
  showGalleryPhoto(0);
  gallery.showModal();
});
galleryControls.addEventListener("click", event => {
  const button = event.target.closest("[data-gallery-step]");
  if (button) showGalleryPhoto(photoIndex + Number(button.dataset.galleryStep));
});
gallery.addEventListener("keydown", event => {
  if (photos.length < 2 || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
  event.preventDefault();
  showGalleryPhoto(photoIndex + (event.key === "ArrowRight" ? 1 : -1));
});
gallery.addEventListener("click", event => {
  if (event.target !== gallery) return;
  const rect = gallery.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom) gallery.close();
});
