const filters = document.querySelector('#post-filters');
if (filters) {
  const search = document.querySelector('#post-search');
  const topic = document.querySelector('#post-topic');
  const status = document.querySelector('#post-status');
  const cards = [...document.querySelectorAll('[data-post]')];
  const normalize = (text) => text.normalize('NFKC').toLowerCase();

  function filterPosts() {
    const words = normalize(search.value.trim()).split(/\s+/);
    let count = 0;
    for (const card of cards) {
      const text = normalize(card.dataset.search);
      card.hidden = (topic.value !== '' && card.dataset.topic !== topic.value) ||
        !words.every((word) => text.includes(word));
      if (!card.hidden) count += 1;
    }
    status.textContent = count ? `게시글 ${count}개` :
      cards.length ? '조건에 맞는 게시글이 없습니다.' : '아직 게시글이 없습니다.';
  }

  filters.hidden = false;
  filters.addEventListener('input', filterPosts);
  filterPosts();
}

const video = document.querySelector('[data-video-id]');
if (video) {
  video.hidden = false;
  video.addEventListener('click', () => {
    const frame = document.createElement('iframe');
    frame.src = 'https://www.youtube-nocookie.com/embed/' + video.dataset.videoId;
    frame.title = '유튜브 영상';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.allowFullscreen = true;
    video.replaceWith(frame);
    frame.focus();
  });
}
