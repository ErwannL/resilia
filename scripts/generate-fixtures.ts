import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { generateCsvFixtures } from '../src/lib/fixtures/generate';
import { generateDebitCreditPdfFixture, generatePdfFixture } from '../src/lib/fixtures/generatePdf';

const dir = join(import.meta.dirname, '..', 'fixtures');
mkdirSync(dir, { recursive: true });
const files = [...generateCsvFixtures(), await generatePdfFixture(), await generateDebitCreditPdfFixture()];
for (const f of files) {
  writeFileSync(join(dir, f.name), f.bytes);
  console.log(`écrit fixtures/${f.name} (${f.bytes.length} octets)`);
}
