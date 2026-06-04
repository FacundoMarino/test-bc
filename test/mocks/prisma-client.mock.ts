export enum UserRole {
  CLIENT = 'CLIENT',
  WORKER = 'WORKER',
}

export enum ProfileAccountType {
  INDEPENDENT = 'INDEPENDENT',
  COMPANY = 'COMPANY',
}

export const Prisma = {
  Decimal: class Decimal {
    constructor(public value: unknown) {}
  },
};

export type Prisma = typeof Prisma;
