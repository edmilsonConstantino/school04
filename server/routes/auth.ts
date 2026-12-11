import { query, one } from '../db';
import {
  HttpError,
  fail,
  handleRequest as baseHandle,
  ok,
  register,
  requireText,
  send,
  str,
  withApiAuthAlias,
} from '../http';
import { authenticate, hashPassword, issueTokens, logAccess, sha256, verifyPassword, verifyToken } from '../auth';
import {
  getDemoAccessSummary,
  getDemoRolePermissions,
  getDemoSystemSettings,
  resetDemoDatabase,
  updateDemoRolePermission,
  updateDemoSystemSettings,
} from '../mockDb';

const CHANGED_MESSAGE = 'Palavra-passe alterada com sucesso';

function publicUser(user: any) {
  return {
    id: Number(user.id),
    nome: user.nome,
    email: user.email,
    username: user.username,
    role: user.role,
    avatar: user.avatar ?? null,
    status: user.status,
    last_login: user.last_login ?? null,
    created_at: user.created_at,
  };
}

// ─── LOGIN ──────────────────────────────────────────────────────────────────

register(
  'POST',
  withApiAuthAlias('/auth/login.php'),
  async ({ body, res, req }) => {
    const identifier = str(body.identifier ?? body.email ?? body.username).trim();
    const senha = str(body.senha ?? body.password);

    if (!identifier || !senha) {
      throw new HttpError(422, 'Informe o utilizador/e-mail e a palavra-passe');
    }

    const user = await one<any>(
      `SELECT * FROM users
       WHERE lower(username) = lower($1) OR lower(email) = lower($1)
       ORDER BY id LIMIT 1`,
      [identifier]
    );

    const valid = user ? await verifyPassword(senha, user.senha_hash) : false;

    if (!user || !valid) {
      await logAccess({
        userId: user?.id ?? null,
        action: 'login_failed',
        status: 'failed',
        req,
        details: `Identificador: ${identifier}`,
      });
      throw new HttpError(401, 'Credenciais inválidas');
    }

    if (user.status !== 'active') {
      throw new HttpError(403, 'Conta inativa. Contacte o administrador.');
    }

    await query('UPDATE users SET last_login = now(), updated_at = now() WHERE id = $1', [user.id]);

    await logAccess({
      userId: user.id,
      action: 'login',
      status: 'success',
      req,
      userType: user.role,
    });

    const tokens = issueTokens(user);

    ok(res, {
      message: 'Login efetuado com sucesso',
      data: {
        user: publicUser(user),
        ...tokens,
        must_change_password: !!user.must_change_password,
        reset_context: user.must_change_password ? 'first_access' : null,
      },
    });
  },
  { auth: false }
);

// ─── REFRESH ────────────────────────────────────────────────────────────────

register(
  'POST',
  withApiAuthAlias('/auth/refresh.php'),
  async ({ body, res }) => {
    const token = str(body.refresh_token);
    if (!token) throw new HttpError(422, 'refresh_token é obrigatório');

    const payload = verifyToken(token, 'refresh');
    if (!payload) throw new HttpError(401, 'Refresh token inválido ou expirado');

    const user = await one<any>('SELECT * FROM users WHERE id = $1', [payload.sub]);
    if (!user || user.status !== 'active') throw new HttpError(401, 'Sessão inválida');

    const tokens = issueTokens(user);
    ok(res, { message: 'Token renovado', data: tokens });
  },
  { auth: false }
);

// ─── LOGOUT ─────────────────────────────────────────────────────────────────

register('POST', withApiAuthAlias('/auth/logout.php'), async ({ res, req, user }) => {
  await logAccess({
    userId: user?.id ?? null,
    action: 'logout',
    status: 'success',
    req,
    userType: user?.role,
  });
  ok(res, { message: 'Sessão terminada' });
});

register('GET', withApiAuthAlias('/auth/me.php'), async ({ res, user }) => {
  if (!user) throw new HttpError(401, 'Não autenticado');
  const fresh = await one<any>('SELECT * FROM users WHERE id = $1', [user.id]);
  if (!fresh || fresh.status !== 'active') throw new HttpError(401, 'Sessão inválida');
  ok(res, { data: publicUser(fresh) });
});

// ─── RECUPERAÇÃO DE SENHA ───────────────────────────────────────────────────

register(
  'POST',
  withApiAuthAlias('/auth/forgot-password.php'),
  async ({ body, res }) => {
    const email = str(body.email).trim().toLowerCase();
    if (!email) throw new HttpError(422, 'E-mail é obrigatório');

    const user = await one<any>('SELECT * FROM users WHERE lower(email) = $1', [email]);

    if (user) {
      const token = sha256(`${user.id}:${Date.now()}:${Math.random()}`);
      await query(
        `UPDATE users SET reset_token_hash = $1, reset_token_expires = now() + interval '1 hour'
         WHERE id = $2`,
        [token, user.id]
      );

      // Sem serviço de e-mail configurado: em desenvolvimento devolvemos o token.
      if (process.env.NODE_ENV !== 'production') {
        return ok(res, {
          message: 'Pedido registado. Use o token devolvido para redefinir a palavra-passe.',
          reset_token: token,
        });
      }
    }

    // Resposta genérica para não revelar se o e-mail existe.
    ok(res, { message: 'Se o e-mail existir, receberá instruções para redefinir a palavra-passe.' });
  },
  { auth: false }
);

register(
  'POST',
  withApiAuthAlias('/auth/reset-password.php'),
  async ({ body, res }) => {
    const token = str(body.token).trim();
    const password = str(body.password ?? body.new_password);
    const confirm = str(body.confirm_password ?? body.confirmPassword);

    if (!token) throw new HttpError(422, 'Token é obrigatório');
    if (!password || password.length < 6) throw new HttpError(422, 'A palavra-passe deve ter pelo menos 6 caracteres');
    if (confirm && confirm !== password) throw new HttpError(422, 'As palavras-passe não coincidem');

    const hashedToken = sha256(token);
    const user = await one<any>(
      `SELECT * FROM users WHERE reset_token_hash = $1 AND reset_token_expires > now()`,
      [hashedToken]
    );

    if (!user) throw new HttpError(400, 'Token inválido ou expirado');

    const senha_hash = await hashPassword(password);
    await query(
      `UPDATE users SET senha_hash = $1, must_change_password = FALSE,
        reset_token_hash = NULL, reset_token_expires = NULL, updated_at = now()
       WHERE id = $2`,
      [senha_hash, user.id]
    );

    ok(res, { message: 'Palavra-passe redefinida com sucesso' });
  },
  { auth: false }
);

// ─── ALTERAR PALAVRA-PASSE ──────────────────────────────────────────────────

async function changePassword({ body, res, user }: any) {
  if (!user) throw new HttpError(401, 'Não autenticado');

  const current = str(body.current_password ?? body.senha_atual ?? body.old_password);
  const next = str(body.new_password ?? body.nova_senha ?? body.password);

  if (!next || next.length < 6) {
    throw new HttpError(422, 'A nova palavra-passe deve ter pelo menos 6 caracteres');
  }

  const row = await one<any>('SELECT * FROM users WHERE id = $1', [user.id]);
  if (!row) throw new HttpError(404, 'Utilizador não encontrado');

  if (current) {
    const valid = await verifyPassword(current, row.senha_hash);
    if (!valid) throw new HttpError(400, 'Palavra-passe atual incorreta', 'current_password');
  }

  const senha_hash = await hashPassword(next);
  await query(
    `UPDATE users SET senha_hash = $1, must_change_password = FALSE, updated_at = now()
     WHERE id = $2`,
    [senha_hash, user.id]
  );

  ok(res, { message: CHANGED_MESSAGE });
}

register('PUT', '/api/change_password.php', changePassword);
register('POST', '/api/change_password.php', changePassword);

// ─── UTILIZADORES DO SISTEMA ────────────────────────────────────────────────

const USER_SOURCES: Record<string, string> = {
  student: 'students',
  teacher: 'professores',
  admin: 'users',
  academic_admin: 'users',
};

register('GET', '/api/users.php', async ({ url, res }) => {
  const id = url.searchParams.get('id');
  const params: any[] = [];
  let where = '';

  if (id) {
    params.push(Number(id));
    where = 'WHERE u.id = $1';
  }

  const rows = await query<any>(
    `SELECT u.id, u.nome, u.email, u.username, u.role, u.avatar, u.status,
            u.last_login, u.created_at, u.updated_at
     FROM users u ${where}
     ORDER BY u.id ASC`,
    params
  );

  const data = rows.map((row) => ({
    ...row,
    source_table: USER_SOURCES[row.role] || 'users',
  }));

  ok(res, { data, total: data.length });
});

register(
  'POST',
  '/api/users.php',
  async ({ body, res }) => {
    const nome = requireText(body.nome ?? body.name, 'nome');
    const role = str(body.role, 'academic_admin');
    if (!['admin', 'academic_admin', 'teacher', 'student'].includes(role)) {
      throw new HttpError(422, 'Perfil inválido', 'role');
    }

    const password = str(body.senha ?? body.password) || '12345678';
    const email = str(body.email).trim().toLowerCase() || null;
    const baseUsername =
      str(body.username).trim() ||
      (email ? email.split('@')[0] : `user${Date.now().toString().slice(-6)}`);

    const senha_hash = await hashPassword(password);

    try {
      const created = await one<any>(
        `INSERT INTO users (nome, email, username, senha_hash, role, avatar, status, must_change_password)
         VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE) RETURNING *`,
        [nome, email, baseUsername, senha_hash, role, body.avatar ?? null, str(body.status, 'active')]
      );

      ok(res, {
        message: 'Utilizador criado com sucesso',
        data: { ...created, source_table: USER_SOURCES[role] || 'users' },
      });
    } catch (error: any) {
      if (error?.code === '23505') throw new HttpError(409, 'E-mail ou utilizador já existe');
      throw error;
    }
  },
  { roles: ['admin'] }
);

register(
  'PUT',
  '/api/users.php',
  async ({ body, res }) => {
    const id = Number(body.id);
    if (!id) throw new HttpError(422, 'id é obrigatório');

    const sets: string[] = [];
    const params: any[] = [];
    const push = (column: string, value: any) => {
      if (value === undefined) return;
      params.push(value);
      sets.push(`${column} = $${params.length}`);
    };

    push('nome', body.nome ?? body.name);
    push('email', body.email !== undefined ? (str(body.email).trim().toLowerCase() || null) : undefined);
    push('username', body.username !== undefined ? (str(body.username).trim() || undefined) : undefined);
    push('role', body.role);
    push('avatar', body.avatar);
    push('status', body.status);

    if (body.senha || body.password) {
      const hash = await hashPassword(str(body.senha ?? body.password));
      params.push(hash);
      sets.push(`senha_hash = $${params.length}`);
      sets.push('must_change_password = TRUE');
    }

    if (!sets.length) throw new HttpError(422, 'Nada para atualizar');

    sets.push('updated_at = now()');
    params.push(id);

    const updated = await one<any>(
      `UPDATE users SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
      params
    );
    if (!updated) throw new HttpError(404, 'Utilizador não encontrado');

    ok(res, { message: 'Utilizador atualizado com sucesso', data: publicUser(updated) });
  },
  { roles: ['admin'] }
);

register(
  'DELETE',
  '/api/users.php',
  async ({ body, url, res, user }) => {
    const id = Number(body.id ?? url.searchParams.get('id'));
    if (!id) throw new HttpError(422, 'id é obrigatório');
    if (id === user?.id) throw new HttpError(400, 'Não pode remover a própria conta');

    const permanent = body.permanent === true || url.searchParams.get('permanent') === 'true';

    if (permanent) {
      const removed = await one<any>(`DELETE FROM users WHERE id = $1 RETURNING id`, [id]);
      if (!removed) throw new HttpError(404, 'Utilizador não encontrado');
      return ok(res, { message: 'Utilizador removido permanentemente' });
    }

    const updated = await one<any>(
      `UPDATE users SET status = 'inactive', updated_at = now() WHERE id = $1 RETURNING id`,
      [id]
    );
    if (!updated) throw new HttpError(404, 'Utilizador não encontrado');

    ok(res, { message: 'Utilizador desativado' });
  },
  { roles: ['admin'] }
);

// ─── LOGS DE ACESSO ─────────────────────────────────────────────────────────

register('GET', '/api/access_logs.php', async ({ url, res }) => {
  const conditions: string[] = [];
  const params: any[] = [];

  const add = (sql: string, value: any) => {
    params.push(value);
    conditions.push(sql.replace('?', `$${params.length}`));
  };

  if (url.searchParams.get('user_id')) add('user_id = ?', Number(url.searchParams.get('user_id')));
  if (url.searchParams.get('user_type')) add('user_type = ?', url.searchParams.get('user_type'));
  if (url.searchParams.get('action')) add('action = ?', url.searchParams.get('action'));
  if (url.searchParams.get('status')) add('status = ?', url.searchParams.get('status'));
  if (url.searchParams.get('search')) add('details ILIKE ?', `%${url.searchParams.get('search')}%`);

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const limit = Math.min(Number(url.searchParams.get('limit') || 50), 200);
  const offset = Math.max(Number(url.searchParams.get('offset') || 0), 0);

  const rows = await query<any>(
    `SELECT * FROM access_logs ${where} ORDER BY created_at DESC LIMIT ${limit} OFFSET ${offset}`,
    params
  );

  const statsRow = await one<any>(
    `SELECT count(*)::int AS total_access,
            count(*) FILTER (WHERE status = 'success')::int AS successful,
            count(*) FILTER (WHERE status = 'failed')::int AS failed,
            count(DISTINCT ip_address)::int AS unique_ips
     FROM access_logs ${where}`,
    params
  );

  const totalRow = await one<any>(`SELECT count(*)::int AS total FROM access_logs ${where}`, params);

  ok(res, {
    data: rows,
    stats: statsRow || { total_access: 0, successful: 0, failed: 0, unique_ips: 0 },
    pagination: { total: totalRow?.total || 0, limit, offset },
  });
});

register('POST', '/api/access_logs.php', async ({ body, req, res, user }) => {
  await logAccess({
    userId: body.user_id !== undefined ? (body.user_id ? Number(body.user_id) : null) : (user?.id ?? null),
    action: str(body.action, 'login'),
    status: body.status === 'failed' ? 'failed' : 'success',
    req,
    userType: str(body.user_type, user?.role || 'admin'),
    details: str(body.details) || undefined,
  });
  ok(res, { message: 'Evento registado no histórico de auditoria' });
});

// ─── PERMISSÕES POR PERFIL (DEMO) ───────────────────────────────────────────

register('GET', '/api/permissions.php', async ({ url, res }) => {
  const role = url.searchParams.get('role') || undefined;
  const data = getDemoRolePermissions(role);
  ok(res, { data, total: data.length });
});

register(
  'PUT',
  '/api/permissions.php',
  async ({ body, req, res, user }) => {
    const role = requireText(body.role, 'role');
    const module = requireText(body.module, 'module');

    const patch: Record<string, boolean> = {};
    for (const key of ['can_view', 'can_create', 'can_edit', 'can_delete', 'can_export'] as const) {
      if (typeof body[key] === 'boolean') {
        patch[key] = body[key];
      }
    }

    const updated = updateDemoRolePermission(role, module, patch);
    if (!updated) throw new HttpError(404, 'Regra de permissão não encontrada');

    await logAccess({
      userId: user?.id ?? null,
      action: 'permissions_updated',
      status: 'success',
      req,
      userType: user?.role || 'admin',
      details: `Permissões atualizadas: ${role} · ${updated.label}`,
    });

    ok(res, { message: 'Permissão atualizada com sucesso', data: updated });
  },
  { roles: ['admin'] }
);

// ─── DEFINIÇÕES DO SISTEMA (DEMO) ───────────────────────────────────────────

register('GET', '/api/settings.php', async ({ res }) => {
  ok(res, { data: getDemoSystemSettings() });
});

register(
  'PUT',
  '/api/settings.php',
  async ({ body, req, res, user }) => {
    const updated = updateDemoSystemSettings(body || {});
    await logAccess({
      userId: user?.id ?? null,
      action: 'settings_updated',
      status: 'success',
      req,
      userType: user?.role || 'admin',
      details: `Definições do sistema atualizadas (${updated.institutionName})`,
    });
    ok(res, { message: 'Configurações guardadas com sucesso', data: updated });
  },
  { roles: ['admin', 'academic_admin'] }
);

// ─── BASE DE DADOS DEMO & REVERSÃO ──────────────────────────────────────────

register('GET', '/api/demo/status.php', async ({ res }) => {
  ok(res, { data: getDemoAccessSummary() });
});

register(
  'POST',
  '/api/demo/reset.php',
  async ({ body, req, res, user }) => {
    const scope = ['all', 'access_logs', 'permissions', 'settings'].includes(body?.scope)
      ? body.scope
      : 'all';
    const summary = resetDemoDatabase(scope);

    await logAccess({
      userId: user?.id ?? null,
      action: 'demo_reset',
      status: 'success',
      req,
      userType: user?.role || 'admin',
      details: `Reversão de dados demo executada (âmbito: ${scope})`,
    });

    ok(res, { message: 'Base de dados demo reposta com sucesso', data: summary });
  },
  { roles: ['admin'] }
);

export { authenticate, baseHandle, fail, send };
