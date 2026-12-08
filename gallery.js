const chinese = document.documentElement.lang === 'zh-Hans';
const words = chinese ? { menu: '菜单', close: '关闭' } : { menu: 'Menu', close: 'Close' };

// Light/dark theme. Dark is the default; a visitor's choice of light is remembered.
const themeButton = document.querySelector('.theme-toggle');
if (themeButton) {
  const root = document.documentElement;
  const themeWords = chinese ? { dark: '切换到深色模式', light: '切换到浅色模式' } : { dark: 'Switch to dark mode', light: 'Switch to light mode' };
  const activeTheme = () => root.dataset.theme === 'light' ? 'light' : 'dark';
  function showTheme() {
    const next = activeTheme() === 'dark' ? 'light' : 'dark';
    themeButton.setAttribute('aria-label', themeWords[next]);
    themeButton.title = themeWords[next];
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.content = activeTheme() === 'dark' ? '#151a17' : '#f4f7f3';
    // The tab icons follow the theme too (SVG, 32 px PNG and the touch icon, which phones use):
    // dark tile for dark, light-green tile for light.
    for (const icon of document.querySelectorAll('link[rel$="icon"]'))
      icon.href = icon.href.replace(/(favicon(?:-32)?|apple-touch-icon)(?:-light)?\.(svg|png)/, activeTheme() === 'dark' ? '$1.$2' : '$1-light.$2');
  }
  themeButton.addEventListener('click', () => {
    if (activeTheme() === 'dark') root.dataset.theme = 'light';
    else delete root.dataset.theme;
    try {
      if (root.dataset.theme) localStorage.setItem('ziyi-theme', 'light');
      else localStorage.removeItem('ziyi-theme');
    } catch {}
    showTheme();
  });
  showTheme();
  themeButton.hidden = false;
}

const menu = document.querySelector('#site-nav');
const menuButton = document.querySelector('.menu-toggle');
const compact = matchMedia('(max-width: 52rem)');
function setMenu(expanded) {
  menuButton.hidden = !compact.matches;
  menu.hidden = compact.matches && !expanded;
  menuButton.setAttribute('aria-expanded', String(compact.matches && expanded));
  menuButton.textContent = expanded && compact.matches ? words.close : words.menu;
}
setMenu(false);
compact.addEventListener('change', () => setMenu(false));
menuButton.addEventListener('click', () => setMenu(menu.hidden));
document.addEventListener('click', event => {
  if (compact.matches && !menu.hidden && !menuButton.contains(event.target)) setMenu(false);
});

const localeLink = document.querySelector('.locale-link');
const alternatePage = new URL(localeLink.href);
function followHomeBookmark() {
  if (document.body.dataset.page !== 'home') return;
  let useChinese = chinese;
  if (!chinese && location.pathname.endsWith('/')) {
    try { useChinese = localStorage.getItem('ziyi-language') === 'zh-Hans'; } catch {}
  }
  const anchor = location.hash.slice(1);
  const section = anchor.replace(/-title$/, '');
  // Old section anchors. Honors and contact now live on the About page.
  const pages = {research: 'research', methods: 'methods', publications: 'publications', talks: 'talks', news: 'news',
                 about: 'about', recognition: 'about', 'cv-contact': 'about'};
  let page = pages[section] || '';
  if (anchor.startsWith('project-')) page = 'research';
  if (anchor.startsWith('paper-')) page = 'publications';
  if (!page && useChinese === chinese) return;
  const file = page ? (useChinese ? 'zh-' : '') + page + '.html' : 'zh.html';
  const destination = new URL(file, document.baseURI);
  destination.hash = location.hash;
  location.replace(destination.href);
}
followHomeBookmark();
window.addEventListener('hashchange',followHomeBookmark);

const gallery = document.querySelector('.hero-gallery');
if (gallery) {
  const slides = [...gallery.querySelectorAll('.hero-plate')];
  const picker = gallery.querySelector('.gallery-picks');
  const buttons = [...picker.querySelectorAll('button')];
  const controls = gallery.querySelector('.gallery-controls');
  const position = gallery.querySelector('.gallery-position');
  let current = 0;

  function selectSlide(index) {
    current = index;
    slides.forEach((slide, i) => {
      slide.hidden = i !== index;
      buttons[i].setAttribute('aria-pressed', String(i === index));
    });
    position.textContent = (index + 1) + ' / ' + slides.length;
  }
  const step = delta => selectSlide((current + delta + slides.length) % slides.length);
  controls.querySelectorAll('.gallery-step').forEach(button => {
    button.addEventListener('click', () => step(Number(button.dataset.step)));
  });

  // Swipe between images on touch screens. A swipe must not also open the image.
  const stage = gallery.querySelector('.gallery-slides');
  let startX = null, startY = 0, swiped = false;
  stage.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse') return;
    startX = event.clientX; startY = event.clientY; swiped = false;
  });
  stage.addEventListener('pointerup', event => {
    if (startX === null) return;
    const dx = event.clientX - startX, dy = event.clientY - startY;
    startX = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      swiped = true;
      step(dx < 0 ? 1 : -1);
    }
  });
  stage.addEventListener('pointercancel', () => { startX = null; });
  stage.addEventListener('click', event => {
    if (!swiped) return;
    swiped = false;
    event.preventDefault();
    event.stopPropagation();
  }, true);
  function selectBookmarkedSlide() {
    const index = slides.findIndex(slide => '#' + slide.id === location.hash);
    selectSlide(index < 0 ? 0 : index);
  }
  buttons.forEach((button, index) => {
    button.addEventListener('click', () => selectSlide(index));
    button.addEventListener('keydown', event => {
      const keys = {ArrowLeft: (index - 1 + slides.length) % slides.length, ArrowRight: (index + 1) % slides.length, Home: 0, End: slides.length - 1};
      if (!(event.key in keys)) return;
      event.preventDefault();
      buttons[keys[event.key]].focus();
      selectSlide(keys[event.key]);
    });
  });
  selectBookmarkedSlide();
  picker.hidden = false;
  controls.hidden = false;
  window.addEventListener('hashchange', selectBookmarkedSlide);
}

const filter = document.querySelector('.pub-filter');
if (filter) {
  const groups = document.querySelectorAll('.pub-year');
  function showPapers(featured) {
    for (const option of filter.querySelectorAll('button')) {
      option.setAttribute('aria-pressed', String(option.dataset.scope === (featured ? 'featured' : 'all')));
    }
    for (const group of groups) {
      for (const paper of group.querySelectorAll('li')) {
        paper.hidden = featured && !paper.querySelector('.pub-role');
      }
      group.hidden = !group.querySelector('li:not([hidden])');
    }
  }
  showPapers(new URL(location.href).searchParams.get('view') === 'featured');
  filter.hidden = false;
  filter.addEventListener('click', event => {
    const button = event.target.closest('button[data-scope]');
    if (!button) return;
    const featured = button.dataset.scope === 'featured';
    showPapers(featured);
    const address = new URL(location.href);
    if (featured) address.searchParams.set('view', 'featured');
    else address.searchParams.delete('view');
    if (location.protocol !== 'file:') history.replaceState(null, '', address);
  });
}

localeLink.addEventListener('click', () => {
  try { localStorage.setItem('ziyi-language', localeLink.hreflang); } catch {}
  alternatePage.hash = document.getElementById(location.hash.slice(1)) ? location.hash : '';
  if (gallery) {
    const visibleSlide = gallery.querySelector('.hero-plate:not([hidden])');
    if (visibleSlide && (visibleSlide.id !== 'gallery-1' || location.hash.startsWith('#gallery-'))) alternatePage.hash = visibleSlide.id;
  }
  if (filter?.querySelector('[data-scope="featured"][aria-pressed="true"]')) alternatePage.searchParams.set('view', 'featured');
  else alternatePage.searchParams.delete('view');
  localeLink.href = alternatePage.href;
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && compact.matches && !menu.hidden) {
    setMenu(false);
    menuButton.focus();
  }
});

const viewer = document.querySelector('.image-viewer');
if (viewer && typeof viewer.showModal === 'function') {
  const closeButton = viewer.querySelector('.close-viewer');
  const fullImage = viewer.querySelector('.viewer-image');
  const caption = viewer.querySelector('.viewer-caption');
  let opener;

  document.querySelectorAll('a.open-plate').forEach(link => {
    link.addEventListener('click', event => {
      if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      opener = link;
      const image = link.querySelector('img');
      const originalCaption = link.closest('figure').querySelector('figcaption');
      fullImage.src = image.currentSrc || image.src;
      fullImage.alt = image.alt;
      caption.replaceChildren(...Array.from(originalCaption.childNodes, node => node.cloneNode(true)));
      const credit = link.dataset.credit && document.getElementById(link.dataset.credit);
      if (credit instanceof HTMLTemplateElement) caption.append(credit.content.cloneNode(true));
      viewer.showModal();
      closeButton.focus();
    });
  });

  closeButton.addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', event => {
    if (event.target !== viewer) return;
    const rect = viewer.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) viewer.close();
  });
  viewer.addEventListener('close', () => {
    fullImage.removeAttribute('src');
    opener?.focus({preventScroll: true});
  });
}
