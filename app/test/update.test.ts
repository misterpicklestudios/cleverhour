import { expect, it } from "vitest";
import { isNewer } from "../src/core/version";

it("compares versions number by number", () => {
  expect(isNewer("0.1.10", "0.1.9")).toBe(true);
  expect(isNewer("0.1.9", "0.1.10")).toBe(false);
  expect(isNewer("0.1.9", "0.1.9")).toBe(false);
  expect(isNewer("0.2", "0.1.9")).toBe(true);
  expect(isNewer("0.1.9", "dev")).toBe(false);
});
