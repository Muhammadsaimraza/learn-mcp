/**
 * Mock for cloudflare:workers when running tests in Node environment.
 * Provides a base DurableObject class so imports resolve cleanly.
 */

export class DurableObject<T = any> {
  ctx: DurableObjectState;
  env: T;

  constructor(ctx: DurableObjectState, env: T) {
    this.ctx = ctx;
    this.env = env;
  }
}

export interface DurableObjectState {
  storage: {
    get: <T>(key: string) => Promise<T | null>;
    put: <T>(key: string, value: T) => Promise<void>;
    delete: (key: string) => Promise<void>;
    setAlarm: (name: string, scheduledTime: number) => Promise<void>;
    deleteAlarm: (name: string) => Promise<void>;
    list: () => Promise<{ keys: string[] }>;
  };
  alarm: () => Promise<void>;
}

export class DurableObjectNamespace<T = any> {
  get: (name: string) => DurableObjectStub<T>;
  idFromName: (name: string) => DurableObjectId;
}

export class DurableObjectStub<T = any> {
  fetch: (request: Request) => Promise<Response>;
}

export class DurableObjectId {
  toString: () => string;
}

export const workers = {
  DurableObject,
  DurableObjectNamespace,
  DurableObjectStub,
  DurableObjectId,
};

export { DurableObject as default };