// src/services/studentFinanceService.ts
import paymentPlanService, { StudentPaymentPlanRow } from "./paymentPlanService";
import PaymentService, { StudentPayment } from "./PaymentService";

export type PaymentMethod = "cash" | "transfer" | "card" | "mpesa" | "other";
export type PaymentStatus = "paid" | "pending" | "overdue" | "partial" | "advance";

export interface PaymentHistoryRow {
  id: number;
  monthReference: string; // YYYY-MM
  amount: number;
  status: PaymentStatus;
  paidDate?: string;
  dueDate: string;
  method?: PaymentMethod;
  receiptNumber?: string | null;
  description?: string | null;
}

export interface StudentPaymentInfo {
  studentId: number;
  studentName: string;
  className: string;
  monthlyFee: number;
  totalPaid: number;
  totalDue: number;
  currentBalance: number;
  overduePayments: PaymentHistoryRow[];
  advancePayments: PaymentHistoryRow[];
  paymentHistory: PaymentHistoryRow[];
}

function toMoney(n: unknown): number {
  const v = Number(n);
  return Number.isFinite(v) ? v : 0;
}

function computeStatusFromPlanRow(p: StudentPaymentPlanRow): PaymentStatus {
  const st = p.computed_status || p.status;
  if (st === "paid") return "paid";
  if (st === "partial") return "partial";
  if (st === "overdue") return "overdue";
  return "pending";
}

const studentFinanceService = {
  async getStudentFinance(params: { student_id: number; curso_id: string }): Promise<StudentPaymentInfo> {
    const [plans, payments] = await Promise.all([
      paymentPlanService.list({ student_id: params.student_id, curso_id: params.curso_id }),
      PaymentService.list({ student_id: params.student_id, curso_id: params.curso_id }),
    ]);

    const firstPayment = payments[0] as (StudentPayment & { student_name?: string }) | undefined;
    const studentName = plans[0]?.student_name || firstPayment?.student_name || "Estudante";
    const className = "";
    const monthlyFee = plans[0] ? toMoney(plans[0].amount_due) : 0;

    const totalPaid = payments.reduce((acc, p) => {
      if (p.status === "reversed") return acc;
      return acc + toMoney(p.amount_paid);
    }, 0);

    const totalDueWithPenalty = plans.reduce(
      (acc, pl) => acc + toMoney(pl.total_due_with_penalty ?? pl.amount_due),
      0
    );

    const currentBalance = totalPaid - totalDueWithPenalty;

    const planHistory: PaymentHistoryRow[] = plans.map((pl) => ({
      id: pl.id,
      monthReference: pl.month_reference,
      amount: toMoney(pl.total_due_with_penalty ?? pl.amount_due),
      status: computeStatusFromPlanRow(pl),
      dueDate: pl.due_date,
      description: pl.observacoes || null,
    }));

    const overduePayments = planHistory.filter((x) => x.status === "overdue");
    const today = new Date().toISOString().slice(0, 10);
    const advancePayments = planHistory.filter((x) => x.status === "paid" && x.dueDate > today);

    return {
      studentId: params.student_id,
      studentName,
      className,
      monthlyFee,
      totalPaid,
      totalDue: totalDueWithPenalty,
      currentBalance,
      overduePayments,
      advancePayments,
      paymentHistory: planHistory,
    };
  },
};

export default studentFinanceService;
