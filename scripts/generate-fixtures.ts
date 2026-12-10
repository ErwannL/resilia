import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { generateCsvFixtures, generatePdfFixture } from '../src/lib/fixtures/generate';

const dir = join(import.meta.dirname, '..', 'fixtures');
mkdirSync(dir, { recursive: true });
const files = [...generateCsvFixtures(), await generatePdfFixture()];
for (const f of files) {
  writeFileSync(join(dir, f.name), f.bytes);
  console.log(`écrit fixtures/${f.name} (${f.bytes.length} octets)`);
}
