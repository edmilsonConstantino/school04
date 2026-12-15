import { one, query } from '../db';
import { HttpError, ok, register, str } from '../http';

function nullable(value: any) {
  const s = value === null || value === undefined ? '' : String(value).trim();
  return s === '' ? null : s;
}

// ─── CURSOS ─────────────────────────────────────────────────────────────────

const COURSE_SELECT = `
  SELECT c.*, cat.name AS categoria_nome
  FROM courses c
  LEFT JOIN categories cat ON cat.id = c.categoria_id
`;

const COURSE_WRITABLE = [
  'nome',
  'codigo',
  'tipo_curso',
  'duracao_valor',
  'regime',
  'tem_niveis',
  'usar_taxa_padrao',
  'mensalidade',
  'taxa_matricula',
  'propina_fixa',
  'permite_bolsa',
  'categoria_id',
  'num_avaliacoes',
  'tem_avaliacao_final',
  'status',
  'observacoes',
];

register('GET', '/api/cursos.php', async ({ url, res }) => {
  const id = url.searchParams.get('id');
  const params: any[] = [];
  const where = id ? 'WHERE c.id = $1' : '';
  if (id) params.push(Number(id));

  const rows = await query<any>(`${COURSE_SELECT} ${where} ORDER BY c.nome ASC`, params);
  ok(res, { data: rows, total: rows.length });
});

register(
  'POST',
  '/api/cursos.php',
  async ({ body, res }) => {
    const nome = str(body.nome).trim();
    const codigo = str(body.codigo).trim().toUpperCase();
    if (!nome) throw new HttpError(422, 'O nome do curso é obrigatório', 'nome');
    if (!codigo) throw new HttpError(422, 'O código do curso é obrigatório', 'codigo');

    try {
      const numAvaliacoes = Math.min(6, Math.max(1, Number(body.num_avaliacoes ?? 4) || 4));
      const temAvaliacaoFinal = body.tem_avaliacao_final !== false;

      const created = await one<any>(
        `INSERT INTO courses
          (nome, codigo, tipo_curso, duracao_valor, regime, tem_niveis, usar_taxa_padrao,
           mensalidade, taxa_matricula, propina_fixa, permite_bolsa, categoria_id,
           num_avaliacoes, tem_avaliacao_final, status, observacoes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
         RETURNING *`,
        [
          nome,
          codigo,
          str(body.tipo_curso, 'tecnico'),
          Number(body.duracao_valor || 6),
          str(body.regime, 'laboral'),
          !!body.tem_niveis,
          body.usar_taxa_padrao !== false,
          Number(body.mensalidade || 0),
          Number(body.taxa_matricula || 0),
          body.propina_fixa !== false,
          !!body.permite_bolsa,
          body.categoria_id ? Number(body.categoria_id) : null,
          numAvaliacoes,
          temAvaliacaoFinal,
          str(body.status, 'ativo'),
          nullable(body.observacoes),
        ]
      );

      ok(res, { message: 'Curso criado com sucesso', data: created });
    } catch (error: any) {
      if (error?.code === '23505') throw new HttpError(409, 'Já existe um curso com este código', 'codigo');
      throw error;
    }
  },
  { roles: ['admin', 'academic_admin'] }
);

register('PUT', '/api/cursos.php', async ({ body, res }) => {
  const id = Number(body.id);
  if (!id) throw new HttpError(422, 'id é obrigatório');

  const sets: string[] = [];
  const params: any[] = [];
  for (const column of COURSE_WRITABLE) {
    if (body[column] === undefined) continue;
    let value = body[column] === '' ? null : body[column];
    if (column === 'num_avaliacoes') {
      value = Math.min(6, Math.max(1, Number(value || 4)));
    } else if (column === 'tem_avaliacao_final') {
      value = Boolean(value);
    }
    params.push(value);
    sets.push(`${column} = $${params.length}`);
  }
  if (!sets.length) throw new HttpError(422, 'Nada para atualizar');

  params.push(id);
  const updated = await one<any>(
    `UPDATE courses SET ${sets.join(', ')}, updated_at = now() WHERE id = $${params.length} RETURNING *`,
    params
  );
  if (!updated) throw new HttpError(404, 'Curso não encontrado');

  ok(res, { message: 'Curso atualizado com sucesso', data: updated });
});

register(
  'DELETE',
  '/api/cursos.php',
  async ({ body, url, res }) => {
    const id = Number(body.id ?? url.searchParams.get('id'));
    if (!id) throw new HttpError(422, 'id é obrigatório');

    const inUse = await one<any>('SELECT count(*)::int AS total FROM turmas WHERE curso_id = (SELECT codigo FROM courses WHERE id = $1)', [id]);
    if (inUse && inUse.total > 0) {
      const updated = await one<any>(
        `UPDATE courses SET status = 'inativo', updated_at = now() WHERE id = $1 RETURNING id`,
        [id]
      );
      if (!updated) throw new HttpError(404, 'Curso não encontrado');
      return ok(res, { message: 'Curso tem turmas associadas — foi apenas desativado' });
    }

    const deleted = await one<any>('DELETE FROM courses WHERE id = $1 RETURNING id', [id]);
    if (!deleted) throw new HttpError(404, 'Curso não encontrado');
    ok(res, { message: 'Curso removido' });
  },
  { roles: ['admin', 'academic_admin'] }
);

// ─── CATEGORIAS ─────────────────────────────────────────────────────────────

register('GET', '/api/categorias.php', async ({ url, res }) => {
  const id = url.searchParams.get('id');
  const params: any[] = [];
  const where = id ? 'WHERE id = $1' : '';
  if (id) params.push(Number(id));

  const rows = await query<any>(`SELECT * FROM categories ${where} ORDER BY name ASC`, params);
  ok(res, { data: rows, total: rows.length });
});

register('POST', '/api/categorias.php', async ({ body, res }) => {
  const name = str(body.name ?? body.nome).trim();
  if (!name) throw new HttpError(422, 'O nome da categoria é obrigatório', 'name');

  const created = await one<any>(
    `INSERT INTO categories (name, description, has_levels, duration_months, level_type, predefined_levels, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [
      name,
      nullable(body.description),
      !!body.has_levels,
      body.duration_months ? Number(body.duration_months) : null,
      str(body.level_type, 'numbered'),
      JSON.stringify(body.predefined_levels || []),
      str(body.status, 'active'),
    ]
  );

  ok(res, { message: 'Categoria criada com sucesso', data: created });
});

register('PUT', '/api/categorias.php', async ({ body, res }) => {
  const id = Number(body.id);
  if (!id) throw new HttpError(422, 'id é obrigatório');

  const fields: Array<[string, any]> = [];
  if (body.name !== undefined) fields.push(['name', body.name]);
  if (body.description !== undefined) fields.push(['description', nullable(body.description)]);
  if (body.has_levels !== undefined) fields.push(['has_levels', !!body.has_levels]);
  if (body.duration_months !== undefined) fields.push(['duration_months', body.duration_months ? Number(body.duration_months) : null]);
  if (body.level_type !== undefined) fields.push(['level_type', body.level_type]);
  if (body.predefined_levels !== undefined) fields.push(['predefined_levels', JSON.stringify(body.predefined_levels || [])]);
  if (body.status !== undefined) fields.push(['status', body.status]);

  if (!fields.length) throw new HttpError(422, 'Nada para atualizar');

  const params = fields.map(([, value]) => value);
  const sets = fields.map(([column], index) => `${column} = $${index + 1}`);
  params.push(id);

  const updated = await one<any>(
    `UPDATE categories SET ${sets.join(', ')}, updated_at = now() WHERE id = $${params.length} RETURNING *`,
    params
  );
  if (!updated) throw new HttpError(404, 'Categoria não encontrada');

  ok(res, { message: 'Categoria atualizada com sucesso', data: updated });
});

register('DELETE', '/api/categorias.php', async ({ body, url, res }) => {
  const id = Number(body.id ?? url.searchParams.get('id'));
  if (!id) throw new HttpError(422, 'id é obrigatório');
  const deleted = await one<any>('DELETE FROM categories WHERE id = $1 RETURNING id', [id]);
  if (!deleted) throw new HttpError(404, 'Categoria não encontrada');
  ok(res, { message: 'Categoria removida' });
});

// ─── NÍVEIS ─────────────────────────────────────────────────────────────────

register('GET', '/api/niveis.php', async ({ url, res }) => {
  const id = url.searchParams.get('id');
  const cursoId = url.searchParams.get('curso_id');
  const params: any[] = [];
  const conditions: string[] = [];

  if (id) {
    params.push(Number(id));
    conditions.push(`id = $${params.length}`);
  }
  if (cursoId) {
    params.push(Number(cursoId));
    conditions.push(`curso_id = $${params.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await query<any>(
    `SELECT * FROM niveis ${where} ORDER BY curso_id ASC, ordem ASC, nivel ASC`,
    params
  );

  ok(res, { data: rows, total: rows.length });
});

register('POST', '/api/niveis.php', async ({ body, res }) => {
  const nome = str(body.nome).trim();
  if (!nome) throw new HttpError(422, 'O nome do nível é obrigatório', 'nome');

  const created = await one<any>(
    `INSERT INTO niveis
      (curso_id, nivel, nome, descricao, duracao_meses, ordem, prerequisito_nivel_id, modulos, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [
      body.curso_id ? Number(body.curso_id) : null,
      Number(body.nivel || body.ordem || 1),
      nome,
      nullable(body.descricao ?? body.description),
      Number(body.duracao_meses || 6),
      Number(body.ordem || body.nivel || 1),
      body.prerequisito_nivel_id ? Number(body.prerequisito_nivel_id) : null,
      JSON.stringify(body.modulos || []),
      str(body.status, 'ativo'),
    ]
  );

  ok(res, { message: 'Nível criado com sucesso', data: created });
});

register('PUT', '/api/niveis.php', async ({ body, res }) => {
  const id = Number(body.id);
  if (!id) throw new HttpError(422, 'id é obrigatório');

  const fields: Array<[string, any]> = [];
  if (body.nivel !== undefined) fields.push(['nivel', Number(body.nivel)]);
  if (body.nome !== undefined) fields.push(['nome', body.nome]);
  if (body.descricao !== undefined) fields.push(['descricao', nullable(body.descricao)]);
  if (body.duracao_meses !== undefined) fields.push(['duracao_meses', Number(body.duracao_meses)]);
  if (body.ordem !== undefined) fields.push(['ordem', Number(body.ordem)]);
  if (body.prerequisito_nivel_id !== undefined) {
    fields.push(['prerequisito_nivel_id', body.prerequisito_nivel_id ? Number(body.prerequisito_nivel_id) : null]);
  }
  if (body.modulos !== undefined) fields.push(['modulos', JSON.stringify(body.modulos || [])]);
  if (body.status !== undefined) fields.push(['status', body.status]);

  if (!fields.length) throw new HttpError(422, 'Nada para atualizar');

  const params = fields.map(([, value]) => value);
  const sets = fields.map(([column], index) => `${column} = $${index + 1}`);
  params.push(id);

  const updated = await one<any>(
    `UPDATE niveis SET ${sets.join(', ')}, updated_at = now() WHERE id = $${params.length} RETURNING *`,
    params
  );
  if (!updated) throw new HttpError(404, 'Nível não encontrado');

  ok(res, { message: 'Nível atualizado com sucesso', data: updated });
});

register('DELETE', '/api/niveis.php', async ({ body, url, res }) => {
  const id = Number(body.id ?? url.searchParams.get('id'));
  if (!id) throw new HttpError(422, 'id é obrigatório');
  const deleted = await one<any>('DELETE FROM niveis WHERE id = $1 RETURNING id', [id]);
  if (!deleted) throw new HttpError(404, 'Nível não encontrado');
  ok(res, { message: 'Nível removido' });
});
