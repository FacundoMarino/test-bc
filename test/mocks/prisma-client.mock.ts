export enum UserRole {
  CLIENT = 'CLIENT',
  WORKER = 'WORKER',
}

export enum ClientType {
  PARTICULAR = 'PARTICULAR',
  COMPANY = 'COMPANY',
}

export enum WorkerAccountType {
  INDEPENDENT = 'INDEPENDENT',
  COMPANY = 'COMPANY',
}

export const Prisma = {
  Decimal: class Decimal {
    constructor(public value: unknown) {}
  },
};

export type Prisma = typeof Prisma;
