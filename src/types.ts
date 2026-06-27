type PayloadOf<TEvent> = TEvent extends { payload: infer P } ? P : never;
type EventConstruct<E> = new (...args: unknown[]) => E;
type AnyHandler = { handle(payload: unknown): void };

interface HandlerFor<TEvent> {
  handle(payload: PayloadOf<TEvent>): void;
}

export { PayloadOf, EventConstruct, AnyHandler, HandlerFor };
