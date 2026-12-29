// Meteor 3.6 still generates vulnerable bootstrap dependencies independently of
// the app lockfile. Update these pins before installing the server bundle.
const fs = require('node:fs');
const path = require('node:path');

const serverDir = process.argv[2];
if (!serverDir) throw new Error('Usage: node prepare-meteor-bundle.cjs <bundle/programs/server>');
const filename = path.join(serverDir, 'package.json');
const pkg = JSON.parse(fs.readFileSync(filename, 'utf8'));
if (pkg.name !== 'meteor-dev-bundle') throw new Error('Expected a Meteor server bundle');

const updates = {
  // Node-gyp 13 supports Node 26 and replaces the vulnerable Tar 6 toolchain.
  'node-gyp': { previous: '10.2.0', version: '13.2.0' },
  semver: { previous: '7.6.3', version: '7.8.6' },
  underscore: { previous: '1.13.7', version: '1.13.8' },
};
for (const [name, { previous, version }] of Object.entries(updates)) {
  const current = pkg.dependencies?.[name];
  if (current !== previous && current !== version) {
    throw new Error(`Review the bundle dependency update for ${name}: found ${current}`);
  }
  pkg.dependencies[name] = version;
}

// Node-gyp and node-pre-gyp both request Tar 7, which remains vulnerable.
// The bundle runs on Node 26, so use the fixed Tar 8 release for both.
if (pkg.overrides?.tar && pkg.overrides.tar !== '8.2.3') {
  throw new Error(`Review the bundle dependency update for tar: found ${pkg.overrides.tar}`);
}
pkg.overrides = { ...pkg.overrides, tar: '8.2.3' };

// Meteor emits read-only files. Replace the manifest rather than changing any
// shared file, and let npm reconcile its generated shrinkwrap during install.
const temporary = `${filename}.prepared`;
fs.writeFileSync(temporary, `${JSON.stringify(pkg, null, 2)}\n`);
// Windows cannot replace a read-only destination, even via rename.
if (process.platform === 'win32') {
  fs.chmodSync(filename, fs.statSync(filename).mode | 0o200);
}
fs.renameSync(temporary, filename);
const shrinkwrap = path.join(serverDir, 'npm-shrinkwrap.json');
fs.chmodSync(shrinkwrap, fs.statSync(shrinkwrap).mode | 0o200);
