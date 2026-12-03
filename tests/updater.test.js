const assert = require('assert');
const { compareSemver } = require('../src/main/updater');

assert.strictEqual(compareSemver('1.0.1', '1.0.0'), 1);
assert.strictEqual(compareSemver('v1.2.0', '1.1.9'), 1);
assert.strictEqual(compareSemver('1.0.0', '1.0.0'), 0);
assert.strictEqual(compareSemver('1.0.0', '1.0.1'), -1);

console.log('All updater tests passed!');
