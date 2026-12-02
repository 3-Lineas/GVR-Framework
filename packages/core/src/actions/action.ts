export abstract class Action<TInput = unknown, TOutput = unknown> {
  abstract execute(input: TInput): Promise<TOutput> | TOutput

  static async run<TInput, TOutput>(
    this: new () => Action<TInput, TOutput>,
    input: TInput,
  ): Promise<TOutput> {
    const instance = new this()
    return await instance.execute(input)
  }
}

export type ActionConstructor<TInput = unknown, TOutput = unknown> = new () => Action<
  TInput,
  TOutput
>
