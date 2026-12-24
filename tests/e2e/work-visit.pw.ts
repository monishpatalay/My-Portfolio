import {test,expect,type Page} from '@playwright/test';
import {ready} from './helpers';

async function wheelToEnd(page: Page) {
  await page.mouse.move(720,500);
  await expect.poll(async()=>{
    await page.mouse.wheel(0,400);
    return page.evaluate(()=>document.documentElement.scrollHeight-innerHeight-scrollY);
  },{timeout:30_000,intervals:[60]}).toBeLessThan(3);
}

// The page height is measured while the next route is still rendering; a stale one froze the wheel.
test('the wheel reaches the end of each page after clicking through from the homepage',async({page})=>{
  await ready(page,'/');
  await page.locator('.nav-links a').filter({hasText:'Work'}).click();
  await expect(page).toHaveURL(/\/work$/);
  await expect(page.locator('.work-item').first()).toBeVisible();
  await wheelToEnd(page);
  await page.locator('.project-title a').last().click();
  await expect(page).toHaveURL(/\/work\/.+/);
  await expect(page.locator('.case-hero')).toBeAttached();
  await wheelToEnd(page);
});

for(const slug of ['lecture-copilot','airbnc'])test(`case study preview plays on hover: ${slug}`,async({page})=>{
  await ready(page,`/work/${slug}`);
  const hero=page.locator('.case-hero'),video=hero.locator('.project-preview-video');
  await hero.scrollIntoViewIfNeeded();
  await expect.poll(()=>video.evaluate(node=>(node as HTMLVideoElement).readyState??0)).toBeGreaterThanOrEqual(3);
  await hero.hover({position:{x:200,y:200}});
  await expect.poll(()=>video.evaluate(node=>!(node as HTMLVideoElement).paused&&(node as HTMLVideoElement).currentTime>0&&Number(getComputedStyle(node).opacity)>.9)).toBe(true);
  await page.mouse.move(0,0);
  await expect.poll(()=>video.evaluate(node=>(node as HTMLVideoElement).paused&&Number(getComputedStyle(node).opacity)<.1)).toBe(true);
});

// Airbnc's last section is short: scrolled too far, the "Next project" panel covers it.
for(const slug of ['lecture-copilot','airbnc'])test(`contents links bring their section into clear view: ${slug}`,async({page})=>{
  await ready(page,`/work/${slug}`);
  const links=page.locator('.toc a'),count=await links.count();
  for(let i=0;i<count;i++){
    await links.nth(i).scrollIntoViewIfNeeded();await page.waitForTimeout(300);
    await links.nth(i).click();
    const section=page.locator(`#section-${i}`);
    await expect(section).toBeFocused();
    const {top,uncovered}=await section.evaluate(node=>({top:node.getBoundingClientRect().top,uncovered:document.querySelector('.next-project')!.closest('[data-stack]')!.getBoundingClientRect().top-node.getBoundingClientRect().bottom}));
    expect(top,`section ${i} clears the header`).toBeGreaterThan(93);
    if(i<count-1)expect(top,`section ${i} is near the top`).toBeLessThan(130);
    expect(uncovered,`section ${i} is not covered`).toBeGreaterThanOrEqual(0);
  }
});

for(const path of ['/','/work'])test(`Back returns to where the reader left ${path}`,async({page})=>{
  await ready(page,path);await page.mouse.move(720,500);
  for(let i=0;i<8;i++){await page.mouse.wheel(0,400);await page.waitForTimeout(90);}
  await page.waitForTimeout(2500);
  const left=await page.evaluate(()=>scrollY);expect(left).toBeGreaterThan(500);
  await page.locator('.project-title a').first().evaluate(link=>(link as HTMLAnchorElement).click());
  await expect(page.locator('.case-hero')).toBeAttached();
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(0);
  await page.goBack();await expect(page).toHaveURL(new RegExp(`${path}$`));
  await page.waitForTimeout(1500);
  expect(Math.abs(await page.evaluate(()=>scrollY)-left)).toBeLessThan(5);
});
