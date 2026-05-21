const express = require('express');
const router  = express.Router();
const bcrypt  = require('bcryptjs');
const jwt     = require('jsonwebtoken');
const db      = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'quizbil_secret';

// ─── POST /api/auth/register ───────────────────────────────
router.post('/register', async (req, res) => {
  const { username, email, password } = req.body;

  if (!username || !email || !password)
    return res.status(400).json({ error: 'Tüm alanlar gereklidir.' });

  if (password.length < 8)
    return res.status(400).json({ error: 'Şifre en az 8 karakter olmalıdır.' });

  try {
    // Check duplicate
    const [existing] = await db.execute(
      'SELECT id FROM users WHERE email = ? OR username = ?', [email, username]
    );
    if (existing.length > 0)
      return res.status(409).json({ error: 'Bu email veya kullanıcı adı zaten kullanılıyor.' });

    const hashed = await bcrypt.hash(password, 10);
    const [result] = await db.execute(
      'INSERT INTO users (username, email, password) VALUES (?, ?, ?)',
      [username, email, hashed]
    );

    const token = jwt.sign(
      { id: result.insertId, username, role: 'creator' },
      JWT_SECRET, { expiresIn: '7d' }
    );

    res.status(201).json({
      message: 'Kayıt başarılı!',
      token,
      user: { id: result.insertId, username, email, role: 'creator' }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Sunucu hatası.' });
  }
});

// ─── POST /api/auth/login ──────────────────────────────────
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password)
    return res.status(400).json({ error: 'Email ve şifre gereklidir.' });

  try {
    const [rows] = await db.execute(
      'SELECT * FROM users WHERE email = ? OR username = ?', [email, email]
    );
    if (rows.length === 0)
      return res.status(401).json({ error: 'Kullanıcı bulunamadı.' });

    const user = rows[0];
    const match = await bcrypt.compare(password, user.password);
    if (!match)
      return res.status(401).json({ error: 'Şifre yanlış.' });

    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role },
      JWT_SECRET, { expiresIn: '7d' }
    );

    res.json({
      message: 'Giriş başarılı!',
      token,
      user: { id: user.id, username: user.username, email: user.email, role: user.role }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Sunucu hatası.' });
  }
});

// ─── GET /api/auth/me ─────────────────────────────────────
router.get('/me', require('../middleware/auth'), async (req, res) => {
  try {
    const [rows] = await db.execute(
      'SELECT id, username, email, role, created_at FROM users WHERE id = ?',
      [req.user.id]
    );
    if (rows.length === 0)
      return res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
    res.json({ user: rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Sunucu hatası.' });
  }
});

// ─── PUT /api/auth/settings ─────────────────────────────────
router.put('/settings', require('../middleware/auth'), async (req, res) => {
  const { username, email, password } = req.body;
  const userId = req.user.id;

  try {
    // Check if email or username is taken by another user
    if (email || username) {
      const [existing] = await db.execute(
        'SELECT id FROM users WHERE (email = ? OR username = ?) AND id != ?',
        [email || '', username || '', userId]
      );
      if (existing.length > 0) {
        return res.status(409).json({ error: 'Bu email veya kullanıcı adı zaten kullanılıyor.' });
      }
    }

    let query = 'UPDATE users SET ';
    const params = [];

    if (username) { query += 'username = ?, '; params.push(username); }
    if (email) { query += 'email = ?, '; params.push(email); }
    
    if (password) {
      if (password.length < 8) return res.status(400).json({ error: 'Şifre en az 8 karakter olmalıdır.' });
      const hashed = await bcrypt.hash(password, 10);
      query += 'password = ?, ';
      params.push(hashed);
    }

    // Remove trailing comma and space
    query = query.slice(0, -2);
    query += ' WHERE id = ?';
    params.push(userId);

    if (params.length > 1) { // If there's something to update
      await db.execute(query, params);
    }

    res.json({ message: 'Ayarlar başarıyla güncellendi!' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Sunucu hatası.' });
  }
});

module.exports = router;
