import {test,expect} from '@playwright/test';

test('the loader plays when a visit starts on the homepage, then hands over a page that scrolls',async({page})=>{
  await page.goto('/',{waitUntil:'domcontentloaded'});
  const loader=page.locator('[data-preloader]');
  await expect(loader).toBeVisible();
  await page.mouse.move(700,500);await page.mouse.wheel(0,800);await page.waitForTimeout(500);
  expect(await page.evaluate(()=>scrollY)).toBe(0);
  await expect(loader.getByText('Monish Patalay')).toHaveCSS('opacity','1',{timeout:17_000});
  await expect(loader).toHaveCount(0,{timeout:8000});
  await expect(page.getByText('Hi! 😊')).toBeVisible();
  await expect.poll(async()=>{await page.mouse.wheel(0,300);return page.evaluate(()=>scrollY);}).toBeGreaterThan(300);
  await page.reload();
  await expect(loader).toBeHidden();
});

test('no loader on a project link, on later navigation home, or with reduced motion',async({page,browser,baseURL})=>{
  await page.goto('/work/airbnc');
  await expect(page.locator('[data-preloader]')).toHaveCount(0);
  await page.locator('.wordmark').click();
  await expect(page.locator('#hero-title')).toBeVisible();
  await expect(page.locator('[data-preloader]')).toHaveCount(0);
  const context=await browser.newContext({reducedMotion:'reduce',baseURL});
  const calm=await context.newPage();await calm.goto('/',{waitUntil:'domcontentloaded'});
  await expect(calm.locator('[data-preloader]')).toBeHidden();
  await context.close();
});

// Playwright's own page scripts count as visitor activity, so report none until a real click.
const freshVisitor=()=>{let active=false;addEventListener('pointerdown',()=>{active=true;},true);Object.defineProperty(navigator,'userActivation',{value:{get hasBeenActive(){return active;}}});};

test('at 100 the loader asks for a click, which takes the visitor in',async({page})=>{
  await page.addInitScript(freshVisitor);
  await page.goto('/',{waitUntil:'domcontentloaded'});
  const loader=page.locator('[data-preloader]');
  await expect(loader.locator('[data-show]')).toHaveCSS('opacity','1',{timeout:12_000});
  await expect(loader.getByText('Click to enter')).toBeVisible();
  await page.mouse.click(700,450);
  await expect(loader).toHaveCount(0,{timeout:4500});
  await expect(page).toHaveURL(/\/$/);
});

test('the loader carries on by itself when nobody clicks',async({page})=>{
  await page.addInitScript(freshVisitor);
  await page.goto('/',{waitUntil:'domcontentloaded'});
  await expect(page.locator('[data-preloader] [data-show]')).toHaveCSS('opacity','1',{timeout:12_000});
  await expect(page.locator('[data-preloader]')).toHaveCount(0,{timeout:10_000});
});
