import { it, expect } from 'vitest';
import { writeFile } from 'node:fs/promises';
import { getBuildGates, summarizeGates } from '../../../../src/whatsmedi/build-control/gates';
it('derives four closed gates from final sealed evidence and leaves Gate 5 locked', async()=>{
  const gates=await getBuildGates();
  const summary=summarizeGates(gates);
  await writeFile('docs/gates/gate-4/next-closure-20261003/control-room.json',JSON.stringify({gates,summary},null,2));
  expect(summary).toMatchObject({closed:4,inProgress:0,notStarted:4});
  expect(gates.slice(0,4).every(g=>g.closureState==='CLOSED'&&g.warning===null)).toBe(true);
  expect(gates[4]).toMatchObject({state:'NOT_STARTED',locked:true});
});
