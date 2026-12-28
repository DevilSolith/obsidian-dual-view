import { chmodSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const [, , output, compiler] = process.argv;
if (!output || realpathSync(output) === realpathSync(process.cwd()))
    throw new Error('需要独立的发布目录');
const require = createRequire(import.meta.url);
const ts = compiler ? createRequire(realpathSync(compiler))('typescript') : require('typescript');
const printer = ts.createPrinter({ removeComments: true, newLine: ts.NewLineKind.LineFeed });
const clean = (file, text) => {
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    if (source.parseDiagnostics.length)
        throw new Error('无法解析 ' + file);
    return printer.printFile(source);
};
const files = readdirSync('src').filter(name => name.endsWith('.ts')).map(name => join('src', name));
for (const file of [...files, 'release.mjs', 'tests/browser.mjs', 'tests/marker.mjs', 'tests/preview.mjs']) {
    const stripped = clean(file, readFileSync(file, 'utf8'));
    if (clean(file, stripped) !== stripped)
        throw new Error('发布副本复检失败 ' + file);
    writeFileSync(join(output, file), stripped, { flag: 'wx' });
}
const manifest = JSON.parse(readFileSync('manifest.json', 'utf8'));
const versions = JSON.parse(readFileSync('versions.json', 'utf8'));
if (versions[manifest.version] !== manifest.minAppVersion)
    throw new Error('请同步更新 versions.json');
const metadata = JSON.parse(readFileSync('package.json', 'utf8'));
if (metadata.version !== manifest.version || metadata.author !== manifest.author || metadata.name !== 'obsidian-' + manifest.id) {
    throw new Error('请同步更新 package.json 和 manifest.json');
}
const script = readFileSync('build.sh', 'utf8').replace(/^[ \t]*#(?!\!)[^\n]*\n/gm, '');
writeFileSync(join(output, 'build.sh'), script, { flag: 'wx' });
chmodSync(join(output, 'build.sh'), 0o755);
