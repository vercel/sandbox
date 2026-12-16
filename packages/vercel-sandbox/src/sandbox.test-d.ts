import { expectTypeOf, test } from "vitest";
import { Sandbox } from "./index.js";

test("Sandbox.create accepts GitHub actions for the source repository", () => {
  expectTypeOf(Sandbox.create).toBeCallableWith({
    source: { type: "git", url: "https://github.com/acme/web.git" },
    credentials: { github: [{ actions: ["git:read"] }] },
  });
});
