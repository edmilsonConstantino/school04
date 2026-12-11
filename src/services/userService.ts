// src/services/userService.ts
import apiClient from './api';
import { ApiResponse } from './authService';

export interface SystemUserAPI {
  id: number;
  nome: string;
  email?: string;
  username?: string;
  role: 'admin' | 'academic_admin' | 'teacher' | 'student';
  avatar?: string;
  status: 'active' | 'inactive';
  last_login?: string;
  created_at: string;
  updated_at?: string;
  source_table?: 'users' | 'professores' | 'students';
}

export interface CreateUserData {
  nome: string;
  email?: string;
  username?: string;
  senha: string;
  role: string;
  avatar?: string;
  status?: string;
}

export interface UpdateUserData {
  id: number;
  nome: string;
  email?: string;
  username?: string;
  role?: string;
  avatar?: string;
  status?: string;
  senha?: string;
}

export interface AccessLog {
  id: number;
  user_id: number | null;
  user_name?: string;
  username?: string | null;
  user_type: string;
  user_table: string;
  action: string;
  ip_address: string;
  user_agent?: string;
  device: string;
  browser: string;
  status: 'success' | 'failed';
  details?: string;
  created_at: string;
}

export interface AccessLogStats {
  total_access: number;
  successful: number;
  failed: number;
  unique_ips: number;
}

export interface AccessLogResponse {
  success: boolean;
  data: AccessLog[];
  stats: AccessLogStats;
  pagination: {
    total: number;
    limit: number;
    offset: number;
  };
}

export interface RolePermissionRule {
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

export interface DemoAccessSummary {
  mode: string;
  counts: {
    users: number;
    active_users: number;
    access_logs: number;
    students: number;
    teachers: number;
    classes: number;
    courses: number;
    registrations: number;
    receipts: number;
    permissions: number;
  };
  meta: {
    initialized_at: string;
    last_reset_at: string | null;
    reset_count: number;
  };
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const resp = (error as { response?: { data?: { message?: string } } }).response;
    if (resp?.data?.message) return resp.data.message;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

class UserService {
  async getAll(): Promise<SystemUserAPI[]> {
    try {
      const response = await apiClient.get<ApiResponse<SystemUserAPI[]>>('/api/users.php');
      return response.data.data || [];
    } catch (error: unknown) {
      console.error('Erro ao buscar usuários:', error);
      throw new Error(getErrorMessage(error, 'Erro ao buscar usuários'));
    }
  }

  async getById(id: number): Promise<SystemUserAPI> {
    try {
      const response = await apiClient.get<ApiResponse<SystemUserAPI[]>>(`/api/users.php?id=${id}`);
      const users = response.data.data || [];
      if (users.length === 0) {
        throw new Error('Usuário não encontrado');
      }
      return users[0];
    } catch (error: unknown) {
      console.error('Erro ao buscar usuário:', error);
      throw new Error(getErrorMessage(error, 'Erro ao buscar usuário'));
    }
  }

  async create(userData: CreateUserData): Promise<{ success: boolean; message: string; data?: SystemUserAPI }> {
    try {
      const response = await apiClient.post<ApiResponse<SystemUserAPI>>('/api/users.php', userData);
      return {
        success: response.data.success,
        message: response.data.message || 'Usuário criado com sucesso',
        data: response.data.data,
      };
    } catch (error: unknown) {
      console.error('Erro ao criar usuário:', error);
      throw new Error(getErrorMessage(error, 'Erro ao criar usuário'));
    }
  }

  async update(userData: UpdateUserData): Promise<{ success: boolean; message: string; data?: SystemUserAPI }> {
    try {
      const response = await apiClient.put<ApiResponse<SystemUserAPI>>('/api/users.php', userData);
      return {
        success: response.data.success,
        message: response.data.message || 'Usuário atualizado com sucesso',
        data: response.data.data,
      };
    } catch (error: unknown) {
      console.error('Erro ao atualizar usuário:', error);
      throw new Error(getErrorMessage(error, 'Erro ao atualizar usuário'));
    }
  }

  async delete(id: number, permanent = false): Promise<{ success: boolean; message: string }> {
    try {
      const response = await apiClient.delete<ApiResponse<unknown>>('/api/users.php', {
        data: { id, permanent },
      });
      return {
        success: response.data.success,
        message: response.data.message || 'Usuário removido com sucesso',
      };
    } catch (error: unknown) {
      console.error('Erro ao remover usuário:', error);
      throw new Error(getErrorMessage(error, 'Erro ao remover usuário'));
    }
  }

  async getAccessLogs(params: {
    user_id?: number;
    user_type?: string;
    action?: string;
    status?: string;
    search?: string;
    limit?: number;
    offset?: number;
  } = {}): Promise<AccessLogResponse> {
    try {
      const queryParams = new URLSearchParams();
      if (params.user_id) queryParams.set('user_id', String(params.user_id));
      if (params.user_type) queryParams.set('user_type', String(params.user_type));
      if (params.action) queryParams.set('action', params.action);
      if (params.status) queryParams.set('status', params.status);
      if (params.search) queryParams.set('search', params.search);
      if (params.limit) queryParams.set('limit', String(params.limit));
      if (params.offset) queryParams.set('offset', String(params.offset));

      const url = `/api/access_logs.php${queryParams.toString() ? '?' + queryParams.toString() : ''}`;
      const response = await apiClient.get<AccessLogResponse>(url);
      return response.data;
    } catch (error: unknown) {
      console.error('Erro ao buscar logs de acesso:', error);
      throw new Error(getErrorMessage(error, 'Erro ao buscar logs de acesso'));
    }
  }

  async recordAuditEvent(payload: {
    action: string;
    status?: 'success' | 'failed';
    details?: string;
    user_type?: string;
    user_id?: number | null;
  }): Promise<void> {
    try {
      await apiClient.post('/api/access_logs.php', payload);
    } catch (error) {
      console.warn('Falha ao registar evento de auditoria:', error);
    }
  }

  async getPermissions(role?: string): Promise<RolePermissionRule[]> {
    try {
      const url = role ? `/api/permissions.php?role=${encodeURIComponent(role)}` : '/api/permissions.php';
      const response = await apiClient.get<ApiResponse<RolePermissionRule[]>>(url);
      return response.data.data || [];
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error, 'Erro ao carregar permissões'));
    }
  }

  async updatePermission(payload: {
    role: string;
    module: string;
    can_view?: boolean;
    can_create?: boolean;
    can_edit?: boolean;
    can_delete?: boolean;
    can_export?: boolean;
  }): Promise<RolePermissionRule> {
    try {
      const response = await apiClient.put<ApiResponse<RolePermissionRule>>('/api/permissions.php', payload);
      if (!response.data.data) throw new Error('Resposta inválida do servidor');
      return response.data.data;
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error, 'Erro ao atualizar permissão'));
    }
  }

  async getDemoStatus(): Promise<DemoAccessSummary> {
    try {
      const response = await apiClient.get<ApiResponse<DemoAccessSummary>>('/api/demo/status.php');
      if (!response.data.data) throw new Error('Resposta inválida do servidor');
      return response.data.data;
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error, 'Erro ao consultar estado da base demo'));
    }
  }

  async resetDemoData(scope: 'all' | 'access_logs' | 'permissions' | 'settings' = 'all'): Promise<DemoAccessSummary> {
    try {
      const response = await apiClient.post<ApiResponse<DemoAccessSummary>>('/api/demo/reset.php', { scope });
      if (!response.data.data) throw new Error('Resposta inválida do servidor');
      return response.data.data;
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error, 'Erro ao repor base demo'));
    }
  }
}

export default new UserService();
