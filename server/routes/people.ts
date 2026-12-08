import { one, query, tx } from '../db';
import { hashPassword, randomPassword } from '../auth';
import { HttpError, intParam, num, ok, register, send, str } from '../http';

function pad(id: number | string, size = 3) {
  return String(id).padStart(size, '0');
}

function nullable(value: any) {
  const s = value === null || value === undefined ? '' : String(value).trim();
  return s === '' ? null : s;
}

const STUDENT_SELECT = `
  SELECT s.*, COALESCE(s.username, u.username) AS username,
         u.email AS login_email, u.status AS user_status,
         c.nome AS curso_nome,
         CASE WHEN EXISTS (
           SELECT 1 FROM registrations r
           WHERE r.student_id = s.id AND r.status <> 'cancelled'
         ) THEN 1 ELSE 0 END AS has_registration
  FROM students s
  JOIN users u ON u.id = s.id
  LEFT JOIN courses c ON c.codigo = s.curso_id
`;

const STUDENT_WRITABLE: Record<string, string> = {
  name: 'name',
  email: 'email',
  phone: 'phone',
  birth_date: 'birth_date',
  address: 'address',
  bi_number: 'bi_number',
  gender: 'gender',
  curso_id: 'curso_id',
  curso: 'curso',
  enrollment_year: 'enrollment_year',
  emergency_contact_1: 'emergency_contact_1',
  emergency_contact_2: 'emergency_contact_2',
  notes: 'notes',
  status: 'status',
  username: 'username',
};

// ─── LISTAR / OBTER ─────────────────────────────────────────────────────────

register('GET', '/api/students.php', async ({ url, res }) => {
  const id = url.searchParams.get('id');

  if (id) {
    const rows = await query<any>(`${STUDENT_SELECT} WHERE s.id = $1`, [Number(id)]);
    return send(res, 200, rows);
  }

  const conditions: string[] = [];
  const params: any[] = [];

  const status = url.searchParams.get('status');
  if (status) {
    params.push(status);
    conditions.push(`s.status = $${params.length}`);
  }

  const curso = url.searchParams.get('curso_id');
  if (curso) {
    params.push(curso);
    conditions.push(`s.curso_id = $${params.length}`);
  }

  const search = url.searchParams.get('search');
  if (search) {
    params.push(`%${search}%`);
    conditions.push(
      `(s.name ILIKE $${params.length} OR s.email ILIKE $${params.length}
        OR s.bi_number ILIKE $${params.length} OR s.username ILIKE $${params.length})`
    );
  }

  const classId = url.searchParams.get('class_id');
  if (classId) {
    params.push(Number(classId));
    conditions.push(
      `EXISTS (SELECT 1 FROM turma_estudantes te WHERE te.student_id = s.id AND te.turma_id = $${params.length})`
    );
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await query<any>(`${STUDENT_SELECT} ${where} ORDER BY s.created_at DESC`, params);

  const withCredentials = url.searchParams.get('with_credentials') === 'true';
  const data = withCredentials
    ? rows.map((row) => ({ ...row, credentials: { username: row.username } }))
    : rows;

  ok(res, { data, total: data.length });
});

// ─── CRIAR ──────────────────────────────────────────────────────────────────

register(
  'POST',
  '/api/students.php',
  async ({ body, res }) => {
    const name = str(body.name ?? body.nome).trim();
    if (!name) throw new HttpError(422, 'O nome é obrigatório', 'name');

    const password = str(body.password ?? body.senha) || randomPassword(8);
    const email = nullable(body.email)?.toLowerCase() ?? null;
    const usernameInput = str(body.username).trim();
    const status = str(body.status, 'ativo');

    const senha_hash = await hashPassword(password);
    const tempUsername = `tmp_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

    try {
      const result = await tx(async (client) => {
        const userRes = await client.query(
          `INSERT INTO users (nome, email, username, senha_hash, role, status, must_change_password)
           VALUES ($1,$2,$3,$4,'student','active',TRUE) RETURNING id`,
          [name, email, tempUsername, senha_hash]
        );
        const userId = Number(userRes.rows[0].id);
        const username = usernameInput || `STD${pad(userId)}`;

        await client.query('UPDATE users SET username = $1 WHERE id = $2', [username, userId]);

        const studentRes = await client.query(
          `INSERT INTO students
            (id, name, email, phone, birth_date, address, bi_number, gender, curso_id, curso,
             username, enrollment_year, emergency_contact_1, emergency_contact_2, notes, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
           RETURNING *`,
          [
            userId,
            name,
            email,
            nullable(body.phone),
            nullable(body.birth_date),
            nullable(body.address),
            nullable(body.bi_number),
            nullable(body.gender),
            nullable(body.curso_id),
            nullable(body.curso),
            username,
            num(body.enrollment_year, new Date().getFullYear()),
            nullable(body.emergency_contact_1),
            nullable(body.emergency_contact_2),
            nullable(body.notes),
            status,
          ]
        );

        const classId = intParam(body.class_id);
        if (classId) {
          await client.query(
            `INSERT INTO turma_estudantes (turma_id, student_id)
             VALUES ($1,$2) ON CONFLICT (turma_id, student_id) DO NOTHING`,
            [classId, userId]
          );
        }

        return { student: studentRes.rows[0], username };
      });

      ok(res, {
        message: 'Estudante criado com sucesso',
        id: Number(result.student.id),
        data: result.student,
        credentials: { username: result.username, password },
      });
    } catch (error: any) {
      if (error?.code === '23505') {
        const detail = String(error.detail || '');
        if (detail.includes('email')) throw new HttpError(409, 'Já existe um utilizador com este e-mail', 'email');
        if (detail.includes('username')) throw new HttpError(409, 'Username já existe', 'username');
        throw new HttpError(409, 'Dados duplicados');
      }
      throw error;
    }
  },
  { roles: ['admin', 'academic_admin'] }
);

// ─── ATUALIZAR ──────────────────────────────────────────────────────────────

register('PUT', '/api/students.php', async ({ body, res }) => {
  const id = Number(body.id);
  if (!id) throw new HttpError(422, 'id é obrigatório');

  const password = str(body.password ?? body.senha);
  const username = str(body.username).trim();
  const email = body.email !== undefined ? nullable(body.email)?.toLowerCase() : undefined;

  const sets: string[] = [];
  const params: any[] = [];
  const push = (column: string, value: any) => {
    if (value === undefined) return;
    params.push(value);
    sets.push(`${column} = $${params.length}`);
  };

  for (const [key, column] of Object.entries(STUDENT_WRITABLE)) {
    if (key === 'username') continue;
    if (body[key] !== undefined) {
      push(column, ['birth_date', 'gender', 'enrollment_year'].includes(key) ? nullable(body[key]) : body[key]);
    }
  }
  if (body.name === undefined && body.nome !== undefined) push('name', body.nome);
  if (username) push('username', username);

  const userSets: string[] = [];
  const userParams: any[] = [];
  const pushUser = (column: string, value: any) => {
    userParams.push(value);
    userSets.push(`${column} = $${userParams.length}`);
  };

  if (body.name !== undefined || body.nome !== undefined) {
    pushUser('nome', str(body.name ?? body.nome));
  }
  if (email !== undefined) pushUser('email', email);
  if (username) pushUser('username', username);
  if (body.status !== undefined) {
    pushUser('status', body.status === 'ativo' ? 'active' : body.status === 'inativo' ? 'inactive' : body.status);
  }
  if (password) {
    pushUser('senha_hash', await hashPassword(password));
    userSets.push('must_change_password = TRUE');
  }

  try {
    await tx(async (client) => {
      if (sets.length) {
        params.push(id, 'now()');
        await client.query(
          `UPDATE students SET ${sets.join(', ')}, updated_at = $${params.length}
           WHERE id = $${params.length - 1}`,
          params
        );
      }
      if (userSets.length) {
        userParams.push(id);
        await client.query(
          `UPDATE users SET ${userSets.join(', ')}, updated_at = now() WHERE id = $${userParams.length}`,
          userParams
        );
      }
    });
  } catch (error: any) {
    if (error?.code === '23505') throw new HttpError(409, 'E-mail ou username já existe');
    throw error;
  }

  ok(res, { message: 'Estudante atualizado com sucesso' });
});

// ─── REMOVER (soft delete) ──────────────────────────────────────────────────

register('DELETE', '/api/students.php', async ({ body, url, res }) => {
  const id = Number(body.id ?? url.searchParams.get('id'));
  if (!id) throw new HttpError(422, 'id é obrigatório');

  await tx(async (client) => {
    const result = await client.query(
      `UPDATE students SET status = 'inativo', updated_at = now() WHERE id = $1 RETURNING id`,
      [id]
    );
    if (!result.rowCount) throw new HttpError(404, 'Estudante não encontrado');
    await client.query(`UPDATE users SET status = 'inactive', updated_at = now() WHERE id = $1`, [id]);
    await client.query(
      `UPDATE turma_estudantes SET status = 'inativo' WHERE student_id = $1`,
      [id]
    );
  });

  ok(res, { message: 'Estudante removido' });
});

// ─── DOCENTES ───────────────────────────────────────────────────────────────

const TEACHER_SELECT = `
  SELECT t.*, u.username, u.status AS user_status, u.created_at
  FROM teachers t
  JOIN users u ON u.id = t.id
`;

register('GET', '/api/professores.php', async ({ url, res }) => {
  const id = url.searchParams.get('id');
  const params: any[] = [];
  const where = id ? `WHERE t.id = $1` : '';
  if (id) params.push(Number(id));

  const rows = await query<any>(
    `${TEACHER_SELECT} ${where} ORDER BY t.nome ASC`,
    params
  );

  ok(res, { data: rows, total: rows.length });
});

register(
  'POST',
  '/api/professores.php',
  async ({ body, res }) => {
    const nome = str(body.nome ?? body.name).trim();
    if (!nome) throw new HttpError(422, 'O nome é obrigatório', 'nome');

    const password = str(body.password ?? body.senha) || randomPassword(8);
    const email = nullable(body.email)?.toLowerCase() ?? null;
    const usernameInput = str(body.username).trim();
    const senha_hash = await hashPassword(password);
    const tempUsername = `tmp_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

    try {
      const result = await tx(async (client) => {
        const userRes = await client.query(
          `INSERT INTO users (nome, email, username, senha_hash, role, status, must_change_password)
           VALUES ($1,$2,$3,$4,'teacher','active',TRUE) RETURNING id`,
          [nome, email, tempUsername, senha_hash]
        );
        const userId = Number(userRes.rows[0].id);
        const username = usernameInput || `DOC${pad(userId)}`;
        await client.query('UPDATE users SET username = $1 WHERE id = $2', [username, userId]);

        const teacherRes = await client.query(
          `INSERT INTO teachers
            (id, nome, email, telefone, genero, especialidade, data_nascimento, endereco,
             cursos, turnos, tipo_contrato, data_inicio, contato_emergencia, observacoes, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
           RETURNING *`,
          [
            userId,
            nome,
            email,
            nullable(body.telefone ?? body.phone),
            nullable(body.genero),
            nullable(body.especialidade),
            nullable(body.data_nascimento),
            nullable(body.endereco),
            nullable(body.cursos),
            nullable(body.turnos),
            str(body.tipo_contrato, 'tempo_integral'),
            nullable(body.data_inicio) || new Date().toISOString().slice(0, 10),
            nullable(body.contato_emergencia),
            nullable(body.observacoes),
            str(body.status, 'ativo'),
          ]
        );

        return { teacher: teacherRes.rows[0], username };
      });

      ok(res, {
        message: 'Docente criado com sucesso',
        id: Number(result.teacher.id),
        data: result.teacher,
        credentials: { username: result.username, password },
      });
    } catch (error: any) {
      if (error?.code === '23505') throw new HttpError(409, 'E-mail ou username já existe');
      throw error;
    }
  },
  { roles: ['admin', 'academic_admin'] }
);

const TEACHER_WRITABLE = [
  'nome',
  'telefone',
  'genero',
  'especialidade',
  'data_nascimento',
  'endereco',
  'cursos',
  'turnos',
  'tipo_contrato',
  'data_inicio',
  'contato_emergencia',
  'observacoes',
  'status',
];

register('PUT', '/api/professores.php', async ({ body, res }) => {
  const id = Number(body.id);
  if (!id) throw new HttpError(422, 'id é obrigatório');

  const sets: string[] = [];
  const params: any[] = [];
  for (const column of TEACHER_WRITABLE) {
    if (body[column] === undefined) continue;
    params.push(['data_nascimento', 'data_inicio', 'genero'].includes(column) ? nullable(body[column]) : body[column]);
    sets.push(`${column} = $${params.length}`);
  }

  const username = str(body.username).trim();
  if (username) {
    params.push(username);
    sets.push(`username = $${params.length}`);
  }

  const email = body.email !== undefined ? nullable(body.email)?.toLowerCase() : undefined;
  if (body.password || body.senha || email !== undefined || username || body.status !== undefined) {
    const userSets: string[] = [];
    const userParams: any[] = [];
    if (email !== undefined) {
      userParams.push(email);
      userSets.push(`email = $${userParams.length}`);
    }
    if (username) {
      userParams.push(username);
      userSets.push(`username = $${userParams.length}`);
    }
    if (body.nome) {
      userParams.push(body.nome);
      userSets.push(`nome = $${userParams.length}`);
    }
    if (body.status !== undefined) {
      userParams.push(body.status === 'ativo' ? 'active' : 'inactive');
      userSets.push(`status = $${userParams.length}`);
    }
    if (body.password || body.senha) {
      userParams.push(await hashPassword(str(body.password ?? body.senha)));
      userSets.push(`senha_hash = $${userParams.length}`);
      userSets.push('must_change_password = TRUE');
    }
    if (userSets.length) {
      userParams.push(id);
      await query(
        `UPDATE users SET ${userSets.join(', ')}, updated_at = now() WHERE id = $${userParams.length}`,
        userParams
      );
    }
  }

  if (!sets.length) {
    return ok(res, { message: 'Nada para atualizar' });
  }

  params.push(id);
  await query(
    `UPDATE teachers SET ${sets.join(', ')}, updated_at = now() WHERE id = $${params.length}`,
    params
  );

  ok(res, { message: 'Docente atualizado com sucesso' });
});

register(
  'DELETE',
  '/api/professores.php',
  async ({ body, url, res }) => {
    const id = Number(body.id ?? url.searchParams.get('id'));
    if (!id) throw new HttpError(422, 'id é obrigatório');

    await tx(async (client) => {
      const result = await client.query(
        `UPDATE teachers SET status = 'inativo', updated_at = now() WHERE id = $1 RETURNING id`,
        [id]
      );
      if (!result.rowCount) throw new HttpError(404, 'Docente não encontrado');
      await client.query(`UPDATE users SET status = 'inactive', updated_at = now() WHERE id = $1`, [id]);
    });

    ok(res, { message: 'Docente removido' });
  },
  { roles: ['admin', 'academic_admin'] }
);
