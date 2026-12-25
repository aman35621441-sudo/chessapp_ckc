import { apiRequest } from './apiClient';

export interface DepartmentItem {
  key: string;
  label: string;
}

export interface HrEmployee {
  id: string;
  ckcPlayerId: string;
  fullName: string;
  email: string;
  phone?: string;
  role: string;
  departmentKey: string;
  department: string;
  designation: string;
  employeeCode: string;
  joiningDate?: string | null;
  employmentStatus: string;
  shiftName: string;
  isActive: boolean;
  baseSalaryInr?: number;
  incentiveInr?: number;
}

export interface HrAttendanceRecord {
  id: string;
  user_id: string;
  work_date: string;
  check_in_at: string;
  check_out_at?: string | null;
  working_minutes?: number;
  shift_name?: string;
}

export interface HrLeaveRecord {
  id: string;
  user_id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  reason: string;
  status: string;
  review_note?: string | null;
  created_at: string;
}

export interface HrWorkReport {
  id: string;
  user_id: string;
  department_key: string;
  report_type: string;
  period_label: string;
  summary: string;
  blockers?: string | null;
  tasks_completed: number;
  created_at: string;
}

export interface HrPayslip {
  id: string;
  user_id: string;
  month_key: string;
  base_salary_inr: number;
  incentive_inr: number;
  deductions_inr: number;
  net_pay_inr: number;
  status: string;
  created_at: string;
}

export interface WorkspaceProject {
  id: string;
  title: string;
  description?: string | null;
  department_key: string;
  status: string;
  due_date?: string | null;
}

export interface WorkspaceTask {
  id: string;
  project_id?: string | null;
  department_key: string;
  title: string;
  description?: string | null;
  status: 'todo' | 'in_progress' | 'review' | 'done';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  assignee_id?: string | null;
  created_by: string;
  deadline?: string | null;
  is_personal: boolean;
  created_at: string;
}

export interface WorkspacePoll {
  id: string;
  department_key: string;
  question: string;
  options: string[] | string;
  votes: Record<string, number> | string;
  created_at: string;
}

export interface WorkspaceMeeting {
  id: string;
  title: string;
  department_key: string;
  scheduled_at: string;
  duration_minutes: number;
  call_type: 'audio' | 'video';
  conversation_id?: string | null;
  notes?: string | null;
}

export interface CrmLead {
  id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  lead_type: string;
  stage: string;
  source?: string;
  assignee_id?: string | null;
  follow_up_at?: string | null;
  notes?: string | null;
  created_at: string;
}

export interface CrmTicket {
  id: string;
  player_name: string;
  contact_info?: string | null;
  subject: string;
  description: string;
  priority: string;
  status: string;
  resolution_notes?: string | null;
  created_at: string;
}

export interface FinanceExpenseRequest {
  id: string;
  department_key: string;
  title: string;
  category: string;
  amount_inr: number;
  vendor_name?: string | null;
  s3_invoice_key?: string | null;
  status: 'pending' | 'approved' | 'rejected';
  requested_by: string;
  created_at: string;
}

export interface TournamentEquipmentItem {
  id: string;
  item_name: string;
  item_type: string;
  quantity_total: number;
  quantity_assigned: number;
  assigned_to_hall?: string | null;
  condition_status: string;
}

export const connectEnterpriseApi = {
  // HR
  getHrDirectory: () =>
    apiRequest<{ employees: HrEmployee[]; departments: DepartmentItem[] }>('/api/connect/hr/directory'),
  getAttendance: () => apiRequest<{ attendance: HrAttendanceRecord[] }>('/api/connect/hr/attendance'),
  checkIn: (shiftName?: string) =>
    apiRequest<{ ok: boolean; record: HrAttendanceRecord }>('/api/connect/hr/attendance/check-in', {
      method: 'POST',
      body: { shiftName },
    }),
  checkOut: () =>
    apiRequest<{ ok: boolean; workingMinutes: number }>('/api/connect/hr/attendance/check-out', {
      method: 'POST',
      body: {},
    }),
  getLeaves: () => apiRequest<{ leaves: HrLeaveRecord[] }>('/api/connect/hr/leaves'),
  applyLeave: (payload: { leaveType: string; startDate: string; endDate: string; reason: string }) =>
    apiRequest<{ ok: boolean; leave: HrLeaveRecord }>('/api/connect/hr/leaves', {
      method: 'POST',
      body: payload,
    }),
  reviewLeave: (id: string, status: 'approved' | 'rejected', reviewNote?: string) =>
    apiRequest<{ ok: boolean }>(`/api/connect/hr/leaves/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { status, reviewNote },
    }),
  getWorkReports: () => apiRequest<{ reports: HrWorkReport[] }>('/api/connect/hr/work-reports'),
  submitWorkReport: (payload: {
    departmentKey: string;
    reportType: 'daily' | 'weekly';
    summary: string;
    blockers?: string;
    tasksCompleted?: number;
  }) =>
    apiRequest<{ ok: boolean; report: HrWorkReport }>('/api/connect/hr/work-reports', {
      method: 'POST',
      body: payload,
    }),
  getPayslips: () => apiRequest<{ payslips: HrPayslip[] }>('/api/connect/hr/payslips'),
  offboardEmployee: (userId: string) =>
    apiRequest<{ ok: boolean }>(`/api/connect/hr/employees/${encodeURIComponent(userId)}/offboard`, {
      method: 'POST',
      body: {},
    }),

  // Workspace (Projects, Tasks, Polls, Meetings)
  getProjects: () => apiRequest<{ projects: WorkspaceProject[] }>('/api/connect/workspace/projects'),
  createProject: (payload: { title: string; description?: string; departmentKey: string }) =>
    apiRequest<{ ok: boolean; project: WorkspaceProject }>('/api/connect/workspace/projects', {
      method: 'POST',
      body: payload,
    }),
  getTasks: (departmentKey = 'all') =>
    apiRequest<{ tasks: WorkspaceTask[] }>(
      `/api/connect/workspace/tasks?departmentKey=${encodeURIComponent(departmentKey)}`,
    ),
  createTask: (payload: {
    title: string;
    description?: string;
    departmentKey: string;
    priority: string;
    deadline?: string;
    isPersonal?: boolean;
  }) =>
    apiRequest<{ ok: boolean; task: WorkspaceTask }>('/api/connect/workspace/tasks', {
      method: 'POST',
      body: payload,
    }),
  updateTask: (id: string, patch: { status?: string; priority?: string }) =>
    apiRequest<{ ok: boolean }>(`/api/connect/workspace/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: patch,
    }),
  getPolls: () => apiRequest<{ polls: WorkspacePoll[] }>('/api/connect/workspace/polls'),
  createPoll: (payload: { question: string; options: string[]; departmentKey?: string }) =>
    apiRequest<{ ok: boolean; poll: WorkspacePoll }>('/api/connect/workspace/polls', {
      method: 'POST',
      body: payload,
    }),
  votePoll: (id: string, optionIndex: number) =>
    apiRequest<{ ok: boolean; votes: Record<string, number> }>(
      `/api/connect/workspace/polls/${encodeURIComponent(id)}/vote`,
      { method: 'POST', body: { optionIndex } },
    ),
  getMeetings: () => apiRequest<{ meetings: WorkspaceMeeting[] }>('/api/connect/workspace/meetings'),
  createMeeting: (payload: {
    title: string;
    departmentKey: string;
    scheduledAt: string;
    durationMinutes?: number;
    callType?: 'audio' | 'video';
  }) =>
    apiRequest<{ ok: boolean; meeting: WorkspaceMeeting }>('/api/connect/workspace/meetings', {
      method: 'POST',
      body: payload,
    }),

  // CRM
  getLeads: () => apiRequest<{ leads: CrmLead[] }>('/api/connect/crm/leads'),
  createLead: (payload: {
    name: string;
    phone?: string;
    email?: string;
    leadType: string;
    notes?: string;
  }) =>
    apiRequest<{ ok: boolean; lead: CrmLead }>('/api/connect/crm/leads', {
      method: 'POST',
      body: payload,
    }),
  updateLead: (id: string, patch: { stage?: string; notes?: string }) =>
    apiRequest<{ ok: boolean }>(`/api/connect/crm/leads/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: patch,
    }),
  getTickets: () => apiRequest<{ tickets: CrmTicket[] }>('/api/connect/crm/tickets'),
  createTicket: (payload: {
    playerName: string;
    contactInfo?: string;
    subject: string;
    description: string;
    priority?: string;
  }) =>
    apiRequest<{ ok: boolean; ticket: CrmTicket }>('/api/connect/crm/tickets', {
      method: 'POST',
      body: payload,
    }),
  updateTicket: (id: string, patch: { status?: string; resolutionNotes?: string }) =>
    apiRequest<{ ok: boolean }>(`/api/connect/crm/tickets/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: patch,
    }),

  // Finance
  getExpenseRequests: () =>
    apiRequest<{ requests: FinanceExpenseRequest[] }>('/api/connect/finance/requests'),
  createExpenseRequest: (payload: {
    title: string;
    category: string;
    departmentKey: string;
    amountInr: number;
    vendorName?: string;
  }) =>
    apiRequest<{ ok: boolean; request: FinanceExpenseRequest }>('/api/connect/finance/requests', {
      method: 'POST',
      body: payload,
    }),
  reviewExpenseRequest: (id: string, status: 'approved' | 'rejected', rejectionReason?: string) =>
    apiRequest<{ ok: boolean }>(`/api/connect/finance/requests/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { status, rejectionReason },
    }),

  // Tournament Equipment
  getEquipment: () =>
    apiRequest<{ equipment: TournamentEquipmentItem[] }>('/api/connect/tournaments/equipment'),
  addEquipment: (payload: {
    itemName: string;
    itemType: string;
    quantityTotal: number;
    assignedToHall?: string;
  }) =>
    apiRequest<{ ok: boolean; item: TournamentEquipmentItem }>('/api/connect/tournaments/equipment', {
      method: 'POST',
      body: payload,
    }),

  // AI Staff Assistant
  askAi: (prompt: string) =>
    apiRequest<{ ok: boolean; reply: string; modelId: string }>('/api/connect/ai/chat', {
      method: 'POST',
      body: { prompt },
    }),
  translateText: (text: string, targetLanguageCode: string) =>
    apiRequest<{ ok: boolean; translatedText: string }>('/api/connect/ai/translate', {
      method: 'POST',
      body: { text, targetLanguageCode },
    }),
  speakText: (text: string, voiceId = 'Kajal') =>
    apiRequest<{ ok: boolean; audioBase64: string }>('/api/connect/ai/speak', {
      method: 'POST',
      body: { text, voiceId },
    }),

  // AWS Control & Auth Security
  getAwsControl: () =>
    apiRequest<{
      region: string;
      overallBudgetUsd: number;
      services: { name: string; status: string; routeMode?: string; bucket?: string }[];
      smsBudget: {
        month_key: string;
        sms_limit_usd: number;
        essential_spent_usd: number;
        custom_spent_usd: number;
        non_essential_suspended: boolean;
      };
      aiUsage: { month_key: string; monthly_cap_usd: number; estimated_spent_usd: number; bedrock_calls?: number };
    }>('/api/connect/aws-control'),
  getSessions: () =>
    apiRequest<{
      currentSessionId: string | null;
      sessions: {
        id: string;
        device_label: string | null;
        ip_address: string | null;
        issued_at: string;
        revoked_at: string | null;
      }[];
    }>('/api/auth/sessions'),
  toggle2fa: (enabled: boolean) =>
    apiRequest<{ ok: boolean; twoFactorEnabled: boolean }>('/api/auth/2fa', {
      method: 'PATCH',
      body: { enabled },
    }),
};
