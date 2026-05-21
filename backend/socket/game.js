const db = require('../db');

// ─── Utility Helpers ───────────────────────────────────────────────────────────
function calcPoints(basePoints, responseTime, timeLimit, multiplier = 1) {
  const timeFraction = Math.max(0, 1 - (responseTime / timeLimit));
  return Math.max(50, Math.round(basePoints * timeFraction * multiplier));
}

// ─── Speed Rush: Track who answered first per question ─────────────────────────
const firstAnswerMap = {}; // { "pin_questionId": true }

module.exports = (io) => {
  io.on('connection', (socket) => {
    console.log(`🔌 Yeni bağlantı: ${socket.id}`);

    // ── JOIN ROOM ──────────────────────────────────────────────────────────────
    socket.on('join_room', async ({ pin, role, nickname, avatar, playerId: existingPlayerId }) => {
      socket.join(pin);
      socket.pin = pin;

      if (role === 'player') {
        if (existingPlayerId) {
          socket.playerId = existingPlayerId;
          socket.emit('rejoin_ack', { playerId: existingPlayerId });
          return;
        }

        try {
          const [quizRows] = await db.execute(
            'SELECT id FROM quizzes WHERE pin_code = ? AND status = ?',
            [pin, 'active']
          );
          if (quizRows.length === 0) { socket.emit('error', 'Geçersiz PIN.'); return; }

          const quizId = quizRows[0].id;
          const [sessionRows] = await db.execute(
            'SELECT id, game_mode, team_count FROM game_sessions WHERE quiz_id = ? AND status IN (?, ?)',
            [quizId, 'waiting', 'active']
          );
          if (sessionRows.length === 0) { socket.emit('error', 'Oturum bulunamadı.'); return; }

          const session = sessionRows[0];
          const [playerResult] = await db.execute(
            'INSERT INTO players (session_id, nickname, avatar) VALUES (?, ?, ?)',
            [session.id, nickname, avatar || '🦁']
          );

          const playerId = playerResult.insertId;
          socket.playerId = playerId;
          socket.sessionId = session.id;

          io.to(pin).emit('player_joined', { id: playerId, nickname, avatar: avatar || '🦁' });
          socket.emit('joined_successfully', { 
            playerId, 
            sessionId: session.id, 
            gameMode: session.game_mode,
            teamCount: session.team_count
          });

        } catch (err) {
          console.error('join_room error:', err);
          socket.emit('error', 'Sunucu hatası.');
        }
      }
    });

    // ── TEAM ASSIGN (Team Clash) ───────────────────────────────────────────────
    socket.on('assign_team', async ({ playerId, teamId }) => {
      try {
        await db.execute('UPDATE players SET team_id = ? WHERE id = ?', [teamId, playerId]);
        socket.teamId = teamId;
        socket.emit('team_assigned', { teamId });
        io.to(socket.pin).emit('player_team_updated', { playerId, teamId });
      } catch (err) {
        console.error('assign_team error:', err);
      }
    });

    // ── START GAME ────────────────────────────────────────────────────────────
    socket.on('start_game', async ({ pin, gameMode = 'classic' }) => {
      try {
        const [quizRows] = await db.execute('SELECT id FROM quizzes WHERE pin_code = ?', [pin]);
        if (quizRows.length > 0) {
          const quizId = quizRows[0].id;
          await db.execute(
            'UPDATE game_sessions SET status = ?, started_at = NOW(), game_mode = ? WHERE quiz_id = ? AND status = ?',
            ['active', gameMode, quizId, 'waiting']
          );
          io.to(pin).emit('game_started', { gameMode });
        }
      } catch (err) {
        console.error('start_game error:', err);
      }
    });

    // ── SEND QUESTION ─────────────────────────────────────────────────────────
    socket.on('send_question', ({ pin, question, gameMode }) => {
      // Reset first answer tracker for this question
      const key = `${pin}_${question.id}`;
      firstAnswerMap[key] = false;
      io.to(pin).emit('new_question', { ...question, gameMode: gameMode || 'classic' });
    });

    // ── BLIND BUZZ: Player presses buzz button ─────────────────────────────────
    socket.on('buzz_in', async ({ pin, playerId, questionId }) => {
      const key = `${pin}_${questionId}`;
      if (!firstAnswerMap[key]) {
        firstAnswerMap[key] = playerId;
        io.to(pin).emit('player_buzzed', { playerId });
        socket.emit('buzz_granted');
      } else {
        socket.emit('buzz_denied', { firstPlayerId: firstAnswerMap[key] });
      }
    });

    // ── SUBMIT ANSWER (supports all modes) ────────────────────────────────────
    socket.on('submit_answer', async ({ 
      pin, playerId, questionId, optionId, optionIdx, 
      responseTime, answerText, numberGuess, gameMode 
    }) => {
      try {
        const [qRows] = await db.execute(
          'SELECT time_limit, points, question_type, mission_type, correct_number FROM questions WHERE id = ?', 
          [questionId]
        );
        if (qRows.length === 0) return;

        const qData = qRows[0];
        let isCorrect = false;
        let optIdToSave = optionId || null;
        let multiplier = 1;

        // ── Mission type multipliers ──────────────────────────────────────────
        if (qData.mission_type === 'double_points') multiplier = 2;
        if (qData.mission_type === 'speed_only') multiplier = responseTime < 3 ? 3 : 0.5;

        // ── Check correctness by question type ────────────────────────────────
        if (qData.question_type === 'short_answer') {
          const [optRows] = await db.execute('SELECT id, option_text FROM options WHERE question_id = ? LIMIT 1', [questionId]);
          if (optRows.length > 0) {
            optIdToSave = optRows[0].id;
            isCorrect = (answerText || '').trim().toLowerCase() === optRows[0].option_text.trim().toLowerCase();
          }
        } else if (qData.question_type === 'number_guess') {
          // Closest number wins — partial points based on distance
          const correct = parseFloat(qData.correct_number);
          const guess = parseFloat(numberGuess);
          if (!isNaN(guess) && !isNaN(correct) && correct !== 0) {
            const pct = Math.abs(guess - correct) / Math.abs(correct);
            if (pct === 0) { isCorrect = true; multiplier = 1; }
            else if (pct <= 0.1) { isCorrect = true; multiplier = 0.8; }
            else if (pct <= 0.25) { isCorrect = true; multiplier = 0.5; }
            else if (pct <= 0.5) { isCorrect = true; multiplier = 0.25; }
          }
        } else {
          if (optionId) {
            const [optRows] = await db.execute('SELECT is_correct FROM options WHERE id = ?', [optionId]);
            if (optRows.length > 0) isCorrect = optRows[0].is_correct === 1;
          }
        }

        // ── Speed Rush: check if first answer ────────────────────────────────
        const key = `${pin}_${questionId}`;
        let wasFist = false;
        if (gameMode === 'speed_rush' && !firstAnswerMap[key]) {
          firstAnswerMap[key] = playerId;
          wasFist = true;
          if (isCorrect) multiplier *= 2; // First correct = double points
        }

        // ── Calculate points ──────────────────────────────────────────────────
        let pointsEarned = 0;
        if (isCorrect) {
          pointsEarned = calcPoints(qData.points, responseTime, qData.time_limit, multiplier);
        }

        // ── Save answer ───────────────────────────────────────────────────────
        await db.execute(
          'INSERT INTO player_answers (player_id, question_id, option_id, response_time, is_correct, points_earned, answer_text, was_first) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [playerId, questionId, optIdToSave, responseTime, isCorrect ? 1 : 0, pointsEarned, answerText || null, wasFist ? 1 : 0]
        );

        if (pointsEarned > 0) {
          await db.execute('UPDATE players SET score = score + ? WHERE id = ?', [pointsEarned, playerId]);
        }
        if (wasFist && isCorrect) {
          await db.execute('UPDATE players SET first_answers = first_answers + 1 WHERE id = ?', [playerId]);
        }

        io.to(pin).emit('player_answered', { playerId, isCorrect, pointsEarned, optionIdx, wasFist });
        socket.emit('score_update', { isCorrect, pointsEarned, wasFist, multiplier });

      } catch (err) {
        console.error('submit_answer error:', err);
      }
    });

    // ── SURVIVOR: Eliminate last player ───────────────────────────────────────
    socket.on('eliminate_last', async ({ pin, sessionId, questionNumber }) => {
      try {
        // Get active players ordered by score ASC (lowest first)
        const [players] = await db.execute(
          'SELECT id, nickname, score FROM players WHERE session_id = ? AND is_eliminated = FALSE ORDER BY score ASC LIMIT 1',
          [sessionId]
        );

        if (players.length > 0) {
          const loser = players[0];
          await db.execute(
            'UPDATE players SET is_eliminated = TRUE, eliminated_at = ? WHERE id = ?',
            [questionNumber, loser.id]
          );

          // Check remaining players
          const [remaining] = await db.execute(
            'SELECT COUNT(*) as cnt FROM players WHERE session_id = ? AND is_eliminated = FALSE',
            [sessionId]
          );

          io.to(pin).emit('player_eliminated', { 
            playerId: loser.id, 
            nickname: loser.nickname,
            remainingCount: remaining[0].cnt
          });

          if (remaining[0].cnt <= 1) {
            const [winner] = await db.execute(
              'SELECT id, nickname, avatar, score FROM players WHERE session_id = ? AND is_eliminated = FALSE LIMIT 1',
              [sessionId]
            );
            io.to(pin).emit('survivor_winner', winner[0] || null);
          }
        }
      } catch (err) {
        console.error('eliminate_last error:', err);
      }
    });

    // ── TEAM CLASH: Update team scores ────────────────────────────────────────
    socket.on('update_team_scores', async ({ pin, sessionId }) => {
      try {
        const [teams] = await db.execute(`
          SELECT p.team_id, SUM(p.score) as total_score, COUNT(p.id) as member_count
          FROM players p
          WHERE p.session_id = ? AND p.is_eliminated = FALSE
          GROUP BY p.team_id
          ORDER BY total_score DESC
        `, [sessionId]);
        io.to(pin).emit('team_scores_updated', teams);
      } catch (err) {
        console.error('update_team_scores error:', err);
      }
    });

    // ── CARD FLIP: Setup cards for session ────────────────────────────────────
    socket.on('setup_cards', async ({ pin, sessionId, questions }) => {
      try {
        const pointValues = [100, 200, 300, 500, 500, 1000, 1500, 2000];
        // One joker card doubles the last value
        const shuffled = pointValues.sort(() => Math.random() - 0.5);
        
        for (let i = 0; i < Math.min(questions.length, 8); i++) {
          const isJoker = i === 7;
          await db.execute(
            'INSERT INTO game_cards (session_id, question_id, card_position, point_value, is_joker) VALUES (?, ?, ?, ?, ?)',
            [sessionId, questions[i].id, i, isJoker ? shuffled[i] * 2 : shuffled[i], isJoker ? 1 : 0]
          );
        }

        const [cards] = await db.execute(
          'SELECT id, card_position, point_value, is_joker FROM game_cards WHERE session_id = ? ORDER BY card_position',
          [sessionId]
        );
        // Send cards without revealing values (hidden)
        io.to(pin).emit('cards_ready', cards.map(c => ({ 
          id: c.id, position: c.card_position, isJoker: false, hidden: true 
        })));
      } catch (err) {
        console.error('setup_cards error:', err);
      }
    });

    socket.on('flip_card', async ({ pin, cardId, playerId }) => {
      try {
        const [cardRows] = await db.execute('SELECT * FROM game_cards WHERE id = ?', [cardId]);
        if (cardRows.length === 0 || cardRows[0].is_flipped) return;

        await db.execute('UPDATE game_cards SET is_flipped = TRUE, flipped_by = ? WHERE id = ?', [playerId, cardId]);
        const card = cardRows[0];
        io.to(pin).emit('card_flipped', { 
          cardId, playerId, pointValue: card.point_value, isJoker: card.is_joker, 
          questionId: card.question_id 
        });
      } catch (err) {
        console.error('flip_card error:', err);
      }
    });

    // ── HOT POTATO: Select random player ──────────────────────────────────────
    socket.on('pick_hot_potato', async ({ pin, sessionId }) => {
      try {
        const [players] = await db.execute(
          'SELECT id, nickname, avatar FROM players WHERE session_id = ? AND is_eliminated = FALSE ORDER BY RAND() LIMIT 1',
          [sessionId]
        );
        if (players.length > 0) {
          io.to(pin).emit('hot_potato_player', players[0]);
        }
      } catch (err) {
        console.error('pick_hot_potato error:', err);
      }
    });

    // ── SHOW LEADERBOARD ──────────────────────────────────────────────────────
    socket.on('show_leaderboard', async ({ pin, sessionId }) => {
      try {
        const [players] = await db.execute(
          'SELECT id, nickname, avatar, score, team_id, is_eliminated FROM players WHERE session_id = ? ORDER BY score DESC LIMIT 10',
          [sessionId]
        );
        io.to(pin).emit('leaderboard_update', players);
      } catch (err) {
        console.error('show_leaderboard error:', err);
      }
    });

    // ── SHOW CORRECT ANSWER ───────────────────────────────────────────────────
    socket.on('show_correct_answer', ({ pin, correctOption }) => {
      io.to(pin).emit('correct_answer', { correctOption });
    });

    // ── NEXT STEP ─────────────────────────────────────────────────────────────
    socket.on('next_step', ({ pin, step }) => {
      io.to(pin).emit('step_changed', step);
    });

    // ── END GAME ──────────────────────────────────────────────────────────────
    socket.on('end_game', async ({ pin, sessionId }) => {
      try {
        await db.execute('UPDATE game_sessions SET status = ?, ended_at = NOW() WHERE id = ?', ['finished', sessionId]);
        
        const [finalBoard] = await db.execute(
          'SELECT id, nickname, avatar, score, team_id FROM players WHERE session_id = ? ORDER BY score DESC',
          [sessionId]
        );
        
        // Assign final ranks
        for (let i = 0; i < finalBoard.length; i++) {
          await db.execute('UPDATE players SET rank_pos = ? WHERE id = ?', [i + 1, finalBoard[i].id]);
        }

        io.to(pin).emit('game_ended', { leaderboard: finalBoard });
      } catch (err) {
        console.error('end_game error:', err);
      }
    });

    // ── DISCONNECT ────────────────────────────────────────────────────────────
    socket.on('disconnect', () => {
      console.log(`🔌 Bağlantı koptu: ${socket.id}`);
    });
  });
};
