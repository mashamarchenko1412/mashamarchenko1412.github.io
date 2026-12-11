/* OPEN Computers — витрина: калькулятор прибыли, вкладки, меню при открытии файлом,
   появление блоков при прокрутке. Обычный скрипт: работает и с диска (file://), и с сайта. */
(function () {
  var root = document.documentElement;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fileMode = location.protocol === 'file:'; // с диска модули набора не грузятся — меню и вкладки ведёт этот файл

  /* ---------------------------------------------------------------- калькулятор */
  var fmt = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
  var rub = function (v) { return (v < 0 ? '−' : '') + fmt.format(Math.abs(Math.round(v))) + ' ₽'; };
  var form = document.querySelector('[data-calc]');
  if (form) {
    var num = function (name) { var v = parseFloat(String(form.querySelector('[name="' + name + '"]').value).replace(/[\s  ₽]/g, '').replace(',', '.')); return isFinite(v) && v > 0 ? v : 0; };
    var out = function (name) { return form.querySelector('[data-out="' + name + '"]'); };
    form.querySelectorAll('[data-money]').forEach(function (el) {
      el.addEventListener('input', function () {
        var pos = el.selectionStart, before = el.value.slice(0, pos).replace(/\D/g, '').length;
        var digits = el.value.replace(/\D/g, '').slice(0, 9);
        el.value = digits ? fmt.format(+digits).replace(/[  ]/g, ' ') : '';
        var i = 0, seen = 0;
        while (i < el.value.length && seen < before) { if (/\d/.test(el.value[i])) seen++; i++; }
        el.setSelectionRange(i, i);
      });
    });
    var profitEl = out('profit'), shown = null;
    var setProfit = function (v, animate) {
      profitEl.classList.toggle('is-neg', v < 0);
      if (!animate || reduced || shown === null) { profitEl.textContent = rub(v); shown = v; return; }
      var from = shown, t0 = performance.now(), dur = 450;
      shown = v;
      var step = function (t) {
        var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        profitEl.textContent = rub(from + (v - from) * e);
        if (k < 1 && shown === v) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    var update = function (animate) {
      var price = num('price'), cost = num('cost');
      var fee = price * Math.min(num('fee'), 100) / 100, tax = price * Math.min(num('tax'), 100) / 100;
      var profit = price - cost - fee - tax;
      setProfit(profit, animate);
      out('price').textContent = rub(price);
      out('cost').textContent = rub(-cost);
      out('fee').textContent = rub(-fee);
      out('tax').textContent = rub(-tax);
      out('markup').textContent = cost > 0 ? Math.round((price - cost) / cost * 100) + '%' : '—';
    };
    form.addEventListener('input', function () { update(true); });
    update(false);
  }

  /* ---------------------------------------------------------------- вкладки
     Тот же порядок, что в наборе: aria-selected, hidden у панелей, стрелки. Повторный вызов безвреден. */
  document.querySelectorAll('[role="tablist"]').forEach(function (list) {
    var tabs = [].slice.call(list.querySelectorAll('[role="tab"]'));
    var panel = function (t) { return document.getElementById(t.getAttribute('aria-controls')); };
    var select = function (tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab, p = panel(t);
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        if (p) p.hidden = !on;
      });
      if (focus) tab.focus();
    };
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { select(t); });
      if (fileMode) t.addEventListener('keydown', function (e) {
        var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        select(tabs[(i + d + tabs.length) % tabs.length], true);
      });
    });
  });

  /* вкладка из адреса: vozmozhnosti.html#sborka */
  var openTab = function () {
    var id = location.hash.slice(1);
    var tab = id && document.getElementById('t-' + id);
    if (!tab) return;
    tab.click();
    var list = tab.closest('[role="tablist"]');
    if (list) list.scrollIntoView({ block: 'nearest' });
  };
  window.addEventListener('hashchange', openTab);
  if (location.hash) window.addEventListener('load', function () { setTimeout(openTab, 50); });

  /* ---------------------------------------------------------------- меню, если файл открыт с диска */
  if (fileMode) {
    var nav = document.querySelector('.nav');
    var toggle = nav && nav.querySelector('.nav__toggle');
    var bars = '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 5h14M2 13h14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
    var cross = '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M4 4l10 10M14 4L4 14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
    var setOpen = function (open) {
      nav.classList.toggle('is-open', open);
      document.body.classList.toggle('nav-locked', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.innerHTML = open ? cross : bars;
    };
    if (toggle) {
      toggle.addEventListener('click', function () { setOpen(!nav.classList.contains('is-open')); });
      nav.addEventListener('click', function (e) { if (nav.classList.contains('is-open') && e.target.closest('a[href]')) setOpen(false); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('is-open')) setOpen(false); });
    }
    /* герой: без модуля набора заголовок показывается сразу */
    document.querySelectorAll('.hero[data-enter]').forEach(function (h) { h.classList.add('is-entered'); });
  }

  /* ---------------------------------------------------------------- сцены, привязанные к прокрутке
     data-scene="pin": сцена закреплена на экране, пока её прокручивают. --rise (0..1) — устройство
     выезжает, пока сцена въезжает в экран; дальше прокрутка делится на шаги: меняются экран и текст.
     data-scene="flow": первый экран, --p (0..1) — насколько его уже прокрутили.
     Устройства в обычных разделах получают --e (0..1): выезжают, ноутбук открывается — вслед за прокруткой. */
  var clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
  var scenes = [].slice.call(document.querySelectorAll('[data-scene]'));
  var devs = [].slice.call(document.querySelectorAll('main > section:not(.hero):not(.scene) .iphone, main > section:not(.hero):not(.scene) .ipad, main > section:not(.hero):not(.scene) .mbp, main > section:not(.hero) .data-panel'));
  var cards = [].slice.call(document.querySelectorAll('main > section:not(.hero) .card')).filter(function (c) { return c.querySelector('.shot'); });
  devs.forEach(function (d) {
    d.classList.add('sc-dev');
    var item = d.closest('.gal__item');
    d.__lag = item ? [].indexOf.call(item.parentElement.children, item) * 0.12 : 0;
  });
  cards.forEach(function (c) { c.classList.add('sc-card'); });
  scenes.forEach(function (s) {
    if (s.dataset.scene !== 'pin') return;
    s.__steps = [].slice.call(s.querySelectorAll('.scene__step'));
    s.__scr = [].slice.call(s.querySelectorAll('.scr'));
    /* щелчок по шагу — прокрутить к нему */
    s.__steps.forEach(function (li, j) {
      li.addEventListener('click', function () {
        var top = s.getBoundingClientRect().top + window.scrollY, travel = s.offsetHeight - window.innerHeight;
        window.scrollTo({ top: top + travel * (j + 0.5) / s.__steps.length, behavior: reduced ? 'auto' : 'smooth' });
      });
    });
  });
  if (!reduced) root.classList.add('sc-on');
  var ticking = false;
  var frame = function () {
    ticking = false;
    var vh = window.innerHeight;
    scenes.forEach(function (s) {
      var r = s.getBoundingClientRect();
      if (r.bottom < -vh || r.top > vh * 2) return;
      if (s.dataset.scene === 'flow') { s.style.setProperty('--p', clamp(-r.top / (r.height * 0.8)).toFixed(4)); return; }
      var travel = Math.max(1, r.height - vh), p = clamp(-r.top / travel), n = s.__steps.length || 1;
      var i = Math.min(n - 1, Math.floor(p * n));
      s.style.setProperty('--rise', reduced ? 1 : clamp((vh - r.top) / vh).toFixed(4));
      s.style.setProperty('--sp', clamp(p * n - i).toFixed(4));
      if (s.__i === i) return;
      s.__i = i;
      s.__steps.forEach(function (li, j) { li.classList.toggle('is-on', j === i); li.classList.toggle('is-past', j < i); });
      s.__scr.forEach(function (sc, j) { sc.classList.toggle('is-on', j === i); sc.classList.toggle('is-past', j < i); });
    });
    if (reduced) return;
    devs.forEach(function (d) {
      var r = d.parentElement.getBoundingClientRect();
      d.style.setProperty('--e', clamp((vh * 0.98 - r.top) / (vh * 0.6) - d.__lag).toFixed(4));
    });
    cards.forEach(function (c) {
      var r = c.getBoundingClientRect();
      c.style.setProperty('--e', clamp((vh * 0.98 - r.top) / (vh * 0.6)).toFixed(4));
    });
  };
  var onScroll = function () { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  frame();

  /* ---------------------------------------------------------------- появление текста при прокрутке
     Заголовки, абзацы и карточки проявляются снизу один раз, соседние — по очереди. */
  var SEL = [
    'main > section:not(.hero) h2',
    'main > section:not(.hero) .t-lead',
    'main > section:not(.hero) .mp__more',
    'main > section:not(.hero) .card',
    'main > section:not(.hero) .incl',
    'main > section:not(.hero) .faq__item',
    'main > section:not(.hero) .mp-list li',
    'main > section:not(.hero) .checks li',
    'main > section:not(.hero) .inst li',
    'main > section:not(.hero) .os li',
    'main > section:not(.hero) .calc__field',
    'main > section:not(.hero) .calc__out',
    'main > section:not(.hero) .gal__item h3',
    '.closing__cta h2', '.closing__cta .t-lead', '.closing__cta .btn', '.close__word'
  ].join(',');
  var items = [].slice.call(document.querySelectorAll(SEL)).filter(function (el) {
    return !el.parentElement.closest('.rv') && !el.closest('.nav') && !el.closest('.scene');
  });
  if (reduced || !('IntersectionObserver' in window)) return;
  root.classList.add('rv-on');
  items.forEach(function (el) { el.classList.add('rv'); });
  /* очередь: соседи, показанные в одном кадре, идут с шагом 70 мс */
  var queue = [], timer = 0;
  var flush = function () {
    queue.sort(function (a, b) { var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return (ra.top - rb.top) || (ra.left - rb.left); });
    queue.forEach(function (el, i) { el.style.setProperty('--rv-d', Math.min(i, 8) * 70 + 'ms'); el.classList.add('rv-in'); });
    queue = []; timer = 0;
  };
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      queue.push(e.target);
    });
    if (queue.length && !timer) timer = requestAnimationFrame(flush);
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  items.forEach(function (el) { io.observe(el); });
  window.__ocReveal = true;
  /* после появления убрать свои классы: наведение и нажатие набора работают как раньше */
  document.addEventListener('transitionend', function (e) {
    var el = e.target;
    if (!el.classList || !el.classList.contains('rv-in') || e.propertyName !== 'translate') return;
    el.style.removeProperty('--rv-d');
    el.classList.remove('rv', 'rv-in');
  });
})();
