'use client';
// First-visit loader: the bar fills, the mp logo fades in, then the page zooms through the "m".
// Ported from a Framer component; Framer's editor controls became the constants below.
import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {animate} from 'motion/react';
import {ScrollTrigger} from 'gsap/ScrollTrigger';
import {getLenis} from '@/lib/motion/loop';
import styles from './Preloader.module.css';

const LOGO = '/loader-logo.svg';
const TAGLINE = 'Monish Patalay';
// Seconds.
const LOAD = 7.9, LOGO_IN = 0.25, HOLD = 1.27, ZOOM = 0.88, FADE = 0.25;
const LOGO_START = LOAD + 0.25, HOLD_END = LOGO_START + LOGO_IN + HOLD, ZOOM_START = HOLD_END + 0.1, FADE_START = ZOOM_START + ZOOM;
// The count, as [seconds, value]: quick to 49, a short stall, slower to 96, a crawl to 99,
// then a second on 100 (the counter rounds, so it shows 100 from 99.5).
const COUNT = [[0, 0], [1.4, 49], [1.9, 49], [4.9, 96], [6.9, 99.5], [LOAD, 100]];
// Browsers keep previews silent until the visitor has clicked, tapped or pressed a key, so once the count
// is at 100 the loader asks for that. It carries on by itself if nothing comes.
const ASK_AT = 6.9, ASK_MS = 4000;
const LOGO_TIMEOUT_MS = 4000; // start without the logo rather than wait on it forever

type Ease = (t: number) => number;
const quadOut: Ease = t => 1 - (1 - t) ** 2;
const cubicOut: Ease = t => 1 - (1 - t) ** 3;
const inOut = (power: number): Ease => t => t < 0.5 ? 2 ** (power - 1) * t ** power : 1 - (-2 * t + 2) ** power / 2;
const quadInOut = inOut(2), quartInOut = inOut(4), quintInOut = inOut(5);

function countAt(t: number) {
  const next = COUNT.findIndex(([time]) => time > t);
  if (next < 1) return next ? 100 : 0;
  const [t0, v0] = COUNT[next - 1], [t1, v1] = COUNT[next];
  return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
}

const FALLBACK = {x: 0.25, y: 0.75, r: 0, aspect: 1};

// The middle of the widest solid part of the logo's lower-left quarter, as fractions of its size: the
// point the zoom goes through, so the screen fills with one colour. r is its radius over the longer side.
function focusOf(img: HTMLImageElement) {
  try {
    const aspect = img.naturalWidth / img.naturalHeight;
    if (!Number.isFinite(aspect) || !aspect) return FALLBACK;
    const canvas = document.createElement('canvas');
    const w = (canvas.width = Math.max(1, Math.round(256 * Math.min(1, aspect))));
    const h = (canvas.height = Math.max(1, Math.round(256 * Math.min(1, 1 / aspect))));
    const ctx = canvas.getContext('2d');
    if (!ctx) return FALLBACK;
    ctx.drawImage(img, 0, 0, w, h);
    const pixels = ctx.getImageData(0, 0, w, h).data;
    // Horizontal distance to the nearest non-solid pixel in each row.
    const dist = new Uint16Array(w * h);
    for (let y = 0; y < h; y++) {
      let d = 0;
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        dist[i] = d = pixels[4 * i + 3] >= 250 ? d + 1 : 0;
      }
      d = 0;
      for (let x = w - 1; x >= 0; x--) {
        const i = y * w + x;
        d = dist[i] ? d + 1 : 0;
        dist[i] = Math.min(dist[i], d);
      }
    }
    let best = 0, bx = 0, by = 0;
    for (let y = Math.ceil(h / 2); y < h; y++) {
      for (let x = 0; x < Math.floor(w / 2); x++) {
        let sq = Math.min(dist[y * w + x], h - y, y + 1) ** 2;
        for (let k = 1; k * k < sq && sq > best; k++) {
          if (y >= k) sq = Math.min(sq, k * k + dist[(y - k) * w + x] ** 2);
          if (y + k < h) sq = Math.min(sq, k * k + dist[(y + k) * w + x] ** 2);
        }
        if (sq > best) { best = sq; bx = x; by = y; }
      }
    }
    if (!best) return FALLBACK;
    return {x: (bx + 0.5) / w, y: (by + 0.5) / h, r: (Math.sqrt(best) - 0.5) / 256, aspect};
  } catch {
    return FALLBACK;
  }
}

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

// Tells the hero character, which holds its greeting until it can be seen (HeroCharacter).
function announceDone() {
  document.documentElement.dataset.intro = 'seen';
  dispatchEvent(new Event('intro-done'));
}

export default function Preloader() {
  const root = useRef<HTMLDivElement>(null), image = useRef<HTMLImageElement>(null), caption = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null), fill = useRef<HTMLDivElement>(null), counter = useRef<HTMLDivElement>(null), prompt = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState(false);

  useIsomorphicLayoutEffect(() => {
    if (done) return;
    const screen = root.current!, img = image.current!, label = caption.current!, bar = track.current!, inner = fill.current!;
    const digits = Array.from(counter.current!.querySelectorAll('span'));
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    // "seen" is set before first paint by the script in app/layout.tsx.
    if (media.matches || document.documentElement.dataset.intro === 'seen') {
      announceDone();
      setDone(true);
      return;
    }
    const locked = [document.documentElement, document.body];
    locked.forEach(el => el.style.setProperty('overflow', 'hidden', 'important'));

    let stopped = false, started = false;
    let playback: ReturnType<typeof animate> | undefined;
    // 'asking' from 100 until the visitor responds or the wait runs out.
    let gate: 'counting' | 'asking' | 'open' = 'counting', wait = 0;
    let focus = FALLBACK, zoom = 0, w = 0, h = 0, fx = 0, fy = 0, finalScale = 100;

    // Scale and turn the logo about its focus while that point travels to the centre.
    const transform = (e: number) => {
      zoom = e;
      const s = 1 + (finalScale - 1) * e, th = (Math.PI / 4) * e;
      const a = s * Math.cos(th), b = s * Math.sin(th);
      const tx = e * (w / 2 - fx) + fx - a * fx + b * fy, ty = e * (h / 2 - fy) + fy - b * fx - a * fy;
      img.style.transform = `matrix(${[a, b, -b, a, tx, ty].join(',')})`;
    };
    const measure = () => {
      const rect = img.parentElement!.getBoundingClientRect();
      w = rect.width;
      h = rect.height;
      const rw = Math.min(w, h * focus.aspect), rh = rw / focus.aspect;
      fx = (w - rw) / 2 + focus.x * rw;
      fy = (h - rh) / 2 + focus.y * rh;
      const radius = focus.r * Math.max(rw, rh);
      finalScale = radius ? Math.max(100, (Math.hypot(innerWidth, innerHeight) / 2 / radius) * 1.15) : 100;
      transform(zoom);
    };
    const frame = (t: number) => {
      const phase = (start: number, length: number, ease: Ease) => ease(Math.max(0, Math.min(1, (t - start) / length)));
      const progress = countAt(t);
      inner.style.transform = `scaleX(${progress / 100})`;
      bar.style.opacity = String(1 - phase(LOAD, 0.25, quadOut));
      const value = String(Math.round(progress)).padStart(3, '0');
      digits.forEach((digit, i) => {
        if (digit.textContent !== value[i]) digit.textContent = value[i];
        const exit = phase(LOAD + 0.05 * i, 0.45, quintInOut);
        digit.style.transform = `translateY(${-120 * exit}px)`;
        digit.style.opacity = String(1 - exit);
      });
      img.style.opacity = String(phase(LOGO_START, LOGO_IN, cubicOut));
      label.style.opacity = String(phase(LOGO_START, LOGO_IN, quadOut) * (1 - phase(HOLD_END, 0.1, quadOut)));
      transform(phase(ZOOM_START, ZOOM, quartInOut));
      screen.style.opacity = String(1 - phase(FADE_START, FADE, quadInOut));
    };

    const enter = () => {
      if (gate !== 'asking' || !playback) return;
      gate = 'open';
      clearTimeout(wait);
      prompt.current?.removeAttribute('data-show');
      if (playback.time < LOAD) playback.time = LOAD;
      playback.play();
    };
    const onKey = (event: KeyboardEvent) => {
      if (gate !== 'asking' || event.key === 'Escape' || event.key === 'Tab' || event.metaKey || event.ctrlKey || event.altKey) return;
      event.preventDefault(); // nothing behind the loader should react to it
      enter();
    };
    const update = (t: number) => {
      if (gate === 'counting' && t >= ASK_AT) {
        // Already clicked while it counted: sound is allowed, so there is nothing to ask for.
        gate = navigator.userActivation?.hasBeenActive ? 'open' : 'asking';
        if (gate === 'asking') {
          prompt.current?.setAttribute('data-show', '');
          wait = window.setTimeout(enter, ASK_MS);
        }
      }
      if (gate === 'asking' && t >= LOAD) {
        playback?.pause();
        frame(LOAD);
        return;
      }
      frame(t);
    };

    const cleanup = () => {
      if (stopped) return;
      stopped = true;
      clearTimeout(timer);
      clearTimeout(wait);
      playback?.stop();
      removeEventListener('click', enter);
      removeEventListener('keydown', onKey, true);
      removeEventListener('resize', measure);
      media.removeEventListener('change', reduce);
      img.removeEventListener('load', loaded);
      locked.forEach(el => el.style.removeProperty('overflow'));
    };
    const finish = () => {
      if (stopped) return;
      cleanup();
      setDone(true);
      announceDone();
      // Both measured the page while it was locked; measure again now that it can scroll.
      requestAnimationFrame(() => { getLenis()?.resize(); ScrollTrigger.refresh(); });
    };
    const reduce = () => { if (media.matches) finish(); };
    const start = () => {
      if (started || stopped) return;
      started = true;
      clearTimeout(timer);
      measure();
      const total = FADE_START + FADE;
      playback = animate(0, total, {type: 'tween', duration: total, ease: 'linear', onUpdate: update, onComplete: finish});
    };
    const loaded = () => {
      if (stopped) return;
      focus = focusOf(img);
      if (started) measure(); else start();
    };

    const timer = window.setTimeout(start, LOGO_TIMEOUT_MS);
    addEventListener('click', enter);
    addEventListener('keydown', onKey, true);
    addEventListener('resize', measure);
    media.addEventListener('change', reduce);
    img.addEventListener('load', loaded);
    if (img.complete && img.naturalWidth) loaded();
    return cleanup;
  }, [done]);

  if (done) return null;
  // data-lenis-prevent: Lenis would otherwise scroll the page behind the loader.
  return <div ref={root} className={styles.screen} data-preloader data-lenis-prevent aria-hidden="true">
    <div ref={track} className={styles.track}><div ref={fill} className={styles.fill}/></div>
    <div ref={prompt} className={styles.prompt}><span className={styles.click}>Click to enter</span><span className={styles.tap}>Tap to enter</span></div>
    <div ref={counter} className={styles.counter}>{[0, 1, 2].map(i => <div key={i}><span>0</span></div>)}</div>
    <div className={styles.logo}>
      {/* A plain img: its pixels are read to find the zoom point. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={image} src={LOGO} alt="" width={80} height={80}/>
      <div ref={caption} className={styles.caption}>{TAGLINE}</div>
    </div>
  </div>;
}
