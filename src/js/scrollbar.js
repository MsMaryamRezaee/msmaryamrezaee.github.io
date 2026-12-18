/**
 * ============================================================
 * Minimalist Pill Scrollbar System (Vertical & Horizontal)
 * ============================================================
 * - Unified pill capsule across all devices (desktop and mobile).
 * - Floating inset design: never clings to screen bezels or box frames.
 * - Ultra-lightweight: zero canvas, zero layout thrashing, 120fps smooth.
 * - Applies to global window scroll AND horizontal overflow boxes (like BibTeX).
 * - Pure, elegant, solid pill styling (no glitching, no jitter).
 */

(function () {
  'use strict';

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  // ----------------------------------------------------
  // 1. Global Window Vertical Pill Scrollbar
  // ----------------------------------------------------
  function initVerticalScrollbar() {
    if (document.getElementById('cosmicScrollbar')) {
      return;
    }

    document.documentElement.classList.add('has-cosmic-scrollbar');

    const wrapper = document.createElement('div');
    wrapper.id = 'cosmicScrollbar';
    wrapper.className = 'cosmic-scrollbar-wrapper';
    wrapper.setAttribute('aria-hidden', 'true');

    const track = document.createElement('div');
    track.id = 'cosmicScrollTrack';
    track.className = 'cosmic-scrollbar-track';

    const thumb = document.createElement('div');
    thumb.id = 'cosmicScrollThumb';
    thumb.className = 'cosmic-scrollbar-thumb';

    track.appendChild(thumb);
    wrapper.appendChild(track);
    document.body.appendChild(wrapper);

    let trackHeight = 0;
    let thumbHeight = 36;
    let maxThumbTop = 0;
    let maxScroll = 0;
    let idleTimer = null;
    let isDragging = false;
    let dragStartY = 0;
    let dragStartScrollY = 0;
    let scrollRafId = null;
    let dragRafId = null;
    let pendingScrollY = 0;

    function wakeScrollbar() {
      wrapper.classList.remove('is-idle');
      wrapper.classList.add('is-scrolling');

      if (idleTimer) {
        clearTimeout(idleTimer);
      }

      idleTimer = setTimeout(() => {
        if (!isDragging) {
          wrapper.classList.remove('is-scrolling');
          wrapper.classList.add('is-idle');
        }
      }, 1500);
    }

    function updateGeometry() {
      const docHeight = Math.max(
        document.body.scrollHeight,
        document.documentElement.scrollHeight
      );
      const winHeight = window.innerHeight || document.documentElement.clientHeight;
      maxScroll = Math.max(0, docHeight - winHeight);

      if (maxScroll <= 15) {
        wrapper.classList.remove('is-visible');
        return;
      }

      wrapper.classList.add('is-visible');

      trackHeight = track.clientHeight;
      if (trackHeight <= 0) return;

      const rawThumbHeight = (winHeight / docHeight) * trackHeight;
      thumbHeight = Math.max(36, Math.min(rawThumbHeight, trackHeight * 0.75));
      maxThumbTop = Math.max(1, trackHeight - thumbHeight);

      thumb.style.height = `${thumbHeight}px`;
      updateThumbPosition();
    }

    function updateThumbPosition() {
      if (maxScroll <= 0 || maxThumbTop <= 0) return;
      const currentScrollY = window.pageYOffset || document.documentElement.scrollTop || 0;
      const progress = Math.max(0, Math.min(1, currentScrollY / maxScroll));
      const currentThumbTop = progress * maxThumbTop;
      thumb.style.transform = `translate3d(-50%, ${currentThumbTop}px, 0)`;
    }

    updateGeometry();
    wrapper.classList.add('is-idle');

    window.addEventListener('scroll', () => {
      if (!scrollRafId) {
        scrollRafId = requestAnimationFrame(() => {
          updateThumbPosition();
          wakeScrollbar();
          scrollRafId = null;
        });
      }
    }, { passive: true });

    thumb.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      thumb.setPointerCapture(e.pointerId);
      isDragging = true;
      dragStartY = e.clientY;
      dragStartScrollY = window.pageYOffset || document.documentElement.scrollTop || 0;

      wrapper.classList.add('is-dragging');
      wakeScrollbar();
    });

    thumb.addEventListener('pointermove', (e) => {
      if (!isDragging || maxThumbTop <= 0) return;
      e.preventDefault();

      const deltaY = e.clientY - dragStartY;
      const scrollRatio = deltaY / maxThumbTop;
      pendingScrollY = Math.max(0, Math.min(maxScroll, dragStartScrollY + scrollRatio * maxScroll));

      if (!dragRafId) {
        dragRafId = requestAnimationFrame(() => {
          window.scrollTo(0, pendingScrollY);
          dragRafId = null;
        });
      }

      wakeScrollbar();
    });

    function endDrag(e) {
      if (!isDragging) return;
      isDragging = false;
      try {
        thumb.releasePointerCapture(e.pointerId);
      } catch (err) {}
      wrapper.classList.remove('is-dragging');
      wakeScrollbar();
    }

    thumb.addEventListener('pointerup', endDrag);
    thumb.addEventListener('pointercancel', endDrag);

    track.addEventListener('click', (e) => {
      if (e.target === thumb || thumb.contains(e.target) || maxThumbTop <= 0) return;

      const trackRect = track.getBoundingClientRect();
      const clickY = e.clientY - trackRect.top;
      const targetThumbTop = clickY - thumbHeight / 2;
      const progress = Math.max(0, Math.min(1, targetThumbTop / maxThumbTop));

      window.scrollTo({
        top: progress * maxScroll,
        behavior: 'smooth'
      });

      wakeScrollbar();
    });

    document.addEventListener('mousemove', (e) => {
      if (window.innerWidth - e.clientX <= 28) {
        wrapper.classList.remove('is-idle');
        wrapper.classList.add('is-hovered');
      } else if (!isDragging && wrapper.classList.contains('is-hovered')) {
        wrapper.classList.remove('is-hovered');
      }
    }, { passive: true });

    window.addEventListener('resize', updateGeometry, { passive: true });
    window.addEventListener('load', updateGeometry, { passive: true });

    if (typeof ResizeObserver !== 'undefined') {
      const resizeObserver = new ResizeObserver(updateGeometry);
      resizeObserver.observe(document.documentElement);
      if (document.body) {
        resizeObserver.observe(document.body);
      }
    }
  }

  // ----------------------------------------------------
  // 2. Horizontal Pill Scrollbar for Boxes (BibTeX, Code Blocks)
  // ----------------------------------------------------
  function initHorizontalScrollbars() {
    const containers = document.querySelectorAll(
      '.bibtex-container, .research-content pre, .horizontal-scroll-container'
    );

    containers.forEach((container) => {
      if (container.dataset.hasHScrollbar) return;
      container.dataset.hasHScrollbar = 'true';

      // Mark container to suppress native scrollbars
      container.classList.add('has-custom-h-scrollbar');

      // Create horizontal pill scrollbar
      const isCompact = container.dataset.scrollbarVariant === 'compact';

      const hWrapper = document.createElement('div');
      hWrapper.className = isCompact
        ? 'cosmic-h-scrollbar cosmic-h-scrollbar--compact'
        : 'cosmic-h-scrollbar';
      hWrapper.setAttribute('aria-hidden', 'true');

      const hTrack = document.createElement('div');
      hTrack.className = 'cosmic-h-track';

      const hThumb = document.createElement('div');
      hThumb.className = 'cosmic-h-thumb';

      hTrack.appendChild(hThumb);
      hWrapper.appendChild(hTrack);

      // Insert into explicit scrollbar slot when provided, otherwise directly after container
      const slot = container.parentNode && container.parentNode.querySelector('.shelf-scrollbar-slot');
      if (slot) {
        slot.appendChild(hWrapper);
      } else {
        container.parentNode.insertBefore(hWrapper, container.nextSibling);
      }

      let isDraggingH = false;
      let trackPress = null;
      let dragStartX = 0;
      let dragStartScrollLeft = 0;
      let hMaxScroll = 0;
      let hMaxThumbLeft = 0;
      let hThumbWidth = 0;
      let hTrackWidth = 0;
      let hIdleTimer = null;
      let hScrollRafId = null;
      let hDragRafId = null;
      let hPendingScrollLeft = 0;

      function setThumbByScrollLeft(scrollLeft) {
        if (hMaxScroll <= 0 || hMaxThumbLeft <= 0) return;
        const progress = Math.max(0, Math.min(1, scrollLeft / hMaxScroll));
        const thumbLeft = progress * hMaxThumbLeft;
        hThumb.style.transform = `translate3d(${thumbLeft}px, -50%, 0)`;
      }

      function getScrollLeftForClientX(clientX) {
        const trackRect = hTrack.getBoundingClientRect();
        const clickX = clientX - trackRect.left;
        const targetThumbLeft = clickX - hThumbWidth / 2;
        const progress = Math.max(0, Math.min(1, targetThumbLeft / hMaxThumbLeft));
        return Math.max(0, Math.min(hMaxScroll, progress * hMaxScroll));
      }

      function updateHGeometry() {
        const scrollWidth = container.scrollWidth;
        const clientWidth = container.clientWidth;
        hMaxScroll = Math.max(0, scrollWidth - clientWidth);

        if (hMaxScroll <= 5) {
          hWrapper.classList.remove('is-visible');
          return;
        }

        hWrapper.classList.add('is-visible');
        hTrackWidth = hTrack.clientWidth;
        if (hTrackWidth <= 0) return;

        const minThumbWidth = 36;
        const maxThumbWidth = Math.max(minThumbWidth, hTrackWidth - 16);
        const rawThumbWidth = (clientWidth / scrollWidth) * hTrackWidth;
        const nextThumbWidth = Math.max(minThumbWidth, Math.min(rawThumbWidth, maxThumbWidth));
        hMaxThumbLeft = Math.max(1, hTrackWidth - nextThumbWidth);

        if (nextThumbWidth !== hThumbWidth) {
          hThumbWidth = nextThumbWidth;
          hThumb.style.width = `${hThumbWidth}px`;
        }
        setThumbByScrollLeft(container.scrollLeft);
      }

      container.addEventListener('scroll', () => {
        if (isDraggingH) return;
        if (!hScrollRafId) {
          hScrollRafId = requestAnimationFrame(() => {
            setThumbByScrollLeft(container.scrollLeft);
            hWrapper.classList.add('is-scrolling');
            if (hIdleTimer) clearTimeout(hIdleTimer);
            hIdleTimer = setTimeout(() => {
              if (!isDraggingH) hWrapper.classList.remove('is-scrolling');
            }, 1200);
            hScrollRafId = null;
          });
        }
      }, { passive: true });

      hTrack.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (hMaxScroll <= 0 || hMaxThumbLeft <= 0) return;

        e.preventDefault();
        try {
          hTrack.setPointerCapture(e.pointerId);
        } catch (err) {}

        const hitThumb = e.target === hThumb || hThumb.contains(e.target);
        if (hitThumb) {
          isDraggingH = true;
          trackPress = null;
          hWrapper.classList.add('is-dragging');
          dragStartX = e.clientX;
          dragStartScrollLeft = container.scrollLeft;
        } else {
          isDraggingH = false;
          trackPress = { startX: e.clientX };
          container.scrollTo({
            left: getScrollLeftForClientX(e.clientX),
            behavior: 'smooth'
          });
        }
      });

      hTrack.addEventListener('pointermove', (e) => {
        if (hMaxThumbLeft <= 0) return;

        if (!isDraggingH && trackPress) {
          if (Math.abs(e.clientX - trackPress.startX) <= 5) return;
          isDraggingH = true;
          trackPress = null;
          hWrapper.classList.add('is-dragging');
          const clamped = getScrollLeftForClientX(e.clientX);
          hPendingScrollLeft = clamped;
          container.scrollLeft = clamped;
          setThumbByScrollLeft(clamped);
          dragStartX = e.clientX;
          dragStartScrollLeft = clamped;
          return;
        }

        if (!isDraggingH) return;
        e.preventDefault();

        const deltaX = e.clientX - dragStartX;
        const scrollRatio = deltaX / hMaxThumbLeft;
        hPendingScrollLeft = Math.max(0, Math.min(hMaxScroll, dragStartScrollLeft + scrollRatio * hMaxScroll));

        if (!hDragRafId) {
          hDragRafId = requestAnimationFrame(() => {
            container.scrollLeft = hPendingScrollLeft;
            setThumbByScrollLeft(hPendingScrollLeft);
            hDragRafId = null;
          });
        }
      });

      function endHDrag(e) {
        if (!isDraggingH && !trackPress) return;
        if (hDragRafId) {
          cancelAnimationFrame(hDragRafId);
          hDragRafId = null;
          container.scrollLeft = hPendingScrollLeft;
          setThumbByScrollLeft(hPendingScrollLeft);
        }
        isDraggingH = false;
        trackPress = null;
        try {
          hTrack.releasePointerCapture(e.pointerId);
        } catch (err) {}
        hWrapper.classList.remove('is-dragging');
      }

      hTrack.addEventListener('pointerup', endHDrag);
      hTrack.addEventListener('pointercancel', endHDrag);

      window.addEventListener('resize', updateHGeometry, { passive: true });
      window.addEventListener('load', updateHGeometry, { passive: true });
      if (typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(updateHGeometry);
        ro.observe(container);
        ro.observe(hTrack);
      }

      updateHGeometry();
    });
  }

  function initAllScrollbars() {
    initVerticalScrollbar();
    initHorizontalScrollbars();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAllScrollbars);
  } else {
    initAllScrollbars();
  }
})();
