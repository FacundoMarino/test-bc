export enum AccountType {
  CLIENT = 'CLIENT',
  WORKER = 'WORKER',
}

export const Prisma = {
  Decimal: class Decimal {
    constructor(public value: unknown) {}
  },
};

export type Prisma = typeof Prisma;
