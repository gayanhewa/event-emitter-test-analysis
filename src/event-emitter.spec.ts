import { EventEmitter } from "./event-emitter.ts";
import { HandlerFor, PayloadOf } from "./types.ts";
import {
  OrderPlaced,
  AllocateInventory,
  SendOrderReceivedEmail,
} from "./events.ts";

describe("EventEmitter", () => {
  it("invokes a registered listener when its event is emitted", () => {
    const emitter = new EventEmitter();
    const handler = new AllocateInventory();
    const spy = jest.spyOn(handler, "handle");

    emitter.register(OrderPlaced, handler);
    emitter.emit(OrderPlaced, { orderId: "1001" });

    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("runs multiple listeners for one event sequentially in registration order", () => {
    const emitter = new EventEmitter();
    const calls: string[] = [];

    const a: HandlerFor<OrderPlaced> = { handle: () => void calls.push("a") };
    const b: HandlerFor<OrderPlaced> = { handle: () => void calls.push("b") };
    const c: HandlerFor<OrderPlaced> = { handle: () => void calls.push("c") };

    emitter.register(OrderPlaced, a);
    emitter.register(OrderPlaced, b);
    emitter.register(OrderPlaced, c);

    emitter.emit(OrderPlaced, { orderId: "1001" });

    expect(calls).toEqual(["a", "b", "c"]);
  });

  it("passes the emitted payload to listeners", () => {
    const emitter = new EventEmitter();
    const handler = new AllocateInventory();
    const spy = jest.spyOn(handler, "handle");

    emitter.register(OrderPlaced, handler);
    emitter.emit(OrderPlaced, { orderId: "1001" });

    expect(spy).toHaveBeenCalledWith({ orderId: "1001" });
  });

  it("only runs listeners registered for the emitted event", () => {
    const emitter = new EventEmitter();

    class UserLoggedIn {
      declare readonly payload: { userId: string };
    }

    const orderHandler = new AllocateInventory();
    const userHandler: HandlerFor<UserLoggedIn> = { handle: jest.fn() };
    const orderSpy = jest.spyOn(orderHandler, "handle");

    emitter.register(OrderPlaced, orderHandler);
    emitter.register(UserLoggedIn, userHandler);

    emitter.emit(OrderPlaced, { orderId: "1001" });

    expect(orderSpy).toHaveBeenCalledTimes(1);
    expect(userHandler.handle).not.toHaveBeenCalled();
  });
});
