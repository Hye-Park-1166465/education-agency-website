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
  instagram: { label: '인스타그램', hosts: ['instagram.com', 'www.instagram.com'] },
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
const postUrl = (post) => `/posts/${post.id}/`;
const postMeta = (post) => [category(post), date(post)].filter(Boolean).join(' · ');
const channelLinks = Object.entries(channels).map(([service, { label }]) =>
  channelLink(service, home[service], label)).join('');
const analytics = '<script src="/assets/analytics.js" defer></script>';
const boardStyles = '<link rel="stylesheet" href="/assets/board.css">';
const boardScript = '<script src="/assets/board.js" defer></script>';

function boardPage(title, description, body) {
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)} | 조이앤케어링</title><meta name="description" content="${escape(description)}">
${styles}${boardStyles}${boardScript}${analytics}</head>
<body><div class="wrap"><header><a class="logo" href="/"><b>조이앤케어링</b></a>
<nav aria-label="주 메뉴"><a class="board-nav" href="/posts/">조이 스토리</a></nav></header></div>
<main class="board">${body}</main></body></html>`;
}

function youtubeVideoId(post) {
  if (post.source !== 'youtube' || !post.sourceUrl) return '';
  try {
    const url = new URL(post.sourceUrl);
    if (url.protocol !== 'https:' || !channels.youtube.hosts.includes(url.hostname) ||
        url.username || url.password || url.port) return '';
    const parts = url.pathname.split('/').filter(Boolean);
    const id = url.hostname === 'youtu.be' ? parts[0] :
      url.pathname === '/watch' ? url.searchParams.get('v') :
        ['shorts', 'live', 'embed'].includes(parts[0]) ? parts[1] : '';
    return /^[a-zA-Z0-9_-]{11}$/.test(id ?? '') ? id : '';
  } catch {
    return '';
  }
}

const storyIntro = '어떤 환경에서 배우고, 어떻게 살아가고 싶은지. 조이 스토리는 유학을 준비하는 사람들의 경험과 선택을 통해 그 질문을 함께 살펴봅니다.';
const homepage = template
  .replace('</head>', analytics + '</head>')
  .replace('<!-- cms:board-styles -->', boardStyles)
  .replace('<!-- cms:story-hero -->', '<a class="hero-link story-hero-link" href="/posts/">조이 스토리 읽기 ↗</a>')
  .replace('<!-- cms:board-nav -->', '<a class="board-nav" href="/posts/">조이 스토리</a>')
  .replace(/<!-- cms:hero -->.*?<!-- \/cms:hero -->/, () =>
    `<img src="${imagePath(home.heroImage) || '/new-zealand.jpg'}" alt="${escape(home.heroAlt)}" fetchpriority="high">`)
  .replace(/<!-- cms:hero-text -->.*?<!-- \/cms:hero-text -->/, () =>
    `<div class="eyebrow">${escape(home.eyebrow)}</div><h1>${escape(home.title)}<br><em>${escape(home.emphasis)}</em></h1><p>${escape(home.descriptionFirst)}<br>${escape(home.descriptionSecond)}</p>`)
  .replace(/<a class="text-button" href="https:\/\/www\.youtube\.com\/@joykims4406".*?<\/a>/,
    () => youtube)
  .replace(/<a href="https:\/\/www\.youtube\.com\/@joykims4406".*?<\/a>/, () => footerYoutube)
  .replace('<!-- cms:channels -->', () => ['brunch', 'naver', 'instagram'].map((service) => {
    const link = channelLink(service, home[service], channels[service].label);
    return link ? `<p>${link}</p>` : '';
  }).join(''))
  .replace('<!-- cms:posts -->', () =>
    `<section class="wrap section story-home" id="news" aria-labelledby="story-title">
      <div class="story-home-intro"><h2 id="story-title">조이 스토리</h2>
        <p>${storyIntro}</p><a class="button" href="/posts/">조이 스토리 전체 보기 ↗</a></div>
      ${posts.length ? `<ul class="board-list">${posts.slice(0, 3).map((post) =>
        `<li><a href="${postUrl(post)}"><strong>${escape(post.title)}</strong><span class="board-meta">${postMeta(post)}</span></a></li>`).join('')}</ul>` : ''}
    </section>`);

const boardDescription = '조이앤케어링의 유학 이야기와 브런치 글, 유튜브 영상을 찾아보세요.';
const board = boardPage('조이 스토리', boardDescription, `<h1>조이 스토리</h1>
<div class="story-masthead"><p>${storyIntro}</p>
<div class="board-channels">${channelLinks}</div></div>
<section class="story-archive" aria-labelledby="story-archive-title"><h2 id="story-archive-title">글과 영상</h2>
<div class="board-filters" id="post-filters" hidden>
  <label for="post-search">게시글 검색<input id="post-search" type="search" placeholder="제목이나 본문 검색"></label>
  <label for="post-topic">주제<select id="post-topic"><option value="">모든 주제</option>
    ${[...categories].map(([id, title]) => `<option value="${escape(id)}">${escape(title)}</option>`).join('')}
  </select></label>
</div>
<p id="post-status" class="board-meta" role="status">${posts.length ? `게시글 ${posts.length}개` : '아직 게시글이 없습니다.'}</p>
<ul class="board-list">${posts.map((post) => `<li data-post data-topic="${categories.has(post.category) ? escape(post.category) : ''}"
   data-search="${escape([post.title, categories.get(post.category), post.body].join(' '))}">
   <a href="${postUrl(post)}"><strong>${escape(post.title)}</strong><span class="board-meta">${postMeta(post)}</span>
   <p>${escape(String(post.body ?? '').trim().slice(0, 140))}</p></a></li>`).join('')}</ul></section>`);

await rm('dist', { recursive: true, force: true });
await mkdir('dist/admin', { recursive: true });
await mkdir('dist/uploads', { recursive: true });
await mkdir('dist/posts', { recursive: true });
await cp('node_modules/decap-cms/dist', 'dist/admin/vendor', {
  recursive: true, filter: (file) => !file.endsWith('.map') && !/(^|\.)cms\.js(\.|$)/.test(file.split('/').at(-1)),
});
await Promise.all([
  writeFile('dist/index.html', homepage),
  writeFile('dist/posts/index.html', board),
  cp('assets', 'dist/assets', { recursive: true }),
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
  const videoId = youtubeVideoId(post);
  const description = String(post.body ?? '').trim().slice(0, 150) || boardDescription;
  await writeFile(`${folder}/index.html`, boardPage(post.title, description, `<article>
<a class="text-button" href="/posts/">← 전체 글 보기</a>
<h1>${escape(post.title)}</h1><p class="board-meta">${postMeta(post)}</p>
${photo ? `<img class="board-photo" src="${photo}" alt="${escape(post.imageAlt)}">` : ''}
<p class="board-body">${escape(post.body)}</p>
${videoId ? `<div class="board-video"><button class="button" data-video-id="${videoId}" hidden>유튜브 영상 재생</button></div>` : ''}
${source}</article>`));
}
