// --- State ---
let activeFilter = 'all';
let allImages = []; // for lightbox navigation
let lightboxIndex = 0;
let currentPostsPerGroup = 20;

// --- DOM refs ---
const feed = document.getElementById('feed');
const filterBar = document.getElementById('filter-bar');
const emptyState = document.getElementById('empty-state');
const themeToggle = document.getElementById('theme-toggle');
const statusDot = document.getElementById('status-indicator');
const lightbox = document.getElementById('lightbox');
const lightboxImg = lightbox.querySelector('.lightbox-img');
const scrapeControl = document.getElementById('scrape-control');
const scrapeInput = document.getElementById('scrape-limit');
const scrapeBtn = document.getElementById('scrape-apply');

// --- Theme ---
function initTheme() {
  const saved = localStorage.getItem('theme');
  if (saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
}

themeToggle.addEventListener('click', () => {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  if (isDark) {
    document.documentElement.removeAttribute('data-theme');
    localStorage.setItem('theme', 'light');
  } else {
    document.documentElement.setAttribute('data-theme', 'dark');
    localStorage.setItem('theme', 'dark');
  }
});

// --- Relative time ---
function timeAgo(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return dateStr;

  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return date.toLocaleDateString();
}

// --- Create post card ---
function createPostCard(post) {
  const card = document.createElement('div');
  card.className = 'post-card';
  card.dataset.groupId = post.group_id;

  // Header
  const header = document.createElement('div');
  header.className = 'post-header';
  const hasRealTime = !!post.timestamp;
  const timeLabel = hasRealTime
    ? timeAgo(post.timestamp)
    : `Scraped ${timeAgo(post.scraped_at)}`;
  header.innerHTML = `
    <span class="post-group">${escapeHtml(post.group_name || post.group_id)}</span>
    <span class="post-time" data-time="${post.scraped_at}" data-scraped="${hasRealTime ? '' : '1'}">${timeLabel}</span>
  `;
  card.appendChild(header);

  // Content
  if (post.content) {
    const content = document.createElement('div');
    content.className = 'post-content';
    content.textContent = post.content;

    if (post.content.length > 300) {
      content.classList.add('truncated');
      card.appendChild(content);

      const showMore = document.createElement('button');
      showMore.className = 'show-more-btn';
      showMore.textContent = 'Show more';
      showMore.addEventListener('click', () => {
        content.classList.toggle('truncated');
        showMore.textContent = content.classList.contains('truncated') ? 'Show more' : 'Show less';
      });
      card.appendChild(showMore);
    } else {
      card.appendChild(content);
    }
  }

  // Images
  const images = post.images || [];
  if (images.length > 0) {
    const grid = document.createElement('div');
    const displayCount = Math.min(images.length, 4);
    grid.className = `post-images img-${Math.min(displayCount, 4)}`;

    for (let i = 0; i < displayCount; i++) {
      // Try local path first, fall back to original fbcdn URL
      const localPath = images[i].local_path;
      const originalUrl = images[i].original_url;

      const createImg = (src) => {
        const img = document.createElement('img');
        img.className = 'post-image';
        img.src = src;
        img.loading = 'lazy';
        img.alt = 'Post image';
        img.dataset.postId = post.post_id;
        img.dataset.imgIndex = String(i);
        // If local path fails, fall back to original URL
        if (src === localPath && originalUrl) {
          img.onerror = () => { img.onerror = null; img.src = originalUrl; };
        }
        return img;
      };

      if (i === 3 && images.length > 4) {
        const wrapper = document.createElement('div');
        wrapper.className = 'image-more-overlay';
        wrapper.dataset.remaining = `+${images.length - 3}`;
        wrapper.appendChild(createImg(localPath || originalUrl));
        grid.appendChild(wrapper);
      } else {
        grid.appendChild(createImg(localPath || originalUrl));
      }
    }

    card.appendChild(grid);
  }

  // Footer
  const footer = document.createElement('div');
  footer.className = 'post-footer';
  footer.innerHTML = `<a href="${escapeHtml(post.permalink)}" target="_blank" rel="noopener" class="view-fb-btn">View on FB</a>`;
  card.appendChild(footer);

  // Apply filter visibility
  if (activeFilter !== 'all' && post.group_id !== activeFilter) {
    card.style.display = 'none';
  }

  return card;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// --- Update pill counts based on visible feed ---
function updatePillCounts() {
  const counts = {};
  feed.querySelectorAll('.post-card').forEach(card => {
    const gid = card.dataset.groupId;
    counts[gid] = (counts[gid] || 0) + 1;
  });

  filterBar.querySelectorAll('.filter-pill').forEach(pill => {
    const gid = pill.dataset.group;
    if (gid === 'all') {
      const total = Object.values(counts).reduce((a, b) => a + b, 0);
      pill.textContent = `All (${total})`;
    } else if (counts[gid] !== undefined) {
      const name = pill.dataset.name || gid;
      pill.textContent = `${name} (${counts[gid]})`;
    }
  });
}

// --- Load initial posts ---
async function loadPosts() {
  try {
    const res = await fetch('/api/posts?limit=100');
    const posts = await res.json();

    feed.innerHTML = '';
    if (posts.length === 0) {
      emptyState.classList.remove('hidden');
    } else {
      emptyState.classList.add('hidden');
      posts.forEach(post => feed.appendChild(createPostCard(post)));
    }
    updatePillCounts();
  } catch (err) {
    console.error('Failed to load posts:', err);
  }
}

// --- Load groups for filter pills ---
async function loadGroups() {
  try {
    const res = await fetch('/api/groups');
    const groups = await res.json();

    groups.forEach(group => {
      const pill = document.createElement('button');
      pill.className = 'filter-pill';
      pill.dataset.group = group.group_id;
      pill.dataset.name = group.group_name;
      pill.textContent = group.group_name;
      filterBar.appendChild(pill);
    });
  } catch (err) {
    console.error('Failed to load groups:', err);
  }
}

// --- Load scrape config ---
async function loadConfig() {
  try {
    const res = await fetch('/api/status');
    const status = await res.json();
    if (status.postsPerGroup) {
      currentPostsPerGroup = status.postsPerGroup;
      scrapeInput.value = currentPostsPerGroup;
    }
  } catch (err) {
    console.error('Failed to load config:', err);
  }
}

// --- Apply scrape limit ---
scrapeBtn.addEventListener('click', async () => {
  const val = parseInt(scrapeInput.value, 10);
  if (isNaN(val) || val < 5 || val > 100) {
    scrapeInput.classList.add('error');
    setTimeout(() => scrapeInput.classList.remove('error'), 1000);
    return;
  }
  try {
    const res = await fetch('/api/config', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ postsPerGroup: val }),
    });
    const data = await res.json();
    if (data.postsPerGroup) {
      currentPostsPerGroup = data.postsPerGroup;
      scrapeBtn.textContent = 'Applied!';
      setTimeout(() => { scrapeBtn.textContent = 'Apply'; }, 1500);
    }
  } catch (err) {
    console.error('Failed to update config:', err);
  }
});

// --- Filter pills ---
filterBar.addEventListener('click', (e) => {
  const pill = e.target.closest('.filter-pill');
  if (!pill) return;

  filterBar.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
  pill.classList.add('active');
  activeFilter = pill.dataset.group;

  feed.querySelectorAll('.post-card').forEach(card => {
    if (activeFilter === 'all' || card.dataset.groupId === activeFilter) {
      card.style.display = '';
    } else {
      card.style.display = 'none';
    }
  });
});

// --- SSE for live updates ---
function connectSSE() {
  const eventSource = new EventSource('/api/stream');

  eventSource.onopen = () => {
    statusDot.className = 'status-dot online';
    statusDot.title = 'Connected';
  };

  eventSource.onmessage = (event) => {
    try {
      const post = JSON.parse(event.data);
      emptyState.classList.add('hidden');
      feed.prepend(createPostCard(post));
      updatePillCounts();

      // Keep feed manageable (max 100 cards in DOM)
      while (feed.children.length > 100) {
        feed.removeChild(feed.lastChild);
      }
    } catch (err) {
      console.error('Failed to parse SSE event:', err);
    }
  };

  eventSource.onerror = () => {
    statusDot.className = 'status-dot offline';
    statusDot.title = 'Disconnected (reconnecting...)';
  };
}

// --- Lightbox ---
feed.addEventListener('click', (e) => {
  const img = e.target.closest('.post-image');
  if (!img) return;

  const card = img.closest('.post-card');
  const postImages = card.querySelectorAll('.post-image');
  allImages = Array.from(postImages).map(i => i.src);
  lightboxIndex = parseInt(img.dataset.imgIndex) || 0;

  showLightbox();
});

function showLightbox() {
  lightboxImg.src = allImages[lightboxIndex];
  lightbox.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeLightbox() {
  lightbox.hidden = true;
  document.body.style.overflow = '';
}

lightbox.querySelector('.lightbox-close').addEventListener('click', closeLightbox);
lightbox.addEventListener('click', (e) => {
  if (e.target === lightbox) closeLightbox();
});

lightbox.querySelector('.lightbox-prev').addEventListener('click', (e) => {
  e.stopPropagation();
  lightboxIndex = (lightboxIndex - 1 + allImages.length) % allImages.length;
  lightboxImg.src = allImages[lightboxIndex];
});

lightbox.querySelector('.lightbox-next').addEventListener('click', (e) => {
  e.stopPropagation();
  lightboxIndex = (lightboxIndex + 1) % allImages.length;
  lightboxImg.src = allImages[lightboxIndex];
});

document.addEventListener('keydown', (e) => {
  if (lightbox.hidden) return;
  if (e.key === 'Escape') closeLightbox();
  if (e.key === 'ArrowLeft') {
    lightboxIndex = (lightboxIndex - 1 + allImages.length) % allImages.length;
    lightboxImg.src = allImages[lightboxIndex];
  }
  if (e.key === 'ArrowRight') {
    lightboxIndex = (lightboxIndex + 1) % allImages.length;
    lightboxImg.src = allImages[lightboxIndex];
  }
});

// --- Update relative timestamps every 60s ---
setInterval(() => {
  document.querySelectorAll('.post-time[data-time]').forEach(el => {
    const prefix = el.dataset.scraped === '1' ? 'Scraped ' : '';
    el.textContent = prefix + timeAgo(el.dataset.time);
  });
}, 60000);

// --- Init ---
initTheme();
loadConfig();
loadGroups();
loadPosts();
connectSSE();
