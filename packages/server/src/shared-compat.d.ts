// This narrow declaration keeps all assumptions about the separately-built shared
// workspace behind src/domain.ts. The concrete shared package can replace it.
declare module '@zdc/shared' {
  const sharedExports: Record<string, unknown>;
  export = sharedExports;
}
