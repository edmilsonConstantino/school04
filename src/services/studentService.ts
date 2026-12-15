/**
 * STUDENT SERVICE - ENGLISH VERSION
 */

import { AxiosError } from 'axios';
import apiClient from './api';

export interface Student {
  id: number;
  name: string;
  email: string;
  phone?: string;
  birth_date?: string;
  address?: string;
  bi_number: string;
  gender: 'M' | 'F';
  curso_id: string;
  curso?: string;
  username?: string;
  enrollment_year?: number;
  emergency_contact_1?: string;
  emergency_contact_2?: string;
  notes?: string;
  status: 'ativo' | 'inativo';
  created_at?: string;
  updated_at?: string;
}

export interface CreateStudentData {
  name: string;
  email: string;
  phone?: string;
  birth_date?: string;
  address?: string;
  bi_number: string;
  gender: 'M' | 'F';
  curso_id: string;
  curso?: string;
  enrollment_year?: number;
  emergency_contact_1?: string;
  emergency_contact_2?: string;
  notes?: string;
  status?: 'ativo' | 'inativo';
  class_id?: number;
}

export interface UpdateStudentData {
  id: number;
  name?: string;
  email?: string;
  phone?: string;
  birth_date?: string;
  address?: string;
  bi_number?: string;
  gender?: 'M' | 'F';
  curso_id?: string;
  curso?: string;
  enrollment_year?: number;
  emergency_contact_1?: string;
  emergency_contact_2?: string;
  notes?: string;
  status?: 'ativo' | 'inativo';
  password?: string;
}

interface CreateStudentApiResponse {
  success?: boolean;
  message?: string;
  id?: number;
  credentials?: { username: string; password: string };
  data?: {
    success?: boolean;
    message?: string;
    id?: number;
    credentials?: { username: string; password: string };
  };
}

function getErrMsg(error: unknown, fallback: string): string {
  const axiosErr = error as AxiosError<{ message?: string }>;
  return axiosErr?.response?.data?.message || (error instanceof Error ? error.message : fallback);
}

class StudentService {
  async getAll(): Promise<Student[]> {
    try {
      const response = await apiClient.get<{ success: boolean; data: Student[] } | Student[]>(
        '/api/students.php'
      );

      if (response.data && typeof response.data === 'object' && 'data' in response.data) {
        return Array.isArray(response.data.data) ? response.data.data : [];
      }

      return Array.isArray(response.data) ? response.data : [];
    } catch (error: unknown) {
      console.error('Error fetching students:', error);
      throw new Error(getErrMsg(error, 'Error fetching students'));
    }
  }

  async getById(id: number): Promise<Student> {
    try {
      const response = await apiClient.get<Student[]>(`/api/students.php?id=${id}`);

      if (Array.isArray(response.data) && response.data.length > 0) {
        return response.data[0];
      }

      throw new Error('Student not found');
    } catch (error: unknown) {
      console.error('Error fetching student:', error);
      throw new Error(getErrMsg(error, 'Error fetching student'));
    }
  }

  async create(studentData: CreateStudentData): Promise<{
    success: boolean;
    message: string;
    id?: number;
    credentials?: { username: string; password: string };
  }> {
    try {
      const response = await apiClient.post<CreateStudentApiResponse>('/api/students.php', studentData);
      const data = response.data?.data ?? response.data;
      const studentId = data?.id ?? response.data?.id;

      return {
        success: data?.success ?? response.data?.success ?? true,
        message: data?.message ?? response.data?.message ?? 'Student created successfully',
        id: studentId ? Number(studentId) : undefined,
        credentials: data?.credentials ?? response.data?.credentials,
      };
    } catch (error: unknown) {
      console.error('Error creating student:', error);
      const axiosErr = error as AxiosError<{ message?: string; field?: string }>;
      const responseData = axiosErr.response?.data;
      const errorMessage = responseData?.message || (error instanceof Error ? error.message : 'Error creating student');
      const err = new Error(errorMessage) as Error & { field?: string };
      err.field = responseData?.field || '';
      throw err;
    }
  }

  async update(studentData: UpdateStudentData): Promise<{ success: boolean; message: string }> {
    try {
      if (!studentData.id) {
        throw new Error('Student ID is required for update');
      }

      const response = await apiClient.put<{ success: boolean; message: string }>(
        '/api/students.php',
        studentData
      );

      return {
        success: response.data.success ?? true,
        message: response.data.message || 'Student updated successfully',
      };
    } catch (error: unknown) {
      console.error('Error updating student:', error);
      throw new Error(getErrMsg(error, 'Error updating student'));
    }
  }

  async delete(id: number): Promise<{ success: boolean; message: string }> {
    try {
      const response = await apiClient.delete<{ success: boolean; message: string }>('/api/students.php', {
        data: { id },
      });

      return {
        success: response.data.success ?? true,
        message: response.data.message || 'Student deleted successfully',
      };
    } catch (error: unknown) {
      console.error('Error deleting student:', error);
      throw new Error(getErrMsg(error, 'Error deleting student'));
    }
  }
}

export default new StudentService();