import { chromium } from '@playwright/test';
const b = await chromium.launch();
const p = await b.newPage();
p.on('pageerror', e => console.log('PAGEERROR:', String(e).split('\n').slice(0,4).join('\n')));
p.on('console', m => { if (m.type()==='error') console.log('CONSOLE:', m.text().slice(0,400)); });
await p.goto((process.env.CINZA_URL || 'http://127.0.0.1:5188'), { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(9000);
await b.close();
