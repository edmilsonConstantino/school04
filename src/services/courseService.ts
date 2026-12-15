// src/services/courseService.ts
import { AxiosError } from 'axios';
import apiClient from '@/services/api';

export interface Course {
  id?: number;
  nome: string;
  codigo: string;
  tipo_curso: 'tecnico' | 'tecnico_superior' | 'tecnico_profissional' | 'curta_duracao';
  duracao_valor: number;
  regime: 'laboral' | 'pos_laboral' | 'ambos';
  tem_niveis?: boolean;
  usar_taxa_padrao?: boolean;
  mensalidade: number;
  taxa_matricula: number;
  propina_fixa: boolean;
  permite_bolsa: boolean;
  num_avaliacoes?: number;
  tem_avaliacao_final?: boolean;
  status: 'ativo' | 'inativo';
  observacoes?: string;
  data_criacao?: string;
  data_atualizacao?: string;
}

function getErrMsg(error: unknown, fallback: string): string {
  const axiosErr = error as AxiosError<{ message?: string }>;
  return axiosErr?.response?.data?.message || (error instanceof Error ? error.message : fallback);
}

class CourseService {
  async getAll(): Promise<Course[]> {
    try {
      const response = await apiClient.get<{ data?: Course[] } | Course[]>('/api/cursos.php');
      const raw = response.data;
      return Array.isArray(raw) ? raw : (raw?.data || []);
    } catch (error: unknown) {
      console.error('Erro ao buscar cursos:', error);
      throw new Error(getErrMsg(error, 'Erro ao buscar cursos'));
    }
  }

  async getById(id: number): Promise<Course> {
    try {
      const response = await apiClient.get<{ data?: Course[] } | Course[]>(`/api/cursos.php?id=${id}`);
      const raw = response.data;
      const list = Array.isArray(raw) ? raw : (raw?.data || []);
      if (list.length === 0) {
        throw new Error('Curso não encontrado');
      }
      return list[0];
    } catch (error: unknown) {
      console.error('Erro ao buscar curso:', error);
      throw new Error(getErrMsg(error, 'Erro ao buscar curso'));
    }
  }

  async create(courseData: Course): Promise<Course> {
    try {
      const response = await apiClient.post<{ data?: Course } | Course>('/api/cursos.php', courseData);
      const raw = response.data;
      return 'data' in raw && raw.data ? raw.data : (raw as Course);
    } catch (error: unknown) {
      console.error('Erro ao criar curso:', error);
      throw new Error(getErrMsg(error, 'Erro ao criar curso'));
    }
  }

  async update(id: number, courseData: Partial<Course>): Promise<Course> {
    try {
      const response = await apiClient.put<{ data?: Course } | Course>('/api/cursos.php', { id, ...courseData });
      const raw = response.data;
      return 'data' in raw && raw.data ? raw.data : (raw as Course);
    } catch (error: unknown) {
      console.error('Erro ao atualizar curso:', error);
      throw new Error(getErrMsg(error, 'Erro ao atualizar curso'));
    }
  }

  async delete(id: number): Promise<{ success: boolean; message: string }> {
    try {
      const response = await apiClient.delete<{ success: boolean; message: string }>('/api/cursos.php', {
        data: { id },
      });
      return response.data;
    } catch (error: unknown) {
      console.error('Erro ao deletar curso:', error);
      throw new Error(getErrMsg(error, 'Erro ao deletar curso'));
    }
  }
}

export default new CourseService();