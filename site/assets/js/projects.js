import {
  gsap, ScrollTrigger, motion, lenis, initSmoothScroll, initPage, loadProjects, projectImg, projectUrl, place, pad, revealText, revealPage,
} from './core.js';

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const arrow = '<svg width="14" height="10"><use href="#arrow"/></svg>';
const SLIDER_MAX = 10;

initSmoothScroll();
const projects = await loadProjects();

$$('[data-project-count]').forEach((el) => (el.textContent = pad(projects.length)));

// Tabs: All, then one per category (Hospitality, Residential…). The choice is kept in the address
// (?type=residential) so a filtered view can be shared.
const categories = [...new Set(projects.map((p) => p.category).filter(Boolean))];
const slug = (c) => c.toLowerCase().replace(/[^a-z0-9]+/g, '-');
let filter = categories.find((c) => slug(c) === new URLSearchParams(location.search).get('type')) || 'all';

function renderList(reveal) {
  const shown = filter === 'all' ? projects : projects.filter((p) => p.category === filter);
  const list = $('.plist');
  list.innerHTML = shown.map((p, i) => row(p, i, reveal)).join('');
  $$('.slider', list).forEach(initSlider);
  return $$('.prow', list);
}

function setupTabs() {
  const box = $('.pfilter');
  if (categories.length < 2) return;
  const tabs = ['all', ...categories];
  $('.chips', box).innerHTML = tabs.map((t) => `
    <label class="chip"><input type="radio" name="category" value="${t}"${t === filter ? ' checked' : ''}><span>${t === 'all' ? 'All' : t}</span></label>`).join('');
  box.hidden = false;
  box.addEventListener('change', (e) => {
    filter = e.target.value;
    const url = new URL(location.href);
    if (filter === 'all') url.searchParams.delete('type'); else url.searchParams.set('type', slug(filter));
    history.replaceState(null, '', url);
    const list = $('.plist');
    if (!motion) { renderList(false); return; }
    // One soft crossfade: the list fades out, is swapped, and fades back in while the page height eases
    // to the new length, so nothing jumps.
    gsap.killTweensOf(list);
    const from = list.offsetHeight;
    list.style.minHeight = `${from}px`;
    gsap.to(list, {
      opacity: 0, duration: 0.45, ease: 'power1.inOut',
      onComplete: () => {
        renderList(false);
        list.style.minHeight = '';
        const to = list.offsetHeight;
        gsap.fromTo(list, { minHeight: from }, { minHeight: to, duration: 0.9, ease: 'power2.inOut', clearProps: 'minHeight', onUpdate: () => ScrollTrigger?.update(), onComplete: () => ScrollTrigger?.refresh() });
        gsap.fromTo(list, { opacity: 0 }, { opacity: 1, duration: 0.9, ease: 'power1.inOut', clearProps: 'opacity', overwrite: false });
      },
    });
  });
}

renderList(true);
setupTabs();
setupViewer();
revealText($('.page-title'), { start: 'top 95%' });
initPage();
revealPage();

function details(p) {
  return [
    ['Location', place(p)],
    ['Area', p.area],
    ['Year', p.year],
  ].filter(([, v]) => v);
}

function row(p, i, reveal = true) {
  const photos = p.images.slice(0, SLIDER_MAX);
  return `
  <article class="prow"${reveal ? ' data-reveal' : ''}>
    <div class="prow__info">
      <h2 class="prow__title"><a href="${projectUrl(p)}">${p.title}</a></h2>
      ${p.tagline ? `<p class="prow__tagline">${p.tagline}</p>` : ''}
      <dl class="prow__details label">
        ${details(p).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}
      </dl>
      <a class="btn" href="${projectUrl(p)}">View project <svg class="btn__arrow"><use href="#arrow"/></svg></a>
    </div>
    <div class="slider" aria-label="${p.title} photos">
      <div class="slider__track">
        ${photos.map((img, n) => `
          <figure class="slider__item" style="aspect-ratio:${img.w} / ${img.h}">
            <button type="button" class="slider__open" data-slug="${p.slug}" data-open="${n}" aria-label="Open photo ${n + 1} of ${photos.length}, ${p.title}">
              ${projectImg(p, n, { sizes: '(min-width: 861px) 40vw, 90vw', alt: n === 0 ? p.title : '' })}
            </button>
          </figure>`).join('')}
      </div>
      <div class="slider__bar">
        <div class="slider__progress"><span></span></div>
        <div class="slider__arrows">
          <button class="arrow-btn arrow-btn--prev" type="button" data-dir="-1" aria-label="Previous photo">${arrow}</button>
          <button class="arrow-btn" type="button" data-dir="1" aria-label="Next photo">${arrow}</button>
        </div>
      </div>
    </div>
  </article>`;
}

function initSlider(slider) {
  const track = $('.slider__track', slider);
  const bar = $('.slider__progress span', slider);
  const [prev, next] = $$('.arrow-btn', slider);

  const update = () => {
    const max = track.scrollWidth - track.clientWidth;
    const visible = track.clientWidth / track.scrollWidth;
    const progress = max > 0 ? track.scrollLeft / max : 1;
    bar.style.transform = `scaleX(${visible + (1 - visible) * progress})`;
    prev.disabled = track.scrollLeft <= 2;
    next.disabled = track.scrollLeft >= max - 2;
  };

  // Step to the next photo that is not fully in view. Positions are measured against the track itself:
  // offsetLeft would include the track's distance from the page edge and stop the arrows part-way.
  const step = (dir) => {
    const box = track.getBoundingClientRect().left;
    const items = $$('.slider__item', track).map((el) => ({ el, left: el.getBoundingClientRect().left - box + track.scrollLeft }));
    const left = track.scrollLeft;
    const max = track.scrollWidth - track.clientWidth;
    const target = dir > 0
      ? items.find((i) => i.left > left + 4)
      : [...items].reverse().find((i) => i.left < left - 4);
    const to = target ? Math.min(max, target.left) : (dir > 0 ? max : 0);
    track.scrollTo({ left: to, behavior: motion ? 'smooth' : 'auto' });
  };
  prev.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  track.addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  track.querySelectorAll('img').forEach((img) => img.addEventListener('load', update, { once: true }));
  update();

  // Click-and-drag with a mouse (touch and trackpads scroll natively).
  let startX = 0;
  let startLeft = 0;
  let dragging = false;
  track.addEventListener('click', (e) => {
    if (track.dataset.moved === '1') { e.preventDefault(); e.stopPropagation(); }
  }, true);
  track.addEventListener('pointerdown', (e) => {
    track.dataset.moved = '0';
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    startX = e.clientX;
    startLeft = track.scrollLeft;
    dragging = true;
  });
  addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    if (Math.abs(dx) > 4) { track.classList.add('is-dragging'); track.dataset.moved = '1'; }
    track.scrollLeft = startLeft - dx;
  });
  addEventListener('pointerup', () => {
    dragging = false;
    track.classList.remove('is-dragging');
  });
}

/* ---------- Photo viewer ---------- */

// Clicking a photo in any slider opens it full screen; the arrows, keys and swipes move through all of that project's photos.
function setupViewer() {
  const box = $('.lightbox');
  if (!box) return;
  const img = $('.lightbox__figure img', box);
  const count = $('.lightbox__count', box);
  const figure = $('.lightbox__figure', box);
  let project = null;
  let list = [];
  let current = 0;

  const show = (n) => {
    current = (n + list.length) % list.length;
    img.src = `/assets/img/projects/${project.slug}/${list[current].file}.webp`;
    img.alt = `${project.title}, photo ${current + 1} of ${list.length}`;
    count.textContent = `${pad(current + 1)} / ${pad(list.length)}`;
    const next = list[(current + 1) % list.length];
    new Image().src = `/assets/img/projects/${project.slug}/${next.file}.webp`; // preload the next one
    if (motion) gsap.fromTo(img, { opacity: 0 }, { opacity: 1, duration: 0.5, ease: 'power2.out' });
  };

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('.slider__open');
    if (!trigger) return;
    project = projects.find((p) => p.slug === trigger.dataset.slug);
    list = project.images; // every photo of the project, not just the ones in the slider
    $('.lightbox__title', box).textContent = project.title;
    show(Number(trigger.dataset.open));
    box.showModal();
    lenis?.stop();
  });
  box.addEventListener('close', () => lenis?.start());
  $('.lightbox__close', box).addEventListener('click', () => box.close());
  $$('[data-dir]', box).forEach((b) => b.addEventListener('click', () => show(current + Number(b.dataset.dir))));
  box.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') show(current + 1);
    if (e.key === 'ArrowLeft') show(current - 1);
  });
  figure.addEventListener('click', (e) => { if (e.target === figure) box.close(); });
  let startX = null;
  figure.addEventListener('pointerdown', (e) => { startX = e.clientX; });
  figure.addEventListener('pointerup', (e) => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 50) show(current + (dx < 0 ? 1 : -1));
  });
}
