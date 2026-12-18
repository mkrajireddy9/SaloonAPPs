const fs = require('node:fs');
const path = require('node:path');
const { productionProblems } = require('../dist/common/production-config');
const source = process.argv[2];
const values = { ...process.env };
if (source) {
  for (const line of fs.readFileSync(path.resolve(source), 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z_0-9]+)\s*=\s*(.*?)\s*$/);
    if (match) values[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}
const problems = productionProblems(values);
for (const problem of problems) console.error(`FAIL ${problem}`);
if (problems.length) process.exitCode = 1;
else console.log('PASS production configuration checks (provider connectivity still requires live verification)');
