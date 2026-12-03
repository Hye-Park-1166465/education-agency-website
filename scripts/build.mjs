import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';

const local = process.argv.includes('--local');
const branch = process.env.CF_PAGES_BRANCH || 'feature/cms-integration';
const origin = new URL(local ? 'http://localhost:8080' :
  process.env.CMS_ORIGIN || process.env.CF_PAGES_URL || 'https://cms-unconfigured.invalid');
if (origin.href !== origin.origin + '/' || origin.username || origin.password ||
    (origin.protocol !== 'https:' && !local)) {
  throw new Error('CMS_ORIGIN must be a canonical HTTPS site origin.');
}

const read = (file) => readFile(file, 'utf8');
const json = async (file) => JSON.parse(await read(file));
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => entities[char]);
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const imageTypes = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif']);
const channels = {
  brunch: { label: '브런치', hosts: ['brunch.co.kr'] },
  naver: { label: '네이버 블로그', hosts: ['blog.naver.com', 'm.blog.naver.com', 'naver.me'] },
  youtube: { label: '유튜브', hosts: ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'] },
};

async function entries(folder) {
  const files = (await readdir(folder)).filter((file) => file.endsWith('.json'));
  return Promise.all(files.map(async (file) => {
    const entry = await json(`${folder}/${file}`);
    const id = file.slice(0, -5);
    if (!slugPattern.test(id)) throw new Error(`Invalid content filename: ${folder}/${file}`);
    return { ...entry, id };
  }));
}

function channelLink(service, value, label, className = 'text-button') {
  if (!value || !Object.hasOwn(channels, service)) return '';
  const { hosts } = channels[service];
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && hosts.includes(url.hostname) && !url.port &&
        !url.username && !url.password) {
      return `<a class="${className}" href="${escape(url.href)}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`;
    }
  } catch {
    // Invalid external links are omitted from the public output.
  }
  console.warn(`Omitted invalid ${service} link. Use the platform's HTTPS URL.`);
  return '';
}

const uploaded = new Set();
for (const file of await readdir('uploads', { withFileTypes: true })) {
  if (!file.isFile() || file.name.startsWith('.') ||
      !imageTypes.has(extname(file.name).toLowerCase())) continue;
  if ((await stat(`uploads/${file.name}`)).size <= 25 * 1024 * 1024) uploaded.add(file.name);
  else console.warn(`Omitted image above Pages' 25 MiB limit: ${file.name}`);
}
function imagePath(value) {
  if (value === '/new-zealand.jpg' || value === 'new-zealand.jpg') return '/new-zealand.jpg';
  if (typeof value !== 'string' || !value.startsWith('/uploads/')) return '';
  const name = value.slice('/uploads/'.length);
  if (uploaded.has(name)) return `/uploads/${encodeURIComponent(name)}`;
  console.warn('Omitted missing or unsupported uploaded image.');
  return '';
}

const home = await json('content/homepage.json');
const categories = new Map((await entries('content/categories')).map(({ slug, title }) => [slug, title]));
const posts = (await entries('content/posts')).sort((a, b) =>
  String(b.date ?? '').localeCompare(String(a.date ?? '')) || a.id.localeCompare(b.id));
const category = (post) => escape(categories.get(post.category));
const date = (post) => escape(post.date);
const template = await read('index.html');
const styles = template.match(/<style>[\s\S]*?<\/style>/)[0];
const youtube = channelLink('youtube', home.youtube, '유튜브 채널 둘러보기');
const footerYoutube = channelLink('youtube', home.youtube, '유튜브 채널', '');
const homepage = template
  .replace(/<!-- cms:hero -->.*?<!-- \/cms:hero -->/, () =>
    `<img src="${imagePath(home.heroImage) || '/new-zealand.jpg'}" alt="${escape(home.heroAlt)}" fetchpriority="high">`)
  .replace(/<!-- cms:hero-text -->.*?<!-- \/cms:hero-text -->/, () =>
    `<div class="eyebrow">${escape(home.eyebrow)}</div><h1>${escape(home.title)}<br><em>${escape(home.emphasis)}</em></h1><p>${escape(home.descriptionFirst)}<br>${escape(home.descriptionSecond)}</p>`)
  .replace(/<a class="text-button" href="https:\/\/www\.youtube\.com\/@joykims4406".*?<\/a>/,
    () => youtube)
  .replace(/<a href="https:\/\/www\.youtube\.com\/@joykims4406".*?<\/a>/, () => footerYoutube)
  .replace('<!-- cms:channels -->', () => ['brunch', 'naver'].map((service) => {
    const link = channelLink(service, home[service], channels[service].label);
    return link ? `<p>${link}</p>` : '';
  }).join(''))
  .replace('<!-- cms:posts -->', () => posts.length ?
    `<section class="section" id="news"><div class="section-head"><h2>조이앤케어링 소식</h2></div>
      <ul class="steps">${posts.map((post) => `<li style="display:block"><h3><a class="text-button" href="/posts/${post.id}/">${escape(post.title)} ↗</a></h3><p>${[category(post), date(post)].filter(Boolean).join(' · ')}</p></li>`).join('')}</ul>
    </section>` : '');

await rm('dist', { recursive: true, force: true });
await mkdir('dist/admin', { recursive: true });
await mkdir('dist/uploads', { recursive: true });
await cp('node_modules/decap-cms/dist', 'dist/admin/vendor', {
  recursive: true, filter: (file) => !file.endsWith('.map') && !/(^|\.)cms\.js(\.|$)/.test(file.split('/').at(-1)),
});
await Promise.all([
  writeFile('dist/index.html', homepage),
  cp('new-zealand.jpg', 'dist/new-zealand.jpg'),
  cp('joy-logo-source.png', 'dist/joy-logo-source.png'),
  cp('admin/index.html', 'dist/admin/index.html'),
  cp('admin/_headers', 'dist/_headers'),
  cp('admin/_routes.json', 'dist/_routes.json'),
  ...[...uploaded].map((file) => cp(`uploads/${file}`, `dist/uploads/${file}`)),
]);
const config = (await read('admin/config.yml'))
  .replace('__CMS_BRANCH__', () => JSON.stringify(branch))
  .replaceAll('__CMS_ORIGIN__', () => JSON.stringify(origin.origin))
  .replace('__CMS_LOCAL__', local ? 'true' : 'false');
await writeFile('dist/admin/config.yml', config);

for (const post of posts) {
  const folder = `dist/posts/${post.id}`;
  await mkdir(folder, { recursive: true });
  const photo = imagePath(post.image);
  const source = Object.hasOwn(channels, post.source) ?
    channelLink(post.source, post.sourceUrl, `${channels[post.source].label}에서 보기`) : '';
  await writeFile(`${folder}/index.html`, `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(post.title)} | 조이앤케어링</title>${styles}</head>
<body><div class="wrap"><header><a class="logo" href="/"><b>조이앤케어링</b></a></header>
<main><article class="section"><a class="text-button" href="/#news">← 소식 목록</a>
<h1>${escape(post.title)}</h1><p class="sub">${[category(post), date(post)].filter(Boolean).join(' · ')}</p>
${photo ? `<img src="${photo}" alt="${escape(post.imageAlt)}" style="display:block;max-width:100%;height:auto">` : ''}
<p style="white-space:pre-wrap;line-height:1.95">${escape(post.body)}</p>
${source}</article></main></div></body></html>`);
}
