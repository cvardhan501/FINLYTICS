import mongoose, { Schema, Document, Model } from 'mongoose';

export type LoanDirection = 'given' | 'borrowed';
export type InterestType = 'simple' | 'compound';
export type CompoundingFrequency = 'annual' | 'half_yearly' | 'quarterly' | 'monthly';
export type LoanInterestFrequency = 'none' | 'weekly' | 'monthly';
export type LoanDurationUnit = 'days' | 'weeks' | 'months';
export type LoanStatus = 'active' | 'partially_paid' | 'paid' | 'overdue' | 'cancelled';

export interface IDueDateExtension {
  previousDueDate: Date;
  newDueDate: Date;
  extendedAt: Date;
  additionalDays?: number;
  reason?: string;
}

export interface ILoanActivity {
  type: 'loan_created' | 'payment_received' | 'due_date_extended' | 'loan_updated' | 'loan_settled';
  title: string;
  description: string;
  recordedAt: Date;
  amount?: number;
  principalPaid?: number;
  interestPaid?: number;
  outstandingAfter?: number;
}

export interface ILoan extends Document {
  userId: mongoose.Types.ObjectId;
  personName: string;
  borrowerPhone?: string;
  personId?: mongoose.Types.ObjectId;
  type: LoanDirection; // 'given' = Money given to person, 'borrowed' = Money borrowed from person
  principal: number;
  interestRate: number;
  interestType: InterestType;
  interestFrequency?: LoanInterestFrequency;
  compoundingFrequency?: CompoundingFrequency;
  durationValue?: number;
  durationUnit?: LoanDurationUnit;
  durationMonths?: number;
  startDate: Date;
  dueDate: Date;
  originalDueDate?: Date;
  originalExpectedCompletionDate?: Date;
  expectedCompletionDate?: Date;
  nextDueDate?: Date;
  settledAt?: Date;
  settlementAmount?: number;
  settlementInterestAccrued?: number;
  overpaymentCredit?: number;
  dueDateExtensions?: IDueDateExtension[];
  activityHistory?: ILoanActivity[];
  idempotencyKey?: string;
  notes?: string;
  documentUrl?: string;
  status: LoanStatus;
  createdAt: Date;
  updatedAt: Date;
}

const DueDateExtensionSchema = new Schema<IDueDateExtension>(
  {
    previousDueDate: { type: Date, required: true },
    newDueDate: { type: Date, required: true },
    extendedAt: { type: Date, required: true, default: Date.now },
    additionalDays: { type: Number, min: 0 },
    reason: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const LoanActivitySchema = new Schema<ILoanActivity>(
  {
    type: {
      type: String,
      enum: ['loan_created', 'payment_received', 'due_date_extended', 'loan_updated', 'loan_settled'],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    recordedAt: { type: Date, required: true, default: Date.now },
    amount: { type: Number },
    principalPaid: { type: Number },
    interestPaid: { type: Number },
    outstandingAfter: { type: Number },
  },
  { _id: false }
);

const LoanSchema: Schema<ILoan> = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    personName: { type: String, required: true, trim: true },
    borrowerPhone: { type: String, default: '', trim: true },
    personId: { type: Schema.Types.ObjectId, ref: 'Person' },
    type: { type: String, enum: ['given', 'borrowed'], required: true },
    principal: { type: Number, required: true, min: 1 },
    interestRate: { type: Number, default: 0, min: 0 },
    interestType: { type: String, enum: ['simple', 'compound'], default: 'simple' },
    interestFrequency: { type: String, enum: ['none', 'weekly', 'monthly'] },
    compoundingFrequency: {
      type: String,
      enum: ['annual', 'half_yearly', 'quarterly', 'monthly'],
      default: 'annual',
    },
    durationValue: { type: Number, min: 1 },
    durationUnit: { type: String, enum: ['days', 'weeks', 'months'] },
    durationMonths: { type: Number, default: 12 },
    startDate: { type: Date, required: true },
    dueDate: { type: Date, required: true, index: true },
    originalDueDate: { type: Date },
    originalExpectedCompletionDate: { type: Date },
    expectedCompletionDate: { type: Date },
    nextDueDate: { type: Date },
    settledAt: { type: Date },
    settlementAmount: { type: Number, min: 0 },
    settlementInterestAccrued: { type: Number, min: 0 },
    overpaymentCredit: { type: Number, default: 0, min: 0 },
    dueDateExtensions: { type: [DueDateExtensionSchema], default: [] },
    activityHistory: { type: [LoanActivitySchema], default: [] },
    idempotencyKey: { type: String, trim: true },
    notes: { type: String, default: '' },
    documentUrl: { type: String, default: '' },
    status: {
      type: String,
      enum: ['active', 'partially_paid', 'paid', 'overdue', 'cancelled'],
      default: 'active',
    },
  },
  { timestamps: true }
);

LoanSchema.index({ userId: 1, type: 1, status: 1 });
LoanSchema.index(
  { userId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  }
);

export const Loan: Model<ILoan> = mongoose.models.Loan || mongoose.model<ILoan>('Loan', LoanSchema);
