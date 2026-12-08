// Inicializa a base: schema + utilizador admin + tipos de pagamento.
// Uso: npm run db:init
import './env';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, query } from './db';
import { hashPassword } from './auth';

const here = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  const schemaPath = path.join(here, 'schema.sql');
  const schema = fs.readFileSync(schemaPath, 'utf8');

  console.log('[seed] a aplicar schema…');
  await pool.query(schema);

  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'admin123';
  const existing = await query<any>('SELECT id FROM users WHERE username = $1', ['admin']);

  if (existing.length) {
    console.log('[seed] admin já existe — palavra-passe não alterada');
  } else {
    const hash = await hashPassword(adminPassword);
    await query(
      `INSERT INTO users (nome, email, username, senha_hash, role, status, must_change_password)
       VALUES ($1,$2,$3,$4,'admin','active',FALSE)`,
      ['Administrador', 'admin@brightminds.local', 'admin', hash]
    );
    console.log(`[seed] admin criado (utilizador: admin / palavra-passe: ${adminPassword})`);
  }

  const paymentTypes = [
    [1, 'Numerário', 'Pagamento em dinheiro'],
    [2, 'M-Pesa', 'Pagamento móvel M-Pesa'],
    [3, 'Transferência', 'Transferência bancária'],
    [4, 'Cartão', 'Pagamento com cartão'],
    [5, 'Outro', 'Outro método'],
  ];

  for (const [id, name, description] of paymentTypes) {
    await query(
      `INSERT INTO payment_types (id, name, description, is_active)
       VALUES ($1,$2,$3,1)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description`,
      [id, name, description]
    );
  }

  await query(
    `SELECT setval('payment_types_id_seq', GREATEST((SELECT max(id) FROM payment_types), 1))`
  );

  console.log('[seed] tipos de pagamento garantidos');

  // ─── Utilizadores demo (desenvolvimento) ──────────────────────────────────
  const demoEnabled = process.env.NODE_ENV !== 'production' && process.env.SEED_DEMO !== 'false';

  const demoUsers = [
    {
      nome: 'Coordenação Académica',
      email: 'academico@brightminds.local',
      username: 'academico',
      password: 'academico123',
      role: 'academic_admin',
    },
    {
      nome: 'Professor Demo',
      email: 'professor@brightminds.local',
      username: 'professor',
      password: 'professor123',
      role: 'teacher',
    },
    {
      nome: 'Aluno Demo',
      email: 'aluno@brightminds.local',
      username: 'aluno',
      password: 'aluno123',
      role: 'student',
    },
  ];

  if (!demoEnabled) {
    console.log('[seed] utilizadores demo ignorados (NODE_ENV=production ou SEED_DEMO=false)');
  } else {
    for (const demo of demoUsers) {
      const found = await query<any>(
        'SELECT id FROM users WHERE lower(username) = lower($1)',
        [demo.username]
      );

      let userId: number | undefined = found[0]?.id;

      if (!userId) {
        const hash = await hashPassword(demo.password);
        const created = await query<any>(
          `INSERT INTO users (nome, email, username, senha_hash, role, status, must_change_password)
           VALUES ($1,$2,$3,$4,$5,'active',FALSE) RETURNING id`,
          [demo.nome, demo.email, demo.username, hash, demo.role]
        );
        userId = Number(created[0].id);
      }

      if (demo.role === 'teacher') {
        await query(
          `INSERT INTO teachers (id, nome, email, especialidade, status)
           VALUES ($1,$2,$3,'Inglês','ativo')
           ON CONFLICT (id) DO NOTHING`,
          [userId, demo.nome, demo.email]
        );
      }

      if (demo.role === 'student') {
        await query(
          `INSERT INTO students (id, name, email, username, curso, enrollment_year, status)
           VALUES ($1,$2,$3,$4,'Inglês Geral', extract(year FROM now())::int, 'ativo')
           ON CONFLICT (id) DO NOTHING`,
          [userId, demo.nome, demo.email, demo.username]
        );
      }
    }

    console.log('[seed] contas demo:');
    console.log('  admin / admin123              (admin)');
    console.log('  academico / academico123      (academic_admin)');
    console.log('  professor / professor123      (teacher)');
    console.log('  aluno / aluno123              (student)');
  }
  console.log('[seed] concluído');
}

main()
  .catch((error) => {
    console.error('[seed] falhou:', error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
