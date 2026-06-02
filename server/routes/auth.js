const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { authenticate, JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function signToken(user) {
  return jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
}

router.post('/register', (req, res) => {
  const { username, email, password } = req.body || {};

  if (!username || !email || !password) {
    return res.status(400).json({ error: 'username, email, and password are required' });
  }
  if (!USERNAME_RE.test(username)) {
    return res.status(400).json({ error: 'username must be 3-20 chars (letters, numbers, _)' });
  }
  if (!EMAIL_RE.test(email)) {
    return res.status(400).json({ error: 'invalid email format' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'password must be at least 6 characters' });
  }

  if (db.findUserByIdentifier(username) || db.findUserByIdentifier(email)) {
    return res.status(409).json({ error: 'username or email already in use' });
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const user = db.insertUser({ username, email, passwordHash });
  const token = signToken(user);
  return res.status(201).json({ user: db.publicUser(user), token });
});

router.post('/login', (req, res) => {
  const { identifier, password } = req.body || {};
  if (!identifier || !password) {
    return res.status(400).json({ error: 'identifier (username or email) and password are required' });
  }

  const user = db.findUserByIdentifier(identifier);
  if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
    return res.status(401).json({ error: 'invalid credentials' });
  }

  const token = signToken(user);
  return res.json({ user: db.publicUser(user), token });
});

router.get('/me', authenticate, (req, res) => {
  const user = db.findUserById(req.user.id);
  if (!user) return res.status(404).json({ error: 'user not found' });
  return res.json({ user: db.publicUser(user) });
});

module.exports = router;
