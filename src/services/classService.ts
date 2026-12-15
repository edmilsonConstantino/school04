import { AxiosError } from 'axios';
import apiClient from './api';

export interface Class {
  id?: number;
  code?: string;
  name: string;
  description?: string;
  subject?: string;
  curso?: string;
  teacher_id?: number | null;
  teacher_name?: string;
  semester?: string;
  capacity: number;
  students?: number;
  room?: string;
  schedule?: string;
  schedule_days?: string;
  start_time?: string;
  end_time?: string;
  start_date?: string;
  end_date?: string;
  duration?: string;
  status?: 'active' | 'inactive' | 'completed';
  created_at?: string;
  updated_at?: string;
  selectedStudentIds?: number[];
}

interface TurmaAPI {
  id?: number;
  codigo?: string;
  nome: string;
  curso_id: string;
  professor_id?: number | null;
  semestre?: string;
  ano_letivo: number;
  duracao_meses: number;
  capacidade_maxima: number;
  vagas_ocupadas?: number;
  sala?: string;
  dias_semana: string;
  horario_inicio: string;
  horario_fim: string;
  data_inicio?: string;
  data_fim?: string;
  carga_horaria?: number;
  creditos?: number;
  observacoes?: string;
  status: 'ativo' | 'inativo' | 'concluido' | 'cancelado';
  estudante_ids?: number[];
  turno?: string;
}

interface TurmaAPIRow extends Partial<TurmaAPI> {
  name?: string;
  description?: string;
  subject?: string;
  disciplina?: string;
  curso_codigo?: string;
  curso?: string;
  teacher_id?: number | null;
  teacher_name?: string;
  professor_nome?: string;
  max_students?: number;
  capacity?: number;
  students_count?: number;
  students?: number;
  room?: string;
  schedule?: string;
  schedule_days?: string;
  start_time?: string;
  end_time?: string;
  start_date?: string;
  end_date?: string;
  data_criacao?: string;
  data_atualizacao?: string;
  created_at?: string;
  updated_at?: string;
}

function getErrMsg(error: unknown, fallback: string): string {
  const axiosErr = error as AxiosError<{ error?: string; message?: string }>;
  return (
    axiosErr?.response?.data?.error ||
    axiosErr?.response?.data?.message ||
    (error instanceof Error ? error.message : fallback)
  );
}

class ClassService {
  private mapReactToAPI(data: Partial<Class>): Partial<TurmaAPI> {
    const mapped: Partial<TurmaAPI> = {};

    if (data.code) mapped.codigo = data.code;
    if (data.name) mapped.nome = data.name;
    if (data.curso) mapped.curso_id = data.curso;
    if (data.description) mapped.observacoes = data.description;
    if (data.teacher_id !== undefined) mapped.professor_id = data.teacher_id;
    if (data.capacity) mapped.capacidade_maxima = data.capacity;
    if (data.room) mapped.sala = data.room;
    if (data.semester) mapped.semestre = data.semester;

    if (data.duration) {
      const months = parseInt(data.duration.toString().replace(/\D/g, ''), 10);
      if (!Number.isNaN(months) && months > 0) {
        mapped.duracao_meses = months;
      }
    }

    mapped.horario_inicio = data.start_time
      ? data.start_time.length === 5
        ? `${data.start_time}:00`
        : data.start_time
      : '00:00:00';

    mapped.horario_fim = data.end_time
      ? data.end_time.length === 5
        ? `${data.end_time}:00`
        : data.end_time
      : '00:00:00';

    if (data.start_date) mapped.data_inicio = data.start_date;
    if (data.end_date) mapped.data_fim = data.end_date;

    if (data.status) {
      const statusMap: Record<'active' | 'inactive' | 'completed', TurmaAPI['status']> = {
        active: 'ativo',
        inactive: 'inativo',
        completed: 'concluido',
      };
      mapped.status = statusMap[data.status] || 'ativo';
    }

    mapped.ano_letivo = data.start_date
      ? new Date(data.start_date).getFullYear()
      : new Date().getFullYear();

    if (data.schedule_days) {
      mapped.dias_semana = data.schedule_days;
    } else if (data.schedule) {
      mapped.dias_semana = data.schedule;
    } else {
      mapped.dias_semana = '';
    }

    if (data.selectedStudentIds && data.selectedStudentIds.length > 0) {
      mapped.estudante_ids = data.selectedStudentIds;
    }

    if (data.schedule && ['manha', 'tarde', 'noite'].includes(data.schedule)) {
      mapped.turno = data.schedule;
    }

    return mapped;
  }

  private mapAPIToReact(data: TurmaAPIRow): Class {
    return {
      id: data.id,
      code: data.codigo,
      name: data.nome || data.name || '',
      description: data.observacoes || data.description,
      subject: data.disciplina || data.subject,
      curso: data.curso_codigo || data.curso || data.curso_id,
      teacher_id: data.professor_id ?? data.teacher_id,
      teacher_name: data.professor_nome || data.teacher_name,
      capacity: data.capacidade_maxima || data.max_students || data.capacity || 0,
      students: data.vagas_ocupadas || data.students_count || data.students || 0,
      room: data.sala || data.room,
      schedule: data.turno || data.schedule,
      schedule_days: data.dias_semana || data.schedule_days,
      start_time: data.horario_inicio?.substring(0, 5) || data.start_time,
      end_time: data.horario_fim?.substring(0, 5) || data.end_time,
      start_date: data.data_inicio || data.start_date,
      end_date: data.data_fim || data.end_date,
      status: this.mapStatusToReact(data.status || 'ativo'),
      created_at: data.data_criacao || data.created_at,
      updated_at: data.data_atualizacao || data.updated_at,
    };
  }

  private mapStatusToReact(status: string): 'active' | 'inactive' | 'completed' {
    const statusMap: Record<string, 'active' | 'inactive' | 'completed'> = {
      ativo: 'active',
      inativo: 'inactive',
      concluido: 'completed',
      cancelado: 'inactive',
    };
    return statusMap[status] || 'active';
  }

  async getAll(): Promise<Class[]> {
    try {
      const response = await apiClient.get<{ data?: TurmaAPIRow[] } | TurmaAPIRow[]>('/api/turmas.php');
      const raw = response.data;
      const turmas = Array.isArray(raw) ? raw : (raw?.data || []);
      return turmas.map((t) => this.mapAPIToReact(t));
    } catch (error: unknown) {
      console.error('Erro ao listar turmas:', error);
      throw new Error(getErrMsg(error, 'Erro ao buscar turmas'));
    }
  }

  async getByStudent(studentId: number): Promise<Class[]> {
    try {
      const response = await apiClient.get<{ data?: TurmaAPIRow[] } | TurmaAPIRow[]>(
        `/api/turmas.php?student_id=${studentId}`
      );
      const raw = response.data;
      const turmas = Array.isArray(raw) ? raw : (raw?.data || []);
      return turmas.map((t) => this.mapAPIToReact(t));
    } catch (error: unknown) {
      console.error('Erro ao buscar turmas do estudante:', error);
      return [];
    }
  }

  async getByTeacher(professorId: number): Promise<Class[]> {
    try {
      const response = await apiClient.get<{ data?: TurmaAPIRow[] } | TurmaAPIRow[]>(
        `/api/turmas.php?professor_id=${professorId}`
      );
      const raw = response.data;
      const turmas = Array.isArray(raw) ? raw : (raw?.data || []);
      return turmas.map((t) => this.mapAPIToReact(t));
    } catch (error: unknown) {
      console.error('Erro ao buscar turmas do professor:', error);
      throw new Error(getErrMsg(error, 'Erro ao buscar turmas do professor'));
    }
  }

  async assignTeacher(turmaId: number, professorId: number | null): Promise<void> {
    try {
      const response = await apiClient.put<{ success?: boolean; message?: string }>(
        '/api/turmas.php?action=assign_teacher',
        {
          turma_id: turmaId,
          professor_id: professorId,
        }
      );
      if (!response.data.success) {
        throw new Error(response.data.message || 'Erro ao atribuir docente');
      }
    } catch (error: unknown) {
      throw new Error(getErrMsg(error, 'Erro ao atribuir docente'));
    }
  }

  async getById(id: number): Promise<Class> {
    try {
      const response = await apiClient.get<{ data?: TurmaAPIRow } | TurmaAPIRow>(`/api/turmas.php/${id}`);
      const raw = response.data;
      const turma = 'data' in raw && raw.data ? raw.data : (raw as TurmaAPIRow);
      return this.mapAPIToReact(turma);
    } catch (error: unknown) {
      console.error('Erro ao buscar turma:', error);
      throw new Error(getErrMsg(error, 'Erro ao buscar turma'));
    }
  }

  async create(classData: Partial<Class>): Promise<Class> {
    try {
      const apiData = this.mapReactToAPI(classData);

      const dataToSend: Partial<TurmaAPI> = {
        ...apiData,
        status: apiData.status || 'ativo',
        capacidade_maxima: apiData.capacidade_maxima || 30,
        ano_letivo: apiData.ano_letivo || new Date().getFullYear(),
        duracao_meses: apiData.duracao_meses || 6,
        horario_inicio: apiData.horario_inicio || '00:00:00',
        horario_fim: apiData.horario_fim || '00:00:00',
        dias_semana: apiData.dias_semana || '',
        turno: apiData.turno || 'manha',
      };

      const response = await apiClient.post<{ data?: TurmaAPIRow } | TurmaAPIRow>('/api/turmas.php', dataToSend);
      const raw = response.data;
      const turma = 'data' in raw && raw.data ? raw.data : (raw as TurmaAPIRow);
      return this.mapAPIToReact(turma);
    } catch (error: unknown) {
      console.error('Erro ao criar turma:', error);
      throw new Error(getErrMsg(error, 'Erro ao criar turma'));
    }
  }

  async createAPI(payload: Partial<TurmaAPI>): Promise<Record<string, unknown>> {
    try {
      const response = await apiClient.post<Record<string, unknown>>('/api/turmas.php', payload);
      return response.data;
    } catch (error: unknown) {
      console.error('Erro ao criar turma via API:', error);
      throw new Error(getErrMsg(error, 'Erro ao criar turma'));
    }
  }

  async update(id: number, classData: Partial<Class>): Promise<Class> {
    try {
      const apiData = this.mapReactToAPI(classData);
      const response = await apiClient.put<{ data?: TurmaAPIRow } | TurmaAPIRow>(`/api/turmas.php/${id}`, apiData);
      const raw = response.data;
      const turma = 'data' in raw && raw.data ? raw.data : (raw as TurmaAPIRow);
      return this.mapAPIToReact(turma);
    } catch (error: unknown) {
      console.error('Erro ao atualizar turma:', error);
      throw new Error(getErrMsg(error, 'Erro ao atualizar turma'));
    }
  }

  async getClassStudents(turmaId: number): Promise<Record<string, unknown>[]> {
    try {
      const response = await apiClient.get<{ data?: Record<string, unknown>[] }>(
        `/api/turmas.php?action=get_students&turma_id=${turmaId}`
      );
      return response.data?.data || [];
    } catch (error: unknown) {
      console.error('Erro ao buscar estudantes da turma:', error);
      return [];
    }
  }

  async delete(id: number): Promise<{ success: boolean; message: string }> {
    try {
      const response = await apiClient.delete<{ success: boolean; message: string }>(`/api/turmas.php/${id}`);
      return response.data;
    } catch (error: unknown) {
      console.error('Erro ao deletar turma:', error);
      throw new Error(getErrMsg(error, 'Erro ao deletar turma'));
    }
  }
}

export default new ClassService();