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
  const heading = viewer.querySelector('#viewer-heading');
  const fullImage = viewer.querySelector('.viewer-image');
  const caption = viewer.querySelector('.viewer-caption');
  const headings = chinese ? { figure: '研究图像', news: '新闻图片', photo: '照片' } : { figure: 'Research figure', news: 'News picture', photo: 'Photo' };
  const enlarge = chinese ? '放大：' : 'Enlarge: ';
  let opener, drawing;

  // Drawn figures are inline SVG: the viewer shows a copy, with its ids renamed so they stay unique.
  function copyDrawing(svg) {
    const copy = svg.cloneNode(true);
    const renamed = new Map();
    for (const element of copy.querySelectorAll('[id]')) {
      renamed.set(element.id, element.id + '-viewer');
      element.id += '-viewer';
    }
    if (renamed.size) for (const element of copy.querySelectorAll('*')) for (const attribute of element.attributes)
      if (attribute.value.includes('#')) attribute.value = attribute.value.replace(/#([\w.-]+)/g, (match, id) => renamed.has(id) ? '#' + renamed.get(id) : match);
    copy.removeAttribute('tabindex');
    copy.removeAttribute('data-zoom');
    copy.setAttribute('role', 'img');
    copy.setAttribute('aria-label', svg.dataset.label);
    copy.classList.add('viewer-drawing');
    return copy;
  }

  function open(source, kind, captionNodes, trigger) {
    heading.textContent = headings[kind];
    drawing?.remove();
    drawing = null;
    if (source instanceof SVGSVGElement) {
      drawing = copyDrawing(source);
      fullImage.hidden = true;
      fullImage.before(drawing);
    } else {
      fullImage.hidden = false;
      fullImage.src = source.currentSrc || source.src;
      fullImage.alt = source.alt;
      // Pictures added to the viewer later (news, portrait) are smaller files: show them at most 1.5 times their size, so they stay sharp.
      // A lazy-loaded picture may not have loaded yet, so fall back to its width attribute.
      const width = source.naturalWidth || Number(source.getAttribute('width')) || 0;
      fullImage.style.maxWidth = kind === 'figure' || !width ? '' : Math.round(width * 1.5) + 'px';
    }
    caption.replaceChildren(...captionNodes);
    caption.hidden = !captionNodes.length;
    opener = trigger;
    viewer.showModal();
    closeButton.focus();
  }
  const copyOf = node => node ? Array.from(node.childNodes, child => child.cloneNode(true)) : [];

  document.querySelectorAll('a.open-plate').forEach(link => {
    link.addEventListener('click', event => {
      if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const nodes = copyOf(link.closest('figure').querySelector('figcaption'));
      const credit = link.dataset.credit && document.getElementById(link.dataset.credit);
      if (credit instanceof HTMLTemplateElement) nodes.push(credit.content.cloneNode(true));
      open(link.querySelector('img'), 'figure', nodes, link);
    });
  });

  // Every other picture opens too: drawn figures, news pictures and the portrait. The two logos on News do not.
  const extras = [
    ...Array.from(document.querySelectorAll('figure svg.schematic'), element => ({ element, source: element, kind: 'figure' })),
    ...Array.from(document.querySelectorAll('.news-featured-img, img.news-thumb, span.news-thumb:not(.logo)'), element => ({ element, source: element.matches('img') ? element : element.querySelector('img'), kind: 'news' })),
    ...Array.from(document.querySelectorAll('img.portrait, img.about-portrait'), element => ({ element, source: element, kind: 'photo' })),
  ];
  for (const { element, source, kind } of extras) {
    if (!source) continue;
    const label = source.getAttribute('aria-label') || source.alt || '';
    if (source instanceof SVGSVGElement) source.dataset.label = label;
    element.dataset.zoom = '';
    element.tabIndex = 0;
    element.setAttribute('role', 'button');
    element.setAttribute('aria-haspopup', 'dialog');
    element.setAttribute('aria-label', enlarge + label);
    const captionNodes = () => {
      if (kind === 'figure') return copyOf(element.closest('figure').querySelector('figcaption'));
      if (kind === 'news') return copyOf(element.closest('.news-item, .news-featured')?.querySelector('h3, h2'));
      return [];
    };
    element.addEventListener('click', () => open(source, kind, captionNodes(), element));
    element.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      open(source, kind, captionNodes(), element);
    });
  }

  closeButton.addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', event => {
    if (event.target !== viewer) return;
    const rect = viewer.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) viewer.close();
  });
  viewer.addEventListener('close', () => {
    if (viewer.open) return; // reopened before this event arrived
    fullImage.removeAttribute('src');
    drawing?.remove();
    drawing = null;
    opener?.focus({preventScroll: true});
  });
}
