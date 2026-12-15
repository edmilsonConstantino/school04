-- ISAC — schema Postgres (Neon / Vercel Postgres)
-- Executar com: npm run db:init
--
-- Modelo de dados: https://dbdiagram.io (Modelagem de dados.pdf)
-- O ficheiro é idempotente: pode correr sobre uma base nova ou sobre uma base
-- já criada com a versão anterior (colunas TEXT) — a migração converte-as.

-- ─── Tipos enumerados ───────────────────────────────────────────────────────

DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('admin', 'academic_admin', 'teacher', 'student');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE gender AS ENUM ('M', 'F');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE payment_status AS ENUM ('pending', 'partial', 'paid', 'overdue', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE grade_status AS ENUM ('passed', 'recovery', 'failed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE student_level_status AS ENUM (
    'in_progress', 'recovery', 'awaiting_transition', 'awaiting_renewal',
    'passed', 'failed', 'withdrawn'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE registration_status AS ENUM ('active', 'pending', 'cancelled', 'completed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE plan_status AS ENUM ('pending', 'partial', 'paid', 'overdue', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- No diagrama payment_state = { paid, reversed }. A aplicação grava também
-- 'pending' e 'partial' ao alocar pagamentos parciais às parcelas, por isso
-- esses dois estados fazem parte do tipo.
DO $$ BEGIN
  CREATE TYPE payment_state AS ENUM ('pending', 'partial', 'paid', 'reversed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ─── Tabelas ────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  nome TEXT NOT NULL,
  email TEXT UNIQUE,
  username TEXT UNIQUE NOT NULL,
  senha_hash TEXT NOT NULL,
  role user_role NOT NULL DEFAULT 'student',
  status TEXT NOT NULL DEFAULT 'active',
  avatar TEXT,
  must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  reset_token_hash TEXT,
  reset_token_expires TIMESTAMPTZ,
  last_login TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS students (
  id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  birth_date DATE,
  address TEXT,
  bi_number TEXT,
  gender gender,
  curso_id TEXT,
  curso TEXT,
  username TEXT UNIQUE,
  enrollment_year INTEGER,
  emergency_contact_1 TEXT,
  emergency_contact_2 TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'ativo',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS teachers (
  id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  email TEXT,
  telefone TEXT,
  genero TEXT,
  especialidade TEXT,
  data_nascimento DATE,
  endereco TEXT,
  cursos TEXT,
  turnos TEXT,
  tipo_contrato TEXT DEFAULT 'tempo_integral',
  data_inicio DATE,
  contato_emergencia TEXT,
  observacoes TEXT,
  status TEXT NOT NULL DEFAULT 'ativo',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS categories (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  has_levels BOOLEAN NOT NULL DEFAULT FALSE,
  duration_months INTEGER,
  level_type TEXT DEFAULT 'numbered',
  predefined_levels JSONB DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS courses (
  id SERIAL PRIMARY KEY,
  nome TEXT NOT NULL,
  codigo TEXT UNIQUE NOT NULL,
  tipo_curso TEXT DEFAULT 'tecnico',
  duracao_valor INTEGER NOT NULL DEFAULT 6,
  regime TEXT DEFAULT 'laboral',
  tem_niveis BOOLEAN NOT NULL DEFAULT FALSE,
  usar_taxa_padrao BOOLEAN NOT NULL DEFAULT TRUE,
  mensalidade NUMERIC(12, 2) NOT NULL DEFAULT 0,
  taxa_matricula NUMERIC(12, 2) NOT NULL DEFAULT 0,
  propina_fixa BOOLEAN NOT NULL DEFAULT TRUE,
  permite_bolsa BOOLEAN NOT NULL DEFAULT FALSE,
  categoria_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  num_avaliacoes INTEGER NOT NULL DEFAULT 4,
  tem_avaliacao_final BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'ativo',
  observacoes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS niveis (
  id SERIAL PRIMARY KEY,
  curso_id INTEGER REFERENCES courses(id) ON DELETE CASCADE,
  nivel INTEGER NOT NULL,
  nome TEXT NOT NULL,
  descricao TEXT,
  duracao_meses INTEGER NOT NULL DEFAULT 6,
  ordem INTEGER NOT NULL DEFAULT 1,
  prerequisito_nivel_id INTEGER REFERENCES niveis(id) ON DELETE SET NULL,
  modulos JSONB DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'ativo',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS course_editions (
  id SERIAL PRIMARY KEY,
  course_id TEXT NOT NULL,
  name TEXT NOT NULL,
  duration_label TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  observations TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS course_grade_periods (
  id SERIAL PRIMARY KEY,
  course_id TEXT NOT NULL,
  edition_id INTEGER REFERENCES course_editions(id) ON DELETE CASCADE,
  period_number INTEGER NOT NULL,
  start_date DATE,
  end_date DATE,
  is_locked INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS turmas (
  id SERIAL PRIMARY KEY,
  codigo TEXT UNIQUE,
  nome TEXT NOT NULL,
  curso_id TEXT,
  edition_id INTEGER REFERENCES course_editions(id) ON DELETE SET NULL,
  nivel_id INTEGER REFERENCES niveis(id) ON DELETE SET NULL,
  professor_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL,
  semestre TEXT,
  ano_letivo INTEGER NOT NULL DEFAULT extract(year FROM now()),
  duracao_meses INTEGER NOT NULL DEFAULT 6,
  capacidade_maxima INTEGER NOT NULL DEFAULT 30,
  sala TEXT,
  dias_semana TEXT,
  turno TEXT DEFAULT 'manha',
  horario_inicio TIME NOT NULL DEFAULT '00:00',
  horario_fim TIME NOT NULL DEFAULT '00:00',
  data_inicio DATE,
  data_fim DATE,
  carga_horaria INTEGER,
  creditos INTEGER,
  observacoes TEXT,
  status TEXT NOT NULL DEFAULT 'ativo',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS turma_estudantes (
  id SERIAL PRIMARY KEY,
  turma_id INTEGER NOT NULL REFERENCES turmas(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'ativo',
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (turma_id, student_id)
);

CREATE TABLE IF NOT EXISTS grade_periods (
  id SERIAL PRIMARY KEY,
  turma_id INTEGER NOT NULL REFERENCES turmas(id) ON DELETE CASCADE,
  period_number INTEGER NOT NULL,
  start_date DATE,
  end_date DATE,
  is_locked INTEGER NOT NULL DEFAULT 0,
  is_exception BOOLEAN NOT NULL DEFAULT FALSE,
  exception_reason TEXT,
  granted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (turma_id, period_number)
);

ALTER TABLE courses ADD COLUMN IF NOT EXISTS num_avaliacoes INTEGER NOT NULL DEFAULT 4;
ALTER TABLE courses ADD COLUMN IF NOT EXISTS tem_avaliacao_final BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE turmas ADD COLUMN IF NOT EXISTS edition_id INTEGER REFERENCES course_editions(id) ON DELETE SET NULL;
ALTER TABLE grade_periods ADD COLUMN IF NOT EXISTS is_exception BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE grade_periods ADD COLUMN IF NOT EXISTS exception_reason TEXT;
ALTER TABLE grade_periods ADD COLUMN IF NOT EXISTS granted_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE grade_periods ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS registrations (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL,
  class_id INTEGER REFERENCES turmas(id) ON DELETE SET NULL,
  period TEXT,
  enrollment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status registration_status NOT NULL DEFAULT 'active',
  payment_status payment_status NOT NULL DEFAULT 'pending',
  enrollment_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
  monthly_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
  username TEXT,
  enrollment_number TEXT UNIQUE,
  observations TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS grades (
  id SERIAL PRIMARY KEY,
  class_id INTEGER NOT NULL REFERENCES turmas(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  period_number INTEGER NOT NULL DEFAULT 1,
  grade_participation NUMERIC(4, 2),
  grade_homework NUMERIC(4, 2),
  grade_tests NUMERIC(4, 2),
  grade_projects NUMERIC(4, 2),
  grade_listening NUMERIC(4, 2),
  grade_speaking NUMERIC(4, 2),
  grade_reading NUMERIC(4, 2),
  grade_writing NUMERIC(4, 2),
  grade_grammar NUMERIC(4, 2),
  grade_vocabulary NUMERIC(4, 2),
  grade_pronunciation NUMERIC(4, 2),
  components_grade NUMERIC(4, 2),
  skills_grade NUMERIC(4, 2),
  final_grade NUMERIC(4, 2),
  attendance NUMERIC(5, 2),
  status grade_status,
  notes TEXT,
  strengths TEXT,
  improvements TEXT,
  recommendations TEXT,
  submitted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (class_id, student_id, period_number)
);

CREATE TABLE IF NOT EXISTS student_level_progress (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  level_id INTEGER NOT NULL REFERENCES niveis(id) ON DELETE CASCADE,
  class_id INTEGER REFERENCES turmas(id) ON DELETE SET NULL,
  attempt INTEGER NOT NULL DEFAULT 1,
  status student_level_status NOT NULL DEFAULT 'in_progress',
  final_grade NUMERIC(4, 2),
  start_date DATE,
  end_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payment_types (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS student_payment_plans (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  curso_id TEXT NOT NULL,
  registration_id INTEGER REFERENCES registrations(id) ON DELETE SET NULL,
  month_reference TEXT NOT NULL,
  due_date DATE NOT NULL,
  amount_due NUMERIC(12, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status plan_status NOT NULL DEFAULT 'pending',
  payment_id INTEGER,
  observacoes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (student_id, curso_id, month_reference)
);

CREATE TABLE IF NOT EXISTS student_payments (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  curso_id TEXT NOT NULL,
  month_reference TEXT,
  amount_paid NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payment_type_id INTEGER REFERENCES payment_types(id) ON DELETE SET NULL,
  status payment_state NOT NULL DEFAULT 'paid',
  paid_date DATE NOT NULL DEFAULT CURRENT_DATE,
  receipt_number TEXT,
  observacoes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payment_allocations (
  id SERIAL PRIMARY KEY,
  payment_id INTEGER NOT NULL REFERENCES student_payments(id) ON DELETE CASCADE,
  plan_id INTEGER NOT NULL REFERENCES student_payment_plans(id) ON DELETE CASCADE,
  month_reference TEXT,
  amount_allocated NUMERIC(12, 2) NOT NULL DEFAULT 0
);

CREATE SEQUENCE IF NOT EXISTS receipt_number_seq START 1;

CREATE TABLE IF NOT EXISTS receipts (
  id SERIAL PRIMARY KEY,
  receipt_number TEXT UNIQUE NOT NULL,
  type TEXT NOT NULL DEFAULT 'other',
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  registration_id INTEGER REFERENCES registrations(id) ON DELETE SET NULL,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'cash',
  payment_reference TEXT,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  voided_at TIMESTAMPTZ,
  voided_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  void_reason TEXT
);

CREATE TABLE IF NOT EXISTS access_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER,
  user_type TEXT,
  user_table TEXT DEFAULT 'users',
  action TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  device TEXT,
  browser TEXT,
  status TEXT NOT NULL DEFAULT 'success',
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS course_fees (
  id SERIAL PRIMARY KEY,
  curso_id TEXT UNIQUE NOT NULL,
  matricula_valor NUMERIC(12, 2) NOT NULL DEFAULT 0,
  mensalidade_valor NUMERIC(12, 2) NOT NULL DEFAULT 0,
  meses_total INTEGER NOT NULL DEFAULT 6,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── Migração de bases existentes (TEXT → enum) ─────────────────────────────
-- Bases criadas antes do modelo tinham estas colunas como TEXT. Normalizamos
-- valores legados e só depois convertemos, para a migração nunca falhar.

UPDATE users SET role = 'student'
  WHERE role NOT IN ('admin', 'academic_admin', 'teacher', 'student');

UPDATE students SET gender = NULL
  WHERE gender IS NOT NULL AND gender NOT IN ('M', 'F');

UPDATE grades SET status = NULL
  WHERE status IS NOT NULL AND status NOT IN ('passed', 'recovery', 'failed');

UPDATE student_level_progress SET status = 'in_progress'
  WHERE status NOT IN (
    'in_progress', 'recovery', 'awaiting_transition', 'awaiting_renewal',
    'passed', 'failed', 'withdrawn'
  );

UPDATE registrations SET status = 'pending'
  WHERE status NOT IN ('active', 'pending', 'cancelled', 'completed');

UPDATE registrations SET payment_status = 'pending'
  WHERE payment_status NOT IN ('pending', 'partial', 'paid', 'overdue', 'cancelled');

UPDATE student_payment_plans SET status = 'pending'
  WHERE status NOT IN ('pending', 'partial', 'paid', 'overdue', 'cancelled');

UPDATE student_payments SET status = 'paid'
  WHERE status NOT IN ('pending', 'partial', 'paid', 'reversed');

-- Os CHECK antigos destas colunas comparavam com texto e impedem a conversão
-- para enum. O próprio enum passa a validar os valores, por isso removemo-los.
DO $$
DECLARE
  constraint_row RECORD;
BEGIN
  FOR constraint_row IN
    SELECT c.conrelid::regclass AS tbl, c.conname
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
    WHERE c.contype = 'c'
      AND a.attname IN ('role', 'gender', 'status')
      AND c.conrelid::regclass::text IN (
        'users', 'students', 'grades', 'registrations',
        'student_payment_plans', 'student_payments', 'student_level_progress'
      )
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', constraint_row.tbl, constraint_row.conname);
  END LOOP;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'users'
      AND column_name = 'role' AND data_type <> 'USER-DEFINED'
  ) THEN
    ALTER TABLE users ALTER COLUMN role DROP DEFAULT;
    ALTER TABLE users ALTER COLUMN role TYPE user_role USING role::user_role;
    ALTER TABLE users ALTER COLUMN role SET DEFAULT 'student';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'students'
      AND column_name = 'gender' AND data_type <> 'USER-DEFINED'
  ) THEN
    ALTER TABLE students ALTER COLUMN gender TYPE gender USING gender::gender;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'grades'
      AND column_name = 'status' AND data_type <> 'USER-DEFINED'
  ) THEN
    ALTER TABLE grades ALTER COLUMN status TYPE grade_status USING status::grade_status;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'student_level_progress'
      AND column_name = 'status' AND data_type <> 'USER-DEFINED'
  ) THEN
    ALTER TABLE student_level_progress ALTER COLUMN status DROP DEFAULT;
    ALTER TABLE student_level_progress ALTER COLUMN status TYPE student_level_status
      USING status::student_level_status;
    ALTER TABLE student_level_progress ALTER COLUMN status SET DEFAULT 'in_progress';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'registrations'
      AND column_name = 'status' AND data_type <> 'USER-DEFINED'
  ) THEN
    ALTER TABLE registrations ALTER COLUMN status DROP DEFAULT;
    ALTER TABLE registrations ALTER COLUMN status TYPE registration_status
      USING status::registration_status;
    ALTER TABLE registrations ALTER COLUMN status SET DEFAULT 'active';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'registrations'
      AND column_name = 'payment_status' AND data_type <> 'USER-DEFINED'
  ) THEN
    ALTER TABLE registrations ALTER COLUMN payment_status DROP DEFAULT;
    ALTER TABLE registrations ALTER COLUMN payment_status TYPE payment_status
      USING payment_status::payment_status;
    ALTER TABLE registrations ALTER COLUMN payment_status SET DEFAULT 'pending';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'student_payment_plans'
      AND column_name = 'status' AND data_type <> 'USER-DEFINED'
  ) THEN
    ALTER TABLE student_payment_plans ALTER COLUMN status DROP DEFAULT;
    ALTER TABLE student_payment_plans ALTER COLUMN status TYPE plan_status
      USING status::plan_status;
    ALTER TABLE student_payment_plans ALTER COLUMN status SET DEFAULT 'pending';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'student_payments'
      AND column_name = 'status' AND data_type <> 'USER-DEFINED'
  ) THEN
    ALTER TABLE student_payments ALTER COLUMN status DROP DEFAULT;
    ALTER TABLE student_payments ALTER COLUMN status TYPE payment_state
      USING status::payment_state;
    ALTER TABLE student_payments ALTER COLUMN status SET DEFAULT 'paid';
  END IF;
END $$;

-- ─── Índices ────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_turma_estudantes_student ON turma_estudantes (student_id);
CREATE INDEX IF NOT EXISTS idx_turmas_professor ON turmas (professor_id);
CREATE INDEX IF NOT EXISTS idx_turmas_curso ON turmas (curso_id);
CREATE INDEX IF NOT EXISTS idx_registrations_student ON registrations (student_id);
CREATE INDEX IF NOT EXISTS idx_grades_student ON grades (student_id);
CREATE INDEX IF NOT EXISTS idx_plans_student ON student_payment_plans (student_id, curso_id);
CREATE INDEX IF NOT EXISTS idx_payments_student ON student_payments (student_id, curso_id);
CREATE INDEX IF NOT EXISTS idx_progress_student ON student_level_progress (student_id);
CREATE INDEX IF NOT EXISTS idx_access_logs_created ON access_logs (created_at DESC);
