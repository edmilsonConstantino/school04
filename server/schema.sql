-- ISAC — schema Postgres (Neon / Vercel Postgres)
-- Executar com: npm run db:init

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  nome TEXT NOT NULL,
  email TEXT UNIQUE,
  username TEXT UNIQUE NOT NULL,
  senha_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student'
    CHECK (role IN ('admin', 'academic_admin', 'teacher', 'student')),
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
  gender TEXT CHECK (gender IN ('M', 'F')),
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

CREATE TABLE IF NOT EXISTS turmas (
  id SERIAL PRIMARY KEY,
  codigo TEXT UNIQUE,
  nome TEXT NOT NULL,
  curso_id TEXT,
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
  UNIQUE (turma_id, period_number)
);

CREATE TABLE IF NOT EXISTS registrations (
  id SERIAL PRIMARY KEY,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL,
  class_id INTEGER REFERENCES turmas(id) ON DELETE SET NULL,
  period TEXT,
  enrollment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'active',
  payment_status TEXT NOT NULL DEFAULT 'pending',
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
  status TEXT,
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
  status TEXT NOT NULL DEFAULT 'in_progress',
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
  status TEXT NOT NULL DEFAULT 'pending',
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
  status TEXT NOT NULL DEFAULT 'paid',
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

CREATE INDEX IF NOT EXISTS idx_turma_estudantes_student ON turma_estudantes (student_id);
CREATE INDEX IF NOT EXISTS idx_turmas_professor ON turmas (professor_id);
CREATE INDEX IF NOT EXISTS idx_turmas_curso ON turmas (curso_id);
CREATE INDEX IF NOT EXISTS idx_registrations_student ON registrations (student_id);
CREATE INDEX IF NOT EXISTS idx_grades_student ON grades (student_id);
CREATE INDEX IF NOT EXISTS idx_plans_student ON student_payment_plans (student_id, curso_id);
CREATE INDEX IF NOT EXISTS idx_payments_student ON student_payments (student_id, curso_id);
CREATE INDEX IF NOT EXISTS idx_progress_student ON student_level_progress (student_id);
CREATE INDEX IF NOT EXISTS idx_access_logs_created ON access_logs (created_at DESC);
