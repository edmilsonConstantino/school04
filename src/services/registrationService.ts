/**
 * REGISTRATION SERVICE
 */

import { AxiosError } from 'axios';
import apiClient from './api';

export interface Registration {
  id: number;
  student_id: number;
  student_name?: string;
  student_email?: string;
  course_id: string;
  course_name?: string;
  class_id?: number | null;
  class_name?: string;
  period: string;
  enrollment_date: string;
  status: 'active' | 'suspended' | 'cancelled' | 'completed';
  payment_status: 'paid' | 'pending' | 'overdue';
  enrollment_fee: number;
  monthly_fee: number;
  username: string;
  observations?: string;
  created_at?: string;
  updated_at?: string;
}

export interface CreateRegistrationData {
  student_id: number;
  course_id: string;
  class_id?: number | null;
  period: string;
  enrollment_date: string;
  status?: 'active' | 'suspended' | 'cancelled' | 'completed';
  payment_status?: 'paid' | 'pending' | 'overdue';
  enrollment_fee?: number;
  monthly_fee?: number;
  username: string;
  password: string;
  observations?: string;
}

function getErrMsg(error: unknown, fallback: string): string {
  const axiosErr = error as AxiosError<{ message?: string }>;
  return axiosErr?.response?.data?.message || (error instanceof Error ? error.message : fallback);
}

class RegistrationService {
  async getAll(): Promise<Registration[]> {
    try {
      const response = await apiClient.get<Registration[]>('/api/registrations.php');
      return Array.isArray(response.data) ? response.data : [];
    } catch (error: unknown) {
      console.error('Error fetching registrations:', error);
      throw new Error(getErrMsg(error, 'Error fetching registrations'));
    }
  }

  async getById(id: number): Promise<Registration> {
    try {
      const response = await apiClient.get<Registration[]>(`/api/registrations.php?id=${id}`);
      if (Array.isArray(response.data) && response.data.length > 0) {
        return response.data[0];
      }
      throw new Error('Registration not found');
    } catch (error: unknown) {
      console.error('Error fetching registration:', error);
      throw new Error(getErrMsg(error, 'Error fetching registration'));
    }
  }

  async getByStudent(studentId: number): Promise<Registration[]> {
    try {
      const response = await apiClient.get<Registration[]>(
        `/api/registrations.php?student_id=${studentId}`
      );
      return Array.isArray(response.data) ? response.data : [];
    } catch (error: unknown) {
      console.error('Error fetching student registrations:', error);
      throw new Error(getErrMsg(error, 'Error fetching student registrations'));
    }
  }

  async create(
    registrationData: CreateRegistrationData
  ): Promise<{ success: boolean; message: string; id?: number }> {
    try {
      const response = await apiClient.post<{ success: boolean; message: string; id?: number }>(
        '/api/registrations.php',
        registrationData
      );
      return {
        success: response.data.success ?? true,
        message: response.data.message || 'Registration created successfully',
        id: response.data.id,
      };
    } catch (error: unknown) {
      console.error('Error creating registration:', error);
      throw new Error(getErrMsg(error, 'Error creating registration'));
    }
  }

  async update(
    id: number,
    data: Partial<Registration>
  ): Promise<{ success: boolean; message: string }> {
    try {
      const response = await apiClient.put<{ success: boolean; message: string }>(
        '/api/registrations.php',
        { id, ...data }
      );
      return {
        success: response.data.success ?? true,
        message: response.data.message || 'Registration updated successfully',
      };
    } catch (error: unknown) {
      console.error('Error updating registration:', error);
      throw new Error(getErrMsg(error, 'Error updating registration'));
    }
  }

  async cancel(id: number): Promise<{ success: boolean; message: string }> {
    try {
      const response = await apiClient.delete<{ success: boolean; message: string }>(
        '/api/registrations.php',
        { data: { id } }
      );
      return {
        success: response.data.success ?? true,
        message: response.data.message || 'Registration cancelled successfully',
      };
    } catch (error: unknown) {
      console.error('Error cancelling registration:', error);
      throw new Error(getErrMsg(error, 'Error cancelling registration'));
    }
  }

  async getCountByCourse(courseId: string): Promise<{
    total: number;
    next_number: number;
    prefix?: string;
    year?: string;
    suggested_code?: string;
  }> {
    try {
      const response = await apiClient.get<{
        success: boolean;
        total: number;
        next_number: number;
        prefix?: string;
        year?: string;
        suggested_code?: string;
      }>(`/api/registrations/count-by-course.php?course_id=${courseId}`);

      return {
        total: response.data.total || 0,
        next_number: response.data.next_number || 1,
        prefix: response.data.prefix,
        year: response.data.year,
        suggested_code: response.data.suggested_code,
      };
    } catch (error: unknown) {
      console.error('Error getting course count:', error);
      return { total: 0, next_number: 1 };
    }
  }
}

export default new RegistrationService();