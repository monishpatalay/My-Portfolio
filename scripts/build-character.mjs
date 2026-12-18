// Builds public/models/character.glb from the Mixamo exports in "3d char/".
//
//   node scripts/build-character.mjs
//
// Runs three.js's own FBXLoader and GLTFExporter inside headless Chrome (via the
// Playwright dev dependency), so no converter needs installing. Re-run it after
// adding Mixamo clips to "3d char/animation/": any file whose name matches a
// CLIPS pattern below is picked up and named for the hero character.
import {chromium} from '@playwright/test';
import {readFile, readdir, writeFile, mkdir} from 'node:fs/promises';
import {extname, join} from 'node:path';

const ROOT = process.cwd();
const SOURCE = '3d char';
const OUT = join(ROOT, 'public/models/character.glb');
// Clip name used by components/hero → filename pattern in "3d char/animation/".
const CLIPS = {idle: /breathing idle|^idle/i, talk: /talking/i, wave: /wav(e|ing)/i, block: /block/i, punch: /punch/i, walk: /^walking/i, back: /walk back/i};

const files = await readdir(join(ROOT, SOURCE, 'animation'));
const clips = Object.entries(CLIPS).map(([name, pattern]) => [name, files.find(f => pattern.test(f) && extname(f).toLowerCase() === '.fbx')]).filter(([, file]) => file);
const missing = Object.keys(CLIPS).filter(name => !clips.some(([n]) => n === name));
console.log('clips:', clips.map(([n, f]) => `${n} ← ${f}`).join(', '));
if (missing.length) console.log('not found (optional):', missing.join(', '));
if (!clips.some(([n]) => n === 'idle')) throw new Error('An idle clip ("Breathing Idle.fbx") is required.');

const TYPES = {'.js': 'text/javascript', '.fbx': 'application/octet-stream', '.png': 'image/png', '.html': 'text/html'};
const browser = await chromium.launch({channel: 'chrome'});
try {
  const page = await browser.newPage();
  page.on('console', m => m.type() === 'error' && console.error('[browser]', m.text()));
  // Serve the project read-only to the page: three from node_modules, sources from "3d char".
  await page.route('http://build.local/**', async route => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname);
    if (path === '/') return route.fulfill({contentType: 'text/html', body: '<!doctype html><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>'});
    if (!path.startsWith('/node_modules/three/') && !path.startsWith(`/${SOURCE}/`)) return route.fulfill({status: 404});
    try { route.fulfill({body: await readFile(join(ROOT, path)), contentType: TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream'}); }
    catch { route.fulfill({status: 404}); }
  });
  await page.goto('http://build.local/');
  const base64 = await page.evaluate(async ({source, clips}) => {
    const THREE = await import('three');
    const {FBXLoader} = await import('three/addons/loaders/FBXLoader.js');
    const {GLTFExporter} = await import('three/addons/exporters/GLTFExporter.js');
    const {mergeVertices} = await import('three/addons/utils/BufferGeometryUtils.js');
    const url = file => `/${source}/${file}`.split('/').map(encodeURIComponent).join('/');
    const fbx = new FBXLoader();
    const rig = await fbx.loadAsync(url('Rig.fbx'));

    // Textures: colour downsized to 1024px and stored as JPEG; the rest kept small.
    const image = file => new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = reject; img.src = url(file); });
    const texture = async (file, size, mime, srgb) => {
      const img = await image(file); const canvas = document.createElement('canvas');
      canvas.width = canvas.height = Math.min(size, img.width); canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      const t = new THREE.CanvasTexture(canvas); t.userData.mimeType = mime; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
    };
    // Roughness (G) and metalness (B) share one image in glTF.
    const img = async file => { const i = await image(file); const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.drawImage(i, 0, 0, 512, 512); return g.getImageData(0, 0, 512, 512).data; };
    const [rough, metal] = await Promise.all([img('texture/roughness.PNG'), img('texture/metalic.PNG')]);
    const orm = document.createElement('canvas'); orm.width = orm.height = 512; const og = orm.getContext('2d'); const out = og.createImageData(512, 512);
    for (let i = 0; i < out.data.length; i += 4) { out.data[i] = 255; out.data[i + 1] = rough[i]; out.data[i + 2] = metal[i]; out.data[i + 3] = 255; }
    og.putImageData(out, 0, 0); const ormTex = new THREE.CanvasTexture(orm); ormTex.userData.mimeType = 'image/jpeg';
    const material = new THREE.MeshStandardMaterial({
      map: await texture('texture/base.png', 1024, 'image/jpeg', true),
      normalMap: await texture('texture/normal.png', 512, 'image/jpeg', false),
      roughnessMap: ormTex, metalnessMap: ormTex, roughness: 1, metalness: 1,
    });
    rig.traverse(o => { if (o.isMesh) o.material = material; });

    // FBXLoader emits three vertices per triangle (150K for this model). Weld them back to the
    // model's real vertex count, and store skin data as bytes: 42 bones fit a byte, and four
    // weights in 1/255 steps are well inside what skinning needs.
    rig.traverse(o => {
      if (!o.isSkinnedMesh) return;
      const g = mergeVertices(o.geometry, 1e-4);
      const w = g.attributes.skinWeight, j = g.attributes.skinIndex, wb = new Uint8Array(w.count * 4), jb = new Uint8Array(j.count * 4);
      for (let v = 0; v < w.count; v++) {
        let sum = 0, top = 0;
        for (let k = 0; k < 4; k++) { const q = Math.round(w.getComponent(v, k) * 255); wb[v * 4 + k] = q; sum += q; jb[v * 4 + k] = j.getComponent(v, k); if (q > wb[v * 4 + top]) top = k; }
        wb[v * 4 + top] += 255 - sum;// rounding remainder goes to the strongest bone so each vertex sums to 1
      }
      g.setAttribute('skinWeight', new THREE.BufferAttribute(wb, 4, true));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(jb, 4));
      o.geometry = g;
    });

    // Clips come from separate Mixamo files on the same skeleton. Keep rotations, plus the hips'
    // position (it carries jumps and the bounce); every other bone only ever rotates.
    rig.animations = [];
    for (const [name, file] of clips) {
      const src = await fbx.loadAsync(url(`animation/${file}`));
      const clip = src.animations[0]; clip.name = name;
      clip.tracks = clip.tracks.filter(t => t.name.endsWith('.quaternion') || t.name === 'mixamorigHips.position');
      clip.optimize(); rig.animations.push(clip);
    }
    const glb = await new GLTFExporter().parseAsync(rig, {binary: true, animations: rig.animations, onlyVisible: true});
    let s = ''; const bytes = new Uint8Array(glb); for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }, {source: SOURCE, clips});
  await mkdir(join(ROOT, 'public/models'), {recursive: true});
  const buffer = Buffer.from(base64, 'base64');
  await writeFile(OUT, buffer);
  console.log(`wrote public/models/character.glb (${(buffer.length / 1048576).toFixed(2)} MB)`);
} finally {
  await browser.close();
}
