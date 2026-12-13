// Minimal ambient types for bun:test so `bunx tsc --noEmit` passes without
// adding a dependency; bun runs these tests natively.
declare module "bun:test" {
  function describe(name: string, fn: () => void): void;
  function it(name: string, fn: () => void): void;
  interface Matchers {
    toEqual(expected: unknown): void;
    toBe(expected: unknown): void;
    toBeDefined(): void;
    toBeUndefined(): void;
  }
  declare const expect: ((value: unknown) => Matchers) & {
    objectContaining(shape: Record<string, unknown>): unknown;
  };
  const objectContaining: (shape: Record<string, unknown>) => unknown;
}
