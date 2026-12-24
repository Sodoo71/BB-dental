"use client";
import { type Entity } from "../../ui";
export type Invoice = {
  id: string;
  number: string;
  patientId: string;
  appointmentId?: string | null;
  patient: Entity;
  appointment?: Entity;
  status: string;
  discount?: number;
  total: number;
  paid: number;
  balance: number;
  credit: number;
  dueDate: string;
  createdAt: string;
  lastPaymentDate?: string;
  items: {
    id: string;
    serviceId: string;
    treatmentId?: string | null;
    description: string;
    quantity: number;
    unitPrice: number;
  }[];
  payments: Transaction[];
};

export type Transaction = Entity & {
  invoiceId?: string;
  invoice?: { number: string };
  patientId?: string;
  patient?: { id?: string; name?: string; phone?: string };
  reference: string;
  methodName?: string;
  createdById: string;
  receptionist: string;
  refundRequests: {
    id: string;
    amount: number;
    status: string;
    reason: string;
  }[];
};

export type Queue = Entity & { number: number; arrivedAt: string; status: string };

export type Session = {
  id: string;
  openingCash: number;
  expected: number;
  nonCash: number;
  openedAt: string;
  closedAt?: string;
  actualCash?: number;
  discrepancy?: number;
  explanation: string;
  payments: Transaction[];
  withdrawals: { id: string; amount: number; reason: string }[];
};

export type Report = {
  statistics: Record<string, number>;
  methodBreakdown: { name: string; amount: number }[];
  doctorStatus: {
    id: string;
    name: string;
    status: string;
    hours: string;
    nextTime: string | null;
  }[];
  appointments: (Entity & { paymentStatus: string; queueEntry?: Queue })[];
  methods: Record<string, number>;
  receivables: {
    id: string;
    number: string;
    patient: Entity;
    total: number;
    paid: number;
    balance: number;
    dueDate: string;
  }[];
  refunds: { id: string; amount: number; status: string; reason: string }[];
  sessions: Session[];
  activity: { id: string; action: string; entity: string; createdAt: string }[];
};

export type Options = { doctors: Entity[]; services: Entity[] };
