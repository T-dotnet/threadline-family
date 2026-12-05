import ts from 'typescript';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// This checks the consuming app, so a catalogue-only component cannot satisfy it.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const files = (folder, suffix) => readdirSync(resolve(root, folder), { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(`${folder}/${entry.name}`, suffix) : entry.name.endsWith(suffix) ? [`${folder}/${entry.name}`] : []);
const read = path => readFileSync(resolve(root, path), 'utf8');
const parse = path => ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const consumers = files('src/app', '.tsx').filter(path => /\/(Family[^/]*|ThreadlineFamilyHome)\.tsx$/.test(path));
const findings = [];
let masterUses = 0;
for (const path of consumers) {
  const source = parse(path);
  const masters = new Set();
  source.forEachChild(node => {
    if (ts.isImportDeclaration(node) && node.moduleSpecifier.text.includes('/ui/') && node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings)) {
      for (const binding of node.importClause.namedBindings.elements) masters.add(binding.name.text);
    }
  });
  function visit(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(source);
      if (masters.has(tag)) masterUses++;
      if (['button', 'input', 'select', 'textarea'].includes(tag)) findings.push(`${path}:${source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1}: use a shared master for <${tag}>`);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}

const styles = [...files('src', '.css')];
const declarations = new Set(styles.flatMap(path => [...read(path).matchAll(/(--[\w-]+)\s*:/g)].map(match => match[1])));
const familyStyles = styles.filter(path => /\/family[^/]*\.css$/.test(path) || path.startsWith('src/ui/family/'));
for (const path of [...familyStyles, ...files('src/ui', '.tsx'), ...files('src/app', '.tsx')]) {
  for (const match of read(path).matchAll(/var\((--[\w-]+)\s*\)/g)) {
    if (!declarations.has(match[1])) findings.push(`${path}: undefined token ${match[1]}`);
  }
}
for (const path of familyStyles) {
  const source = read(path).replace(/\/\*[\s\S]*?\*\//g, '');
  if (/#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{4}|[\da-f]{3})\b/i.test(source)) findings.push(`${path}: move literal colours into the token master`);
}


// These masters own their presentation in both family scopes. Composition hooks
// may place them, but must not recreate their type, density, colour or shape.
const protectedHooks = /family-(?:questionnaire-(?:ring|preparation-bar|row-action)|doclocker-dropzone|priority-connection-list\s*>\s*button|(?:home-ready|task-section)-heading\s*>?\s*h2)/;
const protectedProperty = /^(?:font(?:-[\w-]+)?|line-height|letter-spacing|color|background(?:-[\w-]+)?|padding(?:-[\w-]+)?|border(?:-[\w-]+)?|height|width|min-height)$/;
for (const path of familyStyles.filter(path => !path.startsWith('src/ui/'))) {
  const source = read(path).replace(/\/\*[\s\S]*?\*\//g, '');
  for (const rule of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!protectedHooks.test(rule[1])) continue;
    for (const declaration of rule[2].split(';')) {
      const [property] = declaration.split(':');
      if (protectedProperty.test(property.trim())) findings.push(`${path}: ${property.trim()} overrides a protected family master; use its named presentation variant`);
    }
  }
}

const documented = new Set();
for (const path of files('src/stories/family-system', '.stories.tsx')) {
  const source = parse(path);
  function visit(node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) documented.add(node.tagName.getText(source));
    if (ts.isPropertyAssignment(node) && node.name.getText(source) === 'component' && ts.isIdentifier(node.initializer)) documented.add(node.initializer.text);
    ts.forEachChild(node, visit);
  }
  visit(source);
}
const familyMasters = [];
for (const path of files('src/ui/family', '.tsx')) {
  parse(path).forEachChild(node => {
    if (!node.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword)) return;
    if (ts.isFunctionDeclaration(node) && /^[A-Z]/.test(node.name?.text ?? '')) familyMasters.push(node.name.text);
    if (ts.isVariableStatement(node)) for (const declaration of node.declarationList.declarations) if (ts.isIdentifier(declaration.name) && /^[A-Z]/.test(declaration.name.text)) familyMasters.push(declaration.name.text);
  });
}
for (const name of familyMasters) if (!documented.has(name)) findings.push(`${name}: add a rendered family Storybook example`);
const result = { pagesScanned: consumers.length, masterUses, familyMasters, documentedFamilyMasters: familyMasters.filter(name => documented.has(name)).length, familyStylesScanned: familyStyles.length, declaredTokens: declarations.size, findings };
console.log(process.argv.includes('--json') ? JSON.stringify(result, null, 2) : `Family masters: ${consumers.length} page modules, ${masterUses} shared component uses, ${result.documentedFamilyMasters}/${familyMasters.length} family masters documented.\n${findings.length ? findings.join('\n') : 'PASS: master controls, resolved tokens, central colours and family Storybook coverage.'}`);
process.exitCode = findings.length ? 1 : 0;
