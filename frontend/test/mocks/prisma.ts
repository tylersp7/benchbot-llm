type MockFn = ReturnType<typeof jest.fn>;

const createMockFn = (): MockFn => jest.fn();

export const prisma = {
  jobLedger: {
    findMany: createMockFn(),
    findUnique: createMockFn(),
    create: createMockFn(),
    update: createMockFn(),
    delete: createMockFn(),
  },
  report: {
    findUnique: createMockFn(),
    update: createMockFn(),
    create: createMockFn(),
  },
  $queryRawUnsafe: createMockFn(),
  $executeRawUnsafe: createMockFn(),
};

const walk = (value: unknown, setter: (fn: MockFn) => void) => {
  if (typeof value === "object" && value !== null) {
    Object.values(value).forEach((child) => walk(child, setter));
  } else if (typeof value === "function" && "mockReset" in value) {
    setter(value as MockFn);
  }
};

export const resetPrismaMock = () => {
  walk(prisma, (fn) => fn.mockReset());
};
