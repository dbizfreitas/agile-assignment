import { afterEach, expect, test } from "bun:test";
import { copyText } from "@/lib/clipboard";

const original = Object.getOwnPropertyDescriptor(globalThis, "navigator")!;
const fake = (value: unknown) =>
  Object.defineProperty(globalThis, "navigator", { value, configurable: true });
afterEach(() => Object.defineProperty(globalThis, "navigator", original));

test("copia e responde true", async () => {
  const written: string[] = [];
  fake({ clipboard: { writeText: async (text: string) => void written.push(text) } });
  expect(await copyText("abc")).toBe(true);
  expect(written).toEqual(["abc"]);
});

test("nunca lança: recusa, lançamento direto ou clipboard ausente", async () => {
  fake({ clipboard: { writeText: () => Promise.reject(new Error("NotAllowedError")) } });
  expect(await copyText("abc")).toBe(false);
  fake({
    clipboard: {
      writeText: () => {
        throw new Error("x");
      },
    },
  });
  expect(await copyText("abc")).toBe(false);
  fake({});
  expect(await copyText("abc")).toBe(false);
});
