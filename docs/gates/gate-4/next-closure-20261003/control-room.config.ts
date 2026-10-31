import { defineConfig } from 'vitest/config';
export default defineConfig({resolve:{tsconfigPaths:true},test:{environment:'node',include:['docs/gates/gate-4/next-closure-20261003/control-room.case.ts']}});
