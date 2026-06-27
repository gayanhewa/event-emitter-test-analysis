import { PayloadOf, AnyHandler, HandlerFor, EventConstruct } from "./types";

export class EventEmitter {
  private eventsMap = new Map<string, AnyHandler[]>();

  public register<E extends { payload: unknown }>(
    eventClass: EventConstruct<E>,
    handlerClass: HandlerFor<E>,
  ): void {
    let events = this.eventsMap.get(eventClass.name) ?? [];
    events.push(handlerClass);
    this.eventsMap.set(eventClass.name, events);
  }

  public emit<E extends { payload: unknown }>(
    eventClass: EventConstruct<E>,
    payload: PayloadOf<E>,
  ): void {
    const events = this.eventsMap.get(eventClass.name) ?? [];
    events.forEach((e) => e.handle(payload));
  }
}
