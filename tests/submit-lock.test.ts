import { describe, expect, test } from "bun:test";
import { createSubmitLock } from "../src/hooks/use-submit-lock";

/** Envio que só termina quando mandam. */
function pending() {
  let resolve!: () => void;
  let reject!: (e: Error) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const settled = () => new Promise((r) => setTimeout(r));

describe("createSubmitLock (#306)", () => {
  test("duas chamadas no mesmo instante executam uma", () => {
    const lock = createSubmitLock();
    let calls = 0;
    const send = () => {
      calls++;
      return pending().promise;
    };
    expect(lock.run(send)).toBe(true);
    expect(lock.run(send)).toBe(false);
    expect(calls).toBe(1);
  });

  test("depois do sucesso, executa de novo", async () => {
    const lock = createSubmitLock();
    const first = pending();
    lock.run(() => first.promise);
    first.resolve();
    await settled();
    expect(lock.run(() => Promise.resolve())).toBe(true);
  });

  test("depois do erro, executa de novo", async () => {
    const lock = createSubmitLock();
    const first = pending();
    lock.run(() => first.promise);
    first.reject(new Error("x"));
    await settled();
    expect(lock.run(() => Promise.resolve())).toBe(true);
  });

  test("erro lançado na hora também libera", async () => {
    const lock = createSubmitLock();
    lock.run(() => {
      throw new Error("x");
    });
    await settled();
    expect(lock.run(() => Promise.resolve())).toBe(true);
  });
});
