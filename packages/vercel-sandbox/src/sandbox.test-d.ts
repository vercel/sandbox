import { expectTypeOf, test } from "vitest";
import { Sandbox, Snapshot } from "./index.js";

test("Sandbox.create accepts GitHub actions for the source repository", () => {
  expectTypeOf(Sandbox.create).toBeCallableWith({
    source: { type: "git", url: "https://github.com/acme/web.git" },
    credentials: { github: [{ actions: ["git:read"] }] },
  });
});

test("custom baseUrl accepts token or getAuthHeaders without teamId or projectId", () => {
  const baseUrl = "http://127.0.0.1:4567";
  const getAuthHeaders = () => ({ authorization: "Bearer custom" });

  expectTypeOf(Sandbox.create).toBeCallableWith({ baseUrl, token: "tok" });
  expectTypeOf(Sandbox.create).toBeCallableWith({ baseUrl, getAuthHeaders });
  expectTypeOf(Sandbox.get).toBeCallableWith({
    name: "my-box",
    baseUrl,
    token: "tok",
  });
  expectTypeOf(Sandbox.fork).toBeCallableWith({
    sourceSandbox: "my-box",
    baseUrl,
    token: "tok",
  });
  expectTypeOf(Sandbox.getOrCreate).toBeCallableWith({
    name: "my-box",
    baseUrl,
    token: "tok",
  });
  expectTypeOf(Snapshot.get).toBeCallableWith({
    snapshotId: "snap_123",
    baseUrl,
    token: "tok",
  });
});
