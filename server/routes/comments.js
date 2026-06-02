const express = require('express');
const db = require('../db');
const { authenticate, optionalAuth } = require('../middleware/auth');

const router = express.Router({ mergeParams: true });

function sanitize(input) {
  if (typeof input !== 'string') return null;
  return input.trim();
}

router.get('/', optionalAuth, (req, res) => {
  const postId = Number(req.params.postId);
  if (!Number.isInteger(postId)) return res.status(400).json({ error: 'invalid post id' });
  if (!db.getPost(postId)) return res.status(404).json({ error: 'post not found' });

  const viewerId = req.user ? req.user.id : null;
  const comments = db.listComments(postId).map((c) => db.decorateComment(c, viewerId));
  res.json({ comments });
});

router.post('/', authenticate, (req, res) => {
  const postId = Number(req.params.postId);
  if (!Number.isInteger(postId)) return res.status(400).json({ error: 'invalid post id' });
  if (!db.getPost(postId)) return res.status(404).json({ error: 'post not found' });

  const content = sanitize(req.body && req.body.content);
  if (!content) return res.status(400).json({ error: 'content is required' });
  if (content.length > 2000) return res.status(400).json({ error: 'content too long (max 2000)' });

  const comment = db.insertComment({ postId, userId: req.user.id, content });
  res.status(201).json({ comment: db.decorateComment(comment, req.user.id) });
});

router.put('/:commentId', authenticate, (req, res) => {
  const postId = Number(req.params.postId);
  const commentId = Number(req.params.commentId);
  if (!Number.isInteger(postId) || !Number.isInteger(commentId)) {
    return res.status(400).json({ error: 'invalid id' });
  }
  const existing = db.getComment(commentId);
  if (!existing || existing.postId !== postId) return res.status(404).json({ error: 'comment not found' });
  if (existing.userId !== req.user.id) return res.status(403).json({ error: 'not your comment' });

  const content = sanitize(req.body && req.body.content);
  if (!content) return res.status(400).json({ error: 'content is required' });

  const comment = db.updateComment(commentId, content);
  res.json({ comment: db.decorateComment(comment, req.user.id) });
});

router.delete('/:commentId', authenticate, (req, res) => {
  const postId = Number(req.params.postId);
  const commentId = Number(req.params.commentId);
  if (!Number.isInteger(postId) || !Number.isInteger(commentId)) {
    return res.status(400).json({ error: 'invalid id' });
  }
  const existing = db.getComment(commentId);
  if (!existing || existing.postId !== postId) return res.status(404).json({ error: 'comment not found' });
  if (existing.userId !== req.user.id) return res.status(403).json({ error: 'not your comment' });

  db.deleteComment(commentId);
  res.json({ ok: true });
});

module.exports = router;
