import { one, query, tx } from '../db';
import { HttpError, ok, register, str } from '../http';

function nullable(value: unknown) {
  const s = value === null || value === undefined ? '' : String(value).trim();
  return s === '' ? null : s;
}

export interface CourseEvaluationSpec {
  period_number: number;
  label: string;
  is_final: boolean;
}

export interface CourseEvaluationConfig {
  num_avaliacoes: number;
  tem_avaliacao_final: boolean;
}

export interface EffectiveGradePeriod {
  period_number: number;
  label: string;
  is_final: boolean;
  start_date: string | null;
  end_date: string | null;
  is_locked: number;
  source: 'exception' | 'edition' | 'course' | 'turma' | 'none';
  is_exception: boolean;
  exception_reason: string | null;
  granted_by?: number | null;
  status: 'open' | 'locked' | 'upcoming' | 'expired' | 'unconfigured';
}

export function buildCourseEvaluationSpecs(
  numAvaliacoes: number,
  temAvaliacaoFinal: boolean
): CourseEvaluationSpec[] {
  const count = Math.min(6, Math.max(1, Number(numAvaliacoes) || 4));
  const specs: CourseEvaluationSpec[] = [];
  for (let i = 1; i <= count; i++) {
    specs.push({
      period_number: i,
      label: `${i}ª Avaliação`,
      is_final: false,
    });
  }
  if (temAvaliacaoFinal) {
    specs.push({
      period_number: count + 1,
      label: 'Avaliação Final',
      is_final: true,
    });
  }
  return specs;
}

export async function getCourseEvaluationConfig(
  courseId: string | null | undefined
): Promise<CourseEvaluationConfig> {
  if (!courseId) return { num_avaliacoes: 4, tem_avaliacao_final: true };
  const course = await one<{
    num_avaliacoes?: number | null;
    tem_avaliacao_final?: boolean | null;
  }>('SELECT num_avaliacoes, tem_avaliacao_final FROM courses WHERE codigo = $1', [courseId]);
  return {
    num_avaliacoes: Math.min(6, Math.max(1, Number(course?.num_avaliacoes ?? 4) || 4)),
    tem_avaliacao_final: course?.tem_avaliacao_final !== false,
  };
}

function computePeriodStatus(
  startDate: string | null,
  endDate: string | null,
  isLocked: number
): EffectiveGradePeriod['status'] {
  if (isLocked === 1) return 'locked';
  if (!startDate && !endDate) return 'unconfigured';
  const today = new Date().toISOString().slice(0, 10);
  if (startDate && today < startDate) return 'upcoming';
  if (endDate && today > endDate) return 'expired';
  return 'open';
}

export async function resolveEffectiveGradePeriods(turmaId: number): Promise<{
  turma: Record<string, unknown> | null;
  periods: EffectiveGradePeriod[];
}> {
  const turma = await one<{
    id: number;
    nome: string;
    codigo: string | null;
    curso_id: string | null;
    edition_id: number | null;
    professor_id: number | null;
    professor_nome: string | null;
    turno: string | null;
    status: string | null;
  }>(
    `SELECT t.id, t.nome, t.codigo, t.curso_id, t.edition_id, t.professor_id,
            p.nome AS professor_nome, t.turno, t.status
     FROM turmas t
     LEFT JOIN teachers p ON p.id = t.professor_id
     WHERE t.id = $1`,
    [turmaId]
  );

  if (!turma) return { turma: null, periods: [] };

  const turmaPeriods = await query<{
    period_number: number;
    start_date: string | null;
    end_date: string | null;
    is_locked: number;
    is_exception?: boolean;
    exception_reason?: string | null;
    granted_by?: number | null;
  }>('SELECT * FROM grade_periods WHERE turma_id = $1 ORDER BY period_number ASC', [turmaId]);

  const courseRules = turma.curso_id
    ? await query<{
        edition_id: number | null;
        period_number: number;
        start_date: string | null;
        end_date: string | null;
        is_locked: number;
      }>('SELECT * FROM course_grade_periods WHERE course_id = $1 ORDER BY period_number ASC', [
        turma.curso_id,
      ])
    : [];

  const courseConfig = await getCourseEvaluationConfig(turma.curso_id);
  const specs = buildCourseEvaluationSpecs(
    courseConfig.num_avaliacoes,
    courseConfig.tem_avaliacao_final
  );

  const periods: EffectiveGradePeriod[] = specs.map((spec) => {
    const num = spec.period_number;
    const tRow = turmaPeriods.find((r) => Number(r.period_number) === num);
    const edRow =
      turma.edition_id != null
        ? courseRules.find(
            (r) => Number(r.edition_id) === Number(turma.edition_id) && Number(r.period_number) === num
          )
        : undefined;
    const baseCourseRow = courseRules.find(
      (r) => (r.edition_id === null || r.edition_id === undefined) && Number(r.period_number) === num
    );

    if (tRow && tRow.is_exception) {
      const start = tRow.start_date || null;
      const end = tRow.end_date || null;
      const locked = Number(tRow.is_locked) ? 1 : 0;
      return {
        period_number: num,
        label: spec.label,
        is_final: spec.is_final,
        start_date: start,
        end_date: end,
        is_locked: locked,
        source: 'exception',
        is_exception: true,
        exception_reason: tRow.exception_reason || null,
        granted_by: tRow.granted_by ?? null,
        status: computePeriodStatus(start, end, locked),
      };
    }

    if (edRow) {
      const start = edRow.start_date || null;
      const end = edRow.end_date || null;
      const locked = Number(edRow.is_locked) ? 1 : 0;
      return {
        period_number: num,
        label: spec.label,
        is_final: spec.is_final,
        start_date: start,
        end_date: end,
        is_locked: locked,
        source: 'edition',
        is_exception: false,
        exception_reason: null,
        status: computePeriodStatus(start, end, locked),
      };
    }

    if (baseCourseRow) {
      const start = baseCourseRow.start_date || null;
      const end = baseCourseRow.end_date || null;
      const locked = Number(baseCourseRow.is_locked) ? 1 : 0;
      return {
        period_number: num,
        label: spec.label,
        is_final: spec.is_final,
        start_date: start,
        end_date: end,
        is_locked: locked,
        source: 'course',
        is_exception: false,
        exception_reason: null,
        status: computePeriodStatus(start, end, locked),
      };
    }

    if (tRow) {
      const start = tRow.start_date || null;
      const end = tRow.end_date || null;
      const locked = Number(tRow.is_locked) ? 1 : 0;
      return {
        period_number: num,
        label: spec.label,
        is_final: spec.is_final,
        start_date: start,
        end_date: end,
        is_locked: locked,
        source: 'turma',
        is_exception: false,
        exception_reason: null,
        status: computePeriodStatus(start, end, locked),
      };
    }

    return {
      period_number: num,
      label: spec.label,
      is_final: spec.is_final,
      start_date: null,
      end_date: null,
      is_locked: 0,
      source: 'none',
      is_exception: false,
      exception_reason: null,
      status: 'unconfigured',
    };
  });

  return { turma, periods };
}

register('GET', '/api/academic-calendar.php', async ({ url, res }) => {
  const action = url.searchParams.get('action') || 'course_overview';
  const courseId = str(url.searchParams.get('course_id')).trim();
  const editionParam = url.searchParams.get('edition_id');
  const editionId = editionParam && editionParam !== 'all' ? Number(editionParam) : null;

  if (action === 'editions') {
    const rows = courseId
      ? await query<Record<string, unknown>>(
          'SELECT * FROM course_editions WHERE course_id = $1 ORDER BY created_at DESC',
          [courseId]
        )
      : await query<Record<string, unknown>>(
          'SELECT * FROM course_editions ORDER BY course_id ASC, created_at DESC'
        );
    return ok(res, { data: rows });
  }

  if (action === 'effective_grade_periods') {
    const turmaId = Number(url.searchParams.get('turma_id'));
    if (!turmaId) throw new HttpError(422, 'turma_id é obrigatório');
    const resolved = await resolveEffectiveGradePeriods(turmaId);
    if (!resolved.turma) throw new HttpError(404, 'Turma não encontrada');
    return ok(res, { turma: resolved.turma, data: resolved.periods });
  }

  if (action === 'course_overview') {
    if (!courseId) throw new HttpError(422, 'course_id é obrigatório');

    const editions = await query<Record<string, unknown>>(
      'SELECT * FROM course_editions WHERE course_id = $1 ORDER BY id DESC',
      [courseId]
    );

    const allCoursePeriods = await query<{
      id: number;
      course_id: string;
      edition_id: number | null;
      period_number: number;
      start_date: string | null;
      end_date: string | null;
      is_locked: number;
    }>('SELECT * FROM course_grade_periods WHERE course_id = $1 ORDER BY period_number ASC', [
      courseId,
    ]);

    const courseConfig = await getCourseEvaluationConfig(courseId);
    const specs = buildCourseEvaluationSpecs(
      courseConfig.num_avaliacoes,
      courseConfig.tem_avaliacao_final
    );

    const selectedCoursePeriods = specs.map((spec) => {
      const num = spec.period_number;
      const match = allCoursePeriods.find(
        (p) =>
          Number(p.period_number) === num &&
          (editionId !== null ? Number(p.edition_id) === editionId : p.edition_id == null)
      );
      return {
        period_number: num,
        label: spec.label,
        is_final: spec.is_final,
        start_date: match?.start_date || null,
        end_date: match?.end_date || null,
        is_locked: Number(match?.is_locked) ? 1 : 0,
        status: match
          ? computePeriodStatus(
              match.start_date || null,
              match.end_date || null,
              Number(match.is_locked) ? 1 : 0
            )
          : 'unconfigured',
      };
    });

    const turmasRaw = await query<{
      id: number;
      nome: string;
      codigo: string | null;
      curso_id: string | null;
      edition_id: number | null;
      professor_id: number | null;
      professor_nome: string | null;
      turno: string | null;
      status: string | null;
      vagas_ocupadas: number;
      capacidade_maxima: number;
    }>(
      `SELECT t.*, p.nome AS professor_nome,
              (SELECT count(*)::int FROM turma_estudantes te
                WHERE te.turma_id = t.id AND te.status = 'ativo') AS vagas_ocupadas
       FROM turmas t
       LEFT JOIN teachers p ON p.id = t.professor_id
       WHERE t.curso_id = $1
       ORDER BY t.created_at DESC`,
      [courseId]
    );

    const filteredTurmas =
      editionId !== null
        ? turmasRaw.filter((t) => Number(t.edition_id) === editionId)
        : turmasRaw;

    const turmasWithPeriods = await Promise.all(
      filteredTurmas.map(async (t) => {
        const { periods } = await resolveEffectiveGradePeriods(Number(t.id));
        const edition = editions.find((e) => Number(e.id) === Number(t.edition_id));
        return {
          ...t,
          edition_name: edition ? String(edition.name || '') : null,
          effective_periods: periods,
          active_exceptions_count: periods.filter((p) => p.is_exception).length,
        };
      })
    );

    return ok(res, {
      course_config: courseConfig,
      editions,
      course_periods: selectedCoursePeriods,
      turmas: turmasWithPeriods,
    });
  }

  throw new HttpError(400, 'Ação inválida');
});

register(
  'POST',
  '/api/academic-calendar.php',
  async ({ body, res, user }) => {
    const action = str(body.action).trim();

    if (action === 'create_edition') {
      const courseId = str(body.course_id).trim();
      const name = str(body.name).trim();
      if (!courseId) throw new HttpError(422, 'course_id é obrigatório');
      if (!name) throw new HttpError(422, 'O nome do período/edição é obrigatório');

      const created = await one<Record<string, unknown>>(
        `INSERT INTO course_editions (course_id, name, duration_label, status, observations)
         VALUES ($1,$2,$3,$4,$5) RETURNING *`,
        [
          courseId,
          name,
          nullable(body.duration_label),
          str(body.status, 'active'),
          nullable(body.observations),
        ]
      );
      return ok(res, { message: 'Período/edição criado com sucesso', data: created });
    }

    if (action === 'update_edition') {
      const id = Number(body.id);
      const name = str(body.name).trim();
      if (!id) throw new HttpError(422, 'id é obrigatório');
      if (!name) throw new HttpError(422, 'O nome do período/edição é obrigatório');

      const updated = await one<Record<string, unknown>>(
        `UPDATE course_editions
         SET name = $1, duration_label = $2, status = $3, observations = $4, updated_at = now()
         WHERE id = $5 RETURNING *`,
        [
          name,
          nullable(body.duration_label),
          str(body.status, 'active'),
          nullable(body.observations),
          id,
        ]
      );
      if (!updated) throw new HttpError(404, 'Período/edição não encontrado');
      return ok(res, { message: 'Período/edição atualizado', data: updated });
    }

    if (action === 'delete_edition') {
      const id = Number(body.id);
      if (!id) throw new HttpError(422, 'id é obrigatório');

      await tx(async (client) => {
        await client.query('UPDATE turmas SET edition_id = NULL WHERE edition_id = $1', [id]);
        await client.query('DELETE FROM course_grade_periods WHERE edition_id = $1', [id]);
        await client.query('DELETE FROM course_editions WHERE id = $1', [id]);
      });
      return ok(res, { message: 'Período/edição removido' });
    }

    if (action === 'assign_turma_edition') {
      const turmaId = Number(body.turma_id);
      const editionId = body.edition_id ? Number(body.edition_id) : null;
      if (!turmaId) throw new HttpError(422, 'turma_id é obrigatório');

      await query('UPDATE turmas SET edition_id = $1, updated_at = now() WHERE id = $2', [
        editionId,
        turmaId,
      ]);
      return ok(res, { message: 'Turma associada ao período com sucesso' });
    }

    if (action === 'update_course_evaluations') {
      const courseId = str(body.course_id).trim();
      if (!courseId) throw new HttpError(422, 'course_id é obrigatório');
      const numAvaliacoes = Math.min(6, Math.max(1, Number(body.num_avaliacoes ?? 4) || 4));
      const temAvaliacaoFinal = body.tem_avaliacao_final !== false;

      await query(
        'UPDATE courses SET num_avaliacoes = $1, tem_avaliacao_final = $2, updated_at = now() WHERE codigo = $3',
        [numAvaliacoes, temAvaliacaoFinal, courseId]
      );
      return ok(res, {
        message: 'Estrutura de avaliações do curso atualizada',
        data: { num_avaliacoes: numAvaliacoes, tem_avaliacao_final: temAvaliacaoFinal },
      });
    }

    if (action === 'save_course_grade_periods') {
      const courseId = str(body.course_id).trim();
      const editionId = body.edition_id ? Number(body.edition_id) : null;
      const periods = Array.isArray(body.periods) ? body.periods : [];
      if (!courseId) throw new HttpError(422, 'course_id é obrigatório');

      await tx(async (client) => {
        if (editionId !== null) {
          await client.query(
            'DELETE FROM course_grade_periods WHERE course_id = $1 AND edition_id = $2',
            [courseId, editionId]
          );
        } else {
          await client.query(
            'DELETE FROM course_grade_periods WHERE course_id = $1 AND edition_id IS NULL',
            [courseId]
          );
        }

        for (const p of periods) {
          const periodNum = Number(p.period_number);
          if (!periodNum) continue;
          const startDate = nullable(p.start_date);
          const endDate = nullable(p.end_date);
          const isLocked = p.is_locked ? 1 : 0;
          if (!startDate && !endDate && !isLocked) continue;

          await client.query(
            `INSERT INTO course_grade_periods
              (course_id, edition_id, period_number, start_date, end_date, is_locked)
             VALUES ($1,$2,$3,$4,$5,$6)`,
            [courseId, editionId, periodNum, startDate, endDate, isLocked]
          );
        }
      });

      return ok(res, { message: 'Períodos de lançamento do curso guardados com sucesso' });
    }

    if (action === 'save_turma_exception') {
      const turmaId = Number(body.turma_id);
      const periodNumber = Number(body.period_number);
      const reason = str(body.exception_reason).trim();
      if (!turmaId || !periodNumber) {
        throw new HttpError(422, 'turma_id e period_number são obrigatórios');
      }

      const startDate = nullable(body.start_date);
      const endDate = nullable(body.end_date);
      if (!endDate) {
        throw new HttpError(422, 'Indique a nova data limite da exceção');
      }

      await query(
        `INSERT INTO grade_periods
          (turma_id, period_number, start_date, end_date, is_locked, is_exception, exception_reason, granted_by)
         VALUES ($1,$2,$3,$4,$5,TRUE,$6,$7)
         ON CONFLICT (turma_id, period_number)
         DO UPDATE SET start_date = EXCLUDED.start_date,
                       end_date = EXCLUDED.end_date,
                       is_locked = EXCLUDED.is_locked,
                       is_exception = TRUE,
                       exception_reason = EXCLUDED.exception_reason,
                       granted_by = EXCLUDED.granted_by,
                       updated_at = now()`,
        [
          turmaId,
          periodNumber,
          startDate,
          endDate,
          body.is_locked ? 1 : 0,
          reason || 'Prorrogação por atraso da turma',
          user?.id ?? null,
        ]
      );

      return ok(res, { message: 'Exceção de lançamento aberta para a turma' });
    }

    if (action === 'clear_turma_exception') {
      const turmaId = Number(body.turma_id);
      const periodNumber = Number(body.period_number);
      if (!turmaId || !periodNumber) {
        throw new HttpError(422, 'turma_id e period_number são obrigatórios');
      }

      await query('DELETE FROM grade_periods WHERE turma_id = $1 AND period_number = $2', [
        turmaId,
        periodNumber,
      ]);

      return ok(res, { message: 'Exceção removida — a turma voltou a seguir o padrão do curso' });
    }

    throw new HttpError(400, 'Ação inválida');
  },
  { roles: ['admin', 'academic_admin'] }
);
