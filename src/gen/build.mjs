import { writeFileSync, mkdirSync } from 'node:fs';
import * as si from 'simple-icons';
mkdirSync('src/generated', { recursive: true });
const icons = {
  deepseek: si.siDeepseek,
  claude: si.siClaude,
  gemini: si.siGooglegemini,
  qwen: si.siQwen,
  x: si.siX,
  anthropic: si.siAnthropic,
  google: si.siGoogle,
};
const out = Object.fromEntries(Object.entries(icons).map(([k, v]) => [k, { path: v.path, hex: v.hex, title: v.title }]));
writeFileSync('src/generated/icons.json', JSON.stringify(out, null, 2));
console.log('wrote icons.json', Object.keys(out).length, 'icons');
