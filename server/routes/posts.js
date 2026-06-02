const express = require('express');
const db = require('../db');
const { authenticate, optionalAuth } = require('../middleware/auth');

const router = express.Router();

function sanitize(input) {
  if (typeof input !== 'string') return null;
  return input.trim();
}

router.get('/', optionalAuth, (req, res) => {
  const viewerId = req.user ? req.user.id : null;
  const posts = db.listPosts().map((p) => db.decoratePost(p, viewerId));
  res.json({ posts });
});

router.get('/:id', optionalAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'invalid post id' });
  const post = db.getPost(id);
  if (!post) return res.status(404).json({ error: 'post not found' });
  res.json({ post: db.decoratePost(post, req.user ? req.user.id : null) });
});

router.post('/', authenticate, (req, res) => {
  const title = sanitize(req.body && req.body.title);
  const content = sanitize(req.body && req.body.content);
  if (!title || !content) return res.status(400).json({ error: 'title and content are required' });
  if (title.length > 200) return res.status(400).json({ error: 'title too long (max 200)' });
  if (content.length > 20000) return res.status(400).json({ error: 'content too long (max 20000)' });

  const post = db.insertPost({ userId: req.user.id, title, content });
  res.status(201).json({ post: db.decoratePost(post, req.user.id) });
});

router.put('/:id', authenticate, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'invalid post id' });
  const existing = db.getPost(id);
  if (!existing) return res.status(404).json({ error: 'post not found' });
  if (existing.userId !== req.user.id) return res.status(403).json({ error: 'not your post' });

  const title = sanitize(req.body && req.body.title);
  const content = sanitize(req.body && req.body.content);
  if (!title || !content) return res.status(400).json({ error: 'title and content are required' });

  const post = db.updatePost(id, { title, content });
  res.json({ post: db.decoratePost(post, req.user.id) });
});

router.delete('/:id', authenticate, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'invalid post id' });
  const existing = db.getPost(id);
  if (!existing) return res.status(404).json({ error: 'post not found' });
  if (existing.userId !== req.user.id) return res.status(403).json({ error: 'not your post' });

  db.deletePost(id);
  res.json({ ok: true });
});

module.exports = router;
