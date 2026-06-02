const path = require('path');
const fs = require('fs');

const DATA_DIR = path.resolve(__dirname, 'data');
const DB_PATH = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(DATA_DIR, 'blog.json');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const DEFAULT_STATE = {
  users: [], // { id, username, email, passwordHash, createdAt }
  posts: [], // { id, userId, title, content, createdAt, updatedAt }
  comments: [], // { id, postId, userId, content, createdAt }
  counters: { user: 0, post: 0, comment: 0 },
};

function load() {
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      users: parsed.users || [],
      posts: parsed.posts || [],
      comments: parsed.comments || [],
      counters: parsed.counters || { user: 0, post: 0, comment: 0 },
    };
  } catch (_err) {
    return JSON.parse(JSON.stringify(DEFAULT_STATE));
  }
}

let state = load();
let writeTimer = null;
function persist() {
  clearTimeout(writeTimer);
  writeTimer = setTimeout(() => {
    try {
      fs.writeFileSync(DB_PATH, JSON.stringify(state, null, 2), 'utf8');
    } catch (err) {
      console.error('failed to persist db:', err.message);
    }
  }, 30);
}

function nextId(kind) {
  state.counters[kind] = (state.counters[kind] || 0) + 1;
  return state.counters[kind];
}

function nowISO() {
  return new Date().toISOString();
}

// ----- users -----
function insertUser({ username, email, passwordHash }) {
  const user = {
    id: nextId('user'),
    username,
    email,
    passwordHash,
    createdAt: nowISO(),
  };
  state.users.push(user);
  persist();
  return user;
}
function findUserById(id) {
  return state.users.find((u) => u.id === id) || null;
}
function findUserByIdentifier(identifier) {
  const id = String(identifier || '').toLowerCase();
  return (
    state.users.find(
      (u) => u.username.toLowerCase() === id || u.email.toLowerCase() === id
    ) || null
  );
}
function publicUser(user) {
  if (!user) return null;
  return { id: user.id, username: user.username, email: user.email, createdAt: user.createdAt };
}

// ----- posts -----
function insertPost({ userId, title, content }) {
  const ts = nowISO();
  const post = {
    id: nextId('post'),
    userId,
    title,
    content,
    createdAt: ts,
    updatedAt: ts,
  };
  state.posts.push(post);
  persist();
  return post;
}
function getPost(id) {
  return state.posts.find((p) => p.id === id) || null;
}
function listPosts() {
  return [...state.posts].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
function updatePost(id, { title, content }) {
  const post = getPost(id);
  if (!post) return null;
  post.title = title;
  post.content = content;
  post.updatedAt = nowISO();
  persist();
  return post;
}
function deletePost(id) {
  const idx = state.posts.findIndex((p) => p.id === id);
  if (idx === -1) return false;
  state.posts.splice(idx, 1);
  // cascade delete comments
  state.comments = state.comments.filter((c) => c.postId !== id);
  persist();
  return true;
}
function commentCountForPost(postId) {
  return state.comments.reduce((n, c) => (c.postId === postId ? n + 1 : n), 0);
}
function decoratePost(post, viewerId) {
  const author = findUserById(post.userId);
  return {
    id: post.id,
    title: post.title,
    content: post.content,
    author: { id: post.userId, username: author ? author.username : 'unknown' },
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
    commentCount: commentCountForPost(post.id),
    isOwner: viewerId != null && post.userId === viewerId,
  };
}

// ----- comments -----
function listComments(postId) {
  return state.comments
    .filter((c) => c.postId === postId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
function insertComment({ postId, userId, content }) {
  const comment = {
    id: nextId('comment'),
    postId,
    userId,
    content,
    createdAt: nowISO(),
  };
  state.comments.push(comment);
  persist();
  return comment;
}
function getComment(id) {
  return state.comments.find((c) => c.id === id) || null;
}
function updateComment(id, content) {
  const c = getComment(id);
  if (!c) return null;
  c.content = content;
  persist();
  return c;
}
function deleteComment(id) {
  const idx = state.comments.findIndex((c) => c.id === id);
  if (idx === -1) return false;
  state.comments.splice(idx, 1);
  persist();
  return true;
}
function decorateComment(comment, viewerId) {
  const author = findUserById(comment.userId);
  return {
    id: comment.id,
    postId: comment.postId,
    content: comment.content,
    author: { id: comment.userId, username: author ? author.username : 'unknown' },
    createdAt: comment.createdAt,
    isOwner: viewerId != null && comment.userId === viewerId,
  };
}

// ----- Seed demo data if empty -----
function seedDemoData() {
  // Only seed if no users exist
  if (state.users.length === 0) {
    // Create a demo user
    const demoUser = insertUser({
      username: 'demo',
      email: 'demo@example.com',
      passwordHash: require('bcryptjs').hashSync('demopassword', 10)
    });

    // Create 10 demo posts
    for (let i = 1; i <= 10; i++) {
      const post = insertPost({
        userId: demoUser.id,
        title: `Demo Post ${i}`,
        content: `This is the content of demo post number ${i}. Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.`
      });

      // Add a few comments to each post
      for (let j = 1; j <= 3; j++) {
        insertComment({
          postId: post.id,
          userId: demoUser.id,
          content: `This is comment ${j} on post ${i}. Great post!`
        });
      }
    }

    console.log('Demo data seeded: 1 user, 10 posts, 30 comments');
  }
}

// Seed data on load
seedDemoData();

module.exports = {
  insertUser,
  findUserById,
  findUserByIdentifier,
  publicUser,
  insertPost,
  getPost,
  listPosts,
  updatePost,
  deletePost,
  decoratePost,
  listComments,
  insertComment,
  getComment,
  updateComment,
  deleteComment,
  decorateComment,
};
