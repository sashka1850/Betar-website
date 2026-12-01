import {initHeader} from "./header.js";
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
catalogNav.append(...sections.map(section => section.link));

let activeLink;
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
  if (!current || current.link === activeLink) return;

  activeLink?.removeAttribute("aria-current");
  activeLink = current.link;
  activeLink.setAttribute("aria-current", "location");

  const item = activeLink.getBoundingClientRect();
  const bar = catalogNav.getBoundingClientRect();
  if (item.left < bar.left) catalogNav.scrollBy(item.left - bar.left - 5, 0);
  if (item.right > bar.right) catalogNav.scrollBy(item.right - bar.right + 5, 0);
}

window.addEventListener("scroll", updateCatalogNavigation, {passive: true});
window.addEventListener("resize", updateCatalogNavigation);
updateCatalogNavigation();
