import {initHeader} from "./header.js?v=mail-1";
import "./price.js";

initHeader();

const details = document.querySelector("#catalog-details");
const detailsTitle = document.querySelector("#catalog-details-title");
const detailsDescription = document.querySelector("#catalog-details-description");

document.querySelector("main").addEventListener("click", event => {
  const button = event.target.closest("[data-catalog-details]");
  if (!button) return;

  const product = button.closest("article");
  detailsTitle.textContent = product.querySelector("h4").textContent;
  detailsDescription.textContent = product.querySelector("p").textContent;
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
catalogNav.append(indicator, ...sections.map(section => section.link));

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
