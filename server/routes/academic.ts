import { one, query, tx } from '../db';
import { hashPassword } from '../auth';
import { HttpError, num, ok, register, send, str } from '../http';
import { resolveEffectiveGradePeriods } from './calendar';

function nullable(value: any) {
  const s = value === null || value === undefined ? '' : String(value).trim();
  return s === '' ? null : s;
}

function nowYear() {
  return new Date().getFullYear();
}

// ─── MATRÍCULAS ─────────────────────────────────────────────────────────────

const REGISTRATION_SELECT = `
  SELECT r.*, s.name AS student_name, s.email AS student_email, s.username AS student_username,
         c.nome AS course_name, c.codigo AS course_code,
         t.nome AS class_name
  FROM registrations r
  JOIN students s ON s.id = r.student_id
  LEFT JOIN courses c ON c.codigo = r.course_id
  LEFT JOIN turmas t ON t.id = r.class_id
`;

async function nextEnrollmentNumber(courseId: string) {
  const course = await one<any>('SELECT codigo FROM courses WHERE codigo = $1', [courseId]);
  const prefix = course?.codigo || String(courseId || 'MAT').toUpperCase();
  const year = String(nowYear());
  const row = await one<any>(
    `SELECT count(*)::int AS total FROM registrations WHERE course_id = $1 AND status <> 'cancelled'`,
    [courseId]
  );
  const next = (row?.total || 0) + 1;
  return {
    prefix,
    year,
    next_number: next,
    total: row?.total || 0,
    suggested_code: `${prefix}${year}${String(next).padStart(2, '0')}`,
  };
}

register('GET', '/api/registrations/count-by-course.php', async ({ url, res }) => {
  const courseId = str(url.searchParams.get('course_id'));
  if (!courseId) throw new HttpError(422, 'course_id é obrigatório');
  const info = await nextEnrollmentNumber(courseId);
  ok(res, info);
});

register('GET', '/api/registrations.php', async ({ url, res }) => {
  const conditions: string[] = [];
  const params: any[] = [];

  const id = url.searchParams.get('id');
  if (id) {
    params.push(Number(id));
    conditions.push(`r.id = $${params.length}`);
  }
  const studentId = url.searchParams.get('student_id');
  if (studentId) {
    params.push(Number(studentId));
    conditions.push(`r.student_id = $${params.length}`);
  }
  const courseId = url.searchParams.get('course_id');
  if (courseId) {
    params.push(courseId);
    conditions.push(`r.course_id = $${params.length}`);
  }
  const status = url.searchParams.get('status');
  if (status) {
    params.push(status);
    conditions.push(`r.status = $${params.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await query<any>(
    `${REGISTRATION_SELECT} ${where} ORDER BY r.created_at DESC`,
    params
  );

  // O front espera um array direto em getAll/getById/getByStudent.
  send(res, 200, rows);
});

register('POST', '/api/registrations.php', async ({ body, res }) => {
  const studentId = Number(body.student_id);
  const courseId = str(body.course_id).trim();
  if (!studentId) throw new HttpError(422, 'student_id é obrigatório', 'student_id');
  if (!courseId) throw new HttpError(422, 'course_id é obrigatório', 'course_id');

  const student = await one<any>('SELECT * FROM students WHERE id = $1', [studentId]);
  if (!student) throw new HttpError(404, 'Estudante não encontrado');

  const username = str(body.username).trim();
  const password = str(body.password ?? body.senha);

  const info = await nextEnrollmentNumber(courseId);
  const enrollmentNumber = str(body.enrollment_number) || info.suggested_code;

  try {
    const created = await tx(async (client) => {
      const result = await client.query(
        `INSERT INTO registrations
          (student_id, course_id, class_id, period, enrollment_date, status, payment_status,
           enrollment_fee, monthly_fee, username, enrollment_number, observations)
         VALUES ($1,$2,$3,$4,COALESCE($5, CURRENT_DATE),$6,$7,$8,$9,$10,$11,$12)
         RETURNING *`,
        [
          studentId,
          courseId,
          body.class_id ? Number(body.class_id) : null,
          nullable(body.period),
          nullable(body.enrollment_date),
          str(body.status, 'active'),
          str(body.payment_status, 'pending'),
          Number(body.enrollment_fee || 0),
          Number(body.monthly_fee || 0),
          username || student.username,
          enrollmentNumber,
          nullable(body.observations),
        ]
      );

      if (body.class_id) {
        await client.query(
          `INSERT INTO turma_estudantes (turma_id, student_id)
           VALUES ($1,$2) ON CONFLICT (turma_id, student_id) DO UPDATE SET status = 'ativo'`,
          [Number(body.class_id), studentId]
        );
      }

      if (username || password) {
        const sets: string[] = [];
        const params: any[] = [];
        if (username) {
          params.push(username);
          sets.push(`username = $${params.length}`);
        }
        if (password) {
          params.push(await hashPassword(password));
          sets.push(`senha_hash = $${params.length}`);
          sets.push('must_change_password = TRUE');
        }
        params.push(studentId);
        await client.query(
          `UPDATE users SET ${sets.join(', ')}, updated_at = now() WHERE id = $${params.length}`,
          params
        );
        if (username) {
          await client.query('UPDATE students SET username = $1, updated_at = now() WHERE id = $2', [
            username,
            studentId,
          ]);
        }
      }

      // Mantém o curso atual do estudante
      await client.query(
        'UPDATE students SET curso_id = $1, updated_at = now() WHERE id = $2',
        [courseId, studentId]
      );

      return result.rows[0];
    });

    ok(res, {
      message: 'Matrícula criada com sucesso',
      id: Number(created.id),
      data: created,
      enrollment_number: created.enrollment_number,
    });
  } catch (error: any) {
    if (error?.code === '23505') throw new HttpError(409, 'Número de matrícula já existe');
    throw error;
  }
});

register('PUT', '/api/registrations.php', async ({ body, res }) => {
  const id = Number(body.id);
  if (!id) throw new HttpError(422, 'id é obrigatório');

  const fields: Array<[string, any]> = [];
  const map: Record<string, string> = {
    course_id: 'course_id',
    class_id: 'class_id',
    period: 'period',
    enrollment_date: 'enrollment_date',
    status: 'status',
    payment_status: 'payment_status',
    enrollment_fee: 'enrollment_fee',
    monthly_fee: 'monthly_fee',
    username: 'username',
    enrollment_number: 'enrollment_number',
    observations: 'observations',
  };

  for (const [key, column] of Object.entries(map)) {
    if (body[key] === undefined) continue;
    let value = body[key];
    if (['class_id'].includes(key)) value = value ? Number(value) : null;
    if (['enrollment_date', 'period', 'observations', 'username'].includes(key)) value = nullable(value);
    if (['enrollment_fee', 'monthly_fee'].includes(key)) value = Number(value || 0);
    fields.push([column, value]);
  }

  if (!fields.length) return ok(res, { message: 'Nada para atualizar' });

  const params = fields.map(([, value]) => value);
  const sets = fields.map(([column], index) => `${column} = $${index + 1}`);
  params.push(id);

  await query(
    `UPDATE registrations SET ${sets.join(', ')}, updated_at = now() WHERE id = $${params.length}`,
    params
  );

  if (body.password || body.senha) {
    const row = await one<any>('SELECT student_id FROM registrations WHERE id = $1', [id]);
    if (row) {
      await query('UPDATE users SET senha_hash = $1, must_change_password = TRUE WHERE id = $2', [
        await hashPassword(str(body.password ?? body.senha)),
        row.student_id,
      ]);
    }
  }

  ok(res, { message: 'Matrícula atualizada com sucesso' });
});

register('DELETE', '/api/registrations.php', async ({ body, url, res }) => {
  const id = Number(body.id ?? url.searchParams.get('id'));
  if (!id) throw new HttpError(422, 'id é obrigatório');
  const updated = await one<any>(
    `UPDATE registrations SET status = 'cancelled', updated_at = now() WHERE id = $1 RETURNING id`,
    [id]
  );
  if (!updated) throw new HttpError(404, 'Matrícula não encontrada');
  ok(res, { message: 'Matrícula cancelada' });
});

// ─── NOTAS ──────────────────────────────────────────────────────────────────

const GRADE_COLUMNS = [
  'class_id',
  'student_id',
  'period_number',
  'grade_participation',
  'grade_homework',
  'grade_tests',
  'grade_projects',
  'grade_listening',
  'grade_speaking',
  'grade_reading',
  'grade_writing',
  'grade_grammar',
  'grade_vocabulary',
  'grade_pronunciation',
  'attendance',
  'notes',
  'strengths',
  'improvements',
  'recommendations',
];

function round1(value: number) {
  return Math.round(value * 10) / 10;
}

function average(values: Array<number | null>) {
  const valid = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (!valid.length) return null;
  return round1(valid.reduce((sum, v) => sum + v, 0) / valid.length);
}

function gradeStatus(finalGrade: number | null): 'passed' | 'recovery' | 'failed' | null {
  if (finalGrade === null) return null;
  if (finalGrade >= 7) return 'passed';
  if (finalGrade >= 5) return 'recovery';
  return 'failed';
}

register('GET', '/api/grades.php', async ({ url, res }) => {
  const conditions: string[] = [];
  const params: any[] = [];

  const classId = url.searchParams.get('class_id');
  if (classId) {
    params.push(Number(classId));
    conditions.push(`g.class_id = $${params.length}`);
  }
  const studentId = url.searchParams.get('student_id');
  if (studentId) {
    params.push(Number(studentId));
    conditions.push(`g.student_id = $${params.length}`);
  }
  const period = url.searchParams.get('period');
  if (period) {
    params.push(Number(period));
    conditions.push(`g.period_number = $${params.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await query<any>(
    `SELECT g.*, s.name AS student_name, s.email AS student_email,
            t.nome AS class_name, u.nome AS submitted_by_name
     FROM grades g
     JOIN students s ON s.id = g.student_id
     LEFT JOIN turmas t ON t.id = g.class_id
     LEFT JOIN users u ON u.id = g.submitted_by
     ${where}
     ORDER BY g.period_number ASC, s.name ASC`,
    params
  );

  ok(res, { data: rows, total: rows.length });
});

register('POST', '/api/grades.php', async ({ url, body, res, user }) => {
  const action = url.searchParams.get('action');

  if (action === 'finalize_level') {
    const classId = Number(body.class_id);
    const studentId = Number(body.student_id);
    if (!classId || !studentId) throw new HttpError(422, 'class_id e student_id são obrigatórios');

    const rows = await query<any>(
      'SELECT final_grade, attendance FROM grades WHERE class_id = $1 AND student_id = $2',
      [classId, studentId]
    );
    const finals = rows.map((r) => (r.final_grade === null ? null : Number(r.final_grade)));
    const finalGrade = average(finals);
    const attendance = average(rows.map((r) => (r.attendance === null ? null : Number(r.attendance))));
    const levelStatus =
      finalGrade === null ? 'failed' : finalGrade >= 7 ? 'awaiting_transition' : finalGrade >= 5 ? 'recovery' : 'failed';

    const turma = await one<any>('SELECT nivel_id FROM turmas WHERE id = $1', [classId]);
    if (turma?.nivel_id) {
      const existing = await one<any>(
        `SELECT id FROM student_level_progress
         WHERE student_id = $1 AND level_id = $2 AND status IN ('in_progress','recovery')
         ORDER BY id DESC LIMIT 1`,
        [studentId, turma.nivel_id]
      );
      if (existing) {
        await query(
          `UPDATE student_level_progress
           SET status = $1, final_grade = $2, end_date = CURRENT_DATE, updated_at = now()
           WHERE id = $3`,
          [levelStatus, finalGrade, existing.id]
        );
      } else {
        await query(
          `INSERT INTO student_level_progress
            (student_id, level_id, class_id, attempt, status, final_grade, start_date, end_date)
           VALUES ($1,$2,$3,1,$4,$5,CURRENT_DATE,CURRENT_DATE)`,
          [studentId, turma.nivel_id, classId, levelStatus, finalGrade]
        );
      }
    }

    return ok(res, {
      final_grade: finalGrade ?? 0,
      attendance,
      level_status: levelStatus,
      periods_used: rows.length,
      message: 'Nível finalizado',
    });
  }

  const classId = Number(body.class_id);
  const studentId = Number(body.student_id);
  const periodNumber = Number(body.period_number || 1);
  if (!classId || !studentId) throw new HttpError(422, 'class_id e student_id são obrigatórios');

  if (user?.role === 'teacher') {
    const resolved = await resolveEffectiveGradePeriods(classId);
    const periodRule = resolved.periods.find((p) => p.period_number === periodNumber);
    if (resolved.periods.length > 0 && !periodRule) {
      throw new HttpError(
        422,
        'Esta avaliação não faz parte da estrutura configurada para este curso.'
      );
    }
    if (
      periodRule &&
      periodRule.source !== 'none' &&
      (periodRule.status === 'locked' || periodRule.status === 'expired' || periodRule.status === 'upcoming')
    ) {
      throw new HttpError(
        403,
        'Período de lançamento de notas fechado ou bloqueado para esta turma. Solicite uma exceção à coordenação.'
      );
    }
  }

  const values: Record<string, any> = {};
  for (const column of GRADE_COLUMNS) {
    if (body[column] !== undefined) {
      values[column] = body[column] === '' || body[column] === null ? null : body[column];
    }
  }

  const components = average([
    num(body.grade_participation),
    num(body.grade_homework),
    num(body.grade_tests),
    num(body.grade_projects),
  ]);
  const skills = average([
    num(body.grade_listening),
    num(body.grade_speaking),
    num(body.grade_reading),
    num(body.grade_writing),
    num(body.grade_grammar),
    num(body.grade_vocabulary),
    num(body.grade_pronunciation),
  ]);
  const finalGrade =
    components !== null && skills !== null
      ? round1(components * 0.4 + skills * 0.6)
      : (components ?? skills);

  const columns = [...GRADE_COLUMNS, 'components_grade', 'skills_grade', 'final_grade', 'status', 'submitted_by'];
  const params: any[] = [
    classId,
    studentId,
    periodNumber,
    ...GRADE_COLUMNS.slice(3).map((c) => values[c] ?? null),
    components,
    skills,
    finalGrade,
    gradeStatus(finalGrade),
    user?.id ?? null,
  ];

  // Garante os valores de class_id/student_id/period_number como primeiros parâmetros
  const insertColumns = [
    'class_id',
    'student_id',
    'period_number',
    ...GRADE_COLUMNS.slice(3),
    'components_grade',
    'skills_grade',
    'final_grade',
    'status',
    'submitted_by',
  ];
  const placeholders = insertColumns.map((_, index) => `$${index + 1}`);
  const updates = insertColumns
    .filter((c) => !['class_id', 'student_id', 'period_number'].includes(c))
    .map((c) => `${c} = EXCLUDED.${c}`);

  const row = await one<any>(
    `INSERT INTO grades (${insertColumns.join(', ')})
     VALUES (${placeholders.join(', ')})
     ON CONFLICT (class_id, student_id, period_number)
     DO UPDATE SET ${updates.join(', ')}, updated_at = now()
     RETURNING *`,
    params
  );

  ok(res, { message: 'Notas guardadas', data: row });
});

// ─── TRANSIÇÕES DE NÍVEL ────────────────────────────────────────────────────

const PROGRESS_SELECT = `
  SELECT p.*, s.name AS student_name, s.email AS student_email, s.username AS student_username,
         n.nome AS level_name, n.nivel AS level_number, n.ordem AS level_order,
         n.curso_id AS course_id, c.nome AS course_name, c.codigo AS course_code,
         t.nome AS class_name,
         next_n.id AS next_level_id, next_n.nome AS next_level_name, next_n.nivel AS next_level_number,
         pending.id AS pending_registration_id,
         pending.enrollment_number AS pending_enrollment_number,
         pending.period AS pending_period
  FROM student_level_progress p
  JOIN students s ON s.id = p.student_id
  JOIN niveis n ON n.id = p.level_id
  LEFT JOIN courses c ON c.id = n.curso_id
  LEFT JOIN turmas t ON t.id = p.class_id
  LEFT JOIN LATERAL (
    SELECT * FROM niveis n2
    WHERE n2.curso_id = n.curso_id AND n2.ordem > n.ordem
    ORDER BY n2.ordem ASC LIMIT 1
  ) next_n ON TRUE
  LEFT JOIN LATERAL (
    SELECT r.id, r.enrollment_number, r.period FROM registrations r
    WHERE r.student_id = p.student_id AND r.status = 'pending'
    ORDER BY r.id DESC LIMIT 1
  ) pending ON TRUE
`;

register('GET', '/api/level-transitions.php', async ({ url, res }) => {
  const studentId = url.searchParams.get('student_id');
  if (studentId) {
    const rows = await query<any>(
      `${PROGRESS_SELECT} WHERE p.student_id = $1 ORDER BY p.created_at DESC`,
      [Number(studentId)]
    );
    return ok(res, { data: rows, total: rows.length });
  }

  const levelId = Number(url.searchParams.get('level_id'));
  if (!levelId) throw new HttpError(422, 'level_id é obrigatório');

  const status = url.searchParams.get('status');
  const params: any[] = [levelId];
  let statusClause = `p.status IN ('awaiting_renewal','recovery')`;
  if (status) {
    params.push(status);
    statusClause = `p.status = $${params.length}`;
  }

  const rows = await query<any>(
    `${PROGRESS_SELECT} WHERE p.level_id = $1 AND ${statusClause}
     ORDER BY s.name ASC`,
    params
  );

  const nextClasses = await query<any>(
    `SELECT t.id, t.nome, COALESCE(n.nivel, 0) AS nivel, t.id AS class_id, t.nome AS class_name,
            t.turno, COALESCE((SELECT count(*)::int FROM turma_estudantes te
                               WHERE te.turma_id = t.id AND te.status = 'ativo'), 0) AS vagas_ocupadas,
            t.capacidade_maxima
     FROM turmas t
     JOIN niveis n ON n.id = t.nivel_id
     WHERE t.curso_id = (SELECT curso_id FROM niveis WHERE id = $1)
       AND n.ordem = (SELECT ordem + 1 FROM niveis WHERE id = $1)
       AND t.status = 'ativo'
     ORDER BY t.nome ASC`,
    [levelId]
  );

  ok(res, { data: rows, total: rows.length, next_level_classes: nextClasses });
});

async function nextLevelOf(levelId: number) {
  return one<any>(
    `SELECT n2.* FROM niveis n2
     WHERE n2.curso_id = (SELECT curso_id FROM niveis WHERE id = $1)
       AND n2.ordem > (SELECT ordem FROM niveis WHERE id = $1)
     ORDER BY n2.ordem ASC LIMIT 1`,
    [levelId]
  );
}

register('POST', '/api/level-transitions.php', async ({ url, body, res }) => {
  const action = url.searchParams.get('action');
  const studentId = Number(body.student_id);
  const levelId = Number(body.level_id);

  if (!action) throw new HttpError(422, 'action é obrigatório');
  if (!studentId || !levelId) throw new HttpError(422, 'student_id e level_id são obrigatórios');

  if (action === 'start') {
    const existing = await one<any>(
      `SELECT id FROM student_level_progress
       WHERE student_id = $1 AND level_id = $2 AND status = 'in_progress' LIMIT 1`,
      [studentId, levelId]
    );
    if (existing) return ok(res, { message: 'Progresso já existe', id: existing.id });

    const created = await one<any>(
      `INSERT INTO student_level_progress
        (student_id, level_id, class_id, attempt, status, start_date)
       VALUES ($1,$2,$3,1,'in_progress',CURRENT_DATE) RETURNING id`,
      [studentId, levelId, body.class_id ? Number(body.class_id) : null]
    );
    return ok(res, { message: 'Progresso iniciado', id: created?.id });
  }

  if (action === 'renovar') {
    const next = await nextLevelOf(levelId);
    if (!next) return ok(res, { message: 'Curso concluído — não existe nível seguinte', course_completed: true });

    const already = await one<any>(
      `SELECT id FROM registrations
       WHERE student_id = $1 AND course_id = $2 AND status = 'pending'
       ORDER BY id DESC LIMIT 1`,
      [studentId, next.curso_id ? String(next.curso_id) : String(levelId)]
    );
    if (already) {
      return ok(res, {
        message: 'Já existe renovação pendente',
        registration_id: already.id,
        already_exists: true,
      });
    }

    const course = await one<any>('SELECT codigo FROM courses WHERE id = $1', [next.curso_id]);
    const courseCode = course?.codigo || String(next.curso_id || 'MAT');
    const count = await one<any>(
      `SELECT count(*)::int AS total FROM registrations WHERE course_id = $1`,
      [courseCode]
    );
    const enrollmentNumber = `${courseCode}${nowYear()}${String((count?.total || 0) + 1).padStart(2, '0')}`;
    const student = await one<any>('SELECT username FROM students WHERE id = $1', [studentId]);

    const created = await one<any>(
      `INSERT INTO registrations
        (student_id, course_id, period, enrollment_date, status, payment_status,
         enrollment_fee, monthly_fee, username, enrollment_number, observations)
       VALUES ($1,$2,$3,CURRENT_DATE,'pending','pending',$4,$5,$6,$7,$8)
       RETURNING *`,
      [
        studentId,
        courseCode,
        nullable(body.period),
        Number(body.enrollment_fee || 0),
        Number(body.monthly_fee || 0),
        student?.username ?? null,
        enrollmentNumber,
        'Renovação de nível',
      ]
    );

    return ok(res, {
      message: 'Renovação criada (pendente de confirmação)',
      registration_id: created?.id,
      enrollment_number: enrollmentNumber,
      next_level_id: next.id,
      next_level_name: next.nome,
    });
  }

  if (action === 'confirmar_renovacao') {
    const registrationId = Number(body.registration_id);
    const turmaDestinoId = Number(body.turma_destino_id);
    if (!registrationId || !turmaDestinoId) {
      throw new HttpError(422, 'registration_id e turma_destino_id são obrigatórios');
    }

    const result = await tx(async (client) => {
      const regRes = await client.query('SELECT * FROM registrations WHERE id = $1', [registrationId]);
      const registration = regRes.rows[0];
      if (!registration) throw new HttpError(404, 'Matrícula não encontrada');

      await client.query(
        `UPDATE registrations SET status = 'active', payment_status = $1, class_id = $2, updated_at = now()
         WHERE id = $3`,
        [str(body.payment_status, 'pending'), turmaDestinoId, registrationId]
      );

      await client.query(
        `INSERT INTO turma_estudantes (turma_id, student_id)
         VALUES ($1,$2) ON CONFLICT (turma_id, student_id) DO UPDATE SET status = 'ativo'`,
        [turmaDestinoId, registration.student_id]
      );

      const turmaRes = await client.query('SELECT nivel_id FROM turmas WHERE id = $1', [turmaDestinoId]);
      const nivelId = turmaRes.rows[0]?.nivel_id;

      await client.query(
        `UPDATE student_level_progress
         SET status = 'passed', end_date = CURRENT_DATE, updated_at = now()
         WHERE student_id = $1 AND level_id = $2 AND status IN ('awaiting_renewal','recovery')`,
        [registration.student_id, levelId]
      );

      if (nivelId) {
        const existing = await client.query(
          `SELECT id FROM student_level_progress WHERE student_id = $1 AND level_id = $2
           AND status = 'in_progress' LIMIT 1`,
          [registration.student_id, nivelId]
        );
        if (!existing.rowCount) {
          const maxAttempt = await client.query(
            `SELECT COALESCE(max(attempt), 0)::int AS attempt FROM student_level_progress
             WHERE student_id = $1 AND level_id = $2`,
            [registration.student_id, nivelId]
          );
          await client.query(
            `INSERT INTO student_level_progress
              (student_id, level_id, class_id, attempt, status, start_date)
             VALUES ($1,$2,$3,$4,'in_progress',CURRENT_DATE)`,
            [registration.student_id, nivelId, turmaDestinoId, (maxAttempt.rows[0]?.attempt || 0) + 1]
          );
        }
      }

      return nivelId;
    });

    return ok(res, { message: 'Renovação confirmada', nivel_id: result });
  }

  if (action === 'promote') {
    const next = await nextLevelOf(levelId);
    await query(
      `UPDATE student_level_progress
       SET status = 'passed', end_date = CURRENT_DATE, updated_at = now()
       WHERE student_id = $1 AND level_id = $2 AND status <> 'passed'`,
      [studentId, levelId]
    );

    if (!next) {
      return ok(res, { message: 'Curso concluído', course_completed: true });
    }

    const existing = await one<any>(
      `SELECT id FROM student_level_progress
       WHERE student_id = $1 AND level_id = $2 AND status = 'in_progress' LIMIT 1`,
      [studentId, next.id]
    );
    if (!existing) {
      await query(
        `INSERT INTO student_level_progress
          (student_id, level_id, class_id, attempt, status, start_date)
         VALUES ($1,$2,$3,1,'in_progress',CURRENT_DATE)`,
        [studentId, next.id, body.dest_class_id ? Number(body.dest_class_id) : null]
      );
    }

    return ok(res, { message: `Promovido para ${next.nome}`, next_level: next.nome });
  }

  if (action === 'fail') {
    await query(
      `UPDATE student_level_progress
       SET status = 'failed', end_date = CURRENT_DATE, updated_at = now()
       WHERE student_id = $1 AND level_id = $2 AND status IN ('in_progress','recovery')`,
      [studentId, levelId]
    );
    return ok(res, { message: 'Nível marcado como reprovado' });
  }

  if (action === 'repeat') {
    const maxAttempt = await one<any>(
      `SELECT COALESCE(max(attempt), 0)::int AS attempt FROM student_level_progress
       WHERE student_id = $1 AND level_id = $2`,
      [studentId, levelId]
    );
    await query(
      `UPDATE student_level_progress SET status = 'failed', end_date = CURRENT_DATE, updated_at = now()
       WHERE student_id = $1 AND level_id = $2 AND status IN ('in_progress','recovery')`,
      [studentId, levelId]
    );
    const attempt = (maxAttempt?.attempt || 0) + 1;
    await query(
      `INSERT INTO student_level_progress
        (student_id, level_id, class_id, attempt, status, start_date)
       VALUES ($1,$2,$3,$4,'in_progress',CURRENT_DATE)`,
      [studentId, levelId, body.class_id ? Number(body.class_id) : null, attempt]
    );
    return ok(res, { message: 'Nível repetido', attempt });
  }

  if (action === 'withdraw') {
    await query(
      `UPDATE student_level_progress
       SET status = 'withdrawn', end_date = CURRENT_DATE, updated_at = now()
       WHERE student_id = $1 AND level_id = $2 AND status IN ('in_progress','recovery')`,
      [studentId, levelId]
    );
    return ok(res, { message: 'Desistência registada' });
  }

  throw new HttpError(400, `Ação desconhecida: ${action}`);
});
