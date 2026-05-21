const express = require('express');
const router  = express.Router();
const db      = require('../db');
const authMid = require('../middleware/auth');

// ─── POST /api/game/session  — Oturum başlat ─────────────
router.post('/session', authMid, async (req, res) => {
  const { quiz_id } = req.body;
  if (!quiz_id) return res.status(400).json({ error: 'quiz_id gereklidir.' });

  try {
    const [quizRows] = await db.execute(
      'SELECT * FROM quizzes WHERE id = ? AND creator_id = ?',
      [quiz_id, req.user.id]
    );
    if (quizRows.length === 0)
      return res.status(404).json({ error: 'Quiz bulunamadı.' });

    // Close any previous active sessions for this quiz
    await db.execute(
      "UPDATE game_sessions SET status='finished', ended_at=NOW() WHERE quiz_id=? AND status IN ('waiting','active')",
      [quiz_id]
    );

    const [result] = await db.execute(
      'INSERT INTO game_sessions (quiz_id, host_id, status) VALUES (?, ?, ?)',
      [quiz_id, req.user.id, 'waiting']
    );

    // Update quiz status to active
    await db.execute("UPDATE quizzes SET status='active' WHERE id=?", [quiz_id]);

    res.status(201).json({
      message: 'Oturum başlatıldı!',
      sessionId: result.insertId,
      pin: quizRows[0].pin_code
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Sunucu hatası.' });
  }
});

// ─── GET /api/game/session/:id  — Oturum durumu ──────────
router.get('/session/:id', async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT gs.*, q.title, q.pin_code,
        (SELECT COUNT(*) FROM players WHERE session_id = gs.id) AS player_count
       FROM game_sessions gs
       JOIN quizzes q ON gs.quiz_id = q.id
       WHERE gs.id = ?`,
      [req.params.id]
    );
    if (rows.length === 0)
      return res.status(404).json({ error: 'Oturum bulunamadı.' });

    const session = rows[0];
    const [players] = await db.execute(
      'SELECT id, nickname, avatar, score, rank_pos FROM players WHERE session_id = ? ORDER BY score DESC',
      [session.id]
    );
    session.players = players;

    res.json({ session });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Sunucu hatası.' });
  }
});

// ─── GET /api/game/leaderboard/:sessionId ─────────────────
router.get('/leaderboard/:sessionId', async (req, res) => {
  try {
    const [rows] = await db.execute(
      'SELECT nickname, avatar, score, rank_pos FROM players WHERE session_id = ? ORDER BY score DESC LIMIT 10',
      [req.params.sessionId]
    );
    res.json({ leaderboard: rows });
  } catch (err) {
    res.status(500).json({ error: 'Sunucu hatası.' });
  }
});

// ─── POST /api/game/end/:sessionId ────────────────────────
router.post('/end/:sessionId', authMid, async (req, res) => {
  try {
    // Update ranks
    const [players] = await db.execute(
      'SELECT id FROM players WHERE session_id = ? ORDER BY score DESC',
      [req.params.sessionId]
    );
    for (let i = 0; i < players.length; i++) {
      await db.execute('UPDATE players SET rank_pos = ? WHERE id = ?', [i + 1, players[i].id]);
    }

    await db.execute(
      "UPDATE game_sessions SET status='finished', ended_at=NOW() WHERE id=?",
      [req.params.sessionId]
    );

    res.json({ message: 'Oturum sonlandırıldı!' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Sunucu hatası.' });
  }
});

// ─── GET /api/game/history  — Geçmiş Oturumlar ───────────
router.get('/history', authMid, async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT gs.id, gs.quiz_id, gs.status, gs.created_at, gs.ended_at, q.title,
        (SELECT COUNT(*) FROM players WHERE session_id = gs.id) AS player_count
       FROM game_sessions gs
       JOIN quizzes q ON gs.quiz_id = q.id
       WHERE q.creator_id = ?
       ORDER BY gs.created_at DESC`,
      [req.user.id]
    );
    res.json({ history: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Sunucu hatası.' });
  }
});

module.exports = router;
