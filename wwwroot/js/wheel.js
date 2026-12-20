let scrollState = {};
let rafId = null;

const DESKTOP_BREAKPOINT = 960;
const lerp = (start, end, factor) => start + (end - start) * factor;

const getMetrics = (el) => {
    const items = el.querySelectorAll('.wheel-item');
    const uniqueCount = parseInt(el.dataset.count, 10) || Math.floor(items.length / 3);
    if (!items.length || uniqueCount <= 0 || items.length < uniqueCount * 2) return null;

    const first = items[0];
    const secondCopyFirst = items[uniqueCount];
    const setWidth = secondCopyFirst.offsetLeft - first.offsetLeft;
    if (setWidth <= 0) return null;

    const step = items.length > 1 ? items[1].offsetLeft - first.offsetLeft : first.offsetWidth;
    const track = el.querySelector('.wheel-track');
    const paddingLeft = track ? (parseFloat(getComputedStyle(track).paddingLeft) || 0) : 0;

    // Exact scrollLeft that centers an item in the viewport (immune to CSS 3D transforms)
    const centerOfItem = (item) =>
        paddingLeft + (item.offsetLeft - first.offsetLeft) + item.offsetWidth / 2 - el.clientWidth / 2;

    const copy1Start = centerOfItem(secondCopyFirst);
    const mid = copy1Start + setWidth / 2;

    return { items, uniqueCount, setWidth, step, mid, centerOfItem };
};

const clearInlineVisuals = (el) => {
    el.querySelectorAll('.wheel-item').forEach((item) => {
        item.style.removeProperty('--rot');
        item.style.removeProperty('--scale');
        item.style.opacity = '';
        item.style.filter = '';
        item.classList.remove('active');
    });
};

const updateVisuals = (container) => {
    const items = container.querySelectorAll('.wheel-item');
    if (!items.length) return;
    const cRect = container.getBoundingClientRect();
    const cCenter = cRect.left + cRect.width / 2;
    items.forEach((item) => {
        const iRect = item.getBoundingClientRect();
        const iCenter = iRect.left + iRect.width / 2;
        const dist = iCenter - cCenter;
        const relDist = dist / (cRect.width / 2);
        const angle = relDist * -50;
        const scale = 1.15 - (Math.abs(relDist) * 0.25);
        const opacity = Math.max(1 - Math.abs(relDist) * 0.8, 0.1);
        const blur = Math.min(Math.abs(relDist) * 0.6, 0.6);
        item.style.setProperty('--rot', `${angle}deg`);
        item.style.setProperty('--scale', scale);
        item.style.opacity = opacity;
        item.style.filter = `blur(${blur}px)`;
        item.classList.toggle('active', Math.abs(relDist) < 0.3);
    });
};

const animate = () => {
    const isDesktop = window.innerWidth >= DESKTOP_BREAKPOINT;

    Object.keys(scrollState).forEach((id) => {
        const state = scrollState[id];
        const el = document.getElementById(id);
        if (!el) return;

        if (!isDesktop) {
            if (state.wasDesktop) {
                clearInlineVisuals(el);
                state.wasDesktop = false;
            }
            return;
        }

        const metrics = getMetrics(el);
        if (!metrics) return;

        if (!state.wasDesktop) {
            state.current = el.scrollLeft;
            state.target = el.scrollLeft;
            state.wasDesktop = true;
        }

        state.current = lerp(state.current, state.target, 0.08);
        if (Math.abs(state.target - state.current) < 0.05) {
            state.current = state.target;
        }

        // Wrap strictly by exact full-set periods so every card swaps onto its identical twin
        const { setWidth, mid } = metrics;
        const minScroll = mid - setWidth / 2;
        const maxScroll = mid + setWidth / 2;
        let wrapped = false;

        while (state.current < minScroll) {
            state.current += setWidth;
            state.target += setWidth;
            wrapped = true;
        }
        while (state.current >= maxScroll) {
            state.current -= setWidth;
            state.target -= setWidth;
            wrapped = true;
        }

        if (wrapped) {
            el.classList.add('wheel-wrapping');
            el.scrollLeft = state.current;
            updateVisuals(el);
            // Force style flush so transition: none applies to the swap frame only
            void el.offsetWidth;
            el.classList.remove('wheel-wrapping');
        } else {
            el.scrollLeft = state.current;
            updateVisuals(el);
        }
    });

    rafId = requestAnimationFrame(animate);
};

export function initWheel() {
    disposeWheel();
    scrollState = {};
    const isDesktop = window.innerWidth >= DESKTOP_BREAKPOINT;

    document.querySelectorAll('.wheel-container').forEach((container) => {
        const id = container.id;
        const metrics = getMetrics(container);
        let startPos = container.scrollWidth / 2 - container.clientWidth / 2;

        if (metrics) {
            // Center on the middle card of the middle copy (Copy 1)
            const centerIndex = metrics.uniqueCount + Math.floor(metrics.uniqueCount / 2);
            startPos = metrics.centerOfItem(metrics.items[centerIndex]);
        }

        container.scrollLeft = startPos;
        scrollState[id] = { current: startPos, target: startPos, wasDesktop: isDesktop };

        if (isDesktop) {
            updateVisuals(container);
        }
    });

    rafId = requestAnimationFrame(animate);
}

export function disposeWheel() {
    if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
    }
    scrollState = {};
}

export function glideTo(id, direction) {
    const el = document.getElementById(id);
    if (!el || !scrollState[id]) return;
    const metrics = getMetrics(el);
    if (!metrics) return;

    if (window.innerWidth < DESKTOP_BREAKPOINT) {
        el.scrollBy({ left: metrics.step * direction, behavior: 'smooth' });
        return;
    }

    scrollState[id].target += metrics.step * direction;
}

export function centerOnElement(containerId, title) {
    const container = document.getElementById(containerId);
    if (!container || !scrollState[containerId]) return;
    const metrics = getMetrics(container);
    if (!metrics) return;

    const matches = Array.from(metrics.items).filter((i) => i.dataset.title === title);
    if (!matches.length) return;

    const cCenter = container.getBoundingClientRect().left + container.clientWidth / 2;
    let target = matches[0];
    let minDiff = Infinity;
    matches.forEach((m) => {
        const diff = Math.abs((m.getBoundingClientRect().left + m.clientWidth / 2) - cCenter);
        if (diff < minDiff) {
            minDiff = diff;
            target = m;
        }
    });

    if (target) {
        scrollState[containerId].target = metrics.centerOfItem(target);
    }
}

export function scrollToId(id) {
    const el = document.getElementById(id);
    if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
    }
}
