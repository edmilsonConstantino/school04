// Financeiro: planos de pagamento, pagamentos, recibos e taxas de curso.
import { one, query, tx } from '../db';
import { HttpError, bool, num, ok, register, send, str } from '../http';

const DAY_MS = 86_400_000;

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string) {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.floor((b - a) / DAY_MS);
}

function addMonths(monthRef: string, months: number) {
  const [year, month] = monthRef.split('-').map(Number);
  const date = new Date(Date.UTC(year, (month || 1) - 1 + months, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function dueDateOf(monthRef: string) {
  return `${monthRef}-10`;
}

async function rows(sql: string, params: any[] = [], client?: any): Promise<any[]> {
  if (client) {
    const result = await client.query(sql, params);
    return result.rows;
  }
  return query<any>(sql, params);
}

/** Alguns serviços do front pedem `/api/receipts.php` sobre uma base que já
 *  termina em `/api`, o que resulta em `/api/api/...`. Registamos ambos. */
function withDoubleApi(path: string) {
  return [path, `/api${path}`];
}

// ─── PLANOS ─────────────────────────────────────────────────────────────────

const PLAN_SELECT = `
  SELECT p.*, s.name AS student_name, c.nome AS course_name,
         COALESCE(al.paid, 0)::numeric AS total_paid
  FROM student_payment_plans p
  JOIN students s ON s.id = p.student_id
  LEFT JOIN courses c ON c.codigo = p.curso_id
  LEFT JOIN LATERAL (
    SELECT sum(a.amount_allocated) AS paid
    FROM payment_allocations a
    JOIN student_payments sp ON sp.id = a.payment_id
    WHERE a.plan_id = p.id AND sp.status <> 'reversed'
  ) al ON TRUE
`;

function computePlan(row: any) {
  const amountDue = Number(row.amount_due) || 0;
  const discount = Number(row.discount_amount) || 0;
  const paid = Number(row.total_paid) || 0;
  const baseRemaining = Math.max(round2(amountDue - discount - paid), 0);
  const dueDate = String(row.due_date || '').slice(0, 10);
  const today = todayISO();
  const overdueDays = baseRemaining > 0 ? Math.max(daysBetween(dueDate, today), 0) : 0;
  const penalty = overdueDays > 0 ? round2(baseRemaining * 0.1) : 0;
  const computedStatus =
    baseRemaining <= 0
      ? 'paid'
      : overdueDays > 0
        ? 'overdue'
        : paid > 0
          ? 'partial'
          : 'pending';

  return {
    ...row,
    due_date: dueDate,
    amount_due: amountDue,
    discount_amount: discount,
    total_paid: paid,
    base_remaining: baseRemaining,
    penalty,
    total_due_with_penalty: round2(baseRemaining + penalty),
    days_overdue: overdueDays,
    computed_status: computedStatus,
    today,
  };
}

async function listPlans(filters: {
  studentId?: number | null;
  cursoId?: string | null;
  status?: string | null;
  monthReference?: string | null;
  registrationId?: number | null;
}) {
  const conditions: string[] = [];
  const params: any[] = [];

  if (filters.studentId) {
    params.push(filters.studentId);
    conditions.push(`p.student_id = $${params.length}`);
  }
  if (filters.cursoId) {
    params.push(filters.cursoId);
    conditions.push(`p.curso_id = $${params.length}`);
  }
  if (filters.monthReference) {
    params.push(filters.monthReference);
    conditions.push(`p.month_reference = $${params.length}`);
  }
  if (filters.registrationId) {
    params.push(filters.registrationId);
    conditions.push(`p.registration_id = $${params.length}`);
  }
  if (filters.status) {
    params.push(filters.status);
    conditions.push(`p.status = $${params.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const result = await query<any>(
    `${PLAN_SELECT} ${where} ORDER BY p.due_date ASC, p.id ASC`,
    params
  );

  const plans = result.map(computePlan);
  return filters.status
    ? plans.filter((plan) => plan.computed_status === filters.status)
    : plans;
}

register('GET', '/api/student-payment-plans/index.php', async ({ url, res }) => {
  const plans = await listPlans({
    studentId: num(url.searchParams.get('student_id')),
    cursoId: url.searchParams.get('curso_id'),
    status: url.searchParams.get('status'),
    monthReference: url.searchParams.get('month_reference'),
    registrationId: num(url.searchParams.get('registration_id')),
  });

  ok(res, { total: plans.length, data: plans });
});

async function generateForRegistration(registrationId: number, client?: any) {
  const regRows = await rows(
    `SELECT r.*, c.duracao_valor, c.mensalidade AS course_fee
     FROM registrations r
     LEFT JOIN courses c ON c.codigo = r.course_id
     WHERE r.id = $1`,
    [registrationId],
    client
  );
  const registration = regRows[0];
  if (!registration) throw new HttpError(404, 'Matrícula não encontrada');

  const months = Math.max(Number(registration.duracao_valor) || 6, 1);
  const monthlyFee =
    Number(registration.monthly_fee) > 0
      ? Number(registration.monthly_fee)
      : Number(registration.course_fee) || 0;
  const startMonth = String(registration.enrollment_date || todayISO()).slice(0, 7);

  let created = 0;
  for (let index = 0; index < months; index++) {
    const monthRef = addMonths(startMonth, index);
    const inserted = await rows(
      `INSERT INTO student_payment_plans
        (student_id, curso_id, registration_id, month_reference, due_date, amount_due, status)
       VALUES ($1,$2,$3,$4,$5,$6,'pending')
       ON CONFLICT (student_id, curso_id, month_reference) DO NOTHING
       RETURNING id`,
      [
        registration.student_id,
        registration.course_id,
        registration.id,
        monthRef,
        dueDateOf(monthRef),
        monthlyFee,
      ],
      client
    );
    created += inserted.length;
  }

  if (monthlyFee > 0 && !(Number(registration.monthly_fee) > 0)) {
    await rows(
      'UPDATE registrations SET monthly_fee = $1, updated_at = now() WHERE id = $2',
      [monthlyFee, registration.id],
      client
    );
  }

  return created;
}

register('POST', '/api/student-payment-plans/generate.php', async ({ body, res }) => {
  const registrationId = Number(body.registration_id);
  if (!registrationId) throw new HttpError(422, 'registration_id é obrigatório', 'registration_id');

  const created = await generateForRegistration(registrationId);
  const plans = await listPlans({ registrationId });

  ok(res, {
    message:
      created > 0
        ? `${created} parcela(s) gerada(s)`
        : 'O plano de pagamento já existia para esta matrícula',
    created,
    total: plans.length,
    data: plans,
  });
});

register('POST', '/api/student-payment-plans/generate-all.php', async ({ res }) => {
  const registrations = await query<any>(
    `SELECT id FROM registrations WHERE status <> 'cancelled' ORDER BY id ASC`
  );

  let created = 0;
  const errors: Array<{ registration_id: number; message: string }> = [];

  for (const registration of registrations) {
    try {
      created += await generateForRegistration(Number(registration.id));
    } catch (error: any) {
      errors.push({
        registration_id: Number(registration.id),
        message: error?.message || 'Erro ao gerar plano',
      });
    }
  }

  ok(res, {
    message: `${created} parcela(s) gerada(s) em ${registrations.length} matrícula(s)`,
    created,
    errors,
  });
});

// ─── PAGAMENTOS ─────────────────────────────────────────────────────────────

const PAYMENT_SELECT = `
  SELECT sp.*, pt.name AS payment_type_name, s.name AS student_name, c.nome AS course_name,
         sp.created_at AS data_criacao, sp.updated_at AS data_atualizacao
  FROM student_payments sp
  JOIN students s ON s.id = sp.student_id
  LEFT JOIN courses c ON c.codigo = sp.curso_id
  LEFT JOIN payment_types pt ON pt.id = sp.payment_type_id
`;

register('GET', '/api/student-payments/index.php', async ({ url, res }) => {
  const conditions: string[] = [];
  const params: any[] = [];

  const push = (sql: string, value: any) => {
    params.push(value);
    conditions.push(sql.replace('?', `$${params.length}`));
  };

  const studentId = url.searchParams.get('student_id');
  if (studentId) push('sp.student_id = ?', Number(studentId));
  const cursoId = url.searchParams.get('curso_id');
  if (cursoId) push('sp.curso_id = ?', cursoId);
  const monthReference = url.searchParams.get('month_reference');
  if (monthReference) push('sp.month_reference = ?', monthReference);
  const status = url.searchParams.get('status');
  if (status) push('sp.status = ?', status);
  const registrationId = url.searchParams.get('registration_id');
  if (registrationId) {
    push(
      `sp.student_id IN (SELECT student_id FROM registrations WHERE id = ?)`,
      Number(registrationId)
    );
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const data = await query<any>(
    `${PAYMENT_SELECT} ${where} ORDER BY sp.paid_date DESC, sp.id DESC`,
    params
  );

  ok(res, { total: data.length, data });
});

const PAYMENT_TYPE_BY_METHOD: Record<string, number> = {
  cash: 1,
  numerario: 1,
  numerário: 1,
  mpesa: 2,
  mobile: 2,
  transfer: 3,
  transferencia: 3,
  transferência: 3,
  card: 4,
  cartao: 4,
  cartão: 4,
  check: 5,
  cheque: 5,
  other: 5,
};

async function nextReceiptNumber(client?: any) {
  const result = await rows('SELECT nextval(\'receipt_number_seq\')::int AS n', [], client);
  const sequence = Number(result[0]?.n) || 1;
  return `REC-${new Date().getFullYear()}-${String(sequence).padStart(4, '0')}`;
}

async function resolvePaymentTypeId(body: any): Promise<number> {
  const explicit = Number(body.payment_type_id);
  if (explicit) return explicit;

  const method = str(body.payment_method ?? body.paymentMethod ?? body.payment_type).toLowerCase();
  if (method && PAYMENT_TYPE_BY_METHOD[method]) return PAYMENT_TYPE_BY_METHOD[method];

  const fallback = await one<any>(
    'SELECT id FROM payment_types WHERE is_active = 1 ORDER BY id ASC LIMIT 1'
  );
  return Number(fallback?.id) || 1;
}

// ─── Registar pagamento ─────────────────────────────────────────────────────

register('POST', '/api/student-payments/create.php', async ({ body, res, user }) => {
  const amount = Number(body.amount_paid ?? body.amount ?? 0);
  if (!(amount > 0)) {
    throw new HttpError(422, 'O valor do pagamento deve ser maior que zero', 'amount_paid');
  }

  const planId = Number(body.plan_id ?? body.planId) || null;
  const isEnrollmentFee =
    bool(body.is_enrollment_fee, false) || str(body.type) === 'registration';
  const paidDate = str(body.paid_date ?? body.paymentDate).slice(0, 10) || todayISO();
  const paymentTypeId = await resolvePaymentTypeId(body);
  const receiptNumberInput = str(body.receipt_number).trim();

  const result = await tx(async (client) => {
    let studentId = Number(body.student_id) || null;
    let cursoId = str(body.curso_id).trim() || null;
    let monthReference = str(body.month_reference).trim() || null;
    let registrationId = Number(body.registration_id) || null;
    let targetPlan: any = null;

    if (planId) {
      const planRows = await rows('SELECT * FROM student_payment_plans WHERE id = $1', [planId], client);
      targetPlan = planRows[0] ?? null;
      if (!targetPlan) throw new HttpError(404, 'Plano de pagamento não encontrado');
      studentId = studentId || Number(targetPlan.student_id);
      cursoId = cursoId || targetPlan.curso_id;
      monthReference = monthReference || targetPlan.month_reference;
      registrationId = registrationId || (targetPlan.registration_id ? Number(targetPlan.registration_id) : null);
    }

    if (registrationId) {
      const regRows = await rows('SELECT * FROM registrations WHERE id = $1', [registrationId], client);
      const registration = regRows[0];
      if (!registration) throw new HttpError(404, 'Matrícula não encontrada');
      studentId = studentId || Number(registration.student_id);
      cursoId = cursoId || registration.course_id;
    }

    if (!studentId) throw new HttpError(422, 'student_id é obrigatório', 'student_id');
    if (!cursoId) throw new HttpError(422, 'curso_id é obrigatório', 'curso_id');

    const student = await one<any>('SELECT id FROM students WHERE id = $1', [studentId]);
    if (!student) throw new HttpError(404, 'Estudante não encontrado');

    const receiptNumber = receiptNumberInput || (await nextReceiptNumber(client));

    const inserted = await rows(
      `INSERT INTO student_payments
        (student_id, curso_id, month_reference, amount_paid, payment_type_id, status,
         paid_date, receipt_number, observacoes)
       VALUES ($1,$2,$3,$4,$5,'paid',$6,$7,$8)
       RETURNING *`,
      [
        studentId,
        cursoId,
        monthReference,
        round2(amount),
        paymentTypeId,
        paidDate,
        receiptNumber,
        body.observacoes ? String(body.observacoes) : null,
      ],
      client
    );
    const payment = inserted[0];
    const paymentId = Number(payment.id);

    const allocations: Array<{
      plan_id: number;
      month_reference: string;
      amount_allocated: number;
      new_status: string;
    }> = [];

    let remaining = round2(amount);

    if (!isEnrollmentFee) {
      let candidates: any[] = [];

      if (targetPlan) {
        candidates = await rows(
          `SELECT p.*, COALESCE(al.paid, 0)::numeric AS total_paid
           FROM student_payment_plans p
           LEFT JOIN LATERAL (
             SELECT sum(a.amount_allocated) AS paid
             FROM payment_allocations a
             JOIN student_payments sp ON sp.id = a.payment_id
             WHERE a.plan_id = p.id AND sp.status <> 'reversed'
           ) al ON TRUE
           WHERE p.id = $1`,
          [planId],
          client
        );
      } else if (monthReference) {
        candidates = await rows(
          `SELECT p.*, COALESCE(al.paid, 0)::numeric AS total_paid
           FROM student_payment_plans p
           LEFT JOIN LATERAL (
             SELECT sum(a.amount_allocated) AS paid
             FROM payment_allocations a
             JOIN student_payments sp ON sp.id = a.payment_id
             WHERE a.plan_id = p.id AND sp.status <> 'reversed'
           ) al ON TRUE
           WHERE p.student_id = $1 AND p.curso_id = $2 AND p.month_reference = $3`,
          [studentId, cursoId, monthReference],
          client
        );
      } else {
        candidates = await rows(
          `SELECT p.*, COALESCE(al.paid, 0)::numeric AS total_paid
           FROM student_payment_plans p
           LEFT JOIN LATERAL (
             SELECT sum(a.amount_allocated) AS paid
             FROM payment_allocations a
             JOIN student_payments sp ON sp.id = a.payment_id
             WHERE a.plan_id = p.id AND sp.status <> 'reversed'
           ) al ON TRUE
           WHERE p.student_id = $1 AND p.curso_id = $2
           ORDER BY p.due_date ASC, p.id ASC`,
          [studentId, cursoId],
          client
        );
      }

      for (const candidate of candidates) {
        if (remaining <= 0) break;
        const plan = computePlan(candidate);
        if (plan.base_remaining <= 0) continue;

        const applied = Math.min(remaining, plan.base_remaining);
        if (applied <= 0) continue;

        await rows(
          `INSERT INTO payment_allocations (payment_id, plan_id, month_reference, amount_allocated)
           VALUES ($1,$2,$3,$4)`,
          [paymentId, plan.id, plan.month_reference, round2(applied)],
          client
        );

        remaining = round2(remaining - applied);

        const newStatus =
          round2(plan.base_remaining - applied) <= 0
            ? 'paid'
            : Number(plan.total_paid) + applied > 0
              ? 'partial'
              : 'pending';

        await rows(
          `UPDATE student_payment_plans
           SET status = $1, payment_id = $2, updated_at = now()
           WHERE id = $3`,
          [newStatus, newStatus === 'paid' ? paymentId : null, plan.id],
          client
        );

        allocations.push({
          plan_id: Number(plan.id),
          month_reference: plan.month_reference,
          amount_allocated: round2(applied),
          new_status: newStatus,
        });
      }
    }

    const status = allocations.length === 0 || remaining <= 0 ? 'paid' : 'partial';

    if (status !== payment.status) {
      await rows('UPDATE student_payments SET status = $1 WHERE id = $2', [status, paymentId], client);
    }

    return {
      payment_id: paymentId,
      receipt_number: receiptNumber,
      status,
      student_id: studentId,
      curso_id: cursoId,
      month_reference: monthReference,
      remaining_credit: remaining > 0 && allocations.length ? remaining : 0,
      allocations,
      created_by: user?.id ?? null,
    };
  });

  ok(res, {
    message: `Pagamento registado (recibo ${result.receipt_number})`,
    ...result,
  });
});

// ─── Atualizar / anular / remover ───────────────────────────────────────────

async function recalcPlansForPayment(paymentId: number, client: any) {
  const affected = await client.query(
    'SELECT DISTINCT plan_id FROM payment_allocations WHERE payment_id = $1',
    [paymentId]
  );

  for (const affectedRow of affected.rows) {
    const planId = Number(affectedRow.plan_id);
    const paidRow = await client.query(
      `SELECT COALESCE(sum(a.amount_allocated), 0)::numeric AS paid
       FROM payment_allocations a
       JOIN student_payments sp ON sp.id = a.payment_id
       WHERE a.plan_id = $1 AND sp.status <> 'reversed'`,
      [planId]
    );
    const planRow = await client.query(
      'SELECT amount_due, discount_amount FROM student_payment_plans WHERE id = $1',
      [planId]
    );
    if (!planRow.rows.length) continue;

    const paid = Number(paidRow.rows[0]?.paid) || 0;
    const due =
      Number(planRow.rows[0].amount_due) - Number(planRow.rows[0].discount_amount || 0);
    const status = paid <= 0 ? 'pending' : paid >= due ? 'paid' : 'partial';

    await client.query(
      `UPDATE student_payment_plans
       SET status = $1, payment_id = $2, updated_at = now()
       WHERE id = $3`,
      [status, status === 'pending' ? null : paymentId, planId]
    );
  }
}

async function changePaymentStatus({ body, res }: any) {
  const id = Number(body.id ?? body.payment_id);
  const status = str(body.status).trim();

  if (!id) throw new HttpError(422, 'id é obrigatório', 'id');
  if (!['paid', 'partial', 'reversed', 'pending'].includes(status)) {
    throw new HttpError(422, 'Estado de pagamento inválido', 'status');
  }

  const payment = await one<any>('SELECT * FROM student_payments WHERE id = $1', [id]);
  if (!payment) throw new HttpError(404, 'Pagamento não encontrado');

  await tx(async (client) => {
    await client.query(
      'UPDATE student_payments SET status = $1, updated_at = now() WHERE id = $2',
      [status, id]
    );
    if (status === 'reversed' || status === 'pending') {
      await recalcPlansForPayment(id, client);
    }
  });

  ok(res, { message: 'Estado do pagamento atualizado', id, status });
}

register('POST', '/api/student-payments/update-status.php', changePaymentStatus);
register('PATCH', '/api/student-payments/update-status.php', changePaymentStatus);

register('POST', '/api/student-payments/reverse.php', async ({ body, res }) => {
  const id = Number(body.payment_id ?? body.id);
  if (!id) throw new HttpError(422, 'payment_id é obrigatório', 'payment_id');

  const payment = await one<any>('SELECT * FROM student_payments WHERE id = $1', [id]);
  if (!payment) throw new HttpError(404, 'Pagamento não encontrado');
  if (payment.status === 'reversed') {
    throw new HttpError(400, 'Este pagamento já foi estornado');
  }

  const reason = str(body.reason ?? body.void_reason).trim();

  await tx(async (client) => {
    await client.query(
      `UPDATE student_payments
       SET status = 'reversed',
           observacoes = CASE WHEN $1 = '' THEN observacoes ELSE concat_ws(' | ', observacoes, $1) END,
           updated_at = now()
       WHERE id = $2`,
      [reason ? `Estorno: ${reason}` : '', id]
    );
    await recalcPlansForPayment(id, client);
  });

  ok(res, { message: 'Pagamento estornado', payment_id: id });
});

register('POST', '/api/student-payments/delete.php', async ({ body, res }) => {
  const id = Number(body.id ?? body.payment_id);
  if (!id) throw new HttpError(422, 'id é obrigatório', 'id');

  await tx(async (client) => {
    const deleted = await client.query('DELETE FROM student_payments WHERE id = $1 RETURNING id', [id]);
    if (!deleted.rowCount) throw new HttpError(404, 'Pagamento não encontrado');
    await recalcPlansForPayment(id, client);
  });

  ok(res, { message: 'Pagamento removido' });
});

// ─── Finanças do estudante ──────────────────────────────────────────────────

register('GET', '/api/student-finance.php', async ({ url, res }) => {
  const studentId = Number(url.searchParams.get('student_id'));
  if (!studentId) throw new HttpError(422, 'student_id é obrigatório', 'student_id');

  const student = await one<any>('SELECT id, name, email, curso_id FROM students WHERE id = $1', [studentId]);
  if (!student) throw new HttpError(404, 'Estudante não encontrado');

  const registration = await one<any>(
    `SELECT r.*, c.nome AS course_name, c.mensalidade, c.duracao_valor
     FROM registrations r
     LEFT JOIN courses c ON c.codigo = r.course_id
     WHERE r.student_id = $1 AND r.status <> 'cancelled'
     ORDER BY r.created_at DESC
     LIMIT 1`,
    [studentId]
  );

  const cursoId = registration?.course_id || student.curso_id || null;

  const klass = await one<any>(
    `SELECT t.id, t.nome AS name, t.status, t.data_inicio::text AS start_date
     FROM turma_estudantes te
     JOIN turmas t ON t.id = te.turma_id
     WHERE te.student_id = $1 AND te.status = 'ativo'
     ORDER BY te.enrolled_at DESC
     LIMIT 1`,
    [studentId]
  );

  const plans = await listPlans({ studentId, cursoId });

  const planItems = plans.map((plan) => ({
    id: plan.id,
    student_id: plan.student_id,
    curso_id: plan.curso_id,
    month_reference: plan.month_reference,
    due_date: plan.due_date,
    base_amount: plan.amount_due,
    discount_amount: plan.discount_amount,
    penalty_amount: plan.penalty,
    total_expected: round2(plan.amount_due - plan.discount_amount + plan.penalty),
    paid_total: plan.total_paid,
    remaining: round2(plan.base_remaining + plan.penalty),
    status: plan.computed_status,
    days_overdue: plan.days_overdue,
  }));

  const summaryBase = plans.reduce(
    (acc, plan) => {
      acc.total_expected += Math.max(plan.amount_due - plan.discount_amount + plan.penalty, 0);
      acc.total_paid += plan.total_paid;
      acc.total_penalties += plan.penalty;
      if (plan.computed_status === 'overdue') {
        acc.total_overdue += plan.base_remaining;
        acc.overdue_count += 1;
      } else if (plan.computed_status === 'partial') {
        acc.total_pending += plan.base_remaining;
      } else if (plan.computed_status === 'pending') {
        acc.total_pending += plan.base_remaining;
      }
      return acc;
    },
    {
      total_expected: 0,
      total_paid: 0,
      total_pending: 0,
      total_overdue: 0,
      total_penalties: 0,
      overdue_count: 0,
    }
  );

  const wallet = await one<any>(
    `SELECT COALESCE((
              SELECT sum(amount_paid) FROM student_payments
              WHERE student_id = $1 AND ($2::text IS NULL OR curso_id = $2) AND status <> 'reversed'
            ), 0)
            - COALESCE((
              SELECT sum(a.amount_allocated)
              FROM payment_allocations a
              JOIN student_payments sp ON sp.id = a.payment_id
              WHERE sp.student_id = $1 AND ($2::text IS NULL OR sp.curso_id = $2) AND sp.status <> 'reversed'
            ), 0) AS balance`,
    [studentId, cursoId]
  );

  const recentPayments = await query<any>(
    `SELECT sp.*, pt.name AS payment_type_name, sp.created_at AS created_at
     FROM student_payments sp
     LEFT JOIN payment_types pt ON pt.id = sp.payment_type_id
     WHERE sp.student_id = $1 AND ($2::text IS NULL OR sp.curso_id = $2)
     ORDER BY sp.paid_date DESC, sp.id DESC
     LIMIT 12`,
    [studentId, cursoId]
  );

  const classesStarted =
    !!klass?.start_date && daysBetween(String(klass.start_date).slice(0, 10), todayISO()) >= 0;

  ok(res, {
    student: { id: student.id, name: student.name, email: student.email },
    course: registration
      ? {
          id: registration.course_id,
          name: registration.course_name,
          monthly_fee: Number(registration.monthly_fee) || Number(registration.mensalidade) || 0,
          duration_months: Number(registration.duracao_valor) || 6,
        }
      : null,
    class: klass
      ? {
          id: klass.id,
          name: klass.name,
          status: klass.status,
          start_date: klass.start_date ? String(klass.start_date).slice(0, 10) : null,
        }
      : null,
    summary: {
      ...summaryBase,
      total_expected: round2(summaryBase.total_expected),
      total_paid: round2(summaryBase.total_paid),
      total_pending: round2(summaryBase.total_pending),
      total_overdue: round2(summaryBase.total_overdue),
      total_penalties: round2(summaryBase.total_penalties),
      wallet_balance: round2(Number(wallet?.balance) || 0),
      class_started: classesStarted,
    },
    plans: planItems,
    recent_payments: recentPayments,
    penalty_config: {
      enabled: true,
      step1_day: 10,
      step1_percent: 10,
      step2_day: 30,
      step2_percent: 10,
    },
  });
});

// ─── Taxas de curso ─────────────────────────────────────────────────────────

const COURSE_FEE_SELECT = `
  SELECT f.id, f.curso_id, c.nome AS curso_nome, c.codigo AS curso_sigla,
         f.matricula_valor, f.mensalidade_valor, f.meses_total, f.ativo, TRUE AS configured
  FROM course_fees f
  JOIN courses c ON c.codigo = f.curso_id
  UNION ALL
  SELECT NULL::int AS id, c.codigo AS curso_id, c.nome AS curso_nome, c.codigo AS curso_sigla,
         c.taxa_matricula AS matricula_valor, c.mensalidade AS mensalidade_valor,
         c.duracao_valor AS meses_total, TRUE AS ativo, FALSE AS configured
  FROM courses c
  WHERE NOT EXISTS (SELECT 1 FROM course_fees f WHERE f.curso_id = c.codigo)
  ORDER BY curso_nome ASC
`;

register('GET', '/api/course-fees.php', async ({ url, res }) => {
  const cursoId = url.searchParams.get('curso_id');
  const all = await query<any>(COURSE_FEE_SELECT);
  if (cursoId) {
    return ok(res, { data: all.find((fee) => fee.curso_id === cursoId) ?? null });
  }
  ok(res, { total: all.length, data: all });
});

register('POST', '/api/course-fees.php', async ({ body, res }) => {
  const cursoId = str(body.curso_id).trim();
  if (!cursoId) throw new HttpError(422, 'curso_id é obrigatório', 'curso_id');

  const matricula = round2(Number(body.matricula_valor) || 0);
  const mensalidade = round2(Number(body.mensalidade_valor) || 0);
  const meses = Math.max(Math.trunc(Number(body.meses_total) || 6), 1);
  const ativo = bool(body.ativo, true);

  const course = await one<any>('SELECT id FROM courses WHERE codigo = $1', [cursoId]);
  if (!course) throw new HttpError(404, 'Curso não encontrado');

  const saved = await one<any>(
    `INSERT INTO course_fees (curso_id, matricula_valor, mensalidade_valor, meses_total, ativo)
     VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (curso_id) DO UPDATE
       SET matricula_valor = EXCLUDED.matricula_valor,
           mensalidade_valor = EXCLUDED.mensalidade_valor,
           meses_total = EXCLUDED.meses_total,
           ativo = EXCLUDED.ativo,
           updated_at = now()
     RETURNING *`,
    [cursoId, matricula, mensalidade, meses, ativo]
  );

  await query(
    `UPDATE courses
     SET taxa_matricula = $1, mensalidade = $2, duracao_valor = $3, updated_at = now()
     WHERE codigo = $4`,
    [matricula, mensalidade, meses, cursoId]
  );

  ok(res, { message: 'Taxas do curso guardadas', data: saved });
});

// ─── Recibos ────────────────────────────────────────────────────────────────

const RECEIPT_SELECT = `
  SELECT r.*, s.name AS student_name, s.email AS student_email, u.nome AS created_by_name
  FROM receipts r
  JOIN students s ON s.id = r.student_id
  LEFT JOIN users u ON u.id = r.created_by
`;

register(
  'GET',
  withDoubleApi('/api/receipts.php'),
  async ({ url, res }) => {
    const conditions: string[] = [];
    const params: any[] = [];

    const push = (sql: string, value: any) => {
      params.push(value);
      conditions.push(sql.replace('?', `$${params.length}`));
    };

    const id = url.searchParams.get('id');
    if (id) push('r.id = ?', Number(id));
    const studentId = url.searchParams.get('student_id');
    if (studentId) push('r.student_id = ?', Number(studentId));
    const type = url.searchParams.get('type');
    if (type) push('r.type = ?', type);

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const data = await query<any>(
      `${RECEIPT_SELECT} ${where} ORDER BY r.created_at DESC`,
      params
    );

    send(res, 200, data);
  }
);

register(
  'POST',
  withDoubleApi('/api/receipts.php'),
  async ({ body, res, user }) => {
    const studentId = Number(body.student_id);
    if (!studentId) throw new HttpError(422, 'student_id é obrigatório', 'student_id');

    const amount = Number(body.amount);
    if (!(amount > 0)) throw new HttpError(422, 'O valor deve ser maior que zero', 'amount');

    const type = str(body.type, 'other');
    if (!['inscription', 'registration', 'monthly_fee', 'other'].includes(type)) {
      throw new HttpError(422, 'Tipo de recibo inválido', 'type');
    }

    const method = str(body.payment_method, 'cash');
    if (!['cash', 'transfer', 'mobile', 'check'].includes(method)) {
      throw new HttpError(422, 'Método de pagamento inválido', 'payment_method');
    }

    const receiptNumber = await nextReceiptNumber();

    const created = await one<any>(
      `INSERT INTO receipts
        (receipt_number, type, student_id, registration_id, amount, payment_method,
         payment_reference, description, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING *`,
      [
        receiptNumber,
        type,
        studentId,
        body.registration_id ? Number(body.registration_id) : null,
        round2(amount),
        method,
        body.payment_reference ? String(body.payment_reference) : null,
        body.description ? String(body.description) : null,
        user && 'id' in user ? user.id : null,
      ]
    );

    ok(res, {
      message: 'Recibo criado com sucesso',
      id: Number(created?.id),
      receipt_number: receiptNumber,
      data: created,
    });
  },
  { roles: ['admin', 'academic_admin'] }
);

register(
  'PUT',
  withDoubleApi('/api/receipts.php'),
  async ({ body, res, user }) => {
    const id = Number(body.id);
    if (!id) throw new HttpError(422, 'id é obrigatório', 'id');

    const receipt = await one<any>('SELECT * FROM receipts WHERE id = $1', [id]);
    if (!receipt) throw new HttpError(404, 'Recibo não encontrado');
    if (receipt.voided_at) throw new HttpError(400, 'Este recibo já foi anulado');

    const updated = await one<any>(
      `UPDATE receipts
       SET voided_at = now(), voided_by = $1, void_reason = $2
       WHERE id = $3
       RETURNING *`,
      [user?.id ?? null, str(body.void_reason ?? body.reason).slice(0, 500) || null, id]
    );

    ok(res, { message: 'Recibo anulado', data: updated });
  },
  { roles: ['admin', 'academic_admin'] }
);
