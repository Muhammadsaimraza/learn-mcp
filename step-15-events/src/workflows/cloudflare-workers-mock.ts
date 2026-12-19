// Mock for cloudflare:workers for testing in Node environment
export class WorkflowEntrypoint<Env = any, Params = any> {
  env: Env;
  params: Params;

  constructor(env: Env, params: Params) {
    this.env = env;
    this.params = params;
  }

  async run(
    event: any,
    step: any,
  ): Promise<any> {
    throw new Error("WorkflowEntrypoint.run() not implemented in mock");
  }
}

export interface WorkflowEvent<T> {
  payload: T;
  timestamp: string;
  instanceId: string;
}

export interface WorkflowStep<Env> {
  do<T>(name: string, fn: () => Promise<T>): Promise<T>;
  waitForEvent<T>(name: string, options: { type: string; timeout: string }): Promise<{ payload: T }>;
  sleep(duration: string): Promise<void>;
}