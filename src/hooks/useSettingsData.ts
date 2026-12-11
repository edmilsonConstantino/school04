// src/hooks/useSettingsData.ts
import { useState, useEffect, useCallback } from 'react';
import apiClient from '@/services/api';

export interface GeneralSettings {
  // Informações da Instituição
  institutionName: string;
  institutionLogo?: string;
  institutionAddress: string;
  institutionPhone: string;
  institutionEmail: string;
  institutionWebsite?: string;
  institutionDescription?: string;
  
  // Configurações Acadêmicas
  academicYear: string;
  semesterStart: string;
  semesterEnd: string;
  classScheduleStart: string;
  classScheduleEnd: string;
  maxStudentsPerClass: number;
  minStudentsPerClass: number;
  lessonDuration: number; // em minutos
  
  // Configurações Financeiras
  defaultMonthlyFee: number;
  registrationFee: number;
  firstPenaltyPercentage: number;  // Primeira multa (após dia 10)
  secondPenaltyPercentage: number; // Segunda multa (após dia 20)
  paymentDueDays: number;
  advancePaymentDiscount: number;
  penaltyEnabled: boolean;
  
  // Configurações de Comunicação
  enableEmailNotifications: boolean;
  enableSMSNotifications: boolean;
  autoPaymentReminders: boolean;
  reminderDaysBefore: number;
  overdueNotificationDays: number;
  
  // Configurações do Sistema
  systemLanguage: string;
  timezone: string;
  dateFormat: string;
  theme: string;
  enableAttendanceTracking: boolean;
  enableGradeSystem: boolean;
  enableReports: boolean;
  
  // Configurações de Segurança
  sessionTimeout: number; // em minutos
  passwordMinLength: number;
  requirePasswordChange: boolean;
  passwordChangeInterval: number; // em dias
  enableTwoFactor: boolean;
  
  // Configurações de Backup
  autoBackupEnabled: boolean;
  backupFrequency: string; // daily, weekly, monthly
  backupRetention: number; // em dias

  // Configurações de Taxa de Matrícula Global
  registrationFeeGlobalEnabled: boolean; // Se taxa global está activa (override todos os cursos)
  registrationFeeIsento: boolean; // Se taxa de matrícula global é isenta

  // Configurações de Inscrição
  inscriptionIsPaid: boolean; // Se inscrição requer pagamento
  inscriptionFee: number; // Valor da taxa de inscrição em MZN
}

const SETTINGS_STORAGE_KEY = 'oxford_general_settings';
const SETTINGS_CHANGE_EVENT = 'oxford_settings_changed';
const CURRENT_YEAR = String(new Date().getFullYear());

const defaultSettings: GeneralSettings = {
  // Informações da Instituição
  institutionName: "Bright Minds Business School",
  institutionAddress: "Av. Julius Nyerere, Maputo, Moçambique",
  institutionPhone: "+258 84 000 0000",
  institutionEmail: "secretaria@brightminds.ac.mz",
  institutionWebsite: "www.brightminds.ac.mz",
  institutionDescription: "Formando mentes brilhantes para negócios de sucesso",
  
  // Configurações Acadêmicas
  academicYear: CURRENT_YEAR,
  semesterStart: `${CURRENT_YEAR}-02-01`,
  semesterEnd: `${CURRENT_YEAR}-06-30`,
  classScheduleStart: "07:00",
  classScheduleEnd: "20:00",
  maxStudentsPerClass: 15,
  minStudentsPerClass: 5,
  lessonDuration: 90,
  
  // Configurações Financeiras
  defaultMonthlyFee: 3500,
  registrationFee: 1000,
  firstPenaltyPercentage: 10,
  secondPenaltyPercentage: 10,
  paymentDueDays: 10,
  advancePaymentDiscount: 5,
  penaltyEnabled: true,
  
  // Configurações de Comunicação
  enableEmailNotifications: true,
  enableSMSNotifications: false,
  autoPaymentReminders: true,
  reminderDaysBefore: 5,
  overdueNotificationDays: 3,
  
  // Configurações do Sistema
  systemLanguage: "pt-MZ",
  timezone: "Africa/Maputo",
  dateFormat: "DD/MM/YYYY",
  theme: "light",
  enableAttendanceTracking: true,
  enableGradeSystem: true,
  enableReports: true,
  
  // Configurações de Segurança
  sessionTimeout: 60,
  passwordMinLength: 8,
  requirePasswordChange: false,
  passwordChangeInterval: 90,
  enableTwoFactor: false,
  
  // Configurações de Backup
  autoBackupEnabled: true,
  backupFrequency: "daily",
  backupRetention: 30,

  // Configurações de Taxa de Matrícula Global
  registrationFeeGlobalEnabled: false, // Por defeito, taxa global desactivada (cada curso usa o seu valor)
  registrationFeeIsento: false, // Por defeito, taxa de matrícula não é isenta

  // Configurações de Inscrição
  inscriptionIsPaid: false, // Por defeito, inscrição é gratuita
  inscriptionFee: 0, // Taxa zero quando gratuita
};

export function useSettingsData() {
  const [settings, setSettings] = useState<GeneralSettings>(defaultSettings);
  const [isLoading, setIsLoading] = useState(true);

  const loadSettingsFromStorage = useCallback(() => {
    try {
      const savedSettings = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (savedSettings) {
        const parsedSettings = JSON.parse(savedSettings);
        setSettings({ ...defaultSettings, ...parsedSettings });
      }
    } catch (error) {
      console.error('Erro ao carregar configurações:', error);
    }
  }, []);

  const refreshFromServer = useCallback(async () => {
    try {
      const res = await apiClient.get<{ success: boolean; data?: Partial<GeneralSettings> }>('/api/settings.php');
      if (res.data?.data) {
        const merged = { ...defaultSettings, ...res.data.data };
        setSettings(merged);
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(merged));
      }
    } catch {
      // Fallback silencioso para localStorage
    }
  }, []);

  useEffect(() => {
    loadSettingsFromStorage();
    refreshFromServer().finally(() => setIsLoading(false));
  }, [loadSettingsFromStorage, refreshFromServer]);

  useEffect(() => {
    const handleSettingsChange = () => {
      loadSettingsFromStorage();
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === SETTINGS_STORAGE_KEY) {
        loadSettingsFromStorage();
      }
    };

    window.addEventListener(SETTINGS_CHANGE_EVENT, handleSettingsChange);
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener(SETTINGS_CHANGE_EVENT, handleSettingsChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, [loadSettingsFromStorage]);

  const saveSettings = async (newSettings: GeneralSettings): Promise<boolean> => {
    try {
      setSettings(newSettings);
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(newSettings));
      window.dispatchEvent(new CustomEvent(SETTINGS_CHANGE_EVENT));
      try {
        await apiClient.put('/api/settings.php', newSettings);
      } catch {
        // Mantém salvo localmente se utilizador não tiver permissão de servidor
      }
      return true;
    } catch (error) {
      console.error('Erro ao salvar configurações:', error);
      return false;
    }
  };

  const resetSettings = async (): Promise<boolean> => {
    try {
      setSettings(defaultSettings);
      localStorage.removeItem(SETTINGS_STORAGE_KEY);
      window.dispatchEvent(new CustomEvent(SETTINGS_CHANGE_EVENT));
      try {
        await apiClient.post('/api/demo/reset.php', { scope: 'settings' });
      } catch {
        // Fallback local
      }
      return true;
    } catch (error) {
      console.error('Erro ao resetar configurações:', error);
      return false;
    }
  };

  const updateSetting = async <K extends keyof GeneralSettings>(
    key: K,
    value: GeneralSettings[K]
  ): Promise<boolean> => {
    const updatedSettings = { ...settings, [key]: value };
    return saveSettings(updatedSettings);
  };

  const exportSettings = (): string => {
    return JSON.stringify(settings, null, 2);
  };

  const importSettings = async (settingsJson: string): Promise<boolean> => {
    try {
      const importedSettings = JSON.parse(settingsJson);
      const mergedSettings = { ...defaultSettings, ...importedSettings };
      return await saveSettings(mergedSettings);
    } catch (error) {
      console.error('Erro ao importar configurações:', error);
      return false;
    }
  };

  // Validar configurações
  const validateSettings = (settingsToValidate: Partial<GeneralSettings>): string[] => {
    const errors: string[] = [];

    // Validações de campos obrigatórios
    if (!settingsToValidate.institutionName?.trim()) {
      errors.push('Nome da instituição é obrigatório');
    }

    if (!settingsToValidate.institutionEmail?.trim()) {
      errors.push('Email da instituição é obrigatório');
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settingsToValidate.institutionEmail)) {
      errors.push('Email da instituição deve ter formato válido');
    }

    if (!settingsToValidate.institutionPhone?.trim()) {
      errors.push('Telefone da instituição é obrigatório');
    }

    // Validações de valores numéricos
    if (settingsToValidate.maxStudentsPerClass !== undefined) {
      if (settingsToValidate.maxStudentsPerClass < 1 || settingsToValidate.maxStudentsPerClass > 50) {
        errors.push('Máximo de estudantes por turma deve estar entre 1 e 50');
      }
    }

    if (settingsToValidate.minStudentsPerClass !== undefined) {
      if (settingsToValidate.minStudentsPerClass < 1 || settingsToValidate.minStudentsPerClass > 20) {
        errors.push('Mínimo de estudantes por turma deve estar entre 1 e 20');
      }
    }

    if (settingsToValidate.maxStudentsPerClass !== undefined && 
        settingsToValidate.minStudentsPerClass !== undefined) {
      if (settingsToValidate.minStudentsPerClass >= settingsToValidate.maxStudentsPerClass) {
        errors.push('Mínimo de estudantes deve ser menor que o máximo');
      }
    }

    if (settingsToValidate.defaultMonthlyFee !== undefined && settingsToValidate.defaultMonthlyFee <= 0) {
      errors.push('Mensalidade padrão deve ser maior que zero');
    }

    if (settingsToValidate.passwordMinLength !== undefined) {
      if (settingsToValidate.passwordMinLength < 6 || settingsToValidate.passwordMinLength > 20) {
        errors.push('Comprimento mínimo da senha deve estar entre 6 e 20 caracteres');
      }
    }

    // Validações de datas
    if (settingsToValidate.semesterStart && settingsToValidate.semesterEnd) {
      if (new Date(settingsToValidate.semesterStart) >= new Date(settingsToValidate.semesterEnd)) {
        errors.push('Data de início do semestre deve ser anterior ao fim');
      }
    }

    return errors;
  };

  // Obter formatador de moeda baseado nas configurações
  const getCurrencyFormatter = () => {
    return new Intl.NumberFormat('pt-MZ', {
      style: 'currency',
      currency: 'MZN'
    });
  };

  // Obter formatador de data baseado nas configurações
  const getDateFormatter = () => {
    const locale = settings.systemLanguage === 'en-US' ? 'en-US' : 'pt-BR';
    return new Intl.DateTimeFormat(locale, {
      timeZone: settings.timezone
    });
  };

  return {
    // Estado
    settings,
    isLoading,
    
    // Ações principais
    saveSettings,
    resetSettings,
    updateSetting,
    
    // Utilitários
    exportSettings,
    importSettings,
    validateSettings,
    getCurrencyFormatter,
    getDateFormatter,
    
    // Configurações padrão para referência
    defaultSettings
  };
}