import type { ActionConstructor } from './action.js'

export type PipelineStep<TIn = unknown, TOut = unknown> =
  | ActionConstructor<TIn, TOut>
  | ((input: TIn) => Promise<TOut> | TOut)

export class Pipeline<TValue> {
  private readonly initial: TValue
  private readonly steps: PipelineStep[] = []

  private constructor(initial: TValue) {
    this.initial = initial
  }

  static send<T>(value: T): Pipeline<T> {
    return new Pipeline(value)
  }

  through(steps: PipelineStep[]): this {
    this.steps.push(...steps)
    return this
  }

  async then<TResult>(callback: (result: TValue) => Promise<TResult> | TResult): Promise<TResult> {
    const output = await this.thenReturn()
    return await callback(output)
  }

  async thenReturn(): Promise<TValue> {
    let current: unknown = this.initial

    for (const step of this.steps) {
      if (
        typeof step === 'function' &&
        !('prototype' in step && typeof step.prototype?.execute === 'function')
      ) {
        current = await (step as (input: unknown) => unknown)(current)
      } else {
        const Ctor = step as ActionConstructor<unknown, unknown>
        const instance = new Ctor()
        current = await instance.execute(current)
      }
    }

    return current as TValue
  }
}
