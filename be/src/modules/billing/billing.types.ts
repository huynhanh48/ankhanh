export interface CreateFreightChargeDto {
  code: string;
  description?: string;
  amount: string;
  currency: string;
  dueAt?: string;
}
export interface RecordPaymentDto {
  amount: string;
  method: string;
  reference?: string;
  paidAt?: string;
}
