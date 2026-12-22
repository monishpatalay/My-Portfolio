'use client';
import {useEffect} from 'react';
import {usePathname} from 'next/navigation';
import {ScrollTrigger} from 'gsap/ScrollTrigger';
import {useMotionMode} from '@/lib/motion/governor';
import {LIT_AT} from './ScrollHighlight';

// Sticky stacking: inside a `.stack-group`, each `[data-stack]` panel that is
// followed by another one sticks, and recedes while the next slides over it.
// A panel taller than the viewport sticks by its bottom edge, so all of its
// content scrolls past before anything covers it. Inside [data-highlight] that
// edge is the reading line instead of the bottom of the screen, so the scroll
// highlight (ScrollHighlight) has lit every word before the next panel arrives.
//
// Progress is read from the next panel's live position every frame rather than
// from ScrollTrigger: ScrollTrigger measures start/end once, and a stuck panel's
// measured position is not its flow position.

const SHRINK = 0.08; // scale lost at full cover
const RADIUS = 24; // px corner radius at full cover
const DIM = 0.4; // brightness lost at full cover
const BLUR = 6; // px blur at full cover (fine pointers only)
const FROST_BELOW_ALPHA = 0.9; // panels more transparent than this get frosted glass
// Highlighted panels stick later (at the reading line), so they are covered over a shorter scroll;
// a stronger cover keeps them feeling as weighty as the rest.
const STRONG = {shrink: 0.12, dim: 0.55, blur: 9};
const NORMAL = {shrink: SHRINK, dim: DIM, blur: BLUR};

type Pair = {panel: HTMLElement; next: HTMLElement; visible: number; cover: typeof NORMAL};

// Alpha of a computed background-color, in any of the forms browsers return.
function alpha(color: string): number {
  if (color === 'transparent') return 0;
  const slash = color.match(/\/\s*([\d.]+)(%?)\s*\)$/);
  if (slash) return Number(slash[1]) / (slash[2] ? 100 : 1);
  const rgba = color.match(/^rgba\((?:[^,]+,){3}\s*([\d.]+)\)$/);
  return rgba ? Number(rgba[1]) : 1;
}

function clear(panel: HTMLElement) {
  panel.removeAttribute('data-covered');
  panel.style.transform = panel.style.borderRadius = panel.style.filter = panel.style.overflow = '';
}

// Scroll position that puts an in-page link's target just below the header, but never so far that the
// next panel starts sliding over the one it is in (a short last section would end up covered).
export function anchorTop(target: HTMLElement): number {
  const top = target.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0);
  const panel = target.closest<HTMLElement>('.is-stacking');
  const next = panel?.nextElementSibling;
  if (!panel || !next) return top;
  const stuckAt = scrollY + next.getBoundingClientRect().top - panel.offsetHeight - parseFloat(panel.style.getPropertyValue('--stack-top'));
  // Already stuck: the panel has stopped moving, so its measured position is off by the scroll since.
  return Math.min(stuckAt, top - Math.max(0, scrollY - stuckAt));
}

export default function StackPanels() {
  const {mode} = useMotionMode();
  const path = usePathname();
  useEffect(() => {
    if (mode === 'calm') return;
    const blur = matchMedia('(hover:hover) and (pointer:fine)').matches;
    let pairs: Pair[] = [];
    let frame = 0;

    const update = () => {
      frame = 0;
      for (const {panel, next, visible, cover} of pairs) {
        const p = Math.min(1, Math.max(0, 1 - next.getBoundingClientRect().top / visible));
        // Cleared at rest: a transform or filter makes the panel a containing
        // block, which would break fixed or pinned content inside it.
        if (p <= 0.001) { clear(panel); continue; }
        panel.style.transform = `scale(${1 - cover.shrink * p})`;
        panel.style.borderRadius = `${RADIUS * p}px`;
        panel.style.overflow = 'clip';
        panel.style.filter = `brightness(${1 - cover.dim * p})${blur ? ` blur(${cover.blur * p}px)` : ''}`;
        // A stuck panel stays in the viewport, so IntersectionObserver still calls it visible: this
        // tells live content inside (the hero character) that it is hidden and can stop rendering.
        panel.toggleAttribute('data-covered', p >= 0.999);
      }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };

    const highlighting = 'highlights' in CSS;
    const measure = () => {
      for (const pair of pairs) {
        const h = pair.panel.offsetHeight;
        const highlighted = highlighting && pair.panel.closest('[data-highlight]') !== null;
        const reach = highlighted ? Math.round(innerHeight * LIT_AT) : innerHeight;
        pair.cover = highlighted ? STRONG : NORMAL;
        pair.visible = Math.min(h, reach);
        pair.panel.style.setProperty('--stack-top', `${Math.min(0, reach - h)}px`);
        // Shrink toward the centre of the part that is on screen while stuck.
        pair.panel.style.transformOrigin = `50% ${h - pair.visible / 2}px`;
      }
      schedule();
    };

    const resize = new ResizeObserver(measure);
    const reset = () => {
      resize.disconnect();
      for (const {panel} of pairs) {
        clear(panel);
        panel.classList.remove('is-stacking');
        panel.style.removeProperty('--stack-top');
        panel.style.transformOrigin = '';
      }
      pairs = [];
    };

    // Re-run whenever pins change: a GSAP pin (the journey line on desktop)
    // wraps its section in a pin-spacer, and a pinned section must not stick.
    const scan = () => {
      reset();
      document.querySelectorAll<HTMLElement>('.stack-group > [data-stack]').forEach(panel => {
        panel.classList.remove('stack-frost');
        const covers = panel.previousElementSibling?.matches('[data-stack]');
        if (covers && alpha(getComputedStyle(panel).backgroundColor) < FROST_BELOW_ALPHA) panel.classList.add('stack-frost');
        const next = panel.nextElementSibling;
        if (!(next instanceof HTMLElement) || !next.matches('[data-stack]')) return;
        panel.classList.add('is-stacking');
        pairs.push({panel, next, visible: innerHeight, cover: NORMAL});
        resize.observe(panel);
      });
      measure();
    };

    scan();
    ScrollTrigger.addEventListener('refresh', scan);
    addEventListener('scroll', schedule, {passive: true});
    addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(frame);
      ScrollTrigger.removeEventListener('refresh', scan);
      removeEventListener('scroll', schedule);
      removeEventListener('resize', measure);
      reset();
      document.querySelectorAll('.stack-frost').forEach(el => el.classList.remove('stack-frost'));
    };
  }, [mode, path]);
  return null;
}
