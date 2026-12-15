import { one, query, tx } from '../db';
import { HttpError, ok, register, send, str } from '../http';
import { resolveEffectiveGradePeriods } from './calendar';

function nullable(value: any) {
  const s = value === null || value === undefined ? '' : String(value).trim();
  return s === '' ? null : s;
}

function timeOrZero(value: any) {
  const s = str(value).trim();
  if (!s) return '00:00:00';
  return s.length === 5 ? `${s}:00` : s;
}

const CLASS_SELECT = `
  SELECT t.*,
         p.nome AS professor_nome,
         c.nome AS curso_nome,
         c.codigo AS curso_codigo,
         n.nome AS nivel_nome,
         n.nivel AS nivel,
         (SELECT count(*)::int FROM turma_estudantes te
           WHERE te.turma_id = t.id AND te.status = 'ativo') AS vagas_ocupadas
  FROM turmas t
  LEFT JOIN teachers p ON p.id = t.professor_id
  LEFT JOIN courses c ON c.codigo = t.curso_id
  LEFT JOIN niveis n ON n.id = t.nivel_id
`;

async function getClass(id: number) {
  return one<any>(`${CLASS_SELECT} WHERE t.id = $1`, [id]);
}

async function listStudents(turmaId: number) {
  return query<any>(
    `SELECT s.*, s.name AS nome, s.phone AS telefone, te.enrolled_at AS data_matricula,
            COALESCE((SELECT avg(g.final_grade) FROM grades g
                       WHERE g.student_id = s.id AND g.class_id = $1), 0) AS nota_final,
            COALESCE((SELECT avg(g.attendance) FROM grades g
                       WHERE g.student_id = s.id AND g.class_id = $1), 0) AS frequencia
     FROM turma_estudantes te
     JOIN students s ON s.id = te.student_id
     WHERE te.turma_id = $1 AND te.status = 'ativo'
     ORDER BY s.name ASC`,
    [turmaId]
  );
}

async function enrollStudents(client: any, turmaId: number, studentIds: number[]) {
  for (const studentId of studentIds) {
    if (!Number.isFinite(studentId)) continue;
    await client.query(
      `INSERT INTO turma_estudantes (turma_id, student_id)
       VALUES ($1,$2) ON CONFLICT (turma_id, student_id) DO UPDATE SET status = 'ativo'`,
      [turmaId, studentId]
    );
  }
}

// ─── LISTAR ─────────────────────────────────────────────────────────────────

register('GET', '/api/turmas.php', async ({ url, res }) => {
  const action = url.searchParams.get('action');

  if (action === 'get_students') {
    const turmaId = Number(url.searchParams.get('turma_id'));
    if (!turmaId) throw new HttpError(422, 'turma_id é obrigatório');
    return ok(res, { data: await listStudents(turmaId) });
  }

  if (action === 'get_available_students') {
    const turmaId = Number(url.searchParams.get('turma_id'));
    const cursoId = url.searchParams.get('curso_id');
    const params: any[] = [];
    const conditions = [
      `s.status = 'ativo'`,
      `NOT EXISTS (SELECT 1 FROM turma_estudantes te WHERE te.turma_id = $1 AND te.student_id = s.id)`,
    ];
    params.push(turmaId || 0);
    if (cursoId) {
      params.push(cursoId);
      conditions.push(`(s.curso_id = $${params.length} OR s.curso_id IS NULL)`);
    }
    const rows = await query<any>(
      `SELECT s.id, s.name, s.name AS nome, s.email, s.phone, s.curso_id, s.status
       FROM students s WHERE ${conditions.join(' AND ')} ORDER BY s.name ASC`,
      params
    );
    return ok(res, { data: rows });
  }

  if (action === 'get_available_students_for_new_class') {
    const cursoId = url.searchParams.get('curso_id');
    const turno = url.searchParams.get('turno');
    const params: any[] = [];
    const conditions = [`s.status = 'ativo'`];

    if (cursoId) {
      params.push(cursoId);
      conditions.push(`(s.curso_id = $${params.length} OR s.curso_id IS NULL)`);
    }
    if (turno) {
      params.push(turno);
      conditions.push(
        `NOT EXISTS (
           SELECT 1 FROM turma_estudantes te
           JOIN turmas t2 ON t2.id = te.turma_id
           WHERE te.student_id = s.id AND t2.turno = $${params.length} AND t2.status = 'ativo'
         )`
      );
    } else {
      conditions.push(
        `NOT EXISTS (SELECT 1 FROM turma_estudantes te WHERE te.student_id = s.id)`
      );
    }

    const rows = await query<any>(
      `SELECT s.id, s.name, s.name AS nome, s.email, s.phone, s.curso_id, s.status
       FROM students s WHERE ${conditions.join(' AND ')} ORDER BY s.name ASC`,
      params
    );
    return ok(res, { data: rows });
  }

  if (action === 'get_grade_periods') {
    const turmaId = Number(url.searchParams.get('turma_id'));
    if (!turmaId) throw new HttpError(422, 'turma_id é obrigatório');
    const resolved = await resolveEffectiveGradePeriods(turmaId);
    return ok(res, { data: resolved.periods });
  }

  const conditions: string[] = [];
  const params: any[] = [];

  const id = url.searchParams.get('id');
  if (id) {
    params.push(Number(id));
    conditions.push(`t.id = $${params.length}`);
  }
  const studentId = url.searchParams.get('student_id');
  if (studentId) {
    params.push(Number(studentId));
    conditions.push(
      `EXISTS (SELECT 1 FROM turma_estudantes te
               WHERE te.turma_id = t.id AND te.student_id = $${params.length} AND te.status = 'ativo')`
    );
  }
  const professorId = url.searchParams.get('professor_id');
  if (professorId) {
    params.push(Number(professorId));
    conditions.push(`t.professor_id = $${params.length}`);
  }
  const cursoId = url.searchParams.get('curso_id');
  if (cursoId) {
    params.push(cursoId);
    conditions.push(`t.curso_id = $${params.length}`);
  }
  const status = url.searchParams.get('status');
  if (status) {
    params.push(status);
    conditions.push(`t.status = $${params.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await query<any>(`${CLASS_SELECT} ${where} ORDER BY t.created_at DESC`, params);
  ok(res, { data: rows, total: rows.length });
});

register('GET', '/api/turmas.php/:id', async ({ params, res }) => {
  const turma = await getClass(Number(params.id));
  if (!turma) throw new HttpError(404, 'Turma não encontrada');
  ok(res, { data: turma });
});

// ─── CRIAR ──────────────────────────────────────────────────────────────────

register(
  'POST',
  '/api/turmas.php',
  async ({ body, res }) => {
    const action = str(body.action);

    if (action === 'save_grade_periods') {
      const turmaId = Number(body.turma_id);
      if (!turmaId) throw new HttpError(422, 'turma_id é obrigatório');
      const periods = Array.isArray(body.periods) ? body.periods : [];

      await tx(async (client) => {
        for (const period of periods) {
          await client.query(
            `INSERT INTO grade_periods (turma_id, period_number, start_date, end_date, is_locked)
             VALUES ($1,$2,$3,$4,$5)
             ON CONFLICT (turma_id, period_number)
             DO UPDATE SET start_date = EXCLUDED.start_date,
                           end_date = EXCLUDED.end_date,
                           is_locked = EXCLUDED.is_locked`,
            [
              turmaId,
              Number(period.period_number),
              nullable(period.start_date),
              nullable(period.end_date),
              period.is_locked ? 1 : 0,
            ]
          );
        }
      });
      return ok(res, { message: 'Períodos de avaliação guardados' });
    }

    if (action === 'add_students') {
      const turmaId = Number(body.turma_id ?? body.turmaId);
      const ids =
        body.student_ids ?? body.studentIds ?? body.estudante_ids ?? body.students ?? [];
      if (!turmaId) throw new HttpError(422, 'turma_id é obrigatório');
      await tx((client) => enrollStudents(client, turmaId, Array.isArray(ids) ? ids.map(Number) : []));
      return ok(res, { message: 'Estudantes adicionados à turma' });
    }

    const nome = str(body.nome ?? body.name).trim();
    if (!nome) throw new HttpError(422, 'O nome da turma é obrigatório', 'nome');

    const codigo =
      str(body.codigo ?? body.code).trim() ||
      `TUR-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;

    try {
      const created = await tx(async (client) => {
        const result = await client.query(
          `INSERT INTO turmas
            (codigo, nome, curso_id, nivel_id, professor_id, semestre, ano_letivo, duracao_meses,
             capacidade_maxima, sala, dias_semana, turno, horario_inicio, horario_fim,
             data_inicio, data_fim, carga_horaria, creditos, observacoes, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
           RETURNING *`,
          [
            codigo,
            nome,
            nullable(body.curso_id ?? body.curso),
            body.nivel_id ? Number(body.nivel_id) : null,
            body.professor_id ? Number(body.professor_id) : null,
            nullable(body.semestre),
            Number(body.ano_letivo || new Date().getFullYear()),
            Number(body.duracao_meses || 6),
            Number(body.capacidade_maxima || body.capacity || 30),
            nullable(body.sala),
            nullable(body.dias_semana),
            str(body.turno, 'manha'),
            timeOrZero(body.horario_inicio),
            timeOrZero(body.horario_fim),
            nullable(body.data_inicio),
            nullable(body.data_fim),
            body.carga_horaria ? Number(body.carga_horaria) : null,
            body.creditos ? Number(body.creditos) : null,
            nullable(body.observacoes),
            str(body.status, 'ativo'),
          ]
        );

        const turmaId = Number(result.rows[0].id);
        const studentIds = Array.isArray(body.estudante_ids)
          ? body.estudante_ids
          : Array.isArray(body.selectedStudentIds)
            ? body.selectedStudentIds
            : [];
        await enrollStudents(client, turmaId, studentIds.map(Number));

        return turmaId;
      });

      ok(res, { message: 'Turma criada com sucesso', data: await getClass(created) });
    } catch (error: any) {
      if (error?.code === '23505') throw new HttpError(409, 'Já existe uma turma com este código', 'codigo');
      throw error;
    }
  },
  { roles: ['admin', 'academic_admin'] }
);

// ─── ATUALIZAR ──────────────────────────────────────────────────────────────

const CLASS_WRITABLE = [
  'codigo',
  'nome',
  'curso_id',
  'edition_id',
  'nivel_id',
  'professor_id',
  'semestre',
  'ano_letivo',
  'duracao_meses',
  'capacidade_maxima',
  'sala',
  'dias_semana',
  'turno',
  'horario_inicio',
  'horario_fim',
  'data_inicio',
  'data_fim',
  'carga_horaria',
  'creditos',
  'observacoes',
  'status',
];

async function updateClass(id: number, body: any) {
  const sets: string[] = [];
  const params: any[] = [];

  for (const column of CLASS_WRITABLE) {
    if (body[column] === undefined) continue;
    let value: any = body[column];
    if (['data_inicio', 'data_fim', 'sala', 'semestre', 'dias_semana', 'observacoes', 'curso_id'].includes(column)) {
      value = nullable(value);
    }
    if (['horario_inicio', 'horario_fim'].includes(column)) value = timeOrZero(value);
    if (['ano_letivo', 'duracao_meses', 'capacidade_maxima', 'carga_horaria', 'creditos', 'nivel_id', 'professor_id', 'edition_id'].includes(column)) {
      value = value === null || value === '' ? null : Number(value);
    }
    params.push(value);
    sets.push(`${column} = $${params.length}`);
  }

  if (!sets.length) return getClass(id);

  params.push(id);
  await query(
    `UPDATE turmas SET ${sets.join(', ')}, updated_at = now() WHERE id = $${params.length}`,
    params
  );
  return getClass(id);
}

register('PUT', '/api/turmas.php', async ({ body, res }) => {
  if (str(body.action) === 'assign_teacher') {
    const turmaId = Number(body.turma_id);
    if (!turmaId) throw new HttpError(422, 'turma_id é obrigatório');
    await query(
      'UPDATE turmas SET professor_id = $1, updated_at = now() WHERE id = $2',
      [body.professor_id ? Number(body.professor_id) : null, turmaId]
    );
    return ok(res, { message: 'Docente atribuído' });
  }

  const id = Number(body.id);
  if (!id) throw new HttpError(422, 'id é obrigatório');
  const updated = await updateClass(id, body);
  if (!updated) throw new HttpError(404, 'Turma não encontrada');
  ok(res, { message: 'Turma atualizada com sucesso', data: updated });
});

register('PUT', '/api/turmas.php/:id', async ({ params, body, res }) => {
  const updated = await updateClass(Number(params.id), body);
  if (!updated) throw new HttpError(404, 'Turma não encontrada');
  ok(res, { message: 'Turma atualizada com sucesso', data: updated });
});

// ─── MATRICULAR / REMOVER ───────────────────────────────────────────────────

register('POST', '/api/turmas.php/:id/enroll_student', async ({ params, body, res }) => {
  const turmaId = Number(params.id);
  const studentId = Number(body.student_id ?? body.studentId);
  if (!turmaId || !studentId) throw new HttpError(422, 'turma e estudante são obrigatórios');

  await tx((client) => enrollStudents(client, turmaId, [studentId]));
  ok(res, { message: 'Estudante matriculado na turma' });
});

register(
  'DELETE',
  '/api/turmas.php/:id',
  async ({ params, res }) => {
    const deleted = await one<any>('DELETE FROM turmas WHERE id = $1 RETURNING id', [Number(params.id)]);
    if (!deleted) throw new HttpError(404, 'Turma não encontrada');
    ok(res, { message: 'Turma removida' });
  },
  { roles: ['admin', 'academic_admin'] }
);

register(
  'DELETE',
  '/api/turmas.php',
  async ({ body, url, res }) => {
    const id = Number(body.id ?? url.searchParams.get('id'));
    if (!id) throw new HttpError(422, 'id é obrigatório');
    const deleted = await one<any>('DELETE FROM turmas WHERE id = $1 RETURNING id', [id]);
    if (!deleted) throw new HttpError(404, 'Turma não encontrada');
    ok(res, { message: 'Turma removida' });
  },
  { roles: ['admin', 'academic_admin'] }
);

export { getClass, listStudents };
