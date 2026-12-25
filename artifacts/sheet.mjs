// Lays pictures out on one sheet: node artifacts/sheet.mjs out.jpg columns width picture...
import { chromium } from '@playwright/test'; import fs from 'fs';
const [out, cols, w, ...f] = process.argv.slice(2); const b = await chromium.launch({ channel: 'chromium' }); const p = await b.newPage({ viewport: { width: cols * w, height: 400 } });
await p.setContent(`<body style="margin:0;background:#000;color:#ff0;font:13px monospace;display:grid;grid-template-columns:repeat(${cols},${w}px)">${f.map((x) => `<div style="position:relative"><img style="display:block;width:${w - 3}px" src="data:image/jpeg;base64,${fs.readFileSync(x).toString('base64')}"><b style="position:absolute;left:4px;top:2px">${x.split('/').slice(-2).join('/').replace(/\.\w+$/, '')}</b></div>`).join('')}`);
await p.screenshot({ path: out, type: 'jpeg', quality: 84, fullPage: true }); await b.close();
