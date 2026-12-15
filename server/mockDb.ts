// In-memory PostgreSQL fallback for environments without DATABASE_URL / POSTGRES_URL.
import crypto from 'node:crypto';

function syncHash(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

const nowIso = () => new Date().toISOString();
const todayIso = () => new Date().toISOString().slice(0, 10);

interface RolePermissionRow {
  id: number;
  role: 'admin' | 'academic_admin' | 'teacher' | 'student';
  module: string;
  label: string;
  description: string;
  can_view: boolean;
  can_create: boolean;
  can_edit: boolean;
  can_delete: boolean;
  can_export: boolean;
}

interface Store {
  seq: Record<string, number>;
  users: any[];
  students: any[];
  teachers: any[];
  categories: any[];
  courses: any[];
  niveis: any[];
  turmas: any[];
  turma_estudantes: any[];
  grade_periods: any[];
  course_editions: any[];
  course_grade_periods: any[];
  registrations: any[];
  grades: any[];
  student_level_progress: any[];
  payment_types: any[];
  student_payment_plans: any[];
  student_payments: any[];
  payment_allocations: any[];
  receipts: any[];
  access_logs: any[];
  course_fees: any[];
  role_permissions: RolePermissionRow[];
  system_settings: Record<string, any>;
  demo_meta: {
    initialized_at: string;
    last_reset_at: string | null;
    reset_count: number;
  };
}

const hoursAgoIso = (hours: number) => new Date(Date.now() - hours * 3600_000).toISOString();

function createInitialRolePermissions(): RolePermissionRow[] {
  const modules = [
    { module: 'dashboard', label: 'Painel & Indicadores', description: 'Métricas globais, resumos financeiros e estatísticas' },
    { module: 'students', label: 'Estudantes', description: 'Cadastro, perfis académicos e histórico de alunos' },
    { module: 'teachers', label: 'Docentes', description: 'Corpo docente, contratos e atribuição de turmas' },
    { module: 'classes', label: 'Turmas & Horários', description: 'Gestão de turmas, vagas, turnos e presenças' },
    { module: 'courses', label: 'Cursos & Níveis', description: 'Catálogo formativo, módulos e taxas por curso' },
    { module: 'registrations', label: 'Inscrições & Matrículas', description: 'Admissões, renovações e transições de nível' },
    { module: 'payments', label: 'Financeiro & Recibos', description: 'Propinas, planos de pagamento e anulação de recibos' },
    { module: 'grades', label: 'Notas & Avaliações', description: 'Lançamento e consulta de pautas e aproveitamento' },
    { module: 'users', label: 'Utilizadores & Auditoria', description: 'Contas de acesso, credenciais e registos de segurança' },
    { module: 'settings', label: 'Definições do Sistema', description: 'Parâmetros institucionais, prazos, multas e segurança' },
  ];

  const rows: RolePermissionRow[] = [];
  let id = 1;

  for (const m of modules) {
    rows.push({
      id: id++,
      role: 'admin',
      module: m.module,
      label: m.label,
      description: m.description,
      can_view: true,
      can_create: true,
      can_edit: true,
      can_delete: true,
      can_export: true,
    });
    rows.push({
      id: id++,
      role: 'academic_admin',
      module: m.module,
      label: m.label,
      description: m.description,
      can_view: m.module !== 'settings',
      can_create: ['students', 'teachers', 'classes', 'registrations', 'payments', 'grades'].includes(m.module),
      can_edit: ['students', 'teachers', 'classes', 'registrations', 'payments', 'grades'].includes(m.module),
      can_delete: ['students', 'classes', 'registrations'].includes(m.module),
      can_export: m.module !== 'users' && m.module !== 'settings',
    });
    rows.push({
      id: id++,
      role: 'teacher',
      module: m.module,
      label: m.label,
      description: m.description,
      can_view: ['dashboard', 'students', 'classes', 'grades'].includes(m.module),
      can_create: m.module === 'grades',
      can_edit: m.module === 'grades',
      can_delete: false,
      can_export: m.module === 'grades',
    });
    rows.push({
      id: id++,
      role: 'student',
      module: m.module,
      label: m.label,
      description: m.description,
      can_view: ['dashboard', 'classes', 'courses', 'payments', 'grades'].includes(m.module),
      can_create: false,
      can_edit: false,
      can_delete: false,
      can_export: m.module === 'payments',
    });
  }

  return rows;
}

function createInitialSystemSettings(): Record<string, any> {
  const year = String(new Date().getFullYear());
  return {
    institutionName: 'Bright Minds Business School',
    institutionAddress: 'Av. Julius Nyerere, Maputo, Moçambique',
    institutionPhone: '+258 84 000 0000',
    institutionEmail: 'secretaria@brightminds.ac.mz',
    institutionWebsite: 'www.brightminds.ac.mz',
    institutionDescription: 'Formando mentes brilhantes para negócios de sucesso',
    academicYear: year,
    semesterStart: `${year}-02-01`,
    semesterEnd: `${year}-06-30`,
    classScheduleStart: '07:00',
    classScheduleEnd: '20:00',
    maxStudentsPerClass: 25,
    minStudentsPerClass: 5,
    lessonDuration: 90,
    defaultMonthlyFee: 3500,
    registrationFee: 1500,
    firstPenaltyPercentage: 10,
    secondPenaltyPercentage: 10,
    paymentDueDays: 10,
    advancePaymentDiscount: 5,
    penaltyEnabled: true,
    enableEmailNotifications: true,
    enableSMSNotifications: false,
    autoPaymentReminders: true,
    reminderDaysBefore: 5,
    overdueNotificationDays: 3,
    systemLanguage: 'pt-MZ',
    timezone: 'Africa/Maputo',
    dateFormat: 'DD/MM/YYYY',
    theme: 'light',
    enableAttendanceTracking: true,
    enableGradeSystem: true,
    enableReports: true,
    sessionTimeout: 60,
    passwordMinLength: 8,
    requirePasswordChange: false,
    passwordChangeInterval: 90,
    enableTwoFactor: false,
    autoBackupEnabled: true,
    backupFrequency: 'daily',
    backupRetention: 30,
    registrationFeeGlobalEnabled: false,
    registrationFeeIsento: false,
    inscriptionIsPaid: false,
    inscriptionFee: 0,
  };
}

function createInitialAccessLogs(): any[] {
  return [
    {
      id: 24,
      user_id: 1,
      user_type: 'admin',
      user_table: 'users',
      action: 'login',
      ip_address: '197.218.44.12',
      user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0',
      device: 'Desktop',
      browser: 'Chrome',
      status: 'success',
      details: 'Sessão administrativa iniciada (Maputo)',
      created_at: hoursAgoIso(0.3),
    },
    {
      id: 23,
      user_id: 2,
      user_type: 'academic_admin',
      user_table: 'users',
      action: 'login',
      ip_address: '197.218.44.18',
      user_agent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X) Safari/18.1',
      device: 'Desktop',
      browser: 'Safari',
      status: 'success',
      details: 'Acesso à secretaria académica',
      created_at: hoursAgoIso(1.2),
    },
    {
      id: 22,
      user_id: 10,
      user_type: 'admin',
      user_table: 'users',
      action: 'login',
      ip_address: '102.68.120.5',
      user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/131.0',
      device: 'Desktop',
      browser: 'Edge',
      status: 'success',
      details: 'Auditoria de registos e permissões',
      created_at: hoursAgoIso(2.4),
    },
    {
      id: 21,
      user_id: 3,
      user_type: 'teacher',
      user_table: 'users',
      action: 'login',
      ip_address: '41.220.18.90',
      user_agent: 'Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile',
      device: 'Mobile',
      browser: 'Chrome',
      status: 'success',
      details: 'Consulta de turmas e lançamento de notas',
      created_at: hoursAgoIso(3.5),
    },
    {
      id: 20,
      user_id: 4,
      user_type: 'student',
      user_table: 'users',
      action: 'login',
      ip_address: '41.220.22.41',
      user_agent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1) Safari/604.1',
      device: 'Mobile',
      browser: 'Safari',
      status: 'success',
      details: 'Portal do estudante — consulta de propinas',
      created_at: hoursAgoIso(4.8),
    },
    {
      id: 19,
      user_id: 9,
      user_type: 'student',
      user_table: 'users',
      action: 'login_failed',
      ip_address: '196.28.64.112',
      user_agent: 'Mozilla/5.0 (Linux; Android 13) Chrome/129.0 Mobile',
      device: 'Mobile',
      browser: 'Chrome',
      status: 'failed',
      details: 'Tentativa bloqueada — conta inativa (STD009)',
      created_at: hoursAgoIso(6.1),
    },
    {
      id: 18,
      user_id: 6,
      user_type: 'academic_admin',
      user_table: 'users',
      action: 'login',
      ip_address: '197.218.44.19',
      user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0',
      device: 'Desktop',
      browser: 'Chrome',
      status: 'success',
      details: 'Validação de matrículas pendentes',
      created_at: hoursAgoIso(8.2),
    },
    {
      id: 17,
      user_id: 6,
      user_type: 'academic_admin',
      user_table: 'users',
      action: 'logout',
      ip_address: '197.218.44.19',
      user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0',
      device: 'Desktop',
      browser: 'Chrome',
      status: 'success',
      details: 'Sessão encerrada manualmente',
      created_at: hoursAgoIso(9.5),
    },
    {
      id: 16,
      user_id: 7,
      user_type: 'teacher',
      user_table: 'users',
      action: 'login_failed',
      ip_address: '41.220.19.77',
      user_agent: 'Mozilla/5.0 (iPad; CPU OS 17_6) Safari/604.1',
      device: 'Tablet',
      browser: 'Safari',
      status: 'failed',
      details: 'Palavra-passe incorreta (Identificador: PROF007)',
      created_at: hoursAgoIso(18),
    },
    {
      id: 15,
      user_id: 7,
      user_type: 'teacher',
      user_table: 'users',
      action: 'login',
      ip_address: '41.220.19.77',
      user_agent: 'Mozilla/5.0 (iPad; CPU OS 17_6) Safari/604.1',
      device: 'Tablet',
      browser: 'Safari',
      status: 'success',
      details: 'Acesso docente autenticado',
      created_at: hoursAgoIso(18.1),
    },
    {
      id: 14,
      user_id: 8,
      user_type: 'student',
      user_table: 'users',
      action: 'login',
      ip_address: '102.68.121.88',
      user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Firefox/132.0',
      device: 'Desktop',
      browser: 'Firefox',
      status: 'success',
      details: 'Download de materiais da biblioteca digital',
      created_at: hoursAgoIso(24),
    },
    {
      id: 13,
      user_id: 1,
      user_type: 'admin',
      user_table: 'users',
      action: 'logout',
      ip_address: '197.218.44.12',
      user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0',
      device: 'Desktop',
      browser: 'Chrome',
      status: 'success',
      details: 'Fim de expediente administrativo',
      created_at: hoursAgoIso(27),
    },
    {
      id: 12,
      user_id: null,
      user_type: 'unknown',
      user_table: 'users',
      action: 'login_failed',
      ip_address: '185.220.101.4',
      user_agent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/128.0',
      device: 'Desktop',
      browser: 'Chrome',
      status: 'failed',
      details: 'Identificador desconhecido: root@brightminds.ac.mz',
      created_at: hoursAgoIso(31),
    },
    {
      id: 11,
      user_id: 2,
      user_type: 'academic_admin',
      user_table: 'users',
      action: 'login',
      ip_address: '197.218.44.18',
      user_agent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X) Safari/18.1',
      device: 'Desktop',
      browser: 'Safari',
      status: 'success',
      details: 'Emissão de recibos e planos mensais',
      created_at: hoursAgoIso(48),
    },
    {
      id: 10,
      user_id: 5,
      user_type: 'student',
      user_table: 'users',
      action: 'login',
      ip_address: '41.220.25.14',
      user_agent: 'Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile',
      device: 'Mobile',
      browser: 'Chrome',
      status: 'success',
      details: 'Consulta de notas e calendário de aulas',
      created_at: hoursAgoIso(52),
    },
    {
      id: 9,
      user_id: 3,
      user_type: 'teacher',
      user_table: 'users',
      action: 'logout',
      ip_address: '41.220.18.90',
      user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0',
      device: 'Desktop',
      browser: 'Chrome',
      status: 'success',
      details: 'Sessão docente terminada após pauta',
      created_at: hoursAgoIso(72),
    },
  ];
}

function createInitialStore(): Store {
  const adminHash = syncHash('8456@');
  const academicHash = syncHash('8456@');
  const teacherHash = syncHash('professor123');
  const studentHash = syncHash('aluno123');
  const ts = nowIso();

  return {
    seq: {
      users: 10,
      categories: 2,
      courses: 2,
      niveis: 3,
      turmas: 2,
      turma_estudantes: 3,
      grade_periods: 0,
      course_editions: 3,
      course_grade_periods: 3,
      registrations: 2,
      grades: 1,
      student_level_progress: 1,
      payment_types: 5,
      student_payment_plans: 3,
      student_payments: 1,
      payment_allocations: 1,
      receipts: 1,
      receipt_number_seq: 1,
      access_logs: 24,
      course_fees: 2,
    },
    users: [
      {
        id: 1,
        nome: 'Edmilson Constantino',
        email: 'admin@example.com',
        username: 'admin',
        senha_hash: adminHash,
        role: 'admin',
        status: 'active',
        avatar: null,
        must_change_password: false,
        reset_token_hash: null,
        reset_token_expires: null,
        last_login: hoursAgoIso(0.3),
        created_at: hoursAgoIso(720),
        updated_at: ts,
      },
      {
        id: 2,
        nome: 'Sofia Chissano',
        email: 'academic@isac.ac.mz',
        username: 'academico',
        senha_hash: academicHash,
        role: 'academic_admin',
        status: 'active',
        avatar: null,
        must_change_password: false,
        reset_token_hash: null,
        reset_token_expires: null,
        last_login: hoursAgoIso(1.2),
        created_at: hoursAgoIso(680),
        updated_at: ts,
      },
      {
        id: 3,
        nome: 'Prof. Carlos Mendes',
        email: 'professor@brightminds.local',
        username: 'professor',
        senha_hash: teacherHash,
        role: 'teacher',
        status: 'active',
        avatar: null,
        must_change_password: false,
        reset_token_hash: null,
        reset_token_expires: null,
        last_login: hoursAgoIso(3.5),
        created_at: hoursAgoIso(520),
        updated_at: ts,
      },
      {
        id: 4,
        nome: 'Ana Beatriz Silva',
        email: 'aluno@brightminds.local',
        username: 'aluno',
        senha_hash: studentHash,
        role: 'student',
        status: 'active',
        avatar: null,
        must_change_password: false,
        reset_token_hash: null,
        reset_token_expires: null,
        last_login: hoursAgoIso(4.8),
        created_at: hoursAgoIso(400),
        updated_at: ts,
      },
      {
        id: 5,
        nome: 'João Pedro Mucavel',
        email: 'joao.mucavel@brightminds.local',
        username: 'STD005',
        senha_hash: studentHash,
        role: 'student',
        status: 'active',
        avatar: null,
        must_change_password: false,
        reset_token_hash: null,
        reset_token_expires: null,
        last_login: hoursAgoIso(52),
        created_at: hoursAgoIso(350),
        updated_at: ts,
      },
      {
        id: 6,
        nome: 'Helena Massingue',
        email: 'helena.massingue@brightminds.ac.mz',
        username: 'ACADNHE0002',
        senha_hash: academicHash,
        role: 'academic_admin',
        status: 'active',
        avatar: null,
        must_change_password: false,
        reset_token_hash: null,
        reset_token_expires: null,
        last_login: hoursAgoIso(8.2),
        created_at: hoursAgoIso(300),
        updated_at: ts,
      },
      {
        id: 7,
        nome: 'Prof. Mateus Nhantumbo',
        email: 'mateus.nhantumbo@brightminds.local',
        username: 'PROF007',
        senha_hash: teacherHash,
        role: 'teacher',
        status: 'active',
        avatar: null,
        must_change_password: false,
        reset_token_hash: null,
        reset_token_expires: null,
        last_login: hoursAgoIso(18.1),
        created_at: hoursAgoIso(260),
        updated_at: ts,
      },
      {
        id: 8,
        nome: 'Mariana Chissano',
        email: 'mariana.chissano@brightminds.local',
        username: 'STD008',
        senha_hash: studentHash,
        role: 'student',
        status: 'active',
        avatar: null,
        must_change_password: false,
        reset_token_hash: null,
        reset_token_expires: null,
        last_login: hoursAgoIso(24),
        created_at: hoursAgoIso(210),
        updated_at: ts,
      },
      {
        id: 9,
        nome: 'Dércio Sitoe',
        email: 'dercio.sitoe@brightminds.local',
        username: 'STD009',
        senha_hash: studentHash,
        role: 'student',
        status: 'inactive',
        avatar: null,
        must_change_password: false,
        reset_token_hash: null,
        reset_token_expires: null,
        last_login: null,
        created_at: hoursAgoIso(180),
        updated_at: ts,
      },
      {
        id: 10,
        nome: 'Bruno Mondlane',
        email: 'auditor@brightminds.ac.mz',
        username: 'SPADNAU0003',
        senha_hash: adminHash,
        role: 'admin',
        status: 'active',
        avatar: null,
        must_change_password: false,
        reset_token_hash: null,
        reset_token_expires: null,
        last_login: hoursAgoIso(2.4),
        created_at: hoursAgoIso(120),
        updated_at: ts,
      },
    ],
    teachers: [
      {
        id: 3,
        nome: 'Prof. Carlos Mendes',
        email: 'professor@brightminds.local',
        telefone: '+258 84 123 4567',
        genero: 'M',
        especialidade: 'Inglês Geral & Business English',
        data_nascimento: '1988-05-12',
        endereco: 'Maputo, Av. Julius Nyerere',
        cursos: 'ING-01',
        turnos: 'manha,tarde',
        tipo_contrato: 'tempo_integral',
        data_inicio: '2024-02-01',
        contato_emergencia: '+258 82 999 0000',
        observacoes: 'Docente sénior de língua inglesa',
        status: 'ativo',
        created_at: ts,
        updated_at: ts,
      },
      {
        id: 7,
        nome: 'Prof. Mateus Nhantumbo',
        email: 'mateus.nhantumbo@brightminds.local',
        telefone: '+258 84 765 4321',
        genero: 'M',
        especialidade: 'Gestão Financeira & Liderança',
        data_nascimento: '1985-11-03',
        endereco: 'Maputo, Sommerschield',
        cursos: 'GES-01',
        turnos: 'tarde,noite',
        tipo_contrato: 'tempo_integral',
        data_inicio: '2024-03-10',
        contato_emergencia: '+258 82 555 1212',
        observacoes: 'Docente de gestão empresarial',
        status: 'ativo',
        created_at: ts,
        updated_at: ts,
      },
    ],
    students: [
      {
        id: 4,
        name: 'Ana Beatriz Silva',
        email: 'aluno@brightminds.local',
        phone: '+258 84 234 5678',
        birth_date: '2003-04-18',
        address: 'Maputo, Polana Cimento',
        bi_number: '110100123456B',
        gender: 'F',
        curso_id: 'ING-01',
        curso: 'Inglês Geral',
        username: 'aluno',
        enrollment_year: new Date().getFullYear(),
        emergency_contact_1: '+258 82 111 2222',
        emergency_contact_2: null,
        notes: null,
        status: 'ativo',
        created_at: ts,
        updated_at: ts,
      },
      {
        id: 5,
        name: 'João Pedro Mucavel',
        email: 'joao.mucavel@brightminds.local',
        phone: '+258 84 345 6789',
        birth_date: '2002-09-22',
        address: 'Matola, Cidade',
        bi_number: '110100654321A',
        gender: 'M',
        curso_id: 'GES-01',
        curso: 'Gestão Empresarial',
        username: 'STD005',
        enrollment_year: new Date().getFullYear(),
        emergency_contact_1: '+258 82 333 4444',
        emergency_contact_2: null,
        notes: null,
        status: 'ativo',
        created_at: ts,
        updated_at: ts,
      },
      {
        id: 8,
        name: 'Mariana Chissano',
        email: 'mariana.chissano@brightminds.local',
        phone: '+258 84 888 1122',
        birth_date: '2004-01-14',
        address: 'Maputo, Coop',
        bi_number: '110100998877C',
        gender: 'F',
        curso_id: 'ING-01',
        curso: 'Inglês Geral',
        username: 'STD008',
        enrollment_year: new Date().getFullYear(),
        emergency_contact_1: '+258 82 444 5555',
        emergency_contact_2: null,
        notes: null,
        status: 'ativo',
        created_at: ts,
        updated_at: ts,
      },
      {
        id: 9,
        name: 'Dércio Sitoe',
        email: 'dercio.sitoe@brightminds.local',
        phone: '+258 84 999 3344',
        birth_date: '2001-07-08',
        address: 'Matola, Liberdade',
        bi_number: '110100445566D',
        gender: 'M',
        curso_id: 'GES-01',
        curso: 'Gestão Empresarial',
        username: 'STD009',
        enrollment_year: new Date().getFullYear(),
        emergency_contact_1: '+258 82 666 7777',
        emergency_contact_2: null,
        notes: 'Matrícula suspensa (demo)',
        status: 'inativo',
        created_at: ts,
        updated_at: ts,
      },
    ],
    categories: [
      {
        id: 1,
        name: 'Línguas',
        description: 'Cursos de idiomas por níveis progressivos',
        has_levels: true,
        duration_months: 6,
        level_type: 'named',
        predefined_levels: ['Beginner', 'Intermediate', 'Upper Intermediate'],
        status: 'active',
        created_at: ts,
        updated_at: ts,
      },
      {
        id: 2,
        name: 'Negócios e Gestão',
        description: 'Formação executiva e técnica em gestão',
        has_levels: false,
        duration_months: 6,
        level_type: 'numbered',
        predefined_levels: [],
        status: 'active',
        created_at: ts,
        updated_at: ts,
      },
    ],
    courses: [
      {
        id: 1,
        nome: 'Inglês Geral',
        codigo: 'ING-01',
        tipo_curso: 'tecnico',
        duracao_valor: 6,
        regime: 'laboral',
        tem_niveis: true,
        usar_taxa_padrao: true,
        mensalidade: 3500,
        taxa_matricula: 1500,
        propina_fixa: true,
        permite_bolsa: false,
        categoria_id: 1,
        num_avaliacoes: 4,
        tem_avaliacao_final: true,
        status: 'ativo',
        observacoes: 'Programa completo de inglês comunicativo',
        created_at: ts,
        updated_at: ts,
      },
      {
        id: 2,
        nome: 'Gestão Empresarial',
        codigo: 'GES-01',
        tipo_curso: 'tecnico',
        duracao_valor: 6,
        regime: 'laboral',
        tem_niveis: false,
        usar_taxa_padrao: true,
        mensalidade: 4200,
        taxa_matricula: 2000,
        propina_fixa: true,
        permite_bolsa: true,
        categoria_id: 2,
        num_avaliacoes: 2,
        tem_avaliacao_final: true,
        status: 'ativo',
        observacoes: 'Gestão financeira, marketing e liderança',
        created_at: ts,
        updated_at: ts,
      },
    ],
    niveis: [
      {
        id: 1,
        curso_id: 1,
        nivel: 1,
        nome: 'Nível 1 - Beginner',
        descricao: 'Fundamentos de comunicação em inglês',
        duracao_meses: 6,
        ordem: 1,
        prerequisito_nivel_id: null,
        modulos: ['Grammar Basics', 'Daily Conversation', 'Listening I'],
        status: 'ativo',
        created_at: ts,
        updated_at: ts,
      },
      {
        id: 2,
        curso_id: 1,
        nivel: 2,
        nome: 'Nível 2 - Intermediate',
        descricao: 'Fluência e compreensão intermédia',
        duracao_meses: 6,
        ordem: 2,
        prerequisito_nivel_id: 1,
        modulos: ['Intermediate Grammar', 'Business Vocabulary', 'Speaking II'],
        status: 'ativo',
        created_at: ts,
        updated_at: ts,
      },
      {
        id: 3,
        curso_id: 1,
        nivel: 3,
        nome: 'Nível 3 - Upper Intermediate',
        descricao: 'Comunicação avançada e profissional',
        duracao_meses: 6,
        ordem: 3,
        prerequisito_nivel_id: 2,
        modulos: ['Presentations', 'Academic Writing', 'Debates'],
        status: 'ativo',
        created_at: ts,
        updated_at: ts,
      },
    ],
    turmas: [
      {
        id: 1,
        codigo: 'TUR-ING-M1',
        nome: 'Inglês Nível 1 - Manhã',
        curso_id: 'ING-01',
        edition_id: 1,
        nivel_id: 1,
        professor_id: 3,
        semestre: '1º Semestre',
        ano_letivo: new Date().getFullYear(),
        duracao_meses: 6,
        capacidade_maxima: 25,
        sala: 'Sala 101',
        dias_semana: 'Seg, Qua, Sex',
        turno: 'manha',
        horario_inicio: '08:00:00',
        horario_fim: '10:00:00',
        data_inicio: `${new Date().getFullYear()}-02-01`,
        data_fim: `${new Date().getFullYear()}-07-31`,
        carga_horaria: 120,
        creditos: 12,
        observacoes: null,
        status: 'ativo',
        created_at: ts,
        updated_at: ts,
      },
      {
        id: 2,
        codigo: 'TUR-ING-T1',
        nome: 'Inglês Nível 2 - Tarde',
        curso_id: 'ING-01',
        edition_id: 2,
        nivel_id: 2,
        professor_id: 3,
        semestre: '1º Semestre',
        ano_letivo: new Date().getFullYear(),
        duracao_meses: 6,
        capacidade_maxima: 25,
        sala: 'Sala 102',
        dias_semana: 'Ter, Qui',
        turno: 'tarde',
        horario_inicio: '14:00:00',
        horario_fim: '16:00:00',
        data_inicio: `${new Date().getFullYear()}-02-01`,
        data_fim: `${new Date().getFullYear()}-07-31`,
        carga_horaria: 120,
        creditos: 12,
        observacoes: null,
        status: 'ativo',
        created_at: ts,
        updated_at: ts,
      },
    ],
    turma_estudantes: [
      {
        id: 1,
        turma_id: 1,
        student_id: 4,
        status: 'ativo',
        enrolled_at: ts,
      },
    ],
    grade_periods: [],
    course_editions: [
      {
        id: 1,
        course_id: 'ING-01',
        name: `Edição Março/${new Date().getFullYear()}`,
        duration_label: '6 meses',
        status: 'active',
        observations: 'Ciclo regular de Inglês Geral',
        created_at: ts,
        updated_at: ts,
      },
      {
        id: 2,
        course_id: 'ING-01',
        name: 'Intensivo 2 Meses',
        duration_label: '2 meses',
        status: 'active',
        observations: 'Modalidade intensiva de curta duração',
        created_at: ts,
        updated_at: ts,
      },
      {
        id: 3,
        course_id: 'GES-01',
        name: `Ciclo ${new Date().getFullYear()}-A`,
        duration_label: '6 meses',
        status: 'active',
        observations: 'Edição principal de Gestão Empresarial',
        created_at: ts,
        updated_at: ts,
      },
    ],
    course_grade_periods: [
      {
        id: 1,
        course_id: 'ING-01',
        edition_id: 1,
        period_number: 1,
        start_date: `${new Date().getFullYear()}-01-01`,
        end_date: `${new Date().getFullYear()}-12-31`,
        is_locked: 0,
        updated_at: ts,
      },
      {
        id: 2,
        course_id: 'ING-01',
        edition_id: 1,
        period_number: 2,
        start_date: `${new Date().getFullYear()}-01-01`,
        end_date: `${new Date().getFullYear()}-02-15`,
        is_locked: 0,
        updated_at: ts,
      },
      {
        id: 3,
        course_id: 'ING-01',
        edition_id: null,
        period_number: 1,
        start_date: `${new Date().getFullYear()}-01-01`,
        end_date: `${new Date().getFullYear()}-12-31`,
        is_locked: 0,
        updated_at: ts,
      },
    ],
    registrations: [
      {
        id: 1,
        student_id: 4,
        course_id: 'ING-01',
        class_id: 1,
        period: `${new Date().getFullYear()}/1`,
        enrollment_date: `${new Date().getFullYear()}-02-01`,
        status: 'active',
        payment_status: 'partial',
        enrollment_fee: 1500,
        monthly_fee: 3500,
        username: 'aluno',
        enrollment_number: `ING-01${new Date().getFullYear()}01`,
        observations: 'Matrícula inicial',
        created_at: ts,
        updated_at: ts,
      },
    ],
    grades: [
      {
        id: 1,
        class_id: 1,
        student_id: 4,
        period_number: 1,
        grade_participation: 8.5,
        grade_homework: 8.0,
        grade_tests: 8.5,
        grade_projects: 9.0,
        grade_listening: 8.0,
        grade_speaking: 8.5,
        grade_reading: 8.5,
        grade_writing: 8.0,
        grade_grammar: 8.0,
        grade_vocabulary: 8.5,
        grade_pronunciation: 8.5,
        components_grade: 8.5,
        skills_grade: 8.3,
        final_grade: 8.4,
        attendance: 95,
        status: 'passed',
        notes: 'Excelente desempenho',
        strengths: 'Participação ativa e boa fluência',
        improvements: 'Continuar prática escrita',
        recommendations: 'Avançar para leituras extras',
        submitted_by: 3,
        created_at: ts,
        updated_at: ts,
      },
    ],
    student_level_progress: [
      {
        id: 1,
        student_id: 4,
        level_id: 1,
        class_id: 1,
        attempt: 1,
        status: 'in_progress',
        final_grade: 8.4,
        start_date: `${new Date().getFullYear()}-02-01`,
        end_date: null,
        created_at: ts,
        updated_at: ts,
      },
    ],
    payment_types: [
      { id: 1, name: 'Numerário', description: 'Pagamento em dinheiro', is_active: 1 },
      { id: 2, name: 'M-Pesa', description: 'Pagamento móvel M-Pesa', is_active: 1 },
      { id: 3, name: 'Transferência', description: 'Transferência bancária', is_active: 1 },
      { id: 4, name: 'Cartão', description: 'Pagamento com cartão', is_active: 1 },
      { id: 5, name: 'Outro', description: 'Outro método', is_active: 1 },
    ],
    student_payment_plans: [
      {
        id: 1,
        student_id: 4,
        curso_id: 'ING-01',
        registration_id: 1,
        month_reference: `${new Date().getFullYear()}-02`,
        due_date: `${new Date().getFullYear()}-02-10`,
        amount_due: 3500,
        discount_amount: 0,
        status: 'paid',
        payment_id: 1,
        observacoes: null,
        created_at: ts,
        updated_at: ts,
      },
      {
        id: 2,
        student_id: 4,
        curso_id: 'ING-01',
        registration_id: 1,
        month_reference: `${new Date().getFullYear()}-03`,
        due_date: `${new Date().getFullYear()}-03-10`,
        amount_due: 3500,
        discount_amount: 0,
        status: 'pending',
        payment_id: null,
        observacoes: null,
        created_at: ts,
        updated_at: ts,
      },
      {
        id: 3,
        student_id: 4,
        curso_id: 'ING-01',
        registration_id: 1,
        month_reference: `${new Date().getFullYear()}-04`,
        due_date: `${new Date().getFullYear()}-04-10`,
        amount_due: 3500,
        discount_amount: 0,
        status: 'pending',
        payment_id: null,
        observacoes: null,
        created_at: ts,
        updated_at: ts,
      },
    ],
    student_payments: [
      {
        id: 1,
        student_id: 4,
        curso_id: 'ING-01',
        month_reference: `${new Date().getFullYear()}-02`,
        amount_paid: 3500,
        payment_type_id: 2,
        status: 'paid',
        paid_date: `${new Date().getFullYear()}-02-08`,
        receipt_number: `REC-${new Date().getFullYear()}-0001`,
        observacoes: 'Mensalidade de Fevereiro',
        created_at: ts,
        updated_at: ts,
      },
    ],
    payment_allocations: [
      {
        id: 1,
        payment_id: 1,
        plan_id: 1,
        month_reference: `${new Date().getFullYear()}-02`,
        amount_allocated: 3500,
      },
    ],
    receipts: [
      {
        id: 1,
        receipt_number: `REC-${new Date().getFullYear()}-0001`,
        type: 'monthly_fee',
        student_id: 4,
        registration_id: 1,
        amount: 3500,
        payment_method: 'mobile',
        payment_reference: 'MPESA-001',
        description: 'Pagamento de mensalidade',
        created_at: ts,
        created_by: 1,
        voided_at: null,
        voided_by: null,
        void_reason: null,
      },
    ],
    access_logs: createInitialAccessLogs(),
    course_fees: [
      {
        id: 1,
        curso_id: 'ING-01',
        matricula_valor: 1500,
        mensalidade_valor: 3500,
        meses_total: 6,
        ativo: true,
        created_at: ts,
        updated_at: ts,
      },
      {
        id: 2,
        curso_id: 'GES-01',
        matricula_valor: 2000,
        mensalidade_valor: 4200,
        meses_total: 6,
        ativo: true,
        created_at: ts,
        updated_at: ts,
      },
    ],
    role_permissions: createInitialRolePermissions(),
    system_settings: createInitialSystemSettings(),
    demo_meta: {
      initialized_at: ts,
      last_reset_at: null,
      reset_count: 0,
    },
  };
}

let store: Store = createInitialStore();

export function getDemoRolePermissions(role?: string) {
  return role
    ? store.role_permissions.filter((p) => p.role === role)
    : [...store.role_permissions];
}

export function updateDemoRolePermission(
  role: string,
  module: string,
  patch: Partial<Pick<RolePermissionRow, 'can_view' | 'can_create' | 'can_edit' | 'can_delete' | 'can_export'>>
) {
  const row = store.role_permissions.find((p) => p.role === role && p.module === module);
  if (!row) return null;
  Object.assign(row, patch);
  return row;
}

export function getDemoSystemSettings() {
  return { ...store.system_settings };
}

export function updateDemoSystemSettings(patch: Record<string, any>) {
  store.system_settings = { ...store.system_settings, ...patch };
  return { ...store.system_settings };
}

export function getDemoAccessSummary() {
  return {
    mode: 'demo-in-memory',
    counts: {
      users: store.users.length,
      active_users: store.users.filter((u) => u.status === 'active').length,
      access_logs: store.access_logs.length,
      students: store.students.length,
      teachers: store.teachers.length,
      classes: store.turmas.length,
      courses: store.courses.length,
      registrations: store.registrations.length,
      receipts: store.receipts.length,
      permissions: store.role_permissions.length,
    },
    meta: { ...store.demo_meta },
  };
}

export function resetDemoDatabase(scope: 'all' | 'access_logs' | 'permissions' | 'settings' = 'all') {
  const ts = nowIso();
  if (scope === 'access_logs') {
    store.access_logs = createInitialAccessLogs();
    store.seq.access_logs = 24;
  } else if (scope === 'permissions') {
    store.role_permissions = createInitialRolePermissions();
  } else if (scope === 'settings') {
    store.system_settings = createInitialSystemSettings();
  } else {
    const prevCount = store.demo_meta.reset_count;
    store = createInitialStore();
    store.demo_meta.reset_count = prevCount;
  }
  store.demo_meta.last_reset_at = ts;
  store.demo_meta.reset_count += 1;
  return getDemoAccessSummary();
}

function nextId(table: string): number {
  store.seq[table] = (store.seq[table] || 0) + 1;
  return store.seq[table];
}

function norm(sql: string): string {
  return sql.replace(/\s+/g, ' ').trim();
}

function pgError(code: string, detail = ''): Error & { code: string; detail: string } {
  const err = new Error(detail || code) as Error & { code: string; detail: string };
  err.code = code;
  err.detail = detail;
  return err;
}

function enrichStudent(s: any) {
  const u = store.users.find((x) => x.id === s.id);
  const c = store.courses.find((x) => x.codigo === s.curso_id);
  const hasReg = store.registrations.some((r) => r.student_id === s.id && r.status !== 'cancelled');
  return {
    ...s,
    username: s.username || u?.username || null,
    login_email: u?.email || null,
    user_status: u?.status || 'active',
    curso_nome: c?.nome || null,
    has_registration: hasReg ? 1 : 0,
  };
}

function enrichTeacher(t: any) {
  const u = store.users.find((x) => x.id === t.id);
  return {
    ...t,
    username: u?.username || t.username || null,
    user_status: u?.status || 'active',
  };
}

function enrichClass(t: any) {
  const p = store.teachers.find((x) => x.id === t.professor_id);
  const c = store.courses.find((x) => x.codigo === t.curso_id);
  const n = store.niveis.find((x) => x.id === t.nivel_id);
  const vagas_ocupadas = store.turma_estudantes.filter(
    (te) => te.turma_id === t.id && te.status === 'ativo'
  ).length;
  return {
    ...t,
    professor_nome: p?.nome || null,
    curso_nome: c?.nome || null,
    curso_codigo: c?.codigo || null,
    nivel_nome: n?.nome || null,
    nivel: n?.nivel ?? null,
    vagas_ocupadas,
  };
}

function enrichRegistration(r: any) {
  const s = store.students.find((x) => x.id === r.student_id);
  const c = store.courses.find((x) => x.codigo === r.course_id);
  const t = store.turmas.find((x) => x.id === r.class_id);
  return {
    ...r,
    student_name: s?.name || '',
    student_email: s?.email || null,
    student_username: s?.username || null,
    course_name: c?.nome || null,
    course_code: c?.codigo || null,
    class_name: t?.nome || null,
  };
}

function enrichPlan(p: any) {
  const s = store.students.find((x) => x.id === p.student_id);
  const c = store.courses.find((x) => x.codigo === p.curso_id);
  const total_paid = store.payment_allocations
    .filter((a) => {
      if (a.plan_id !== p.id) return false;
      const sp = store.student_payments.find((x) => x.id === a.payment_id);
      return sp && sp.status !== 'reversed';
    })
    .reduce((sum, a) => sum + Number(a.amount_allocated || 0), 0);
  return {
    ...p,
    student_name: s?.name || '',
    course_name: c?.nome || null,
    total_paid,
  };
}

function enrichProgress(p: any) {
  const s = store.students.find((x) => x.id === p.student_id);
  const n = store.niveis.find((x) => x.id === p.level_id);
  const c = n ? store.courses.find((x) => x.id === n.curso_id) : null;
  const t = store.turmas.find((x) => x.id === p.class_id);
  const nextN = n
    ? store.niveis
        .filter((n2) => n2.curso_id === n.curso_id && n2.ordem > n.ordem)
        .sort((a, b) => a.ordem - b.ordem)[0]
    : null;
  const pending = store.registrations
    .filter((r) => r.student_id === p.student_id && r.status === 'pending')
    .sort((a, b) => b.id - a.id)[0];

  return {
    ...p,
    student_name: s?.name || '',
    student_email: s?.email || null,
    student_username: s?.username || null,
    level_name: n?.nome || null,
    level_number: n?.nivel ?? null,
    level_order: n?.ordem ?? null,
    course_id: n?.curso_id ?? null,
    course_name: c?.nome || null,
    course_code: c?.codigo || null,
    class_name: t?.nome || null,
    next_level_id: nextN?.id ?? null,
    next_level_name: nextN?.nome ?? null,
    next_level_number: nextN?.nivel ?? null,
    pending_registration_id: pending?.id ?? null,
    pending_enrollment_number: pending?.enrollment_number ?? null,
    pending_period: pending?.period ?? null,
  };
}

// Parse SET col = $1, col2 = $2 ... from UPDATE query
function parseSetAssignments(sql: string, params: any[]): Record<string, any> {
  const m = sql.match(/SET\s+(.+?)\s+(?:WHERE|RETURNING|$)/i);
  if (!m) return {};
  const updates: Record<string, any> = {};
  const parts = m[1].split(',').map((s) => s.trim());
  for (const part of parts) {
    const eq = part.match(/^([a-zA-Z0-9_]+)\s*=\s*(.+)$/);
    if (!eq) continue;
    const col = eq[1];
    const rhs = eq[2].trim();
    if (/^now\(\)$/i.test(rhs)) {
      updates[col] = nowIso();
    } else if (/^CURRENT_DATE$/i.test(rhs)) {
      updates[col] = todayIso();
    } else if (/^NULL$/i.test(rhs)) {
      updates[col] = null;
    } else if (/^TRUE$/i.test(rhs)) {
      updates[col] = true;
    } else if (/^FALSE$/i.test(rhs)) {
      updates[col] = false;
    } else if (/^'([^']*)'$/.test(rhs)) {
      updates[col] = rhs.slice(1, -1);
    } else {
      const pm = rhs.match(/^\$(\d+)/);
      if (pm) {
        const val = params[Number(pm[1]) - 1];
        updates[col] = val === 'now()' ? nowIso() : val;
      }
    }
  }
  return updates;
}

export async function mockExecute(
  text: string,
  params: any[] = []
): Promise<{ rows: any[]; rowCount: number }> {
  const sql = norm(text);

  // Healthcheck
  if (/^SELECT 1$/i.test(sql)) {
    return { rows: [{ '?column?': 1 }], rowCount: 1 };
  }

  // Sequence nextval
  if (sql.includes("nextval('receipt_number_seq')")) {
    const n = nextId('receipt_number_seq');
    return { rows: [{ n }], rowCount: 1 };
  }

  // ─── ACCESS LOGS ──────────────────────────────────────────────────────────
  if (sql.startsWith('INSERT INTO access_logs')) {
    const id = nextId('access_logs');
    const row = {
      id,
      user_id: params[0],
      user_type: params[1],
      user_table: params[2],
      action: params[3],
      ip_address: params[4],
      user_agent: params[5],
      device: params[6],
      browser: params[7],
      status: params[8],
      details: params[9],
      created_at: nowIso(),
    };
    store.access_logs.unshift(row);
    return { rows: [row], rowCount: 1 };
  }

  if (sql.includes('FROM access_logs')) {
    let rows = store.access_logs.map((r) => {
      const u = store.users.find((usr) => usr.id === r.user_id);
      return {
        ...r,
        user_name: u?.nome || (r.user_id ? `Utilizador #${r.user_id}` : 'Anónimo'),
        username: u?.username || null,
      };
    });

    if (sql.includes('user_id = $')) {
      const idx = Number(sql.match(/user_id = \$(\d+)/)?.[1]) - 1;
      rows = rows.filter((r) => r.user_id === Number(params[idx]));
    }
    if (sql.includes('user_type = $')) {
      const idx = Number(sql.match(/user_type = \$(\d+)/)?.[1]) - 1;
      rows = rows.filter((r) => r.user_type === params[idx]);
    }
    if (sql.includes('action = $')) {
      const idx = Number(sql.match(/action = \$(\d+)/)?.[1]) - 1;
      rows = rows.filter((r) => r.action === params[idx]);
    }
    if (sql.includes('status = $')) {
      const idx = Number(sql.match(/status = \$(\d+)/)?.[1]) - 1;
      rows = rows.filter((r) => r.status === params[idx]);
    }
    if (sql.includes('ILIKE')) {
      const idx = Number(sql.match(/ILIKE \$(\d+)/)?.[1]) - 1;
      const needle = String(params[idx] || '').replace(/%/g, '').toLowerCase();
      rows = rows.filter((r) =>
        [r.ip_address, r.device, r.browser, r.details, r.user_name, r.username, r.action]
          .some((v) => v && String(v).toLowerCase().includes(needle))
      );
    }

    if (sql.includes('total_access')) {
      const successful = rows.filter((r) => r.status === 'success').length;
      const failed = rows.filter((r) => r.status === 'failed').length;
      const unique_ips = new Set(rows.map((r) => r.ip_address).filter(Boolean)).size;
      return {
        rows: [{ total_access: rows.length, successful, failed, unique_ips }],
        rowCount: 1,
      };
    }
    if (sql.includes('AS total FROM access_logs')) {
      return { rows: [{ total: rows.length }], rowCount: 1 };
    }

    rows.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    const limitMatch = sql.match(/LIMIT\s+(\d+)/i);
    const offsetMatch = sql.match(/OFFSET\s+(\d+)/i);
    if (limitMatch) {
      const offset = offsetMatch ? Number(offsetMatch[1]) : 0;
      const limit = Number(limitMatch[1]);
      rows = rows.slice(offset, offset + limit);
    }

    return { rows, rowCount: rows.length };
  }

  // ─── USERS ────────────────────────────────────────────────────────────────
  if (sql.includes('FROM users') && sql.startsWith('SELECT')) {
    if (sql.includes('lower(username) = lower($1) OR lower(email) = lower($1)')) {
      const needle = String(params[0] || '').toLowerCase();
      const found = store.users.filter(
        (u) =>
          (u.username && u.username.toLowerCase() === needle) ||
          (u.email && u.email.toLowerCase() === needle)
      );
      return { rows: found.slice(0, 1), rowCount: found.length ? 1 : 0 };
    }
    if (sql.includes('lower(email) = $1')) {
      const needle = String(params[0] || '').toLowerCase();
      const found = store.users.filter((u) => u.email && u.email.toLowerCase() === needle);
      return { rows: found, rowCount: found.length };
    }
    if (sql.includes('reset_token_hash = $1')) {
      const found = store.users.filter((u) => u.reset_token_hash === params[0]);
      return { rows: found, rowCount: found.length };
    }
    if (sql.includes('WHERE id = $1') || sql.includes('WHERE u.id = $1')) {
      const found = store.users.filter((u) => u.id === Number(params[0]));
      return { rows: found, rowCount: found.length };
    }
    return { rows: [...store.users], rowCount: store.users.length };
  }

  if (sql.startsWith('INSERT INTO users')) {
    const [nome, email, username, senha_hash] = params;
    const roleMatch = sql.match(/'(student|teacher|admin|academic_admin)'/);
    const role = roleMatch ? roleMatch[1] : params[4];
    const status = sql.includes("'active'") ? 'active' : params[6] || 'active';
    const avatar = sql.includes('$6') && !roleMatch ? params[5] : null;
    const mustChange = sql.includes('TRUE');

    if (email && store.users.some((u) => u.email && u.email.toLowerCase() === String(email).toLowerCase())) {
      throw pgError('23505', 'email already exists');
    }
    if (store.users.some((u) => u.username && u.username.toLowerCase() === String(username).toLowerCase())) {
      throw pgError('23505', 'username already exists');
    }

    const id = nextId('users');
    const row = {
      id,
      nome,
      email: email ?? null,
      username,
      senha_hash,
      role,
      status,
      avatar,
      must_change_password: mustChange,
      reset_token_hash: null,
      reset_token_expires: null,
      last_login: null,
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    store.users.push(row);
    return { rows: [row], rowCount: 1 };
  }

  if (sql.startsWith('UPDATE users')) {
    const id = Number(params[params.length - 1]);
    const user = store.users.find((u) => u.id === id);
    if (!user) return { rows: [], rowCount: 0 };

    if (sql.includes('reset_token_hash = $1')) {
      user.reset_token_hash = params[0];
      user.reset_token_expires = new Date(Date.now() + 3600_000).toISOString();
    } else if (sql.includes('last_login = now()')) {
      user.last_login = nowIso();
      user.updated_at = nowIso();
    } else if (sql.includes('WHERE id = $2') && sql.includes('username = $1')) {
      user.username = params[0];
      user.updated_at = nowIso();
    } else {
      const updates = parseSetAssignments(sql, params);
      Object.assign(user, updates, { updated_at: nowIso() });
    }
    return { rows: [user], rowCount: 1 };
  }

  if (sql.startsWith('DELETE FROM users')) {
    const idx = store.users.findIndex((u) => u.id === Number(params[0]));
    if (idx === -1) return { rows: [], rowCount: 0 };
    const [removed] = store.users.splice(idx, 1);
    return { rows: [{ id: removed.id }], rowCount: 1 };
  }

  // ─── STUDENTS ─────────────────────────────────────────────────────────────
  if (sql.includes('FROM students s') && sql.startsWith('SELECT')) {
    let rows = store.students.map(enrichStudent);
    if (sql.includes('WHERE s.id = $1')) {
      rows = rows.filter((s) => s.id === Number(params[0]));
    } else {
      if (sql.includes('s.status = $')) {
        const idx = Number(sql.match(/s\.status = \$(\d+)/)?.[1]) - 1;
        rows = rows.filter((s) => s.status === params[idx]);
      }
      if (sql.includes('s.curso_id = $')) {
        const idx = Number(sql.match(/s\.curso_id = \$(\d+)/)?.[1]) - 1;
        rows = rows.filter((s) => s.curso_id === params[idx]);
      }
      if (sql.includes('ILIKE')) {
        const idx = Number(sql.match(/ILIKE \$(\d+)/)?.[1]) - 1;
        const q = String(params[idx] || '').replace(/%/g, '').toLowerCase();
        rows = rows.filter((s) =>
          [s.name, s.email, s.bi_number, s.username].some(
            (v) => v && String(v).toLowerCase().includes(q)
          )
        );
      }
      if (sql.includes('te.turma_id = $')) {
        const idx = Number(sql.match(/te\.turma_id = \$(\d+)/)?.[1]) - 1;
        const tid = Number(params[idx]);
        if (sql.includes('NOT EXISTS')) {
          rows = rows.filter(
            (s) => !store.turma_estudantes.some((te) => te.turma_id === tid && te.student_id === s.id)
          );
        } else {
          rows = rows.filter((s) =>
            store.turma_estudantes.some((te) => te.turma_id === tid && te.student_id === s.id)
          );
        }
      }
      if (sql.includes('NOT EXISTS (SELECT 1 FROM turma_estudantes te WHERE te.student_id = s.id)')) {
        rows = rows.filter((s) => !store.turma_estudantes.some((te) => te.student_id === s.id));
      }
    }
    return { rows, rowCount: rows.length };
  }

  if (sql.includes('FROM students WHERE id = $1')) {
    const found = store.students.filter((s) => s.id === Number(params[0]));
    return { rows: found, rowCount: found.length };
  }

  if (sql.startsWith('INSERT INTO students')) {
    const [
      id, name, email, phone, birth_date, address, bi_number, gender, curso_id, curso,
      username, enrollment_year, emergency_contact_1, emergency_contact_2, notes, status,
    ] = params;
    const row = {
      id: Number(id),
      name,
      email,
      phone,
      birth_date,
      address,
      bi_number,
      gender,
      curso_id,
      curso,
      username,
      enrollment_year,
      emergency_contact_1,
      emergency_contact_2,
      notes,
      status: status || 'ativo',
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    store.students.push(row);
    return { rows: [row], rowCount: 1 };
  }

  if (sql.startsWith('UPDATE students')) {
    if (sql.includes('WHERE id = $2') && sql.includes('username = $1')) {
      const s = store.students.find((x) => x.id === Number(params[1]));
      if (s) { s.username = params[0]; s.updated_at = nowIso(); }
      return { rows: s ? [s] : [], rowCount: s ? 1 : 0 };
    }
    if (sql.includes('WHERE id = $2') && sql.includes('curso_id = $1')) {
      const s = store.students.find((x) => x.id === Number(params[1]));
      if (s) { s.curso_id = params[0]; s.updated_at = nowIso(); }
      return { rows: s ? [s] : [], rowCount: s ? 1 : 0 };
    }
    if (sql.includes("SET status = 'inativo'")) {
      const s = store.students.find((x) => x.id === Number(params[0]));
      if (!s) return { rows: [], rowCount: 0 };
      s.status = 'inativo';
      s.updated_at = nowIso();
      return { rows: [{ id: s.id }], rowCount: 1 };
    }
    // Generic update with params = [..., id, 'now()']
    const id = Number(params[params.length - 2]);
    const s = store.students.find((x) => x.id === id);
    if (!s) return { rows: [], rowCount: 0 };
    const updates = parseSetAssignments(sql, params);
    Object.assign(s, updates, { updated_at: nowIso() });
    return { rows: [s], rowCount: 1 };
  }

  // ─── TEACHERS ─────────────────────────────────────────────────────────────
  if (sql.includes('FROM teachers t') && sql.startsWith('SELECT')) {
    let rows = store.teachers.map(enrichTeacher);
    if (sql.includes('WHERE t.id = $1')) {
      rows = rows.filter((t) => t.id === Number(params[0]));
    }
    return { rows, rowCount: rows.length };
  }

  if (sql.startsWith('INSERT INTO teachers')) {
    const [
      id, nome, email, telefone, genero, especialidade, data_nascimento, endereco,
      cursos, turnos, tipo_contrato, data_inicio, contato_emergencia, observacoes, status,
    ] = params;
    const row = {
      id: Number(id),
      nome,
      email,
      telefone,
      genero,
      especialidade,
      data_nascimento,
      endereco,
      cursos,
      turnos,
      tipo_contrato,
      data_inicio,
      contato_emergencia,
      observacoes,
      status: status || 'ativo',
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    store.teachers.push(row);
    return { rows: [row], rowCount: 1 };
  }

  if (sql.startsWith('UPDATE teachers')) {
    if (sql.includes("SET status = 'inativo'")) {
      const t = store.teachers.find((x) => x.id === Number(params[0]));
      if (!t) return { rows: [], rowCount: 0 };
      t.status = 'inativo';
      t.updated_at = nowIso();
      return { rows: [{ id: t.id }], rowCount: 1 };
    }
    const id = Number(params[params.length - 1]);
    const t = store.teachers.find((x) => x.id === id);
    if (!t) return { rows: [], rowCount: 0 };
    const updates = parseSetAssignments(sql, params);
    Object.assign(t, updates, { updated_at: nowIso() });
    return { rows: [t], rowCount: 1 };
  }

  // ─── CATEGORIES ───────────────────────────────────────────────────────────
  if (sql.includes('FROM categories') && sql.startsWith('SELECT')) {
    let rows = [...store.categories];
    if (sql.includes('WHERE id = $1')) rows = rows.filter((c) => c.id === Number(params[0]));
    return { rows, rowCount: rows.length };
  }

  if (sql.startsWith('INSERT INTO categories')) {
    const id = nextId('categories');
    let predefined = params[5];
    if (typeof predefined === 'string') {
      try { predefined = JSON.parse(predefined); } catch { predefined = []; }
    }
    const row = {
      id,
      name: params[0],
      description: params[1],
      has_levels: !!params[2],
      duration_months: params[3],
      level_type: params[4],
      predefined_levels: predefined,
      status: params[6] || 'active',
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    store.categories.push(row);
    return { rows: [row], rowCount: 1 };
  }

  if (sql.startsWith('UPDATE categories')) {
    const id = Number(params[params.length - 1]);
    const cat = store.categories.find((c) => c.id === id);
    if (!cat) return { rows: [], rowCount: 0 };
    const updates = parseSetAssignments(sql, params);
    if (typeof updates.predefined_levels === 'string') {
      try { updates.predefined_levels = JSON.parse(updates.predefined_levels); } catch { /* noop */ }
    }
    Object.assign(cat, updates, { updated_at: nowIso() });
    return { rows: [cat], rowCount: 1 };
  }

  if (sql.startsWith('DELETE FROM categories')) {
    const idx = store.categories.findIndex((c) => c.id === Number(params[0]));
    if (idx === -1) return { rows: [], rowCount: 0 };
    const [removed] = store.categories.splice(idx, 1);
    return { rows: [{ id: removed.id }], rowCount: 1 };
  }

  // ─── COURSES ──────────────────────────────────────────────────────────────
  if (sql.includes('FROM courses') && sql.startsWith('SELECT') && !sql.includes('course_fees')) {
    if (sql.includes('WHERE codigo = $1')) {
      const found = store.courses.filter((c) => c.codigo === params[0]);
      return { rows: found, rowCount: found.length };
    }
    if (sql.includes('WHERE id = $1')) {
      const found = store.courses.filter((c) => c.id === Number(params[0]));
      return { rows: found, rowCount: found.length };
    }
    let rows = store.courses.map((c) => ({
      ...c,
      categoria_nome: store.categories.find((cat) => cat.id === c.categoria_id)?.name || null,
    }));
    if (sql.includes('WHERE c.id = $1')) {
      rows = rows.filter((c) => c.id === Number(params[0]));
    }
    return { rows, rowCount: rows.length };
  }

  if (sql.startsWith('INSERT INTO courses')) {
    if (store.courses.some((c) => c.codigo === params[1])) {
      throw pgError('23505', 'codigo already exists');
    }
    const id = nextId('courses');
    const row = {
      id,
      nome: params[0],
      codigo: params[1],
      tipo_curso: params[2],
      duracao_valor: params[3],
      regime: params[4],
      tem_niveis: params[5],
      usar_taxa_padrao: params[6],
      mensalidade: params[7],
      taxa_matricula: params[8],
      propina_fixa: params[9],
      permite_bolsa: params[10],
      categoria_id: params[11],
      num_avaliacoes: Number(params[12] ?? 4),
      tem_avaliacao_final: params[13] !== false,
      status: params[14],
      observacoes: params[15],
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    store.courses.push(row);
    return { rows: [row], rowCount: 1 };
  }

  if (sql.startsWith('UPDATE courses')) {
    if (sql.includes('WHERE codigo = $4')) {
      const c = store.courses.find((x) => x.codigo === params[3]);
      if (c) {
        c.taxa_matricula = params[0];
        c.mensalidade = params[1];
        c.duracao_valor = params[2];
        c.updated_at = nowIso();
      }
      return { rows: c ? [c] : [], rowCount: c ? 1 : 0 };
    }
    if (sql.includes('WHERE codigo = $3')) {
      const c = store.courses.find((x) => x.codigo === params[2]);
      if (c) {
        c.num_avaliacoes = Number(params[0]);
        c.tem_avaliacao_final = Boolean(params[1]);
        c.updated_at = nowIso();
      }
      return { rows: c ? [c] : [], rowCount: c ? 1 : 0 };
    }
    const id = Number(params[params.length - 1]);
    const c = store.courses.find((x) => x.id === id);
    if (!c) return { rows: [], rowCount: 0 };
    const updates = parseSetAssignments(sql, params);
    Object.assign(c, updates, { updated_at: nowIso() });
    return { rows: [c], rowCount: 1 };
  }

  if (sql.startsWith('DELETE FROM courses')) {
    const idx = store.courses.findIndex((c) => c.id === Number(params[0]));
    if (idx === -1) return { rows: [], rowCount: 0 };
    const [removed] = store.courses.splice(idx, 1);
    return { rows: [{ id: removed.id }], rowCount: 1 };
  }

  // ─── NIVEIS ───────────────────────────────────────────────────────────────
  if (sql.includes('FROM niveis n2')) {
    const current = store.niveis.find((n) => n.id === Number(params[0]));
    if (!current) return { rows: [], rowCount: 0 };
    const next = store.niveis
      .filter((n) => n.curso_id === current.curso_id && n.ordem > current.ordem)
      .sort((a, b) => a.ordem - b.ordem);
    return { rows: next.slice(0, 1), rowCount: next.length ? 1 : 0 };
  }

  if (sql.includes('FROM niveis') && sql.startsWith('SELECT')) {
    let rows = [...store.niveis];
    if (sql.includes('id = $')) {
      const idx = Number(sql.match(/id = \$(\d+)/)?.[1]) - 1;
      rows = rows.filter((n) => n.id === Number(params[idx]));
    }
    if (sql.includes('curso_id = $')) {
      const idx = Number(sql.match(/curso_id = \$(\d+)/)?.[1]) - 1;
      rows = rows.filter((n) => n.curso_id === Number(params[idx]));
    }
    rows.sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
    return { rows, rowCount: rows.length };
  }

  if (sql.startsWith('INSERT INTO niveis')) {
    const id = nextId('niveis');
    let modulos = params[7];
    if (typeof modulos === 'string') {
      try { modulos = JSON.parse(modulos); } catch { modulos = []; }
    }
    const row = {
      id,
      curso_id: params[0],
      nivel: params[1],
      nome: params[2],
      descricao: params[3],
      duracao_meses: params[4],
      ordem: params[5],
      prerequisito_nivel_id: params[6],
      modulos,
      status: params[8],
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    store.niveis.push(row);
    return { rows: [row], rowCount: 1 };
  }

  if (sql.startsWith('UPDATE niveis')) {
    const id = Number(params[params.length - 1]);
    const n = store.niveis.find((x) => x.id === id);
    if (!n) return { rows: [], rowCount: 0 };
    const updates = parseSetAssignments(sql, params);
    if (typeof updates.modulos === 'string') {
      try { updates.modulos = JSON.parse(updates.modulos); } catch { /* noop */ }
    }
    Object.assign(n, updates, { updated_at: nowIso() });
    return { rows: [n], rowCount: 1 };
  }

  if (sql.startsWith('DELETE FROM niveis')) {
    const idx = store.niveis.findIndex((n) => n.id === Number(params[0]));
    if (idx === -1) return { rows: [], rowCount: 0 };
    const [removed] = store.niveis.splice(idx, 1);
    return { rows: [{ id: removed.id }], rowCount: 1 };
  }

  // ─── TURMAS / TURMA_ESTUDANTES / GRADE_PERIODS ────────────────────────────
  if (sql.includes('FROM turmas') && sql.includes('count(*)::int AS total')) {
    const c = store.courses.find((x) => x.id === Number(params[0]));
    const total = c ? store.turmas.filter((t) => t.curso_id === c.codigo).length : 0;
    return { rows: [{ total }], rowCount: 1 };
  }

  if (sql.includes('FROM turmas t') && sql.includes('n.ordem = (SELECT ordem + 1')) {
    const lvl = store.niveis.find((n) => n.id === Number(params[0]));
    if (!lvl) return { rows: [], rowCount: 0 };
    const c = store.courses.find((x) => x.id === lvl.curso_id);
    const nextLvl = store.niveis.find((n) => n.curso_id === lvl.curso_id && n.ordem === lvl.ordem + 1);
    if (!nextLvl) return { rows: [], rowCount: 0 };
    const rows = store.turmas
      .filter((t) => t.nivel_id === nextLvl.id && t.status === 'ativo' && (!c || t.curso_id === c.codigo))
      .map((t) => ({
        id: t.id,
        nome: t.nome,
        nivel: nextLvl.nivel ?? 0,
        class_id: t.id,
        class_name: t.nome,
        turno: t.turno,
        vagas_ocupadas: store.turma_estudantes.filter((te) => te.turma_id === t.id && te.status === 'ativo').length,
        capacidade_maxima: t.capacidade_maxima,
      }));
    return { rows, rowCount: rows.length };
  }

  if (sql.includes('FROM turmas t') && sql.startsWith('SELECT')) {
    let rows = store.turmas.map(enrichClass);
    if (sql.includes('WHERE t.id = $1')) {
      rows = rows.filter((t) => t.id === Number(params[0]));
    } else {
      if (sql.includes('t.id = $')) {
        const idx = Number(sql.match(/t\.id = \$(\d+)/)?.[1]) - 1;
        rows = rows.filter((t) => t.id === Number(params[idx]));
      }
      if (sql.includes('te.student_id = $')) {
        const idx = Number(sql.match(/te\.student_id = \$(\d+)/)?.[1]) - 1;
        const sid = Number(params[idx]);
        rows = rows.filter((t) =>
          store.turma_estudantes.some((te) => te.turma_id === t.id && te.student_id === sid && te.status === 'ativo')
        );
      }
      if (sql.includes('t.professor_id = $')) {
        const idx = Number(sql.match(/t\.professor_id = \$(\d+)/)?.[1]) - 1;
        rows = rows.filter((t) => t.professor_id === Number(params[idx]));
      }
      if (sql.includes('t.curso_id = $')) {
        const idx = Number(sql.match(/t\.curso_id = \$(\d+)/)?.[1]) - 1;
        rows = rows.filter((t) => t.curso_id === params[idx]);
      }
      if (sql.includes('t.status = $')) {
        const idx = Number(sql.match(/t\.status = \$(\d+)/)?.[1]) - 1;
        rows = rows.filter((t) => t.status === params[idx]);
      }
    }
    return { rows, rowCount: rows.length };
  }

  if (sql.includes('SELECT nivel_id FROM turmas WHERE id = $1')) {
    const t = store.turmas.find((x) => x.id === Number(params[0]));
    return { rows: t ? [{ nivel_id: t.nivel_id }] : [], rowCount: t ? 1 : 0 };
  }

  if (sql.startsWith('INSERT INTO turmas')) {
    if (store.turmas.some((t) => t.codigo === params[0])) {
      throw pgError('23505', 'codigo already exists');
    }
    const id = nextId('turmas');
    const row = {
      id,
      codigo: params[0],
      nome: params[1],
      curso_id: params[2],
      nivel_id: params[3],
      professor_id: params[4],
      semestre: params[5],
      ano_letivo: params[6],
      duracao_meses: params[7],
      capacidade_maxima: params[8],
      sala: params[9],
      dias_semana: params[10],
      turno: params[11],
      horario_inicio: params[12],
      horario_fim: params[13],
      data_inicio: params[14],
      data_fim: params[15],
      carga_horaria: params[16],
      creditos: params[17],
      observacoes: params[18],
      status: params[19],
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    store.turmas.push(row);
    return { rows: [row], rowCount: 1 };
  }

  if (sql.startsWith('UPDATE turmas')) {
    if (sql.includes('SET edition_id = $1')) {
      const t = store.turmas.find((x) => x.id === Number(params[1]));
      if (t) { t.edition_id = params[0] ? Number(params[0]) : null; t.updated_at = nowIso(); }
      return { rows: t ? [t] : [], rowCount: t ? 1 : 0 };
    }
    if (sql.includes('SET edition_id = NULL WHERE edition_id = $1')) {
      const edId = Number(params[0]);
      store.turmas.filter((x) => Number(x.edition_id) === edId).forEach((x) => { x.edition_id = null; });
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes('SET professor_id = $1')) {
      const t = store.turmas.find((x) => x.id === Number(params[1]));
      if (t) { t.professor_id = params[0]; t.updated_at = nowIso(); }
      return { rows: t ? [t] : [], rowCount: t ? 1 : 0 };
    }
    const id = Number(params[params.length - 1]);
    const t = store.turmas.find((x) => x.id === id);
    if (!t) return { rows: [], rowCount: 0 };
    const updates = parseSetAssignments(sql, params);
    Object.assign(t, updates, { updated_at: nowIso() });
    return { rows: [t], rowCount: 1 };
  }

  if (sql.startsWith('DELETE FROM turmas')) {
    const idx = store.turmas.findIndex((t) => t.id === Number(params[0]));
    if (idx === -1) return { rows: [], rowCount: 0 };
    const [removed] = store.turmas.splice(idx, 1);
    return { rows: [{ id: removed.id }], rowCount: 1 };
  }

  if (sql.includes('FROM turma_estudantes te JOIN students s')) {
    const turmaId = Number(params[0]);
    const enrolled = store.turma_estudantes
      .filter((te) => te.turma_id === turmaId && te.status === 'ativo')
      .map((te) => {
        const s = store.students.find((x) => x.id === te.student_id);
        if (!s) return null;
        const gRows = store.grades.filter((g) => g.student_id === s.id && g.class_id === turmaId);
        const nota_final = gRows.length
          ? gRows.reduce((sum, g) => sum + Number(g.final_grade || 0), 0) / gRows.length
          : 0;
        const frequencia = gRows.length
          ? gRows.reduce((sum, g) => sum + Number(g.attendance || 0), 0) / gRows.length
          : 0;
        return {
          ...s,
          nome: s.name,
          telefone: s.phone,
          data_matricula: te.enrolled_at,
          nota_final,
          frequencia,
        };
      })
      .filter(Boolean);
    return { rows: enrolled, rowCount: enrolled.length };
  }

  if (sql.includes('FROM turma_estudantes te JOIN turmas t')) {
    const sid = Number(params[0]);
    const te = store.turma_estudantes.find((x) => x.student_id === sid && x.status === 'ativo');
    const t = te ? store.turmas.find((x) => x.id === te.turma_id) : null;
    return {
      rows: t ? [{ id: t.id, name: t.nome, status: t.status, start_date: t.data_inicio }] : [],
      rowCount: t ? 1 : 0,
    };
  }

  if (sql.startsWith('INSERT INTO turma_estudantes')) {
    const [turma_id, student_id] = params.map(Number);
    const existing = store.turma_estudantes.find(
      (te) => te.turma_id === turma_id && te.student_id === student_id
    );
    if (existing) {
      existing.status = 'ativo';
      return { rows: [existing], rowCount: 1 };
    }
    const row = { id: nextId('turma_estudantes'), turma_id, student_id, status: 'ativo', enrolled_at: nowIso() };
    store.turma_estudantes.push(row);
    return { rows: [row], rowCount: 1 };
  }

  if (sql.startsWith('UPDATE turma_estudantes')) {
    const sid = Number(params[0]);
    store.turma_estudantes
      .filter((te) => te.student_id === sid)
      .forEach((te) => { te.status = 'inativo'; });
    return { rows: [], rowCount: 1 };
  }

  if (sql.includes('FROM grade_periods')) {
    if (sql.startsWith('DELETE FROM grade_periods')) {
      const turmaId = Number(params[0]);
      const periodNumber = Number(params[1]);
      store.grade_periods = store.grade_periods.filter(
        (gp) => !(gp.turma_id === turmaId && gp.period_number === periodNumber)
      );
      return { rows: [], rowCount: 1 };
    }
    const rows = store.grade_periods
      .filter((gp) => gp.turma_id === Number(params[0]))
      .sort((a, b) => a.period_number - b.period_number);
    return { rows, rowCount: rows.length };
  }

  if (sql.startsWith('INSERT INTO grade_periods')) {
    const isExceptionInsert = sql.includes('is_exception');
    const [turma_id, period_number, start_date, end_date, is_locked, exception_reason, granted_by] = params;
    const existing = store.grade_periods.find(
      (gp) => gp.turma_id === Number(turma_id) && gp.period_number === Number(period_number)
    );
    if (existing) {
      existing.start_date = start_date;
      existing.end_date = end_date;
      existing.is_locked = is_locked;
      if (isExceptionInsert) {
        existing.is_exception = true;
        existing.exception_reason = exception_reason ?? null;
        existing.granted_by = granted_by ?? null;
      }
      existing.updated_at = nowIso();
      return { rows: [existing], rowCount: 1 };
    }
    const row = {
      id: nextId('grade_periods'),
      turma_id: Number(turma_id),
      period_number: Number(period_number),
      start_date,
      end_date,
      is_locked,
      is_exception: isExceptionInsert,
      exception_reason: isExceptionInsert ? (exception_reason ?? null) : null,
      granted_by: isExceptionInsert ? (granted_by ?? null) : null,
      updated_at: nowIso(),
    };
    store.grade_periods.push(row);
    return { rows: [row], rowCount: 1 };
  }

  // ─── COURSE EDITIONS & COURSE GRADE PERIODS ───────────────────────────────
  if (sql.includes('FROM course_editions')) {
    if (sql.startsWith('DELETE FROM course_editions')) {
      const id = Number(params[0]);
      store.course_editions = store.course_editions.filter((e) => e.id !== id);
      return { rows: [], rowCount: 1 };
    }
    let rows = [...store.course_editions];
    if (sql.includes('WHERE course_id = $1')) {
      rows = rows.filter((e) => e.course_id === params[0]);
    }
    rows.sort((a, b) => b.id - a.id);
    return { rows, rowCount: rows.length };
  }

  if (sql.startsWith('INSERT INTO course_editions')) {
    const [course_id, name, duration_label, status, observations] = params;
    const row = {
      id: nextId('course_editions'),
      course_id,
      name,
      duration_label,
      status: status || 'active',
      observations,
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    store.course_editions.push(row);
    return { rows: [row], rowCount: 1 };
  }

  if (sql.startsWith('UPDATE course_editions')) {
    const [name, duration_label, status, observations, id] = params;
    const row = store.course_editions.find((e) => e.id === Number(id));
    if (!row) return { rows: [], rowCount: 0 };
    Object.assign(row, { name, duration_label, status, observations, updated_at: nowIso() });
    return { rows: [row], rowCount: 1 };
  }

  if (sql.includes('FROM course_grade_periods')) {
    if (sql.startsWith('DELETE FROM course_grade_periods')) {
      if (sql.includes('WHERE edition_id = $1')) {
        const edId = Number(params[0]);
        store.course_grade_periods = store.course_grade_periods.filter((p) => Number(p.edition_id) !== edId);
      } else if (sql.includes('edition_id = $2')) {
        const [courseId, edId] = params;
        store.course_grade_periods = store.course_grade_periods.filter(
          (p) => !(p.course_id === courseId && Number(p.edition_id) === Number(edId))
        );
      } else if (sql.includes('edition_id IS NULL')) {
        const [courseId] = params;
        store.course_grade_periods = store.course_grade_periods.filter(
          (p) => !(p.course_id === courseId && (p.edition_id === null || p.edition_id === undefined))
        );
      }
      return { rows: [], rowCount: 1 };
    }
    const rows = store.course_grade_periods
      .filter((p) => p.course_id === params[0])
      .sort((a, b) => a.period_number - b.period_number);
    return { rows, rowCount: rows.length };
  }

  if (sql.startsWith('INSERT INTO course_grade_periods')) {
    const [course_id, edition_id, period_number, start_date, end_date, is_locked] = params;
    const row = {
      id: nextId('course_grade_periods'),
      course_id,
      edition_id: edition_id ? Number(edition_id) : null,
      period_number: Number(period_number),
      start_date,
      end_date,
      is_locked: Number(is_locked) ? 1 : 0,
      updated_at: nowIso(),
    };
    store.course_grade_periods.push(row);
    return { rows: [row], rowCount: 1 };
  }

  // ─── REGISTRATIONS ────────────────────────────────────────────────────────
  if (sql.includes('FROM registrations') && sql.includes('count(*)::int AS total')) {
    const total = store.registrations.filter(
      (r) => r.course_id === params[0] && (!sql.includes("status <> 'cancelled'") || r.status !== 'cancelled')
    ).length;
    return { rows: [{ total }], rowCount: 1 };
  }

  if (sql.includes('FROM registrations r') && sql.includes('LEFT JOIN courses c')) {
    if (sql.includes('WHERE r.id = $1')) {
      const r = store.registrations.find((x) => x.id === Number(params[0]));
      if (!r) return { rows: [], rowCount: 0 };
      const c = store.courses.find((x) => x.codigo === r.course_id);
      return {
        rows: [{ ...r, duracao_valor: c?.duracao_valor ?? 6, course_fee: c?.mensalidade ?? 0, course_name: c?.nome ?? null }],
        rowCount: 1,
      };
    }
    if (sql.includes('WHERE r.student_id = $1')) {
      const r = store.registrations
        .filter((x) => x.student_id === Number(params[0]) && x.status !== 'cancelled')
        .sort((a, b) => b.id - a.id)[0];
      if (!r) return { rows: [], rowCount: 0 };
      const c = store.courses.find((x) => x.codigo === r.course_id);
      return {
        rows: [{ ...r, course_name: c?.nome ?? null, mensalidade: c?.mensalidade ?? 0, duracao_valor: c?.duracao_valor ?? 6 }],
        rowCount: 1,
      };
    }
    let rows = store.registrations.map(enrichRegistration);
    if (sql.includes('r.id = $')) {
      const idx = Number(sql.match(/r\.id = \$(\d+)/)?.[1]) - 1;
      rows = rows.filter((r) => r.id === Number(params[idx]));
    }
    if (sql.includes('r.student_id = $')) {
      const idx = Number(sql.match(/r\.student_id = \$(\d+)/)?.[1]) - 1;
      rows = rows.filter((r) => r.student_id === Number(params[idx]));
    }
    if (sql.includes('r.course_id = $')) {
      const idx = Number(sql.match(/r\.course_id = \$(\d+)/)?.[1]) - 1;
      rows = rows.filter((r) => r.course_id === params[idx]);
    }
    if (sql.includes('r.status = $')) {
      const idx = Number(sql.match(/r\.status = \$(\d+)/)?.[1]) - 1;
      rows = rows.filter((r) => r.status === params[idx]);
    }
    return { rows, rowCount: rows.length };
  }

  if (sql.includes('FROM registrations') && sql.startsWith('SELECT')) {
    if (sql.includes('WHERE id = $1')) {
      const found = store.registrations.filter((r) => r.id === Number(params[0]));
      return { rows: found, rowCount: found.length };
    }
    if (sql.includes("status = 'pending'")) {
      const found = store.registrations.filter(
        (r) => r.student_id === Number(params[0]) && r.course_id === params[1] && r.status === 'pending'
      );
      return { rows: found, rowCount: found.length };
    }
    if (sql.includes("status <> 'cancelled'")) {
      const found = store.registrations.filter((r) => r.status !== 'cancelled');
      return { rows: found, rowCount: found.length };
    }
    return { rows: [...store.registrations], rowCount: store.registrations.length };
  }

  if (sql.startsWith('INSERT INTO registrations')) {
    const isRenov = sql.includes("'pending','pending'");
    const id = nextId('registrations');
    const row = isRenov
      ? {
          id,
          student_id: Number(params[0]),
          course_id: params[1],
          class_id: null,
          period: params[2],
          enrollment_date: todayIso(),
          status: 'pending',
          payment_status: 'pending',
          enrollment_fee: Number(params[3] || 0),
          monthly_fee: Number(params[4] || 0),
          username: params[5],
          enrollment_number: params[6],
          observations: params[7],
          created_at: nowIso(),
          updated_at: nowIso(),
        }
      : {
          id,
          student_id: Number(params[0]),
          course_id: params[1],
          class_id: params[2],
          period: params[3],
          enrollment_date: params[4] || todayIso(),
          status: params[5] || 'active',
          payment_status: params[6] || 'pending',
          enrollment_fee: Number(params[7] || 0),
          monthly_fee: Number(params[8] || 0),
          username: params[9],
          enrollment_number: params[10],
          observations: params[11],
          created_at: nowIso(),
          updated_at: nowIso(),
        };
    store.registrations.push(row);
    return { rows: [row], rowCount: 1 };
  }

  if (sql.startsWith('UPDATE registrations')) {
    const id = Number(params[params.length - 1]);
    const r = store.registrations.find((x) => x.id === id);
    if (!r) return { rows: [], rowCount: 0 };
    if (sql.includes("SET status = 'cancelled'")) {
      r.status = 'cancelled';
      r.updated_at = nowIso();
      return { rows: [{ id: r.id }], rowCount: 1 };
    }
    if (sql.includes('SET monthly_fee = $1')) {
      r.monthly_fee = params[0];
      r.updated_at = nowIso();
      return { rows: [r], rowCount: 1 };
    }
    const updates = parseSetAssignments(sql, params);
    Object.assign(r, updates, { updated_at: nowIso() });
    return { rows: [r], rowCount: 1 };
  }

  // ─── GRADES ───────────────────────────────────────────────────────────────
  if (sql.includes('FROM grades g') && sql.startsWith('SELECT')) {
    let rows = store.grades.map((g) => {
      const s = store.students.find((x) => x.id === g.student_id);
      const t = store.turmas.find((x) => x.id === g.class_id);
      const u = store.users.find((x) => x.id === g.submitted_by);
      return {
        ...g,
        student_name: s?.name || '',
        student_email: s?.email || null,
        class_name: t?.nome || null,
        submitted_by_name: u?.nome || null,
      };
    });
    if (sql.includes('g.class_id = $')) {
      const idx = Number(sql.match(/g\.class_id = \$(\d+)/)?.[1]) - 1;
      rows = rows.filter((g) => g.class_id === Number(params[idx]));
    }
    if (sql.includes('g.student_id = $')) {
      const idx = Number(sql.match(/g\.student_id = \$(\d+)/)?.[1]) - 1;
      rows = rows.filter((g) => g.student_id === Number(params[idx]));
    }
    if (sql.includes('g.period_number = $')) {
      const idx = Number(sql.match(/g\.period_number = \$(\d+)/)?.[1]) - 1;
      rows = rows.filter((g) => g.period_number === Number(params[idx]));
    }
    return { rows, rowCount: rows.length };
  }

  if (sql.includes('FROM grades WHERE class_id = $1 AND student_id = $2')) {
    const rows = store.grades.filter(
      (g) => g.class_id === Number(params[0]) && g.student_id === Number(params[1])
    );
    return { rows, rowCount: rows.length };
  }

  if (sql.startsWith('INSERT INTO grades')) {
    const colsMatch = sql.match(/INSERT INTO grades \(([^)]+)\)/);
    const cols = colsMatch ? colsMatch[1].split(',').map((c) => c.trim()) : [];
    const data: Record<string, any> = {};
    cols.forEach((c, i) => { data[c] = params[i]; });
    const existing = store.grades.find(
      (g) =>
        g.class_id === Number(data.class_id) &&
        g.student_id === Number(data.student_id) &&
        g.period_number === Number(data.period_number)
    );
    if (existing) {
      Object.assign(existing, data, { updated_at: nowIso() });
      return { rows: [existing], rowCount: 1 };
    }
    const row = { id: nextId('grades'), ...data, created_at: nowIso(), updated_at: nowIso() };
    store.grades.push(row);
    return { rows: [row], rowCount: 1 };
  }

  // ─── STUDENT LEVEL PROGRESS ───────────────────────────────────────────────
  if (sql.includes('FROM student_level_progress p') && sql.startsWith('SELECT')) {
    let rows = store.student_level_progress.map(enrichProgress);
    if (sql.includes('p.student_id = $1')) {
      rows = rows.filter((p) => p.student_id === Number(params[0]));
    } else if (sql.includes('p.level_id = $1')) {
      rows = rows.filter((p) => p.level_id === Number(params[0]));
      if (sql.includes('p.status = $2')) {
        rows = rows.filter((p) => p.status === params[1]);
      } else {
        rows = rows.filter((p) => ['awaiting_renewal', 'recovery'].includes(p.status));
      }
    }
    return { rows, rowCount: rows.length };
  }

  if (sql.includes('FROM student_level_progress') && sql.startsWith('SELECT')) {
    if (sql.includes('max(attempt)')) {
      const rows = store.student_level_progress.filter(
        (p) => p.student_id === Number(params[0]) && p.level_id === Number(params[1])
      );
      const attempt = rows.reduce((m, r) => Math.max(m, r.attempt || 0), 0);
      return { rows: [{ attempt }], rowCount: 1 };
    }
    const found = store.student_level_progress.filter(
      (p) => p.student_id === Number(params[0]) && p.level_id === Number(params[1])
    );
    return { rows: found, rowCount: found.length };
  }

  if (sql.startsWith('INSERT INTO student_level_progress')) {
    const id = nextId('student_level_progress');
    const row =
      params.length === 5
        ? {
            id,
            student_id: Number(params[0]),
            level_id: Number(params[1]),
            class_id: params[2],
            attempt: 1,
            status: params[3],
            final_grade: params[4],
            start_date: todayIso(),
            end_date: todayIso(),
            created_at: nowIso(),
            updated_at: nowIso(),
          }
        : {
            id,
            student_id: Number(params[0]),
            level_id: Number(params[1]),
            class_id: params[2],
            attempt: params.length >= 4 ? Number(params[3]) : 1,
            status: 'in_progress',
            final_grade: null,
            start_date: todayIso(),
            end_date: null,
            created_at: nowIso(),
            updated_at: nowIso(),
          };
    store.student_level_progress.push(row);
    return { rows: [row], rowCount: 1 };
  }

  if (sql.startsWith('UPDATE student_level_progress')) {
    if (sql.includes('WHERE id = $3')) {
      const p = store.student_level_progress.find((x) => x.id === Number(params[2]));
      if (p) {
        p.status = params[0];
        p.final_grade = params[1];
        p.end_date = todayIso();
        p.updated_at = nowIso();
      }
      return { rows: p ? [p] : [], rowCount: p ? 1 : 0 };
    }
    const sid = Number(params[0]);
    const lid = Number(params[1]);
    const targetStatus = sql.match(/SET status = '([^']+)'/)?.[1];
    store.student_level_progress
      .filter((p) => p.student_id === sid && p.level_id === lid)
      .forEach((p) => {
        if (targetStatus) p.status = targetStatus;
        p.end_date = todayIso();
        p.updated_at = nowIso();
      });
    return { rows: [], rowCount: 1 };
  }

  // ─── PAYMENT TYPES ────────────────────────────────────────────────────────
  if (sql.includes('FROM payment_types')) {
    const active = store.payment_types.filter((pt) => pt.is_active === 1);
    return { rows: active, rowCount: active.length };
  }

  // ─── STUDENT PAYMENT PLANS ────────────────────────────────────────────────
  if (sql.includes('FROM student_payment_plans p')) {
    let rows = store.student_payment_plans.map(enrichPlan);
    if (sql.includes('WHERE p.id = $1')) {
      rows = rows.filter((p) => p.id === Number(params[0]));
      return { rows, rowCount: rows.length };
    }
    if (sql.includes('p.student_id = $')) {
      const idx = Number(sql.match(/p\.student_id = \$(\d+)/)?.[1]) - 1;
      rows = rows.filter((p) => p.student_id === Number(params[idx]));
    }
    if (sql.includes('p.curso_id = $')) {
      const idx = Number(sql.match(/p\.curso_id = \$(\d+)/)?.[1]) - 1;
      rows = rows.filter((p) => p.curso_id === params[idx]);
    }
    if (sql.includes('p.month_reference = $')) {
      const idx = Number(sql.match(/p\.month_reference = \$(\d+)/)?.[1]) - 1;
      rows = rows.filter((p) => p.month_reference === params[idx]);
    }
    if (sql.includes('p.registration_id = $')) {
      const idx = Number(sql.match(/p\.registration_id = \$(\d+)/)?.[1]) - 1;
      rows = rows.filter((p) => p.registration_id === Number(params[idx]));
    }
    return { rows, rowCount: rows.length };
  }

  if (sql.includes('FROM student_payment_plans') && sql.startsWith('SELECT')) {
    const found = store.student_payment_plans.filter((p) => p.id === Number(params[0]));
    return { rows: found, rowCount: found.length };
  }

  if (sql.startsWith('INSERT INTO student_payment_plans')) {
    const [student_id, curso_id, registration_id, month_reference, due_date, amount_due] = params;
    const exists = store.student_payment_plans.some(
      (p) => p.student_id === Number(student_id) && p.curso_id === curso_id && p.month_reference === month_reference
    );
    if (exists) return { rows: [], rowCount: 0 };
    const id = nextId('student_payment_plans');
    const row = {
      id,
      student_id: Number(student_id),
      curso_id,
      registration_id,
      month_reference,
      due_date,
      amount_due: Number(amount_due || 0),
      discount_amount: 0,
      status: 'pending',
      payment_id: null,
      observacoes: null,
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    store.student_payment_plans.push(row);
    return { rows: [{ id }], rowCount: 1 };
  }

  if (sql.startsWith('UPDATE student_payment_plans')) {
    const p = store.student_payment_plans.find((x) => x.id === Number(params[2]));
    if (p) {
      p.status = params[0];
      p.payment_id = params[1];
      p.updated_at = nowIso();
    }
    return { rows: p ? [p] : [], rowCount: p ? 1 : 0 };
  }

  // ─── PAYMENT ALLOCATIONS & WALLET ─────────────────────────────────────────
  if (sql.includes('AS balance')) {
    const sid = Number(params[0]);
    const cid = params[1];
    const paidSum = store.student_payments
      .filter((sp) => sp.student_id === sid && (!cid || sp.curso_id === cid) && sp.status !== 'reversed')
      .reduce((s, sp) => s + Number(sp.amount_paid || 0), 0);
    const allocSum = store.payment_allocations
      .filter((a) => {
        const sp = store.student_payments.find((x) => x.id === a.payment_id);
        return sp && sp.student_id === sid && (!cid || sp.curso_id === cid) && sp.status !== 'reversed';
      })
      .reduce((s, a) => s + Number(a.amount_allocated || 0), 0);
    return { rows: [{ balance: paidSum - allocSum }], rowCount: 1 };
  }

  if (sql.includes('SELECT DISTINCT plan_id FROM payment_allocations')) {
    const pid = Number(params[0]);
    const planIds = Array.from(
      new Set(store.payment_allocations.filter((a) => a.payment_id === pid).map((a) => a.plan_id))
    );
    return { rows: planIds.map((plan_id) => ({ plan_id })), rowCount: planIds.length };
  }

  if (sql.includes('FROM payment_allocations a')) {
    const planId = Number(params[0]);
    const paid = store.payment_allocations
      .filter((a) => {
        if (a.plan_id !== planId) return false;
        const sp = store.student_payments.find((x) => x.id === a.payment_id);
        return sp && sp.status !== 'reversed';
      })
      .reduce((s, a) => s + Number(a.amount_allocated || 0), 0);
    return { rows: [{ paid }], rowCount: 1 };
  }

  if (sql.startsWith('INSERT INTO payment_allocations')) {
    const row = {
      id: nextId('payment_allocations'),
      payment_id: Number(params[0]),
      plan_id: Number(params[1]),
      month_reference: params[2],
      amount_allocated: Number(params[3]),
    };
    store.payment_allocations.push(row);
    return { rows: [row], rowCount: 1 };
  }

  // ─── STUDENT PAYMENTS ─────────────────────────────────────────────────────
  if (sql.includes('FROM student_payments sp') && sql.startsWith('SELECT')) {
    let rows = store.student_payments.map((sp) => {
      const pt = store.payment_types.find((x) => x.id === sp.payment_type_id);
      const s = store.students.find((x) => x.id === sp.student_id);
      const c = store.courses.find((x) => x.codigo === sp.curso_id);
      return {
        ...sp,
        payment_type_name: pt?.name || null,
        student_name: s?.name || '',
        course_name: c?.nome || null,
        data_criacao: sp.created_at,
        data_atualizacao: sp.updated_at,
      };
    });
    if (sql.includes('sp.student_id = $')) {
      const idx = Number(sql.match(/sp\.student_id = \$(\d+)/)?.[1]) - 1;
      rows = rows.filter((r) => r.student_id === Number(params[idx]));
    }
    if (sql.includes('sp.curso_id = $') || sql.includes('sp.curso_id = $2')) {
      const m = sql.match(/sp\.curso_id = \$(\d+)/);
      if (m) {
        const val = params[Number(m[1]) - 1];
        if (val) rows = rows.filter((r) => r.curso_id === val);
      }
    }
    if (sql.includes('sp.month_reference = $')) {
      const idx = Number(sql.match(/sp\.month_reference = \$(\d+)/)?.[1]) - 1;
      rows = rows.filter((r) => r.month_reference === params[idx]);
    }
    if (sql.includes('sp.status = $')) {
      const idx = Number(sql.match(/sp\.status = \$(\d+)/)?.[1]) - 1;
      rows = rows.filter((r) => r.status === params[idx]);
    }
    return { rows, rowCount: rows.length };
  }

  if (sql.includes('FROM student_payments WHERE id = $1')) {
    const found = store.student_payments.filter((sp) => sp.id === Number(params[0]));
    return { rows: found, rowCount: found.length };
  }

  if (sql.startsWith('INSERT INTO student_payments')) {
    const id = nextId('student_payments');
    const row = {
      id,
      student_id: Number(params[0]),
      curso_id: params[1],
      month_reference: params[2],
      amount_paid: Number(params[3]),
      payment_type_id: Number(params[4]),
      status: 'paid',
      paid_date: params[5],
      receipt_number: params[6],
      observacoes: params[7],
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    store.student_payments.push(row);
    return { rows: [row], rowCount: 1 };
  }

  if (sql.startsWith('UPDATE student_payments')) {
    const id = Number(params[params.length - 1]);
    const sp = store.student_payments.find((x) => x.id === id);
    if (!sp) return { rows: [], rowCount: 0 };
    if (sql.includes("SET status = 'reversed'")) {
      sp.status = 'reversed';
      if (params[0]) sp.observacoes = sp.observacoes ? `${sp.observacoes} | ${params[0]}` : params[0];
    } else {
      sp.status = params[0];
    }
    sp.updated_at = nowIso();
    return { rows: [sp], rowCount: 1 };
  }

  if (sql.startsWith('DELETE FROM student_payments')) {
    const idx = store.student_payments.findIndex((sp) => sp.id === Number(params[0]));
    if (idx === -1) return { rows: [], rowCount: 0 };
    const [removed] = store.student_payments.splice(idx, 1);
    return { rows: [{ id: removed.id }], rowCount: 1 };
  }

  // ─── COURSE FEES ──────────────────────────────────────────────────────────
  if (sql.includes('FROM course_fees f')) {
    const rows = store.courses.map((c) => {
      const f = store.course_fees.find((x) => x.curso_id === c.codigo);
      return f
        ? {
            id: f.id,
            curso_id: f.curso_id,
            curso_nome: c.nome,
            curso_sigla: c.codigo,
            matricula_valor: f.matricula_valor,
            mensalidade_valor: f.mensalidade_valor,
            meses_total: f.meses_total,
            ativo: f.ativo,
            configured: true,
          }
        : {
            id: null,
            curso_id: c.codigo,
            curso_nome: c.nome,
            curso_sigla: c.codigo,
            matricula_valor: c.taxa_matricula,
            mensalidade_valor: c.mensalidade,
            meses_total: c.duracao_valor,
            ativo: true,
            configured: false,
          };
    });
    return { rows, rowCount: rows.length };
  }

  if (sql.startsWith('INSERT INTO course_fees')) {
    const [curso_id, matricula_valor, mensalidade_valor, meses_total, ativo] = params;
    const existing = store.course_fees.find((f) => f.curso_id === curso_id);
    if (existing) {
      Object.assign(existing, { matricula_valor, mensalidade_valor, meses_total, ativo, updated_at: nowIso() });
      return { rows: [existing], rowCount: 1 };
    }
    const row = {
      id: nextId('course_fees'),
      curso_id,
      matricula_valor,
      mensalidade_valor,
      meses_total,
      ativo,
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    store.course_fees.push(row);
    return { rows: [row], rowCount: 1 };
  }

  // ─── RECEIPTS ─────────────────────────────────────────────────────────────
  if (sql.includes('FROM receipts r') && sql.startsWith('SELECT')) {
    let rows = store.receipts.map((r) => {
      const s = store.students.find((x) => x.id === r.student_id);
      const u = store.users.find((x) => x.id === r.created_by);
      return {
        ...r,
        student_name: s?.name || '',
        student_email: s?.email || null,
        created_by_name: u?.nome || null,
      };
    });
    if (sql.includes('r.id = $')) {
      const idx = Number(sql.match(/r\.id = \$(\d+)/)?.[1]) - 1;
      rows = rows.filter((r) => r.id === Number(params[idx]));
    }
    if (sql.includes('r.student_id = $')) {
      const idx = Number(sql.match(/r\.student_id = \$(\d+)/)?.[1]) - 1;
      rows = rows.filter((r) => r.student_id === Number(params[idx]));
    }
    if (sql.includes('r.type = $')) {
      const idx = Number(sql.match(/r\.type = \$(\d+)/)?.[1]) - 1;
      rows = rows.filter((r) => r.type === params[idx]);
    }
    return { rows, rowCount: rows.length };
  }

  if (sql.includes('FROM receipts WHERE id = $1')) {
    const found = store.receipts.filter((r) => r.id === Number(params[0]));
    return { rows: found, rowCount: found.length };
  }

  if (sql.startsWith('INSERT INTO receipts')) {
    const id = nextId('receipts');
    const row = {
      id,
      receipt_number: params[0],
      type: params[1],
      student_id: Number(params[2]),
      registration_id: params[3],
      amount: Number(params[4]),
      payment_method: params[5],
      payment_reference: params[6],
      description: params[7],
      created_by: params[8],
      created_at: nowIso(),
      voided_at: null,
      voided_by: null,
      void_reason: null,
    };
    store.receipts.push(row);
    return { rows: [row], rowCount: 1 };
  }

  if (sql.startsWith('UPDATE receipts')) {
    const r = store.receipts.find((x) => x.id === Number(params[2]));
    if (!r) return { rows: [], rowCount: 0 };
    r.voided_at = nowIso();
    r.voided_by = params[0];
    r.void_reason = params[1];
    return { rows: [r], rowCount: 1 };
  }

  console.warn('[mockDb] unhandled SQL query:', sql);
  return { rows: [], rowCount: 0 };
}
