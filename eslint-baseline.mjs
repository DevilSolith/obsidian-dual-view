const importMeta = field => `[${field}.type="MetaProperty"][${field}.meta.name="import"][${field}.property.name="meta"]`;
const envKey = field => `:matches([computed=false][${field}.name="env"], [${field}.value="env"], ` +
    `[${field}.expressions.length=0][${field}.quasis.0.value.cooked="env"])`;
const envMessage = '请从统一配置入口读取环境变量。';
const envSyntax = [
    `MemberExpression${importMeta('object')}${envKey('property')}`,
    `VariableDeclarator${importMeta('init')} > ObjectPattern > Property${envKey('key')}`,
    `AssignmentExpression${importMeta('right')} > ObjectPattern > Property${envKey('key')}`,
].map(selector => ({ selector, message: envMessage }));
const urlSyntax = [
    'Literal[value=/^https?:\\u002f\\u002f/i]',
    'TemplateLiteral[quasis.0.value.cooked=/^https?:\\u002f\\u002f/i]',
].map(selector => ({ selector, message: '请把完整地址移到配置或常量文件。' }));
export const dateString = 'NewExpression[callee.name="Date"][arguments.length=1]' +
    ':matches([arguments.0.type="Literal"][arguments.0.value=type(string)], [arguments.0.type="TemplateLiteral"][arguments.0.expressions.length=0])';
export const eslintBaseline = ({ builtinRules, tseslint, vue = false, src = 'src', envFiles = [`${src}/config/env.${tseslint ? 'ts' : 'js'}`], urlExceptions = [], extraSyntax = [], }) => {
    const extensions = ['js', 'jsx', 'mjs', 'cjs'];
    if (tseslint)
        extensions.push('ts', 'tsx', 'mts', 'cts');
    if (vue)
        extensions.push('vue');
    const pattern = `**/*.{${extensions.join(',')}}`;
    const tsFiles = ['**/*.{ts,tsx,mts,cts}'];
    const syntaxErrors = ['error', ...envSyntax, ...extraSyntax];
    return [
        {
            files: [pattern],
            plugins: { baseline: { rules: { 'no-restricted-syntax': builtinRules.get('no-restricted-syntax') } } },
            rules: {
                'func-style': ['warn', 'expression'],
                'prefer-arrow-callback': 'warn',
                'baseline/no-restricted-syntax': ['warn', {
                        selector: dateString,
                        message: '请通过日期工具解析字符串。',
                    }],
            },
        },
        {
            files: ['**/*.jsx'],
            languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
        },
        {
            files: [pattern],
            ignores: envFiles,
            rules: {
                'no-restricted-properties': ['error', { object: 'process', property: 'env', message: envMessage }],
                'no-restricted-syntax': syntaxErrors,
            },
        },
        {
            files: [`${src}/${pattern}`],
            ignores: [
                ...envFiles, ...urlExceptions,
                '**/{config,constants,test,tests,__tests__}/**',
                '**/{config,constants,*.config,*.constants,*.test,*.spec}.*',
            ],
            rules: { 'no-restricted-syntax': [...syntaxErrors, ...urlSyntax] },
        },
        ...(tseslint ? [
            { files: tsFiles, languageOptions: { parser: tseslint.parser } },
            {
                files: vue ? [...tsFiles, '**/*.vue'] : tsFiles,
                plugins: { '@typescript-eslint': tseslint.plugin },
                rules: {
                    '@typescript-eslint/no-explicit-any': 'error',
                    '@typescript-eslint/consistent-type-assertions': 'warn',
                },
            },
        ] : []),
    ];
};
