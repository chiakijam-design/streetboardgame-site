// 表 challenge_participants（クイズの参加者）の D1 の読み書き。2026-12-04（W3）：src/challenge/api.js から文を1文字も変えずに移した。
// 呼ぶ側は src/challenge/api.js（KV の場合の動きは api.js に残る）。

export function completionBoardUpdate(score, at) {
  if (at == null) return { sql: '', bindings: [] };
  return { sql: `, board_best_score = CASE WHEN board_auto = 1 THEN MAX(COALESCE(board_best_score, 0), ?) ELSE board_best_score END,
    board_best_at = CASE WHEN board_auto = 1 AND (board_best_score IS NULL OR ? > board_best_score) THEN ? ELSE board_best_at END,
    board_first_at = CASE WHEN board_auto = 1 THEN COALESCE(board_first_at, ?) ELSE board_first_at END,
    ranking_consent_at = CASE WHEN board_auto = 1 THEN COALESCE(ranking_consent_at, ?) ELSE ranking_consent_at END,
    first_completed_at = COALESCE(first_completed_at, ?)`,
    // 2026-12-05（F1 Gemini 1）：初めて答え終えた時刻は再挑戦しても上書きしない（migrations/0036）
    bindings: [score, score, at, at, at, at] };
}

export function enableChallengeParticipantAutoBoard(db, code, participantId) {
  return db.prepare(`UPDATE challenge_participants SET board_auto = 1
            WHERE room_code = ? AND participant_id = ? AND completed_at IS NULL`).bind(code, participantId).run();
}

export function insertChallengeParticipantRow(db, code, participantId, participantTokenHash, name, createdAt, rankingConsentAt, boardAuto, maxParticipants) {
  return db.prepare(`
      INSERT INTO challenge_participants
        (room_code, participant_id, participant_token_hash, name, created_at, ranking_consent_at, board_auto)
      SELECT ?, ?, ?, ?, ?, ?, ?
      WHERE (
        SELECT COUNT(*) FROM challenge_participants WHERE room_code = ?
      ) < ?
    `).bind(code, participantId, participantTokenHash, name, createdAt, rankingConsentAt, boardAuto, code, maxParticipants).run();
}

export function readChallengeParticipantRow(db, code, participantTokenHash) {
  return db.prepare(`
      SELECT participant_id, name, answers_json, score, created_at, completed_at, ranking_consent_at, board_auto, board_best_score, board_first_at, board_best_at
      FROM challenge_participants
      WHERE room_code = ? AND participant_token_hash = ?
    `).bind(code, participantTokenHash).first();
}

export function saveChallengeParticipantAnswersRow(db, board, answersJson, score, completedAt, code, participantTokenHash) {
  return db.prepare(`
      UPDATE challenge_participants
      SET answers_json = ?, score = ?, completed_at = ? ${board.sql}
      WHERE room_code = ? AND participant_token_hash = ?
        AND completed_at IS NULL AND answers_json IS NULL
    `).bind(answersJson, score, completedAt, ...board.bindings, code, participantTokenHash).run();
}

export function saveChallengeParticipantProgressRow(db, board, answersJson, score, completedAt, code, participantTokenHash, previousJson) {
  return db.prepare(`
      UPDATE challenge_participants
      SET answers_json = ?, score = ?, completed_at = ? ${board.sql}
      WHERE room_code = ? AND participant_token_hash = ? AND completed_at IS NULL
        AND ((answers_json IS NULL AND ? IS NULL) OR answers_json = ?)
    `).bind(answersJson, score, completedAt, ...board.bindings, code, participantTokenHash, previousJson, previousJson).run();
}

export function saveChallengeRankingRegistrationRow(db, registeredAt, code, participantTokenHash) {
  return db.prepare(`
      UPDATE challenge_participants
      SET ranking_consent_at = COALESCE(ranking_consent_at, ?), board_comment = NULL
      WHERE room_code = ? AND participant_token_hash = ? AND completed_at IS NOT NULL
    `).bind(registeredAt, code, participantTokenHash).run();
}

export function removeChallengeRankingRegistrationRow(db, code, participantTokenHash) {
  return db.prepare(`
      UPDATE challenge_participants
      SET ranking_consent_at = NULL, board_comment = NULL
      WHERE room_code = ? AND participant_token_hash = ? AND completed_at IS NOT NULL
    `).bind(code, participantTokenHash).run();
}

export function resetChallengeParticipantAttemptRow(db, enableAuto, code, participantTokenHash) {
  return db.prepare(`
      UPDATE challenge_participants
      SET answers_json = NULL, score = NULL, completed_at = NULL,
        board_auto = CASE WHEN board_auto = 1 OR ? = 1 THEN 1 ELSE 0 END,
        board_best_score = CASE WHEN (board_auto = 1 OR ? = 1) AND ranking_consent_at IS NOT NULL THEN MAX(COALESCE(board_best_score, 0), COALESCE(score, 0)) ELSE board_best_score END,
        board_first_at = CASE WHEN (board_auto = 1 OR ? = 1) AND ranking_consent_at IS NOT NULL THEN COALESCE(board_first_at, ranking_consent_at) ELSE board_first_at END,
        board_best_at = CASE WHEN (board_auto = 1 OR ? = 1) AND ranking_consent_at IS NOT NULL THEN COALESCE(board_best_at, completed_at) ELSE board_best_at END,
        ranking_consent_at = CASE WHEN board_auto = 1 OR ? = 1 THEN ranking_consent_at ELSE NULL END, board_comment = NULL
      WHERE room_code = ? AND participant_token_hash = ? AND completed_at IS NOT NULL
    `).bind(...Array(5).fill(enableAuto), code, participantTokenHash).run();
}

export function countChallengeParticipants(db, code) {
  return db.prepare(`
      SELECT COUNT(*) AS total,
        SUM(CASE WHEN completed_at IS NOT NULL OR board_best_score IS NOT NULL THEN 1 ELSE 0 END) AS completed
      FROM challenge_participants WHERE room_code = ?
    `).bind(code).first();
}

export function readRankedChallengeParticipants(db, code, limit) {
  return db.prepare(`
      SELECT name, COALESCE(board_best_score, score) AS score
      FROM challenge_participants
      WHERE room_code = ? AND ranking_consent_at IS NOT NULL AND COALESCE(board_best_score, score) IS NOT NULL
      ORDER BY COALESCE(board_best_score, score) DESC, COALESCE(board_first_at, ranking_consent_at) ASC, participant_id ASC
      LIMIT ?
    `).bind(code, limit).all();
}

// 2026-12-22：順位に載っている人の数と、ある人より上にいる人の数（並び順は readRankedChallengeParticipants と同じ）。
// 載せる行数より人が多い部屋でだけ読む。
export function countRankedChallengeParticipants(db, code, score, firstAt, participantId) {
  return db.prepare(`
      SELECT COUNT(*) AS total, SUM(CASE
        WHEN COALESCE(board_best_score, score) <> ?1 THEN COALESCE(board_best_score, score) > ?1
        WHEN COALESCE(board_first_at, ranking_consent_at) <> ?2 THEN COALESCE(board_first_at, ranking_consent_at) < ?2
        ELSE participant_id < ?3 END) AS ahead
      FROM challenge_participants
      WHERE room_code = ?4 AND ranking_consent_at IS NOT NULL AND COALESCE(board_best_score, score) IS NOT NULL
    `).bind(score, firstAt, participantId, code).first();
}

// 2026-12-22：答えの割合に使う列だけ（名前や鍵は読まない）。一度でも答え終えた人の全員分。
export function readChallengeAnswerRows(db, code) {
  return db.prepare(`
      SELECT answers_json, completed_at, first_completed_at
      FROM challenge_participants
      WHERE room_code = ? AND (completed_at IS NOT NULL OR first_completed_at IS NOT NULL)
      ORDER BY completed_at IS NULL, score DESC, completed_at ASC, created_at ASC
    `).bind(code).all();
}

export function readManagedChallengeParticipants(db, code, limit) {
  return db.prepare(`
      SELECT participant_id, name, answers_json, score, created_at, completed_at, first_completed_at, ranking_consent_at, board_auto, board_best_score, board_first_at, board_best_at
      FROM challenge_participants
      WHERE room_code = ?
      ORDER BY completed_at IS NULL, score DESC, completed_at ASC, created_at ASC
      LIMIT ?
    `).bind(code, limit).all();
}
