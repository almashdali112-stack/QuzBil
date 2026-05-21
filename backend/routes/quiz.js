const express  = require('express');
const router   = express.Router();
const db       = require('../db');
const authMid  = require('../middleware/auth');

// Helper: generate unique 6-digit PIN
async function generatePin() {
  let pin, exists = true;
  while (exists) {
    pin = Math.floor(100000 + Math.random() * 900000).toString();
    const [rows] = await db.execute('SELECT id FROM quizzes WHERE pin_code = ?', [pin]);
    exists = rows.length > 0;
  }
  return pin;
}

// ─── GET /api/quizzes  — Tüm quizlerim ───────────────────
router.get('/', authMid, async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT q.*, 
        (SELECT COUNT(*) FROM questions WHERE quiz_id = q.id) AS question_count
       FROM quizzes q 
       WHERE q.creator_id = ? 
       ORDER BY q.created_at DESC`,
      [req.user.id]
    );
    res.json({ quizzes: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Sunucu hatası.' });
  }
});

// ─── GET /api/quizzes/stats  — İstatistikler (gerçek veri) ────────────────
router.get('/stats/summary', authMid, async (req, res) => {
  try {
    const userId = req.user.id;

    // Toplam quiz sayısı
    const [[{ total_quizzes }]] = await db.execute(
      'SELECT COUNT(*) AS total_quizzes FROM quizzes WHERE creator_id = ?',
      [userId]
    );

    // Bu hafta oluşturulan quiz
    const [[{ quizzes_this_week }]] = await db.execute(
      'SELECT COUNT(*) AS quizzes_this_week FROM quizzes WHERE creator_id = ? AND created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)',
      [userId]
    );

    // Toplam katılımcı sayısı (tüm oturumlardan)
    const [[{ total_players }]] = await db.execute(
      `SELECT COUNT(p.id) AS total_players
       FROM players p
       JOIN game_sessions gs ON gs.id = p.session_id
       JOIN quizzes q ON q.id = gs.quiz_id
       WHERE q.creator_id = ?`,
      [userId]
    );

    // Bu hafta katılan katılımcılar
    const [[{ players_this_week }]] = await db.execute(
      `SELECT COUNT(p.id) AS players_this_week
       FROM players p
       JOIN game_sessions gs ON gs.id = p.session_id
       JOIN quizzes q ON q.id = gs.quiz_id
       WHERE q.creator_id = ? AND p.joined_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)`,
      [userId]
    );

    // Toplam cevaplanan soru
    const [[{ total_answers }]] = await db.execute(
      `SELECT COUNT(pa.id) AS total_answers
       FROM player_answers pa
       JOIN players p ON p.id = pa.player_id
       JOIN game_sessions gs ON gs.id = p.session_id
       JOIN quizzes q ON q.id = gs.quiz_id
       WHERE q.creator_id = ?`,
      [userId]
    );

    // Doğruluk oranı
    const [[{ correct_answers }]] = await db.execute(
      `SELECT COUNT(pa.id) AS correct_answers
       FROM player_answers pa
       JOIN players p ON p.id = pa.player_id
       JOIN game_sessions gs ON gs.id = p.session_id
       JOIN quizzes q ON q.id = gs.quiz_id
       WHERE q.creator_id = ? AND pa.is_correct = 1`,
      [userId]
    );

    // Toplam oturum sayısı
    const [[{ total_sessions }]] = await db.execute(
      `SELECT COUNT(gs.id) AS total_sessions
       FROM game_sessions gs
       JOIN quizzes q ON q.id = gs.quiz_id
       WHERE q.creator_id = ? AND gs.status = 'finished'`,
      [userId]
    );

    // Bu ay yapılan oturumlar
    const [[{ sessions_this_month }]] = await db.execute(
      `SELECT COUNT(gs.id) AS sessions_this_month
       FROM game_sessions gs
       JOIN quizzes q ON q.id = gs.quiz_id
       WHERE q.creator_id = ? AND gs.created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)`,
      [userId]
    );

    const accuracy = total_answers > 0 
      ? Math.round((correct_answers / total_answers) * 100) 
      : 0;

    res.json({
      total_quizzes,
      quizzes_this_week,
      total_players,
      players_this_week,
      total_answers,
      accuracy,
      total_sessions,
      sessions_this_month
    });

  } catch (err) {
    console.error('stats error:', err);
    res.status(500).json({ error: 'Sunucu hatası.' });
  }
});


// ─── GET /api/quizzes/:id  — Tek quiz detayı ─────────────
router.get('/:id', authMid, async (req, res) => {
  try {
    const [quizRows] = await db.execute(
      'SELECT * FROM quizzes WHERE id = ? AND creator_id = ?',
      [req.params.id, req.user.id]
    );
    if (quizRows.length === 0)
      return res.status(404).json({ error: 'Quiz bulunamadı.' });

    const quiz = quizRows[0];

    // Get questions
    const [questions] = await db.execute(
      'SELECT * FROM questions WHERE quiz_id = ? ORDER BY order_num',
      [quiz.id]
    );

    // Get options for each question
    for (const q of questions) {
      const [options] = await db.execute(
        'SELECT * FROM options WHERE question_id = ? ORDER BY option_label',
        [q.id]
      );
      q.options = options;
    }

    quiz.questions = questions;
    res.json({ quiz });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Sunucu hatası.' });
  }
});

// ─── POST /api/quizzes  — Quiz oluştur ───────────────────
router.post('/', authMid, async (req, res) => {
  const { title, description, category, questions } = req.body;

  if (!title) return res.status(400).json({ error: 'Başlık gereklidir.' });
  if (!questions || questions.length === 0)
    return res.status(400).json({ error: 'En az 1 soru gereklidir.' });

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const pin = await generatePin();

    const [quizResult] = await conn.execute(
      'INSERT INTO quizzes (creator_id, title, description, category, pin_code) VALUES (?, ?, ?, ?, ?)',
      [req.user.id, title, description || '', category || '', pin]
    );
    const quizId = quizResult.insertId;

    // Insert questions + options
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const qType = q.type || 'quiz';
      
      const [qResult] = await conn.execute(
        'INSERT INTO questions (quiz_id, question_text, time_limit, points, order_num, question_type) VALUES (?, ?, ?, ?, ?, ?)',
        [quizId, q.text, q.time || 20, q.points || 500, i + 1, qType]
      );
      const qId = qResult.insertId;

      if (qType === 'quiz') {
        const labels = ['A', 'B', 'C', 'D'];
        for (let j = 0; j < (q.options || []).length; j++) {
          const optText = q.options[j];
          if (!optText) continue;
          await conn.execute(
            'INSERT INTO options (question_id, option_text, is_correct, option_label) VALUES (?, ?, ?, ?)',
            [qId, optText, j === q.correct ? 1 : 0, labels[j]]
          );
        }
      } else if (qType === 'true_false') {
        const tfLabels = ['True', 'False'];
        for (let j = 0; j < 2; j++) {
          const optText = q.options[j];
          await conn.execute(
            'INSERT INTO options (question_id, option_text, is_correct, option_label) VALUES (?, ?, ?, ?)',
            [qId, optText, j === q.correct ? 1 : 0, tfLabels[j]]
          );
        }
      } else if (qType === 'short_answer') {
        const correctText = q.options[0] || '';
        await conn.execute(
          'INSERT INTO options (question_id, option_text, is_correct, option_label) VALUES (?, ?, ?, ?)',
          [qId, correctText, 1, 'TEXT']
        );
      }
    }

    await conn.commit();
    res.status(201).json({ message: 'Quiz oluşturuldu!', quizId, pin });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ error: 'Quiz oluşturulurken hata oluştu.' });
  } finally {
    conn.release();
  }
});

// ─── PUT /api/quizzes/:id  — Quiz güncelle ───────────────
router.put('/:id', authMid, async (req, res) => {
  const { title, description, category, status } = req.body;
  try {
    const [check] = await db.execute(
      'SELECT id FROM quizzes WHERE id = ? AND creator_id = ?',
      [req.params.id, req.user.id]
    );
    if (check.length === 0)
      return res.status(404).json({ error: 'Quiz bulunamadı.' });

    await db.execute(
      'UPDATE quizzes SET title=?, description=?, category=?, status=? WHERE id=?',
      [title, description || '', category || '', status || 'draft', req.params.id]
    );
    res.json({ message: 'Quiz güncellendi!' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Sunucu hatası.' });
  }
});

// ─── DELETE /api/quizzes/:id  — Quiz sil ─────────────────
router.delete('/:id', authMid, async (req, res) => {
  try {
    const [check] = await db.execute(
      'SELECT id FROM quizzes WHERE id = ? AND creator_id = ?',
      [req.params.id, req.user.id]
    );
    if (check.length === 0)
      return res.status(404).json({ error: 'Quiz bulunamadı.' });

    await db.execute('DELETE FROM quizzes WHERE id = ?', [req.params.id]);
    res.json({ message: 'Quiz silindi!' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Sunucu hatası.' });
  }
});

// ─── GET /api/quizzes/join/:pin  — PIN ile quiz bul ──────
router.get('/join/:pin', async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT q.id, q.title, q.description, q.category, q.pin_code, q.status,
        (SELECT COUNT(*) FROM questions WHERE quiz_id = q.id) AS question_count
       FROM quizzes q WHERE q.pin_code = ?`,
      [req.params.pin]
    );
    if (rows.length === 0)
      return res.status(404).json({ error: 'Bu PIN kodu ile quiz bulunamadı.' });

    const quiz = rows[0];
    if (quiz.status === 'closed')
      return res.status(403).json({ error: 'Bu quiz kapalı.' });

    res.json({ quiz });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Sunucu hatası.' });
  }
});

module.exports = router;
