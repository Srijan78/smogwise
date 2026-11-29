import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import worker from '../src/index.ts';
test('static and dynamic routes share restrictive response policies', async () => {
 const response = await worker.fetch(new Request('https://example.org/planner'), {});
 const rules = await readFile(new URL('../public/_headers',import.meta.url),'utf8');
 for (const line of rules.trim().split(/\r?\n/).slice(1)) {
   const [name,...value]=line.trim().split(': ');
   assert.equal(response.headers.get(name),value.join(': '));
 }
 assert.match(response.headers.get('Content-Security-Policy'),/frame-ancestors 'none'/);
});
