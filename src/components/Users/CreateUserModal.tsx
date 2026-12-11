import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  User,
  Lock,
  Shield,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  Briefcase,
  Hash,
  Mail,
  Users,
  GraduationCap,
} from "lucide-react";
import { SystemUser } from "./UsersList";

interface CreateUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (userData: Partial<SystemUser> & { password?: string; newPassword?: string }) => void;
  userData?: SystemUser | null;
  isEditing?: boolean;
  currentUserRole?: string;
}

export function CreateUserModal({
  isOpen,
  onClose,
  onSave,
  userData,
  isEditing = false,
}: CreateUserModalProps) {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    username: "",
    role: "academic_admin" as SystemUser["role"],
    password: "",
    confirmPassword: "",
    status: "active" as "active" | "inactive",
  });

  const [autoUsername, setAutoUsername] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (isOpen && userData && isEditing) {
      setFormData({
        name: userData.name,
        email: userData.email || "",
        username: userData.username || "",
        role: userData.role,
        password: "",
        confirmPassword: "",
        status: userData.status,
      });
      setAutoUsername(false);
    } else if (isOpen && !isEditing) {
      setFormData({
        name: "",
        email: "",
        username: "",
        role: "academic_admin",
        password: "",
        confirmPassword: "",
        status: "active",
      });
      setAutoUsername(true);
    }
    setErrors({});
  }, [isOpen, userData, isEditing]);

  const roleCards = [
    {
      id: "admin" as const,
      label: "Super Admin",
      description: "Acesso total ao sistema e permissões",
      icon: Shield,
      prefix: "SPADN",
    },
    {
      id: "academic_admin" as const,
      label: "Academic Admin",
      description: "Gestão académica e matrículas",
      icon: Briefcase,
      prefix: "ACADN",
    },
    ...(isEditing
      ? [
          {
            id: "teacher" as const,
            label: "Docente",
            description: "Gestão de turmas e notas",
            icon: Users,
            prefix: "PROF",
          },
          {
            id: "student" as const,
            label: "Estudante",
            description: "Portal académico e propinas",
            icon: GraduationCap,
            prefix: "STD",
          },
        ]
      : []),
  ];

  const computeSuggestedUsername = (nameValue: string, roleValue: SystemUser["role"]) => {
    const prefixMap: Record<SystemUser["role"], string> = {
      admin: "SPADN",
      academic_admin: "ACADN",
      teacher: "PROF",
      student: "STD",
    };
    const prefix = prefixMap[roleValue] || "USR";
    const parts = nameValue.trim().toUpperCase().split(/\s+/).filter(Boolean);
    let initials = "";
    if (parts.length > 0) {
      const firstTwo = parts[0].replace(/[^A-Z]/g, "").substring(0, 2);
      const lastInitial =
        parts.length > 1 ? parts[parts.length - 1].replace(/[^A-Z]/g, "").substring(0, 1) : "";
      initials = firstTwo + lastInitial;
    }
    if (initials.length < 2) initials = initials.padEnd(2, "X");
    const suffix = String(Math.floor(10 + Math.random() * 89)).padStart(4, "0");
    return `${prefix}${initials}${suffix}`;
  };

  useEffect(() => {
    if (!isEditing && autoUsername) {
      setFormData((prev) => ({
        ...prev,
        username: computeSuggestedUsername(prev.name, prev.role),
      }));
    }
  }, [formData.name, formData.role, isEditing, autoUsername]);

  const validateForm = () => {
    const newErrors: Record<string, string> = {};

    if (!formData.name.trim()) {
      newErrors.name = "Nome é obrigatório";
    }

    if (formData.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      newErrors.email = "Email inválido";
    }

    if (!formData.username.trim()) {
      newErrors.username = "Username é obrigatório";
    }

    if (!isEditing) {
      if (!formData.password) {
        newErrors.password = "Senha é obrigatória";
      } else if (formData.password.length < 6) {
        newErrors.password = "Senha deve ter no mínimo 6 caracteres";
      }

      if (!formData.confirmPassword) {
        newErrors.confirmPassword = "Confirme a senha";
      } else if (formData.password !== formData.confirmPassword) {
        newErrors.confirmPassword = "Senhas não coincidem";
      }
    } else if (formData.password || formData.confirmPassword) {
      if (formData.password && formData.password.length < 6) {
        newErrors.password = "Senha deve ter no mínimo 6 caracteres";
      }
      if (formData.password !== formData.confirmPassword) {
        newErrors.confirmPassword = "Senhas não coincidem";
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = () => {
    if (!validateForm()) {
      toast.error("Por favor, corrija os erros no formulário");
      return;
    }

    const dataToSave: Partial<SystemUser> & { password?: string; newPassword?: string } = {
      name: formData.name.trim(),
      email: formData.email.trim() || undefined,
      username: formData.username.trim(),
      role: formData.role,
      status: formData.status,
    };

    if (!isEditing && formData.password) {
      dataToSave.password = formData.password;
    } else if (isEditing && formData.password) {
      dataToSave.newPassword = formData.password;
    }

    onSave(dataToSave);
    onClose();
  };

  const generatePassword = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#$%";
    let password = "";
    for (let i = 0; i < 12; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setFormData((prev) => ({ ...prev, password, confirmPassword: password }));
    toast.success("Senha gerada automaticamente");
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold text-[#004B87] flex items-center gap-2">
            <User className="h-5 w-5" />
            {isEditing ? "Editar Utilizador" : "Novo Utilizador"}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-5 py-2">
          <section>
            <Label className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 block">
              Grupo de Acesso <span className="text-red-500">*</span>
            </Label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {roleCards.map((role) => {
                const Icon = role.icon;
                const isSelected = formData.role === role.id;

                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => setFormData((prev) => ({ ...prev, role: role.id }))}
                    className={`relative p-3.5 rounded-xl border text-left transition-all ${
                      isSelected
                        ? "border-[#004B87] bg-blue-50/70 shadow-sm"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    {isSelected && (
                      <CheckCircle2 className="h-4 w-4 text-[#004B87] absolute top-3 right-3" />
                    )}
                    <div className="flex items-start gap-3">
                      <div
                        className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${
                          isSelected ? "bg-[#004B87] text-white" : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <h3
                          className={`font-semibold text-sm ${
                            isSelected ? "text-[#004B87]" : "text-slate-800"
                          }`}
                        >
                          {role.label}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">{role.description}</p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-sm font-semibold text-slate-700 flex items-center gap-1.5">
                <User className="h-3.5 w-3.5 text-slate-500" />
                Nome Completo <span className="text-red-500">*</span>
              </Label>
              <Input
                placeholder="Ex: Maria Helena Tembe"
                value={formData.name}
                onChange={(e) => {
                  setFormData((prev) => ({ ...prev, name: e.target.value }));
                  if (errors.name) setErrors((prev) => ({ ...prev, name: "" }));
                }}
                className={errors.name ? "border-red-500" : ""}
              />
              {errors.name && (
                <p className="text-xs text-red-600 flex items-center gap-1">
                  <AlertCircle className="h-3 w-3" />
                  {errors.name}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-sm font-semibold text-slate-700 flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-slate-500" />
                Email Institucional
              </Label>
              <Input
                type="email"
                placeholder="nome@brightminds.ac.mz"
                value={formData.email}
                onChange={(e) => {
                  setFormData((prev) => ({ ...prev, email: e.target.value }));
                  if (errors.email) setErrors((prev) => ({ ...prev, email: "" }));
                }}
                className={errors.email ? "border-red-500" : ""}
              />
              {errors.email && (
                <p className="text-xs text-red-600 flex items-center gap-1">
                  <AlertCircle className="h-3 w-3" />
                  {errors.email}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-semibold text-slate-700 flex items-center gap-1.5">
                  <Hash className="h-3.5 w-3.5 text-slate-500" />
                  Username <span className="text-red-500">*</span>
                </Label>
                {!isEditing && (
                  <button
                    type="button"
                    onClick={() => {
                      setAutoUsername(true);
                      setFormData((prev) => ({
                        ...prev,
                        username: computeSuggestedUsername(prev.name, prev.role),
                      }));
                    }}
                    className="text-xs text-[#004B87] hover:underline font-medium"
                  >
                    Regerar
                  </button>
                )}
              </div>
              <Input
                value={formData.username}
                onChange={(e) => {
                  setAutoUsername(false);
                  setFormData((prev) => ({ ...prev, username: e.target.value }));
                  if (errors.username) setErrors((prev) => ({ ...prev, username: "" }));
                }}
                className={`font-mono ${errors.username ? "border-red-500" : ""}`}
              />
              {errors.username && (
                <p className="text-xs text-red-600 flex items-center gap-1">
                  <AlertCircle className="h-3 w-3" />
                  {errors.username}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-sm font-semibold text-slate-700">Estado da Conta</Label>
              <select
                value={formData.status}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    status: e.target.value as "active" | "inactive",
                  }))
                }
                className="w-full h-10 px-3 border border-slate-200 rounded-md bg-white text-sm focus:border-[#004B87] focus:outline-none"
              >
                <option value="active">Activo</option>
                <option value="inactive">Inactivo</option>
              </select>
            </div>
          </div>

          <div className="space-y-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-semibold text-slate-700">
                {isEditing ? "Redefinir Palavra-passe (opcional)" : "Definir Palavra-passe"}
              </Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={generatePassword}
                className="text-xs text-[#8A5E00] hover:text-[#004B87] h-7"
              >
                <Sparkles className="h-3.5 w-3.5 mr-1" />
                Gerar Senha
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-600 flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5" />
                  {isEditing ? "Nova Senha" : "Senha"} {!isEditing && <span className="text-red-500">*</span>}
                </Label>
                <div className="relative">
                  <Input
                    type={showPassword ? "text" : "password"}
                    placeholder="Mínimo 6 caracteres"
                    value={formData.password}
                    onChange={(e) => {
                      setFormData((prev) => ({ ...prev, password: e.target.value }));
                      if (errors.password) setErrors((prev) => ({ ...prev, password: "" }));
                    }}
                    className={`pr-10 ${errors.password ? "border-red-500" : ""}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password && (
                  <p className="text-xs text-red-600 flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" />
                    {errors.password}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-slate-600 flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5" />
                  Confirmar Senha {!isEditing && <span className="text-red-500">*</span>}
                </Label>
                <div className="relative">
                  <Input
                    type={showConfirmPassword ? "text" : "password"}
                    placeholder="Repita a senha"
                    value={formData.confirmPassword}
                    onChange={(e) => {
                      setFormData((prev) => ({ ...prev, confirmPassword: e.target.value }));
                      if (errors.confirmPassword)
                        setErrors((prev) => ({ ...prev, confirmPassword: "" }));
                    }}
                    className={`pr-10 ${errors.confirmPassword ? "border-red-500" : ""}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {errors.confirmPassword && (
                  <p className="text-xs text-red-600 flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" />
                    {errors.confirmPassword}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            className="bg-[#004B87] hover:bg-[#003868] text-white font-semibold"
          >
            {isEditing ? "Guardar Alterações" : "Criar Utilizador"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
export default CreateUserModal;
