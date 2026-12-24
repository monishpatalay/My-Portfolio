'use client';
import {useEffect} from 'react';
import {usePathname} from 'next/navigation';
import {ScrollTrigger} from 'gsap/ScrollTrigger';
import {useMotionMode} from '@/lib/motion/governor';

// Reading highlight: inside [data-highlight], prose and headings start dim and light up word by word, in
// reading order, as they rise past a line just below the middle of the screen, so the line being read is
// always lit. Scrolling back up dims them again.
//
// Words are Ranges painted through the CSS Custom Highlight API (::highlight, see PAINT), so the
// DOM React rendered is never split or rewritten. Browsers without the API simply show plain text.

const BLOCKS = 'h1,h2,h3,h4,p,li,dt,blockquote,figcaption';
// Not prose: links and controls, dates, tech and skill lists, labels and navigation stay as they are.
const SKIP = 'a,button,nav,time,small,code,pre,summary,.timeline-when,.tech-line,.case-meta,.toc,.stat,.next-project,.back-link,[data-no-highlight]';
// Fraction of the viewport height: words above this line are lit. StackPanels keeps a highlighted
// section moving until its bottom has passed this line, so it is never covered half-read.
export const LIT_AT = 0.62;
const SOFT_LINES = 1.5; // lines just below it that are half lit, so the edge isn't a hard cut

// Words not yet reached are dimmed, and the line or so at the edge is half lit. Mixed from each section's own
// --text, so it suits light and dark. Added from here because Next's CSS parser warns about ::highlight.
const PAINT = `::highlight(scroll-dim){color:color-mix(in srgb,var(--text) 22%,transparent)}
::highlight(scroll-near){color:color-mix(in srgb,var(--text) 58%,transparent)}`;

type Word = {range: Range; y: number};
type Block = {el: HTMLElement; words: Word[]; line: number; lit: number; near: number};

function wordsOf(el: HTMLElement): Range[] {
  const ranges: Range[] = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    // A nested block (a <p> inside an <li>) is its own block; skipped elements keep their own colour.
    if (!parent || parent.closest(BLOCKS) !== el || parent.closest(SKIP)) continue;
    for (const match of (node.textContent ?? '').matchAll(/\S+/g)) {
      const range = document.createRange();
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      ranges.push(range);
    }
  }
  return ranges;
}

export default function ScrollHighlight() {
  const {mode} = useMotionMode();
  const path = usePathname();
  useEffect(() => {
    if (mode === 'calm' || !('highlights' in CSS)) return;
    const dim = new Highlight(), near = new Highlight();
    CSS.highlights.set('scroll-dim', dim);
    CSS.highlights.set('scroll-near', near);
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(PAINT);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    let blocks: Block[] = [];
    let frame = 0;

    // Each word's height within its block, plus a fraction of a line for how far along the line it sits,
    // gives one number that grows in reading order. Sorted, the lit words are always a prefix.
    const measure = () => {
      for (const block of blocks) {
        const box = block.el.getBoundingClientRect();
        block.line = parseFloat(getComputedStyle(block.el).lineHeight) || 24;
        for (const word of block.words) {
          const r = word.range.getBoundingClientRect();
          word.y = r.top - box.top + ((r.left - box.left) / Math.max(1, box.width)) * block.line;
        }
        block.words.sort((a, b) => a.y - b.y);
        // Re-sorting reorders the words, so repaint this block from scratch.
        for (const word of block.words) { near.delete(word.range); dim.add(word.range); }
        block.lit = block.near = 0;
      }
      schedule();
    };

    const update = () => {
      frame = 0;
      const line = innerHeight * LIT_AT;
      for (const block of blocks) {
        const top = block.el.getBoundingClientRect().top;
        const soft = line + SOFT_LINES * block.line;
        let lit = 0, nearEnd = 0;
        for (const word of block.words) {
          const y = top + word.y;
          if (y < line) lit++;
          if (y < soft) nearEnd++; else break;
        }
        if (lit === block.lit && nearEnd === block.near) continue;
        const from = Math.min(lit, block.lit), to = Math.max(nearEnd, block.near);
        for (let i = from; i < to; i++) {
          const range = block.words[i].range;
          if (i < lit) { dim.delete(range); near.delete(range); }
          else if (i < nearEnd) { dim.delete(range); near.add(range); }
          else { near.delete(range); dim.add(range); }
        }
        block.lit = lit;
        block.near = nearEnd;
      }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };

    const resize = new ResizeObserver(() => measure());
    const scan = () => {
      resize.disconnect();
      dim.clear();
      near.clear();
      blocks = [];
      document.querySelectorAll<HTMLElement>('[data-highlight]').forEach(root => {
        resize.observe(root);
        root.querySelectorAll<HTMLElement>(BLOCKS).forEach(el => {
          if (el.closest(SKIP)) return;
          const words = wordsOf(el).map(range => ({range, y: 0}));
          if (words.length) blocks.push({el, words, line: 24, lit: 0, near: 0});
        });
      });
      measure();
    };

    scan();
    // Pins and late layout (fonts, images) change where text sits: rebuild on ScrollTrigger's refresh.
    ScrollTrigger.addEventListener('refresh', scan);
    addEventListener('scroll', schedule, {passive: true});
    addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      ScrollTrigger.removeEventListener('refresh', scan);
      removeEventListener('scroll', schedule);
      removeEventListener('resize', schedule);
      CSS.highlights.delete('scroll-dim');
      CSS.highlights.delete('scroll-near');
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(other => other !== sheet);
    };
  }, [mode, path]);
  return null;
}
