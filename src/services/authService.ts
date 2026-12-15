// src/services/authService.ts
import { AxiosError } from 'axios';
import apiClient from './api';

export interface LoginCredentials {
  identifier: string; // Aceita username OU email
  senha: string;
}

export interface User {
  id: number;
  nome: string;
  email: string;
  username?: string;
  role: string;
  created_at: string;
}

export interface LoginResponse {
  success: boolean;
  message: string;
  data: {
    user: User;
    access_token: string;
    refresh_token: string;
    token_type: string;
    expires_in: number;
  };
}

interface DirectLoginPayload {
  success?: boolean;
  message?: string;
  access_token?: string;
  refresh_token?: string;
  user?: User;
}

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data?: T;
}

function getAxiosErrorMessage(error: unknown, fallback: string): string {
  const axiosErr = error as AxiosError<{ message?: string }>;
  return axiosErr?.response?.data?.message || (error instanceof Error ? error.message : fallback);
}

class AuthService {
  /**
   * Fazer login
   */
  async login(credentials: LoginCredentials): Promise<LoginResponse> {
    try {
      const response = await apiClient.post<LoginResponse | DirectLoginPayload>('/auth/login.php', {
        identifier: credentials.identifier,
        senha: credentials.senha,
      });

      const payload = response.data as LoginResponse & DirectLoginPayload;
      let accessToken: string | undefined;
      let refreshToken: string | undefined;
      let user: User | undefined;

      if (payload.data?.access_token) {
        accessToken = payload.data.access_token;
        refreshToken = payload.data.refresh_token;
        user = payload.data.user;
      } else if (payload.access_token) {
        accessToken = payload.access_token;
        refreshToken = payload.refresh_token;
        user = payload.user;
      }

      if (!accessToken) {
        throw new Error('Token não encontrado na resposta do servidor');
      }

      localStorage.setItem('access_token', accessToken);
      localStorage.setItem('refresh_token', refreshToken || '');
      localStorage.setItem('user', JSON.stringify(user));

      return response.data as LoginResponse;
    } catch (error: unknown) {
      throw new Error(getAxiosErrorMessage(error, 'Erro ao fazer login'));
    }
  }

  /**
   * Fazer logout (revoga tokens no backend antes de limpar localStorage)
   */
  async logout(): Promise<void> {
    try {
      const token = localStorage.getItem('access_token');
      if (token) {
        await apiClient.post('/auth/logout.php');
      }
    } catch {
      // Mesmo com erro no backend, limpar localStorage
    } finally {
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      localStorage.removeItem('user');
      localStorage.removeItem('auth-storage');
    }
  }

  /**
   * Solicitar recuperacao de senha
   */
  async forgotPassword(email: string): Promise<{ success: boolean; message: string }> {
    const response = await apiClient.post('/auth/forgot-password.php', { email });
    return response.data;
  }

  /**
   * Redefinir senha com token
   */
  async resetPassword(
    token: string,
    password: string,
    confirmPassword: string
  ): Promise<{ success: boolean; message: string }> {
    const response = await apiClient.post('/auth/reset-password.php', {
      token,
      password,
      confirm_password: confirmPassword,
    });
    return response.data;
  }

  /**
   * Obter dados actualizados do utilizador autenticado
   */
  async getMe(): Promise<User | null> {
    try {
      const response = await apiClient.get<{ success: boolean; data?: User }>('/auth/me.php');
      return response.data?.data ?? null;
    } catch {
      return null;
    }
  }

  /**
   * Verificar se está autenticado
   */
  isAuthenticated(): boolean {
    return !!localStorage.getItem('access_token');
  }

  /**
   * Obter usuário atual
   */
  getCurrentUser(): User | null {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      try {
        return JSON.parse(userStr) as User;
      } catch {
        return null;
      }
    }
    return null;
  }

  /**
   * Verificar se é admin
   */
  isAdmin(): boolean {
    const user = this.getCurrentUser();
    return user?.role === 'admin';
  }

  /**
   * Obter token de acesso
   */
  getAccessToken(): string | null {
    return localStorage.getItem('access_token');
  }
}

export default new AuthService();