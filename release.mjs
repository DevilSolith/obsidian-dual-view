import { chmodSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const [, , output, compiler] = process.argv;
if (!output || realpathSync(output) === realpathSync(process.cwd()))
    throw new Error('A separate output directory is required.');
const require = createRequire(import.meta.url);
const ts = compiler ? createRequire(realpathSync(compiler))('typescript') : require('typescript');
const printer = ts.createPrinter({ removeComments: true, newLine: ts.NewLineKind.LineFeed });
const clean = (file, text) => {
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    if (source.parseDiagnostics.length)
        throw new Error('Parse error in ' + file);
    return printer.printFile(source);
};
const files = readdirSync('src').filter(name => name.endsWith('.ts')).map(name => join('src', name));
for (const file of [
    ...files, 'release.mjs', 'eslint.config.mjs', 'eslint-baseline.mjs',
    'tests/browser.config.mjs', 'tests/browser.mjs', 'tests/marker.mjs', 'tests/preview.mjs', 'tests/interactions.mjs',
]) {
    const stripped = clean(file, readFileSync(file, 'utf8'));
    if (clean(file, stripped) !== stripped)
        throw new Error('Inconsistent source output in ' + file);
    writeFileSync(join(output, file), stripped, { flag: 'wx' });
}
const manifest = JSON.parse(readFileSync('manifest.json', 'utf8'));
const versions = JSON.parse(readFileSync('versions.json', 'utf8'));
if (versions[manifest.version] !== manifest.minAppVersion)
    throw new Error('The compatibility table does not match the manifest.');
const metadata = JSON.parse(readFileSync('package.json', 'utf8'));
if (metadata.version !== manifest.version || metadata.author !== manifest.author || metadata.name !== 'obsidian-' + manifest.id) {
    throw new Error('Package metadata does not match the manifest.');
}
const script = readFileSync('build.sh', 'utf8').replace(/^[ \t]*#(?!\!)[^\n]*\n/gm, '');
writeFileSync(join(output, 'build.sh'), script, { flag: 'wx' });
chmodSync(join(output, 'build.sh'), 0o755);
