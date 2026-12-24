import { useState } from "react";

/**
 * Trava síncrona de envio (#306): `isPending` só muda no render seguinte, e dois
 * envios no mesmo instante gravavam duas vezes.
 */
export function createSubmitLock() {
  let busy = false;
  const release = () => {
    busy = false;
  };
  return {
    /** `false` se já há um envio. A rejeição é de quem grava (`onError`). */
    run(fn: () => Promise<unknown>): boolean {
      if (busy) return false;
      busy = true;
      new Promise((resolve) => resolve(fn())).then(release, release);
      return true;
    },
  };
}

export function useSubmitLock() {
  const [lock] = useState(createSubmitLock);
  return lock;
}
