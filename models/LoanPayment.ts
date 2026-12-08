import mongoose, { Schema, Document, Model } from 'mongoose';

export type PaymentAllocationType =
  | 'auto'
  | 'interest_only'
  | 'advance_interest'
  | 'principal_only'
  | 'custom'
  | 'full'
  | 'settlement';

export interface ILoanPayment extends Document {
  userId: mongoose.Types.ObjectId;
  loanId: mongoose.Types.ObjectId;
  amount: number;
  principalPaid: number;
  interestPaid: number;
  interestDueAtPayment?: number;
  advanceInterestCredit?: number;
  allocationType: PaymentAllocationType;
  outstandingAfter?: number;
  isSettlement?: boolean;
  settlementDate?: Date;
  accruedInterestAtPayment?: number;
  paymentDate: Date;
  paymentMethod: string;
  transactionRef?: string;
  idempotencyKey?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const LoanPaymentSchema: Schema<ILoanPayment> = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    loanId: { type: Schema.Types.ObjectId, ref: 'Loan', required: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    principalPaid: { type: Number, default: 0, min: 0 },
    interestPaid: { type: Number, default: 0, min: 0 },
    interestDueAtPayment: { type: Number, min: 0 },
    advanceInterestCredit: { type: Number, default: 0, min: 0 },
    allocationType: {
      type: String,
      enum: [
        'auto',
        'interest_only',
        'advance_interest',
        'principal_only',
        'custom',
        'full',
        'settlement',
      ],
      default: 'auto',
    },
    outstandingAfter: { type: Number, min: 0 },
    isSettlement: { type: Boolean, default: false },
    settlementDate: { type: Date },
    accruedInterestAtPayment: { type: Number, min: 0 },
    paymentDate: { type: Date, required: true, default: Date.now },
    paymentMethod: { type: String, default: 'UPI', trim: true },
    transactionRef: { type: String, trim: true },
    idempotencyKey: { type: String, trim: true },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

LoanPaymentSchema.index(
  { userId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  }
);

export const LoanPayment: Model<ILoanPayment> =
  mongoose.models.LoanPayment || mongoose.model<ILoanPayment>('LoanPayment', LoanPaymentSchema);
