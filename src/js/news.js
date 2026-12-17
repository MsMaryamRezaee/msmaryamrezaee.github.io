/**
 * ============================================================
 * Modular News Feed & Infinite-Scroll Archive Modal
 * ============================================================
 */
(function () {
  'use strict';

  var BATCH_SIZE = 8;

  function enhanceExternalLinks(root) {
    if (!root) return;
    var links = root.querySelectorAll('.news-item-desc a[href]');
    for (var i = 0; i < links.length; i++) {
      var link = links[i];
      var href = link.getAttribute('href') || '';
      if (/^https?:\/\//i.test(href)) {
        try {
          var parsed = new URL(href, window.location.origin);
          if (parsed.origin !== window.location.origin) {
            if (!link.getAttribute('target')) {
              link.setAttribute('target', '_blank');
            }
            var rel = link.getAttribute('rel') || '';
            if (rel.indexOf('noopener') === -1) {
              link.setAttribute('rel', (rel ? rel + ' ' : '') + 'noopener noreferrer');
            }
          }
        } catch (err) {
          // Ignore malformed URLs
        }
      }
    }
  }

  function stripHtmlToText(html) {
    if (!html) return '';
    var tmp = document.createElement('div');
    tmp.innerHTML = html;
    return (tmp.textContent || tmp.innerText || '').trim();
  }

  function padTwo(num) {
    return num < 10 ? '0' + num : String(num);
  }

  function syncNewsBarWidth() {
    var bar = document.querySelector('.news-header-bar');
    var wrapper = document.querySelector('.news-title-wrapper');
    if (!bar || !wrapper) return;
    var visibleWidth = Math.ceil(bar.getBoundingClientRect().left + wrapper.offsetWidth);
    if (visibleWidth > 0) {
      wrapper.style.setProperty('--news-bar-width', visibleWidth + 'px');
    }
  }

  function initNewsModule() {
    var newsSection = document.querySelector('.about-news-section');
    if (newsSection) {
      enhanceExternalLinks(newsSection);
    }

    syncNewsBarWidth();
    window.addEventListener('resize', syncNewsBarWidth, { passive: true });
    window.addEventListener('load', syncNewsBarWidth, { passive: true });

    var openBtn = document.getElementById('openNewsModalBtn');
    var modal = document.getElementById('newsArchiveModal');
    if (!openBtn || !modal) return;

    // Move modal directly under <body> so position:fixed lives in root stacking context
    if (modal.parentNode !== document.body) {
      document.body.appendChild(modal);
    }

    var dialog = modal.querySelector('.news-modal-dialog');
    var closeBtn = document.getElementById('closeNewsModalBtn');
    var yearFiltersEl = document.getElementById('newsYearFilters');
    var searchInput = document.getElementById('newsSearchInput');
    var searchClearBtn = document.getElementById('newsSearchClear');
    var counterEl = document.getElementById('newsModalCounter');
    var bodyWrap = document.getElementById('newsModalBodyWrap');
    var modalBody = document.getElementById('newsModalBody');
    var modalList = document.getElementById('newsModalList');
    var sentinel = document.getElementById('newsScrollSentinel');
    var sentinelLabel = sentinel ? sentinel.querySelector('.news-loader-label') : null;
    var endMarker = document.getElementById('newsEndMarker');
    var emptyState = document.getElementById('newsModalEmpty');
    var emptyText = document.getElementById('newsModalEmptyText');
    var resetBtn = document.getElementById('newsModalResetBtn');
    var backToTopBtn = document.getElementById('newsBackToTop');

    var allItems = null;
    var filteredItems = [];
    var renderedCount = 0;
    var lastRenderedYear = null;
    var activeYear = 'all';
    var searchQuery = '';
    var isOpen = false;
    var isFetching = false;
    var hasFetchError = false;
    var closeTimer = null;
    var searchDebounce = null;
    var scrollObserver = null;
    var lastFocusedElement = null;

    function getFocusableElements() {
      if (!dialog) return [];
      var selector = [
        'a[href]',
        'button:not([disabled]):not([hidden])',
        'input:not([disabled]):not([hidden])',
        'select:not([disabled])',
        'textarea:not([disabled])',
        '[tabindex]:not([tabindex="-1"])'
      ].join(', ');
      var nodes = dialog.querySelectorAll(selector);
      var result = [];
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        if (!el.hasAttribute('hidden') && el.offsetParent !== null) {
          result.push(el);
        }
      }
      return result;
    }

    function updateCounter() {
      if (!counterEl || !allItems) return;
      counterEl.textContent = padTwo(filteredItems.length) + ' / ' + padTwo(allItems.length);
    }

    function updateScrollChrome() {
      if (!modalBody || !bodyWrap) return;
      var scrollTop = modalBody.scrollTop;
      var maxScroll = modalBody.scrollHeight - modalBody.clientHeight;

      bodyWrap.classList.toggle('can-scroll-top', scrollTop > 6);
      bodyWrap.classList.toggle('can-scroll-bottom', maxScroll > 6 && scrollTop < maxScroll - 6);

      if (backToTopBtn) {
        if (scrollTop > 220) {
          backToTopBtn.removeAttribute('hidden');
        } else {
          backToTopBtn.setAttribute('hidden', '');
        }
      }
    }

    function createYearDivider(year) {
      var divider = document.createElement('div');
      divider.className = 'news-year-divider';
      divider.setAttribute('role', 'heading');
      divider.setAttribute('aria-level', '3');

      var node = document.createElement('span');
      node.className = 'year-node';
      node.setAttribute('aria-hidden', 'true');

      var label = document.createElement('span');
      label.className = 'year-label';
      label.textContent = year;

      var line = document.createElement('span');
      line.className = 'year-line';
      line.setAttribute('aria-hidden', 'true');

      divider.appendChild(node);
      divider.appendChild(label);
      divider.appendChild(line);
      return divider;
    }

    function createNewsItemElement(item, delayIndex) {
      var article = document.createElement('article');
      article.className = 'news-item';
      article.style.animationDelay = (delayIndex * 28) + 'ms';

      var header = document.createElement('div');
      header.className = 'news-item-header';

      var titleEl = document.createElement('h3');
      titleEl.className = 'news-item-title';

      var bullet = document.createElement('span');
      bullet.className = 'tech-bullet';
      bullet.setAttribute('aria-hidden', 'true');

      var titleText = document.createElement('span');
      titleText.className = 'news-item-title-text';
      titleText.textContent = item.title || '';

      titleEl.appendChild(bullet);
      titleEl.appendChild(titleText);

      var meta = document.createElement('div');
      meta.className = 'news-item-meta';

      if (item.tag) {
        var tagEl = document.createElement('span');
        tagEl.className = 'news-item-tag';
        tagEl.textContent = item.tag;
        meta.appendChild(tagEl);
      }

      var dateEl = document.createElement('time');
      dateEl.className = 'news-item-date';
      dateEl.textContent = item.date || '';
      meta.appendChild(dateEl);

      header.appendChild(titleEl);
      header.appendChild(meta);
      article.appendChild(header);

      if (item.descHtml) {
        var descEl = document.createElement('div');
        descEl.className = 'news-item-desc';
        descEl.innerHTML = item.descHtml;
        enhanceExternalLinks(descEl);
        article.appendChild(descEl);
      }

      return article;
    }

    function updateFeedMarkers() {
      var totalFiltered = filteredItems.length;

      if (totalFiltered === 0) {
        if (sentinel) sentinel.setAttribute('hidden', '');
        if (endMarker) endMarker.setAttribute('hidden', '');
        if (emptyState) {
          emptyState.removeAttribute('hidden');
          if (emptyText) emptyText.textContent = 'No matching updates found.';
          if (resetBtn) resetBtn.textContent = 'Reset Filters';
        }
        return;
      }

      if (emptyState) emptyState.setAttribute('hidden', '');

      if (renderedCount < totalFiltered) {
        if (sentinel) {
          sentinel.removeAttribute('hidden');
          if (sentinelLabel) sentinelLabel.textContent = 'Scroll for more updates...';
        }
        if (endMarker) endMarker.setAttribute('hidden', '');
      } else {
        if (sentinel) sentinel.setAttribute('hidden', '');
        if (endMarker) {
          endMarker.textContent = '// END OF LOG \u00B7 ' + totalFiltered + (totalFiltered === 1 ? ' ENTRY' : ' ENTRIES');
          endMarker.removeAttribute('hidden');
        }
      }
    }

    function renderNextBatch() {
      if (!filteredItems || renderedCount >= filteredItems.length || !modalList) {
        updateFeedMarkers();
        updateScrollChrome();
        return;
      }

      var end = Math.min(renderedCount + BATCH_SIZE, filteredItems.length);
      var fragment = document.createDocumentFragment();
      var delayIndex = 0;

      for (var i = renderedCount; i < end; i++) {
        var item = filteredItems[i];
        if (item.year && item.year !== lastRenderedYear) {
          fragment.appendChild(createYearDivider(item.year));
          lastRenderedYear = item.year;
        }
        fragment.appendChild(createNewsItemElement(item, delayIndex));
        delayIndex++;
      }

      modalList.appendChild(fragment);
      renderedCount = end;
      updateFeedMarkers();
      updateScrollChrome();

      // If container still has room on tall screens, stream the next batch immediately
      if (renderedCount < filteredItems.length && modalBody && modalBody.scrollHeight <= modalBody.clientHeight + 80) {
        requestAnimationFrame(renderNextBatch);
      }
    }

    function applyFiltersAndReset() {
      if (!allItems) return;

      var query = searchQuery.trim().toLowerCase();
      filteredItems = [];
      for (var i = 0; i < allItems.length; i++) {
        var item = allItems[i];
        if (activeYear !== 'all' && item.year !== activeYear) {
          continue;
        }
        if (query && item._haystack.indexOf(query) === -1) {
          continue;
        }
        filteredItems.push(item);
      }

      renderedCount = 0;
      lastRenderedYear = null;
      if (modalList) modalList.innerHTML = '';
      if (modalBody) modalBody.scrollTop = 0;

      updateCounter();
      renderNextBatch();
    }

    function buildYearFilters(items) {
      if (!yearFiltersEl) return;
      yearFiltersEl.innerHTML = '';

      var years = [];
      var seen = {};
      for (var i = 0; i < items.length; i++) {
        var yr = items[i].year;
        if (yr && !seen[yr]) {
          seen[yr] = true;
          years.push(yr);
        }
      }

      function createPill(label, value, isActive) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-control btn-xs btn-pill btn-mono news-year-pill' + (isActive ? ' is-active' : '');
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
        btn.setAttribute('data-year', value);
        btn.textContent = label;
        return btn;
      }

      yearFiltersEl.appendChild(createPill('All', 'all', activeYear === 'all'));
      for (var j = 0; j < years.length; j++) {
        yearFiltersEl.appendChild(createPill(years[j], years[j], activeYear === years[j]));
      }
    }

    function setYearFilter(year) {
      activeYear = year;
      if (yearFiltersEl) {
        var pills = yearFiltersEl.querySelectorAll('.news-year-pill');
        for (var i = 0; i < pills.length; i++) {
          var isMatch = pills[i].getAttribute('data-year') === year;
          pills[i].classList.toggle('is-active', isMatch);
          pills[i].setAttribute('aria-selected', isMatch ? 'true' : 'false');
        }
      }
      applyFiltersAndReset();
    }

    function ensureObserver() {
      if (scrollObserver || !sentinel || !modalBody || typeof IntersectionObserver === 'undefined') {
        return;
      }
      scrollObserver = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          if (entries[i].isIntersecting && isOpen && allItems && renderedCount < filteredItems.length) {
            renderNextBatch();
          }
        }
      }, {
        root: modalBody,
        rootMargin: '160px 0px'
      });
      scrollObserver.observe(sentinel);
    }

    function ensureDataLoaded() {
      if (allItems) {
        if (modalList && modalList.children.length === 0 && filteredItems.length === 0) {
          applyFiltersAndReset();
        }
        return;
      }
      if (isFetching) return;

      isFetching = true;
      hasFetchError = false;
      if (emptyState) emptyState.setAttribute('hidden', '');
      if (endMarker) endMarker.setAttribute('hidden', '');
      if (sentinel) {
        sentinel.removeAttribute('hidden');
        if (sentinelLabel) sentinelLabel.textContent = 'Loading archive...';
      }

      var dataUrl = openBtn.getAttribute('data-news-src') || '/assets/data/news.json';

      fetch(dataUrl, { credentials: 'same-origin' })
        .then(function (response) {
          if (!response.ok) {
            throw new Error('Failed to load news archive (' + response.status + ')');
          }
          return response.json();
        })
        .then(function (data) {
          isFetching = false;
          var list = Array.isArray(data) ? data : [];
          for (var i = 0; i < list.length; i++) {
            var entry = list[i];
            var plainDesc = stripHtmlToText(entry.descHtml || '');
            entry._haystack = [
              entry.title || '',
              entry.date || '',
              entry.year || '',
              entry.tag || '',
              plainDesc
            ].join(' ').toLowerCase();
          }
          allItems = list;
          buildYearFilters(allItems);
          ensureObserver();
          applyFiltersAndReset();
        })
        .catch(function (err) {
          isFetching = false;
          hasFetchError = true;
          console.error(err);
          if (sentinel) sentinel.setAttribute('hidden', '');
          if (emptyState) {
            emptyState.removeAttribute('hidden');
            if (emptyText) emptyText.textContent = 'Unable to load the news archive right now.';
            if (resetBtn) resetBtn.textContent = 'Retry';
          }
        });
    }

    function openModal() {
      if (isOpen) return;
      if (closeTimer) {
        clearTimeout(closeTimer);
        closeTimer = null;
      }

      lastFocusedElement = document.activeElement;
      isOpen = true;

      document.documentElement.classList.add('is-news-modal-open');
      document.body.classList.add('is-news-modal-open');

      modal.removeAttribute('hidden');
      modal.setAttribute('aria-hidden', 'false');

      requestAnimationFrame(function () {
        modal.classList.add('is-open');
        if (closeBtn) {
          closeBtn.focus({ preventScroll: true });
        }
      });

      ensureDataLoaded();
    }

    function finishClose() {
      modal.setAttribute('hidden', '');
      document.documentElement.classList.remove('is-news-modal-open');
      document.body.classList.remove('is-news-modal-open');

      if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
        lastFocusedElement.focus({ preventScroll: true });
      } else {
        openBtn.focus({ preventScroll: true });
      }
      lastFocusedElement = null;
    }

    function closeModal() {
      if (!isOpen) return;
      isOpen = false;

      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');

      if (closeTimer) clearTimeout(closeTimer);
      closeTimer = setTimeout(function () {
        closeTimer = null;
        if (!isOpen) finishClose();
      }, 280);
    }

    openBtn.addEventListener('click', openModal);

    if (closeBtn) {
      closeBtn.addEventListener('click', closeModal);
    }

    var closeTriggers = modal.querySelectorAll('[data-news-modal-close]');
    for (var c = 0; c < closeTriggers.length; c++) {
      closeTriggers[c].addEventListener('click', closeModal);
    }

    if (yearFiltersEl) {
      yearFiltersEl.addEventListener('click', function (e) {
        var pill = e.target.closest('.news-year-pill');
        if (!pill) return;
        var year = pill.getAttribute('data-year') || 'all';
        setYearFilter(year);
      });
    }

    if (searchInput) {
      searchInput.addEventListener('input', function () {
        searchQuery = searchInput.value || '';
        if (searchClearBtn) {
          if (searchQuery.length > 0) {
            searchClearBtn.removeAttribute('hidden');
          } else {
            searchClearBtn.setAttribute('hidden', '');
          }
        }
        if (searchDebounce) clearTimeout(searchDebounce);
        searchDebounce = setTimeout(function () {
          applyFiltersAndReset();
        }, 120);
      });
    }

    if (searchClearBtn && searchInput) {
      searchClearBtn.addEventListener('click', function () {
        searchInput.value = '';
        searchQuery = '';
        searchClearBtn.setAttribute('hidden', '');
        applyFiltersAndReset();
        searchInput.focus();
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        if (hasFetchError) {
          allItems = null;
          ensureDataLoaded();
          return;
        }
        activeYear = 'all';
        searchQuery = '';
        if (searchInput) searchInput.value = '';
        if (searchClearBtn) searchClearBtn.setAttribute('hidden', '');
        setYearFilter('all');
      });
    }

    if (modalBody) {
      modalBody.addEventListener('scroll', function () {
        updateScrollChrome();
        // Fallback check if IntersectionObserver is unavailable
        if (!scrollObserver && isOpen && allItems && renderedCount < filteredItems.length) {
          if (modalBody.scrollTop + modalBody.clientHeight >= modalBody.scrollHeight - 160) {
            renderNextBatch();
          }
        }
      }, { passive: true });
    }

    if (backToTopBtn && modalBody) {
      backToTopBtn.addEventListener('click', function () {
        modalBody.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    document.addEventListener('keydown', function (e) {
      if (!isOpen) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        closeModal();
        return;
      }

      if (e.key === '/' && searchInput && document.activeElement !== searchInput) {
        var activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
        if (activeTag !== 'input' && activeTag !== 'textarea') {
          e.preventDefault();
          searchInput.focus();
          return;
        }
      }

      if (e.key === 'Tab') {
        var focusables = getFocusableElements();
        if (focusables.length === 0) return;
        var first = focusables[0];
        var last = focusables[focusables.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === first || !dialog.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last || !dialog.contains(document.activeElement)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initNewsModule);
  } else {
    initNewsModule();
  }
})();
